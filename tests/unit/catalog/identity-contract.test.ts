import { describe, expect, it } from "vitest";

// Reference model for the 03 gate only. All calls below run in one owner's scope.
// The receipts here belong to the friends beta gate (D49). Until then a repeated log answers
// "already_saved" whatever it contains. save-contract.test.ts models that.
const placements = [
  ["single-a", "single", "studio"],
  ["album-a", "album", "studio"],
  ["deluxe-a", "deluxe", "studio"],
  ["reprise", "deluxe", "studio"],
  ["bonus", "deluxe", "bonus"],
  ["comp-a", "compilation", "studio"],
  ["sound-a", "soundtrack", "studio"],
  ["live", "album", "live"],
  ["acoustic", "album", "acoustic"],
  ["remix", "album", "remix"],
  ["new", "album", "new"],
].map(([id, edition, recording], i) => ({
  id,
  edition,
  recording,
  disc: i === 3 ? 2 : 1,
  position: i + 1,
  title: "Same title",
  artist: "Same artist",
  seconds: 180,
}));
function recordingFor(id: string) {
  const item = placements.find((p) => p.id === id);
  if (!item) throw Error("Unknown placement");
  return item.recording;
}
function choices(id: string, edition: string) {
  return placements.filter((p) => p.edition === edition && p.recording === recordingFor(id)).map((p) => p.id);
}

type Listen = { id: string; album: string; date: string; created?: number; edition?: string; snapshot?: number };
type Vote = { user: string; album: string; stars: number; updated: number };
function reconcile(logs: Listen[], votes: Vote[], aliases: Map<string, string>) {
  const history = new Map<string, Listen>(),
    current = new Map<string, Vote>();
  for (const log of logs) {
    const item = { ...log, album: aliases.get(log.album) ?? log.album };
    if (history.has(item.id) && JSON.stringify(history.get(item.id)) !== JSON.stringify(item))
      throw Error("Conflicting retry");
    history.set(item.id, item);
  }
  for (const vote of votes) {
    const item = { ...vote, album: aliases.get(vote.album) ?? vote.album };
    const key = JSON.stringify([item.user, item.album]),
      prior = current.get(key);
    if (prior && item.updated === prior.updated && item.stars !== prior.stars) throw Error("Unresolved edit tie");
    if (!prior || item.updated > prior.updated) current.set(key, item);
  }
  return { history: [...history.values()], votes: [...current.values()] };
}

class PersonalAlbum {
  main?: number;
  overrides = new Map<string, number>();
  listens = new Map<string, Listen>();
  review?: { id: string; edition: string; text: string; comments: string[]; likes: number; edited: boolean };
  chronology() {
    return [...this.listens.values()]
      .sort((a, b) => a.date.localeCompare(b.date) || (a.created ?? 0) - (b.created ?? 0) || a.id.localeCompare(b.id))
      .map((item, index) => [item.id, index > 0]);
  }
  score(edition: string) {
    return this.overrides.get(edition) ?? this.main;
  }
  vote(eligible: boolean) {
    return eligible && this.main !== undefined ? [this.main] : [];
  }
  write(text: string, edition: string, id: string) {
    if (this.review && this.review.id !== id) throw Error("Review exists");
    this.review = { ...(this.review ?? { id, comments: [], likes: 0 }), edition, text, edited: !!this.review };
  }
  receipts = new Map<string, string>();
  log(event: Listen, alsoRate = false) {
    const payload = JSON.stringify([event.album, event.date, event.edition, event.snapshot, alsoRate]);
    const prior = this.receipts.get(event.id);
    if (prior) {
      if (prior !== payload) throw Error("Conflicting retry");
      return;
    }
    this.receipts.set(event.id, payload);
    this.listens.set(event.id, event);
    if (alsoRate && event.snapshot !== undefined) this.main = event.snapshot;
  }
}

type Decision = "keep" | "cancel" | { replace: string };
class Queue {
  rows = ["other", "original", "tail"];
  version = 0;
  receipts = new Map<string, string>();
  add(id: string, edition: string, version: number, decision?: Decision) {
    const payload = JSON.stringify([edition, version, decision]);
    if (this.receipts.has(id)) {
      if (this.receipts.get(id) !== payload) throw Error("Conflicting retry");
      return;
    }
    if (version !== this.version) throw Error("Refresh queue");
    if (this.rows.includes(edition) || decision === "cancel") return;
    const existing = this.rows.filter((row) => ["original", "deluxe", "expanded"].includes(row));
    if (existing.length && !decision) return existing;
    if (typeof decision === "object") {
      if (!existing.includes(decision.replace)) throw Error("Select a queued edition");
      this.rows[this.rows.indexOf(decision.replace)] = edition;
    } else this.rows.push(edition);
    this.receipts.set(id, payload);
    this.version++;
  }
}

describe("03 identity gate", () => {
  it("edits one recording everywhere while preserving distinct performances despite identical metadata", () => {
    const scores = new Map<string, number>();
    const rate = (id: string, stars: number) => scores.set(recordingFor(id), stars);
    const view = (id: string) => scores.get(recordingFor(id));
    const copies = ["single-a", "album-a", "deluxe-a", "reprise", "comp-a", "sound-a"];
    rate("single-a", 4);
    expect(copies.map(view)).toEqual([4, 4, 4, 4, 4, 4]);
    const versions = ["live", "acoustic", "remix", "new"];
    versions.forEach((id, index) => rate(id, index + 1));
    rate("album-a", 5);
    expect(copies.map(view)).toEqual([5, 5, 5, 5, 5, 5]);
    expect(versions.map(view)).toEqual([1, 2, 3, 4]);
    expect(() => rate("missing", 4)).toThrow("Unknown placement");
  });
  it("preserves missing and ambiguous placement picks on edition switches", () => {
    expect(choices("bonus", "album")).toEqual([]);
    expect(choices("album-a", "deluxe")).toEqual(["deluxe-a", "reprise"]);
    expect(choices("deluxe-a", "album")).toEqual(["album-a"]);
  });
  it("inherits dynamically and never duplicates an eligible vote", () => {
    const album = new PersonalAlbum();
    album.main = 4;
    expect(album.score("deluxe")).toBe(4);
    album.overrides.set("deluxe", 5);
    expect(album.score("regional")).toBe(4);
    album.main = 3;
    expect([album.score("original"), album.score("deluxe")]).toEqual([3, 5]);
    expect(album.vote(true)).toEqual([3]);
    expect(album.vote(false)).toEqual([]);
    album.overrides.delete("deluxe");
    expect(album.score("deluxe")).toBe(3);
    album.overrides.set("deluxe", 5);
    album.main = undefined;
    expect(album.vote(true)).toEqual([]);
    album.overrides.delete("deluxe");
    expect(album.score("deluxe")).toBeUndefined();
    expect(album.listens.size).toBe(0);
  });
  it("keeps one review and main rating when the final listen is removed", () => {
    const album = new PersonalAlbum();
    album.main = 4;
    album.write("First", "original", "review");
    album.review!.comments.push("comment");
    album.review!.likes++;
    expect(album.listens.size).toBe(0);
    const first = { id: "one", album: "album", edition: "original", date: "2026-01-01" };
    album.log(first);
    album.log(first);
    album.log({ ...first, id: "two", edition: "deluxe" });
    expect([...album.listens.values()].map((x) => [x.date, x.edition, x.snapshot])).toEqual([
      ["2026-01-01", "original", undefined],
      ["2026-01-01", "deluxe", undefined],
    ]);
    expect(album.review?.text).toBe("First");
    album.write("Edited", "deluxe", "review");
    expect(() => album.write("Duplicate", "original", "new")).toThrow("Review exists");
    album.listens.delete("one");
    album.listens.delete("two");
    album.log(first);
    expect(album.listens.size).toBe(0);
    expect(album.main).toBe(4);
    expect(album.review).toEqual({
      id: "review",
      edition: "deluxe",
      text: "Edited",
      edited: true,
      comments: ["comment"],
      likes: 1,
    });
  });
  it("keeps a backdated snapshot and makes combined retries harmless after an edit", () => {
    const album = new PersonalAlbum(),
      event = { id: "a", album: "album", date: "2026-01-01", snapshot: 4 };
    album.log(event, true);
    expect(album.main).toBe(4);
    album.log({ ...event, date: "2021-12-31", id: "b", snapshot: 2 });
    expect(album.main).toBe(4);
    album.main = 5;
    album.log(event, true);
    expect(album.main).toBe(5);
    expect(() => album.log(event, false)).toThrow("Conflicting retry");
    expect(album.listens.size).toBe(2);
    expect(() => album.log({ ...event, snapshot: 1 }, true)).toThrow("Conflicting retry");
  });
  it("resolves multiple queued editions explicitly and protects ordering and retries", () => {
    const q = new Queue();
    expect(q.add("a", "deluxe", 0)).toEqual(["original"]);
    q.add("b", "deluxe", 0, "cancel");
    expect(q.rows).toEqual(["other", "original", "tail"]);
    q.add("c", "deluxe", 0, "keep");
    q.add("d", "deluxe", 1, "keep");
    expect(q.add("e", "expanded", 1)).toEqual(["original", "deluxe"]);
    expect(() => q.add("wrong", "expanded", 1, { replace: "other" })).toThrow("Select");
    q.add("f", "expanded", 1, { replace: "original" });
    q.add("f", "expanded", 1, { replace: "original" });
    expect(q.rows).toEqual(["other", "expanded", "tail", "deluxe"]);
    expect(() => q.add("g", "original", 1, { replace: "expanded" })).toThrow("Refresh");
    q.add("undo", "original", 2, { replace: "expanded" });
    expect(q.rows).toEqual(["other", "original", "tail", "deluxe"]);
    expect(() => q.add("f", "expanded", 1, "keep")).toThrow("Conflicting");
  });
  it("reconciles independent votes and repeated listens twice without losing edition context", () => {
    const aliases = new Map([["old", "album"]]);
    const latest = { user: "a", album: "album", stars: 4, updated: 2 },
      older = { ...latest, album: "old", stars: 3, updated: 1 };
    const first = { id: "one", album: "old", edition: "original", date: "2025-01-01" };
    const logs = [
      first,
      { ...first, id: "two", edition: "deluxe" },
      { ...first, id: "three", edition: undefined },
      first,
    ];
    const result = reconcile(logs, [latest, older, { ...older, user: "b" }], aliases);
    expect(result.votes.map((v) => v.stars)).toEqual([4, 3]);
    expect(result.history.map((e) => [e.id, e.album, e.edition])).toEqual([
      ["one", "album", "original"],
      ["two", "album", "deluxe"],
      ["three", "album", undefined],
    ]);
    expect(reconcile(result.history, result.votes, aliases)).toEqual(result);
    expect(() => reconcile([], [latest, { ...older, updated: 2 }], aliases)).toThrow("Unresolved edit tie");
  });
});

type Edition = { id: string; official: boolean; date: string; tracks: number };
function defaultEdition(editions: Edition[]) {
  return [...editions].sort(
    (a, b) =>
      Number(b.official) - Number(a.official) ||
      (a.date.slice(0, 4) || "9999").localeCompare(b.date.slice(0, 4) || "9999") ||
      Number(b.date.length === 10) - Number(a.date.length === 10) ||
      a.date.localeCompare(b.date) ||
      b.tracks - a.tracks ||
      a.id.localeCompare(b.id),
  )[0]?.id;
}
it("selects a deterministic default despite partial dates, missing metadata or no official release", () => {
  const original = { id: "a", official: true, date: "2000-12-01", tracks: 10 };
  const deluxe = { ...original, id: "b", date: "2001-01-01", tracks: 18 };
  const early = { ...original, id: "c", official: false, date: "1999" };
  const partial = { ...original, id: "d", date: "2000" };
  const missing = { ...original, id: "e", date: "" };
  const editions = [missing, early, deluxe, partial, original];
  expect(defaultEdition(editions)).toBe("a");
  expect(defaultEdition(editions.reverse())).toBe("a");
  expect(defaultEdition([partial, deluxe])).toBe("d");
  expect(defaultEdition([early, { ...missing, official: false }])).toBe("c");
  expect(defaultEdition([{ ...original, id: "z" }, original])).toBe("a");
  expect(defaultEdition([{ ...original, id: "z", tracks: 11 }, original])).toBe("z");
  expect(defaultEdition([])).toBeUndefined();
});
it("keeps first and most recent local dates across retries and intentional repeats", () => {
  const album = new PersonalAlbum();
  for (const [id, date] of [
    ["one", "2026-01-01"],
    ["two", "2026-01-01"],
    ["one", "2026-01-01"],
    ["past", "2025-12-31"],
  ])
    album.log({ album: "album", id, date });
  expect([...album.listens.values()].map((x) => x.date).sort()).toEqual(["2025-12-31", "2026-01-01", "2026-01-01"]);
  expect(album.review).toBeUndefined();
  expect(album.main).toBeUndefined();
});

it("recomputes repeat markers after backdating, deletion and same-day ties", () => {
  const album = new PersonalAlbum();
  const first = { album: "album", date: "2026-01-02", created: 1, id: "a" };
  const second = { ...first, id: "b" };
  album.log(second);
  album.log(first);
  expect(album.chronology()).toEqual([
    ["a", false],
    ["b", true],
  ]);
  album.listens.set("b", { ...second, date: "2026-01-01" });
  expect(album.chronology()).toEqual([
    ["b", false],
    ["a", true],
  ]);
  album.listens.delete("b");
  expect(album.chronology()).toEqual([["a", false]]);
});
it("never promotes a plain star snapshot to the current rating", () => {
  const album = new PersonalAlbum();
  album.log({ album: "album", date: "2026-01-01", id: "plain", snapshot: 3 });
  expect(album.main).toBeUndefined();
  expect(album.listens.get("plain")?.snapshot).toBe(3);
});
