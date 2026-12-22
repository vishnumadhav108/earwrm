import { describe, expect, it } from "vitest";

// D49 executable examples for 1A: no receipts, no automatic retry. A model of the rules in
// CLIENT-CONTRACT and IDENTITIES, not of a running API. 05a-1 repeats them on real SQL.

type Listen = { album?: string; date?: string; version: number; deleted: boolean };
type Rating = { value?: number; version: number };
type Saved = { rating?: number; ratingVersion?: number; previous?: number; queueAt: number };

class Diary {
  listens = new Map<string, Listen>();
  ratings = new Map<string, Rating>();
  queue: string[] = [];
  undoInfo?: Saved;
  constructor(readonly account: string) {}
  version(album: string) {
    return this.ratings.get(album)?.version ?? 0;
  }
  rate(album: string, value: number | undefined, expected: number) {
    if (this.version(album) !== expected) return "stale";
    this.ratings.set(album, { value, version: expected + 1 });
    return "saved";
  }
  log(as: string, id: string, album: string, stars?: { value: number; expected: number }) {
    if (as !== this.account) return "wrong_account";
    const known = this.listens.get(id);
    if (known) return known.deleted ? "deleted" : "already_saved";
    const previous = this.ratings.get(album)?.value;
    if (stars && this.rate(album, stars.value, stars.expected) === "stale") return "stale";
    this.listens.set(id, { album, date: "2026-12-22", version: 1, deleted: false });
    const queueAt = this.queue.indexOf(album);
    this.queue = this.queue.filter((a) => a !== album);
    this.undoInfo = { rating: stars?.value, ratingVersion: stars && this.version(album), previous, queueAt };
    return "saved";
  }
  delete(id: string, expected: number) {
    const row = this.listens.get(id);
    if (row?.deleted) return "deleted";
    if (row && row.version !== expected) return "stale";
    this.listens.set(id, { version: (row?.version ?? 0) + 1, deleted: true });
    return "deleted";
  }
  undo(id: string, expected: number, saved: Saved) {
    const row = this.listens.get(id);
    if (!row || row.deleted) return "deleted";
    const album = row.album!;
    if (this.delete(id, expected) === "stale") return "stale";
    if (saved.ratingVersion !== undefined && saved.ratingVersion === this.version(album))
      this.rate(album, saved.previous, saved.ratingVersion);
    if (saved.queueAt >= 0 && !this.queue.includes(album)) this.queue.splice(saved.queueAt, 0, album);
    return "deleted";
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
    d.queue.push("album");
    expect(logAndRate(d)).toBe("already_saved");
    expect(d.ratings.get("album")).toEqual({ value: 2, version: 3 });
    expect(d.queue).toEqual(["x", "y", "album"]);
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
  it("saves nothing when the rating is out of date, including a cleared one", () => {
    const d = start();
    d.rate("album", undefined, 1);
    expect(logAndRate(d)).toBe("stale");
    expect(d.log("alice", "one", "album", { value: 5, expected: 0 })).toBe("stale");
    expect(d.listens.size).toBe(0);
    expect(d.queue).toContain("album");
  });
  it("refuses a save that arrives after its draft was discarded", () => {
    const d = start();
    d.delete("one", 0);
    expect(logAndRate(d)).toBe("deleted");
    expect(d.ratings.get("album")?.value).toBe(3);
  });
  it("refuses a tab that still belongs to another account", () => {
    expect(start().log("bob", "one", "album")).toBe("wrong_account");
  });
  it("undoes a log once, putting back the rating and the queue place", () => {
    const d = start();
    logAndRate(d);
    const saved = d.undoInfo!;
    expect(d.undo("one", 1, saved)).toBe("deleted");
    expect(d.ratings.get("album")).toEqual({ value: 3, version: 3 });
    expect(d.queue).toEqual(["x", "album", "y"]);
    d.rate("album", 1, 3);
    d.queue = [];
    expect(d.undo("one", 1, saved)).toBe("deleted");
    expect(d.ratings.get("album")?.value).toBe(1);
    expect(d.queue).toEqual([]);
  });
  it("keeps a rating changed after the log, and refuses to undo an edited listen", () => {
    const d = start();
    logAndRate(d);
    const saved = d.undoInfo!;
    d.rate("album", 4, 2);
    d.listens.get("one")!.version = 2;
    expect(d.undo("one", 1, saved)).toBe("stale");
    expect(d.undo("one", 2, saved)).toBe("deleted");
    expect(d.ratings.get("album")?.value).toBe(4);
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
    current = (album: string) => this.on(album).sort((a, b) => b.edited - a.edited)[0]?.text;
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
  // One browser: storage is shared by its tabs, and so is the sign-in.
  const storage = new Map<string, { text: string; tab: string }>();
  class Tab {
    session = 0;
    shown?: string;
    constructor(
      readonly name: string,
      public account?: string,
    ) {}
    save(draft: string, text: string, takeOver = false) {
      if (!this.account) return "locked";
      const place = `${this.account}/${draft}`;
      const held = storage.get(place);
      if (held && held.tab !== this.name && !takeOver) return "open in another tab";
      storage.set(place, { text, tab: this.name });
      return "kept";
    }
    read = (draft: string) => (this.account ? storage.get(`${this.account}/${draft}`)?.text : undefined);
    signIn(account?: string) {
      this.account = account;
      this.session++;
      this.shown = undefined;
    }
    request() {
      const [account, session] = [this.account, this.session];
      return (reply: { account: string; body: string }) => {
        if (this.account === account && this.session === session && reply.account === account) this.shown = reply.body;
      };
    }
  }
  it("drops a reply that belongs to an earlier account or session", () => {
    const tab = new Tab("1", "alice");
    const late = tab.request();
    tab.signIn("bob");
    late({ account: "alice", body: "private" });
    expect(tab.shown).toBeUndefined();
    const before = tab.request();
    tab.signIn("alice");
    tab.signIn("bob");
    before({ account: "bob", body: "from an old session" });
    expect(tab.shown).toBeUndefined();
    tab.request()({ account: "alice", body: "wrong cookie" });
    expect(tab.shown).toBeUndefined();
    tab.request()({ account: "bob", body: "mine" });
    expect(tab.shown).toBe("mine");
  });
  it("keeps drafts apart by account and stops two tabs overwriting one", () => {
    const [one, two] = [new Tab("1", "alice"), new Tab("2", "alice")];
    one.save("d", "first");
    expect(two.save("d", "second")).toBe("open in another tab");
    expect(two.read("d")).toBe("first");
    expect(two.save("d", "second", true)).toBe("kept");
    expect(one.save("d", "late keystroke")).toBe("open in another tab");
    one.signIn("bob");
    expect(one.read("d")).toBeUndefined();
    one.signIn();
    expect(one.save("d", "x")).toBe("locked");
    one.signIn("alice");
    expect(one.read("d")).toBe("second");
  });
});
