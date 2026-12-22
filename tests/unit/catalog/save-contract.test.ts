import { describe, expect, it } from "vitest";

// D49 executable examples for 1A: no receipts, no automatic retry. A model of the rules in
// CLIENT-CONTRACT and IDENTITIES, not of a running API. 05a-1 repeats them on real SQL.

type Listen = { album?: string; version: number; deleted: boolean };
type Rating = { value?: number; version: number };
type Review = { id: string; text?: string; version: number };
type Undo = { listen: string; ratingVersion?: number; previous?: number; queueAt: number };

class Diary {
  listens = new Map<string, Listen>();
  ratings = new Map<string, Rating>();
  reviews: Review[] = []; // one album
  queue: string[] = [];
  queueVersion = 0;
  /** Kept by the database for the latest log. The client never sends it. */
  private undoState?: Undo;
  constructor(readonly account: string) {}
  version(album: string) {
    return this.ratings.get(album)?.version ?? 0;
  }
  rate(album: string, value: number | undefined, expected: number) {
    if (this.version(album) !== expected) return "stale";
    this.ratings.set(album, { value, version: expected + 1 });
    return "saved";
  }
  log(as: string, id: string | undefined, album: string, stars?: { value: number; expected: number }) {
    if (as !== this.account) return "wrong_account";
    if (!id) return "invalid";
    const known = this.listens.get(id);
    if (known) return known.deleted ? "deleted" : "already_saved";
    const previous = this.ratings.get(album)?.value;
    if (stars && this.rate(album, stars.value, stars.expected) === "stale") return "stale";
    this.listens.set(id, { album, version: 1, deleted: false });
    const queueAt = this.queue.indexOf(album);
    if (queueAt >= 0) this.setQueue(this.queue.filter((a) => a !== album));
    this.undoState = { listen: id, ratingVersion: stars && this.version(album), previous, queueAt };
    return "saved";
  }
  edit(id: string, expected: number, also?: { value: number; expected: number }) {
    const row = this.listens.get(id)!;
    if (row.version !== expected) return "stale";
    if (also && this.rate(row.album!, also.value, also.expected) === "stale") return "stale";
    row.version++;
    if (this.undoState?.listen === id) this.undoState = undefined;
    return "saved";
  }
  delete(id: string, expected: number) {
    const row = this.listens.get(id);
    if (!row) return "invalid";
    if (row.deleted) return "deleted";
    if (row.version !== expected) return "stale";
    this.erase(id, row);
    return "deleted";
  }
  discard(id: string) {
    const row = this.listens.get(id);
    if (row && !row.deleted) return "already_saved";
    if (!row) this.listens.set(id, { version: 1, deleted: true });
    return "discarded";
  }
  undo(id: string) {
    const row = this.listens.get(id);
    if (!row) return "invalid";
    if (row.deleted) return "deleted";
    const u = this.undoState;
    if (u?.listen !== id) return "too_late";
    const album = row.album!;
    if (u.ratingVersion !== undefined && u.ratingVersion === this.version(album))
      this.rate(album, u.previous, u.ratingVersion);
    if (u.queueAt >= 0) this.setQueue(this.queue.toSpliced(u.queueAt, 0, album));
    this.erase(id, row);
    return "deleted";
  }
  queueItem(album: string, add: boolean) {
    if (this.queue.includes(album) === add) return "already_saved";
    this.setQueue(add ? [album, ...this.queue] : this.queue.filter((a) => a !== album));
    const u = this.undoState;
    if (u && this.listens.get(u.listen)?.album === album) u.queueAt = -1;
    return "saved";
  }
  reorder(albums: string[], expected: number) {
    if (this.queueVersion !== expected) return "stale";
    if ([...albums].sort().join() !== [...this.queue].sort().join()) return "invalid";
    this.setQueue(albums);
    return "saved";
  }
  review(id: string, text: string | undefined, expected: number) {
    const row = this.reviews.find((r) => r.id === id);
    if (row && row.text === undefined) return "deleted";
    const current = Math.max(0, ...this.reviews.map((r) => r.version));
    if (current !== expected || (!row && this.reviews.some((r) => r.text !== undefined))) return "stale";
    if (row) Object.assign(row, { text, version: current + 1 });
    else this.reviews.push({ id, text, version: current + 1 });
    return "saved";
  }
  private setQueue(albums: string[]) {
    this.queue = albums;
    this.queueVersion++;
  }
  private erase(id: string, row: Listen) {
    this.listens.set(id, { version: row.version + 1, deleted: true });
    if (this.undoState?.listen === id) this.undoState = undefined;
  }
}

describe("1A saves without receipts", () => {
  const start = () => {
    const d = new Diary("alice");
    d.rate("album", 3, 0);
    d.queue = ["x", "album", "y"];
    return d;
  };
  const logAndRate = (d: Diary) => d.log("alice", "one", "album", { value: 5, expected: 1 });

  it("applies the rating and the queue once, however often a log is repeated", () => {
    const d = start();
    expect(logAndRate(d)).toBe("saved");
    expect(d.queue).toEqual(["x", "y"]);
    d.rate("album", 2, 2);
    d.queueItem("album", true);
    expect(logAndRate(d)).toBe("already_saved");
    expect(d.ratings.get("album")).toEqual({ value: 2, version: 3 });
    expect(d.queue).toEqual(["album", "x", "y"]);
    expect(d.listens.size).toBe(1);
  });
  it("never restores a deleted listen or its rating, and keeps no content in the marker", () => {
    const d = start();
    logAndRate(d);
    d.delete("one", 1);
    d.rate("album", undefined, 2);
    expect(logAndRate(d)).toBe("deleted");
    expect(d.ratings.get("album")).toEqual({ value: undefined, version: 3 });
    expect(d.listens.get("one")).toEqual({ version: 2, deleted: true });
  });
  it("saves nothing when either version is out of date, for a log and for an edit", () => {
    const d = start();
    d.rate("album", undefined, 1);
    expect(logAndRate(d)).toBe("stale");
    expect(d.log("alice", "one", "album", { value: 5, expected: 0 })).toBe("stale");
    expect(d.listens.size).toBe(0);
    expect(d.queue).toContain("album");
    d.log("alice", "one", "album");
    expect(d.edit("one", 1, { value: 1, expected: 1 })).toBe("stale");
    expect(d.edit("one", 0, { value: 1, expected: 2 })).toBe("stale");
    expect(d.ratings.get("album")).toEqual({ value: undefined, version: 2 });
    expect(d.edit("one", 1, { value: 1, expected: 2 })).toBe("saved");
  });
  it("refuses a log without an id or from a tab of another account", () => {
    expect(start().log("alice", undefined, "album")).toBe("invalid");
    expect(start().log("bob", "one", "album")).toBe("wrong_account");
  });
  it("discards an unsaved draft for good, but never deletes a saved listen", () => {
    const d = start();
    expect(d.discard("one")).toBe("discarded");
    expect(logAndRate(d)).toBe("deleted");
    expect(d.ratings.get("album")?.value).toBe(3);
    d.log("alice", "two", "album");
    d.edit("two", 1);
    expect(d.discard("two")).toBe("already_saved");
    expect(d.listens.get("two")).toEqual({ album: "album", version: 2, deleted: false });
  });
  it("undoes a log once, putting back the rating and the queue place", () => {
    const d = start();
    logAndRate(d);
    expect(d.undo("one")).toBe("deleted");
    expect(d.ratings.get("album")).toEqual({ value: 3, version: 3 });
    expect(d.queue).toEqual(["x", "album", "y"]);
    d.rate("album", 1, 3);
    d.queueItem("album", false);
    expect(d.undo("one")).toBe("deleted");
    expect(d.ratings.get("album")?.value).toBe(1);
    expect(d.queue).toEqual(["x", "y"]);
  });
  it("keeps a rating and queue changed after the log when it is undone", () => {
    const d = start();
    logAndRate(d);
    d.rate("album", 4, 2);
    d.queueItem("album", true);
    d.queueItem("album", false);
    expect(d.undo("one")).toBe("deleted");
    expect(d.ratings.get("album")?.value).toBe(4);
    expect(d.queue).toEqual(["x", "y"]);
  });
  it("can't undo after an edit or another log", () => {
    const d = start();
    logAndRate(d);
    d.edit("one", 1);
    expect(d.undo("one")).toBe("too_late");
    d.log("alice", "two", "album");
    d.log("alice", "three", "album");
    expect(d.undo("two")).toBe("too_late");
    expect(d.ratings.get("album")?.value).toBe(5);
  });
  it("keeps a logged album out of the queue when an old tab reorders", () => {
    const d = start();
    const seen = d.queueVersion;
    logAndRate(d);
    expect(d.reorder(["album", "x", "y"], seen)).toBe("stale");
    expect(d.reorder(["album", "x", "y"], d.queueVersion)).toBe("invalid");
    expect(d.queueItem("z", true)).toBe("saved");
    expect(d.queue).toEqual(["z", "x", "y"]);
  });
  it("keeps a second review safe from late writes meant for the first", () => {
    const d = start();
    d.review("a", "first", 0);
    d.review("a", undefined, 1);
    expect(d.review("b", "second", 0)).toBe("stale");
    expect(d.review("b", "second", 2)).toBe("saved");
    expect(d.review("a", "first, edited", 1)).toBe("deleted");
    expect(d.review("a", undefined, 3)).toBe("deleted");
    expect(d.reviews.find((r) => r.text !== undefined)).toEqual({ id: "b", text: "second", version: 3 });
  });
});

describe("undoing a catalog merge", () => {
  type Row = { id: string; album: string; edited: number; text: string; deleted?: boolean };
  // Rows keep the album they were saved under. A merge only adds an alias.
  class Catalog {
    alias = new Map<string, string>();
    rows: Row[] = [];
    shown = (album: string) => {
      const seen = new Set<string>();
      while (this.alias.has(album) && !seen.has(album)) {
        seen.add(album);
        album = this.alias.get(album)!;
      }
      return album;
    };
    on = (album: string) => this.rows.filter((r) => !r.deleted && this.shown(r.album) === album);
    /** The newest row decides, even when it is deleted: an older one never takes its place. */
    current = (album: string) => {
      const newest = this.rows.filter((r) => this.shown(r.album) === album).sort((a, b) => b.edited - a.edited)[0] as
        Row | undefined;
      return newest?.deleted ? undefined : newest?.text;
    };
  }
  const make = () => {
    const c = new Catalog();
    c.rows = [
      { id: "old", album: "old-id", edited: 2, text: "newer" },
      { id: "kept", album: "kept-id", edited: 1, text: "older" },
    ];
    c.alias.set("old-id", "kept-id");
    return c;
  };
  it("shows the newest during the merge and both again afterwards", () => {
    const c = make();
    expect(c.current("kept-id")).toBe("newer");
    c.alias.delete("old-id");
    expect([c.current("old-id"), c.current("kept-id")]).toEqual(["newer", "older"]);
  });
  it("keeps edits and deletions made during the merge, and leaves new rows where they were made", () => {
    const c = make();
    Object.assign(c.rows[0], { text: "edited while merged", edited: 3 });
    c.rows[1].deleted = true;
    c.rows.push({ id: "new", album: "kept-id", edited: 4, text: "written while merged" });
    c.alias.delete("old-id");
    expect(c.on("old-id").map((r) => r.text)).toEqual(["edited while merged"]);
    expect(c.on("kept-id").map((r) => r.id)).toEqual(["new"]);
    c.alias.set("old-id", "kept-id");
    expect(c.current("kept-id")).toBe("written while merged");
  });
  it("shows no older review when the current one is deleted, until the merge is undone", () => {
    const c = make();
    Object.assign(c.rows[0], { deleted: true, edited: 3 });
    expect(c.current("kept-id")).toBeUndefined();
    c.alias.delete("old-id");
    expect([c.current("old-id"), c.current("kept-id")]).toEqual([undefined, "older"]);
  });
  it("undoes two merges into one album in either order", () => {
    for (const order of [
      ["a", "b"],
      ["b", "a"],
    ]) {
      const c = make();
      c.alias = new Map([
        ["a", "kept-id"],
        ["b", "kept-id"],
      ]);
      c.rows = ["a", "b"].map((album, i) => ({ id: album, album, edited: i, text: album }));
      for (const album of order) c.alias.delete(album);
      expect([c.current("a"), c.current("b"), c.current("kept-id")]).toEqual(["a", "b", undefined]);
    }
  });
});

describe("drafts and late responses", () => {
  // One browser. Its tabs share the storage and the sign-in, and may miss a message about either.
  type Draft = { text: string; claim: number };
  const browser = () => ({ storage: new Map<string, Draft>(), session: { account: "alice", id: 1 } });
  type Browser = ReturnType<typeof browser>;
  class Tab {
    shown?: string;
    claims = new Map<string, number>();
    seen: Browser["session"];
    constructor(readonly at: Browser) {
      this.seen = at.session;
    }
    /** Compares with the stored session, not with what this tab remembers. */
    private live = (session: Browser["session"]) => this.at.session.id === session.id;
    private place = (draft: string) => `${this.seen.account}/${draft}`;
    /** One storage transaction. */
    claim(draft: string, seenClaim: number) {
      const held = this.at.storage.get(this.place(draft)) ?? { text: "", claim: 0 };
      if (!this.live(this.seen) || held.claim !== seenClaim) return false;
      this.at.storage.set(this.place(draft), { ...held, claim: held.claim + 1 });
      this.claims.set(draft, held.claim + 1);
      return true;
    }
    save(draft: string, text: string) {
      const held = this.at.storage.get(this.place(draft));
      if (!this.live(this.seen) || !held || held.claim !== this.claims.get(draft)) return false;
      this.at.storage.set(this.place(draft), { ...held, text });
      return true;
    }
    request() {
      const session = this.seen;
      return (reply: { account: string; body: string }) => {
        if (this.live(session) && reply.account === session.account) this.shown = reply.body;
      };
    }
  }
  it("drops a late reply even in a tab that missed the sign-out", () => {
    const at = browser();
    const tab = new Tab(at);
    const late = tab.request();
    at.session = { account: "bob", id: 2 };
    late({ account: "alice", body: "private" });
    expect(tab.shown).toBeUndefined();
    at.session = { account: "alice", id: 3 };
    late({ account: "alice", body: "from an ended session" });
    expect(tab.shown).toBeUndefined();
    const current = new Tab(at);
    current.request()({ account: "bob", body: "wrong cookie" });
    expect(current.shown).toBeUndefined();
    current.request()({ account: "alice", body: "mine" });
    expect(current.shown).toBe("mine");
  });
  it("lets one of two tabs claim a draft, and stops the one that lost it", () => {
    const at = browser();
    const [one, two] = [new Tab(at), new Tab(at)];
    // Both saw it unclaimed.
    expect([one.claim("d", 0), two.claim("d", 0)]).toEqual([true, false]);
    expect([one.save("d", "first"), two.save("d", "second")]).toEqual([true, false]);
    expect(two.claim("d", 1)).toBe(true);
    expect([one.save("d", "late keystroke"), two.save("d", "second")]).toEqual([false, true]);
  });
  it("keeps drafts apart by account", () => {
    const at = browser();
    const alice = new Tab(at);
    alice.claim("d", 0);
    alice.save("d", "hers");
    at.session = { account: "bob", id: 2 };
    expect(alice.save("d", "after the switch")).toBe(false);
    const bob = new Tab(at);
    expect(bob.claim("d", 0)).toBe(true);
    expect(at.storage.get("alice/d")?.text).toBe("hers");
  });
});
