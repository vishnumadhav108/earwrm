import { afterEach, describe, expect, it, vi } from "vitest";
import { firstSentence, getRelease, releaseType } from "@/lib/musicbrainz";
import { creditedBlurb, type ReleaseDetail } from "@/lib/types";

// The limiter spaces real MusicBrainz calls 1.1 s apart; these tests mock `fetch`, so skip the wait.
vi.mock("@/lib/rateLimit", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/rateLimit")>()),
  throttled: <T>(fn: () => Promise<T>) => fn(),
}));

describe("releaseType", () => {
  it("maps primary types", () => {
    expect(releaseType("Album", [])).toBe("Album");
    expect(releaseType("single", null)).toBe("Single");
    expect(releaseType("EP", undefined)).toBe("EP");
  });

  it("drops releases with an excluded secondary type", () => {
    for (const s of ["Live", "Soundtrack", "Spokenword", "Interview", "Audiobook", "Remix", "DJ-mix", "Demo"]) {
      expect(releaseType("Album", [s]), s).toBeNull();
    }
  });

  it("drops a release even when an excluded type sits next to an allowed one", () => {
    expect(releaseType("Album", ["Compilation", "Live"])).toBeNull();
  });

  it("prefers mixtape over compilation, and both over the primary type", () => {
    expect(releaseType("Album", ["Mixtape/Street"])).toBe("Mixtape");
    expect(releaseType("Album", ["Compilation", "Mixtape/Street"])).toBe("Mixtape");
    expect(releaseType("Single", ["Compilation"])).toBe("Compilation");
  });

  it("returns null for broadcast, other, or untyped groups", () => {
    expect(releaseType("Broadcast", [])).toBeNull();
    expect(releaseType("Other", [])).toBeNull();
    expect(releaseType(null, null)).toBeNull();
    expect(releaseType(undefined, [])).toBeNull();
  });
});

describe("firstSentence", () => {
  it("returns the first sentence", () => {
    expect(firstSentence("Aja is the sixth album. It was released in 1977.")).toBe("Aja is the sixth album.");
  });

  it("doesn't split after a period followed by a digit or lowercase word", () => {
    expect(firstSentence("Vol. 2 is a record. Second sentence.")).toBe("Vol. 2 is a record.");
    expect(firstSentence("It sold approx. ten copies. Then more.")).toBe("It sold approx. ten copies.");
  });

  it("KNOWN BUG: splits after a capitalised initial such as 'J. Cole'", () => {
    // The function's own comment says "J. Cole" shouldn't cut the sentence short, but the
    // regex breaks on any ". " followed by a capital. Pinned here as current behaviour.
    // Fixing it is bug-fix work, not handoff 01. When it's fixed, update this test.
    expect(firstSentence("A record by J. Cole and friends. Second sentence.")).toBe("A record by J.");
  });

  it("splits before an opening quote or parenthesis", () => {
    expect(firstSentence('It ends here! "Quoted" begins.')).toBe("It ends here!");
    expect(firstSentence("Is it? (Yes.)")).toBe("Is it?");
  });

  it("returns the whole text when there is no sentence break", () => {
    expect(firstSentence("  No full stop here  ")).toBe("No full stop here");
  });

  it("returns null for empty or whitespace-only text", () => {
    expect(firstSentence("")).toBeNull();
    expect(firstSentence("   ")).toBeNull();
  });

  it("truncates sentences longer than 260 characters with an ellipsis", () => {
    const long = "a".repeat(300);
    const out = firstSentence(long)!;
    expect(out).toHaveLength(258);
    expect(out.endsWith("…")).toBe(true);
  });
});

/* ------------------------------------------------- Wikipedia credit (AUD-05) --- */

type Relation = { type: string; url: { resource: string } };

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/**
 * Stubs every upstream `getRelease` can reach. Each test uses its own mbid and its own
 * article title, because `getRelease` and the blurb lookup keep module-level caches.
 */
function stubUpstream(opts: { relations: Relation[]; wikidata?: Response | Error; summary?: Response | Error }) {
  const calls: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string | URL | Request) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      calls.push(url);
      const reply = (r: Response | Error | undefined) => {
        if (r instanceof Error) throw r;
        return r ?? json({}, 404);
      };
      if (url.startsWith("https://musicbrainz.org/ws/2/release-group/")) {
        return json({
          id: "x",
          title: "Fixture Album",
          "primary-type": "Album",
          "artist-credit": [{ name: "Fixture Artist" }],
          releases: [],
          relations: opts.relations,
        });
      }
      if (url.startsWith("https://www.wikidata.org/")) return reply(opts.wikidata);
      if (url.startsWith("https://en.wikipedia.org/api/rest_v1/page/summary/")) return reply(opts.summary);
      throw new Error(`unexpected request: ${url}`);
    }),
  );
  return calls;
}

const wikipediaRel = (url: string): Relation => ({ type: "wikipedia", url: { resource: url } });
const wikidataRel = (qid: string): Relation => ({
  type: "wikidata",
  url: { resource: `https://www.wikidata.org/wiki/${qid}` },
});
const wikidataTitle = (qid: string, title: string) =>
  json({ entities: { [qid]: { sitelinks: { enwiki: { title } } } } });

describe("getRelease: Wikipedia blurb and its source", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("returns the blurb together with the article it was read from", async () => {
    const calls = stubUpstream({
      relations: [wikipediaRel("https://en.wikipedia.org/wiki/In_Rainbows")],
      summary: json({ extract: "In Rainbows is the seventh studio album by Radiohead. It was released in 2007." }),
    });
    const d = await getRelease("a0000000-0000-4000-8000-000000000001");
    expect(d?.blurb).toBe("In Rainbows is the seventh studio album by Radiohead.");
    expect(d?.blurbSource).toEqual({
      title: "In Rainbows",
      url: "https://en.wikipedia.org/wiki/In_Rainbows",
      modified: false,
    });
    expect(calls).toContain("https://en.wikipedia.org/api/rest_v1/page/summary/In%20Rainbows");
  });

  it("builds the URL from the title it read, encoded, and ignores any URL in the upstream body", async () => {
    stubUpstream({
      relations: [wikidataRel("Q9001")],
      wikidata: wikidataTitle("Q9001", "What/If? (album)"),
      summary: json({
        extract: "What/If is an album.",
        content_urls: { desktop: { page: "https://evil.example/phish" } },
      }),
    });
    const d = await getRelease("a0000000-0000-4000-8000-000000000002");
    expect(d?.blurbSource?.title).toBe("What/If? (album)");
    expect(d?.blurbSource?.url).toBe("https://en.wikipedia.org/wiki/What%2FIf%3F_(album)");
    expect(JSON.stringify(d)).not.toContain("evil.example");
  });

  it("flags the blurb as modified when the sentence had to be cut short", async () => {
    stubUpstream({
      relations: [wikipediaRel("https://en.wikipedia.org/wiki/Very_Long_Sentence")],
      summary: json({ extract: "a".repeat(300) }),
    });
    const d = await getRelease("a0000000-0000-4000-8000-000000000003");
    expect(d?.blurb?.endsWith("…")).toBe(true);
    expect(d?.blurbSource?.modified).toBe(true);
  });

  it("returns neither blurb nor source when the release has no Wikipedia or Wikidata link", async () => {
    const calls = stubUpstream({ relations: [] });
    const d = await getRelease("a0000000-0000-4000-8000-000000000004");
    expect(d?.blurb).toBeNull();
    expect(d?.blurbSource).toBeNull();
    expect(calls.some((u) => u.includes("wikipedia.org"))).toBe(false);
  });

  it("returns neither when Wikipedia has no summary for the article", async () => {
    stubUpstream({
      relations: [wikipediaRel("https://en.wikipedia.org/wiki/Missing_Article")],
      summary: json({ title: "Not found." }, 404),
    });
    const d = await getRelease("a0000000-0000-4000-8000-000000000005");
    expect(d?.blurb).toBeNull();
    expect(d?.blurbSource).toBeNull();
  });

  it("returns neither when the summary text is empty", async () => {
    stubUpstream({
      relations: [wikipediaRel("https://en.wikipedia.org/wiki/Empty_Article")],
      summary: json({ extract: "   " }),
    });
    const d = await getRelease("a0000000-0000-4000-8000-000000000006");
    expect(d?.blurb).toBeNull();
    expect(d?.blurbSource).toBeNull();
  });

  it("returns neither when the summary request fails", async () => {
    stubUpstream({
      relations: [wikipediaRel("https://en.wikipedia.org/wiki/Network_Down")],
      summary: new Error("network down"),
    });
    const d = await getRelease("a0000000-0000-4000-8000-000000000007");
    expect(d?.blurb).toBeNull();
    expect(d?.blurbSource).toBeNull();
  });

  it("returns neither when Wikidata has no English article", async () => {
    stubUpstream({
      relations: [wikidataRel("Q9002")],
      wikidata: json({ entities: { Q9002: { sitelinks: {} } } }),
    });
    const d = await getRelease("a0000000-0000-4000-8000-000000000008");
    expect(d?.blurb).toBeNull();
    expect(d?.blurbSource).toBeNull();
  });

  it("refuses a title it cannot safely link to, instead of showing an uncredited blurb", async () => {
    const calls = stubUpstream({
      relations: [wikidataRel("Q9003")],
      wikidata: wikidataTitle("Q9003", "Bad\u0000Title"),
      summary: json({ extract: "Should never be shown." }),
    });
    const d = await getRelease("a0000000-0000-4000-8000-000000000009");
    expect(d?.blurb).toBeNull();
    expect(d?.blurbSource).toBeNull();
    expect(calls.some((u) => u.includes("/page/summary/"))).toBe(false);
  });

  it("does not throw on a malformed percent-escape in the Wikipedia link", async () => {
    stubUpstream({ relations: [wikipediaRel("https://en.wikipedia.org/wiki/Broken%E0%A4%A")] });
    const d = await getRelease("a0000000-0000-4000-8000-000000000010");
    expect(d?.blurb).toBeNull();
    expect(d?.blurbSource).toBeNull();
  });
});

describe("creditedBlurb: the only way the screen gets a blurb to render", () => {
  const source = { title: "In Rainbows", url: "https://en.wikipedia.org/wiki/In_Rainbows", modified: false };
  const detail = (over: Partial<Pick<ReleaseDetail, "blurb" | "blurbSource">>) => ({
    blurb: "In Rainbows is an album.",
    blurbSource: source,
    ...over,
  });

  it("returns the text with the article link and the CC BY-SA 4.0 licence link", () => {
    expect(creditedBlurb(detail({}))).toEqual({
      text: "In Rainbows is an album.",
      articleTitle: "In Rainbows",
      articleUrl: "https://en.wikipedia.org/wiki/In_Rainbows",
      licenseName: "CC BY-SA 4.0",
      licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
      note: "Excerpt",
    });
  });

  it("labels a shortened blurb as an edited excerpt", () => {
    expect(creditedBlurb(detail({ blurbSource: { ...source, modified: true } }))?.note).toBe("Excerpt, shortened");
  });

  it("NEGATIVE: renders nothing when the source is missing, even if there is text", () => {
    expect(creditedBlurb(detail({ blurbSource: null }))).toBeNull();
    expect(creditedBlurb(detail({ blurbSource: undefined }))).toBeNull();
  });

  it("NEGATIVE: renders nothing when there is a source but no text", () => {
    expect(creditedBlurb(detail({ blurb: null }))).toBeNull();
    expect(creditedBlurb(detail({ blurb: "   " }))).toBeNull();
  });

  it("NEGATIVE: renders nothing when there is no detail yet", () => {
    expect(creditedBlurb(null)).toBeNull();
    expect(creditedBlurb(undefined)).toBeNull();
  });

  it("NEGATIVE: renders nothing when the source does not point at an English Wikipedia article", () => {
    for (const url of [
      "http://en.wikipedia.org/wiki/In_Rainbows",
      "https://de.wikipedia.org/wiki/In_Rainbows",
      "https://en.wikipedia.org.evil.example/wiki/In_Rainbows",
      "https://evil.example/https://en.wikipedia.org/wiki/In_Rainbows",
      "javascript:alert(1)",
      "https://en.wikipedia.org/wiki/",
      "",
    ]) {
      expect(creditedBlurb(detail({ blurbSource: { ...source, url } })), url).toBeNull();
    }
  });

  it("drops invalid excerpt data rather than displaying an incorrect credit", () => {
    expect(creditedBlurb(detail({ blurb: 42 as unknown as string }))).toBeNull();
    expect(creditedBlurb(detail({ blurbSource: { ...source, modified: "yes" as unknown as boolean } }))).toBeNull();
    expect(creditedBlurb(detail({ blurbSource: { ...source, title: "Wrong album" } }))).toBeNull();
  });

  it("NEGATIVE: renders nothing when the source is malformed JSON from the API", () => {
    const malformed = [{}, { title: "x" }, { title: 5, url: 5, modified: "no" }, "https://en.wikipedia.org/wiki/X"];
    for (const m of malformed) {
      expect(creditedBlurb(detail({ blurbSource: m as unknown as ReleaseDetail["blurbSource"] }))).toBeNull();
    }
  });
});
