import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";

// D48 executable examples only. Times are elapsed days on a controlled clock.
type Review = { id: string; order: number; text: string; public: boolean; reactions: string[] };
function mergeReviews(rows: Review[], confirmed: boolean) {
  const sorted = [...rows].sort((a, b) => b.order - a.order);
  if (!confirmed || sorted.length < 2 || sorted[0].order === sorted[1].order) throw Error("resolve");
  return { primary: sorted[0], recovery: sorted.slice(1).map((r) => ({ ...r, public: false })) };
}
const reviewAliases = new Map<string, string>();
function resolveLink(id: string, rows: Review[], blocked: boolean, owner: boolean) {
  const target = reviewAliases.get(id) ?? id;
  return rows.find((r) => r.id === target && !blocked && (owner || r.public))?.text;
}
describe("confirmed identity", () => {
  const old = { id: "old", order: 2, text: "earlier", public: true, reactions: ["a"] };
  const recent = { id: "new", order: 3, text: "private", public: false, reactions: ["b"] };
  it("keeps links and interactions on their originals after listen deletion", () => {
    const listens = new Map([["legacy-entry", old.id]]);
    reviewAliases.set("legacy-entry", listens.get("legacy-entry")!);
    listens.delete("legacy-entry");
    const originals = [old, recent];
    const merged = mergeReviews(originals, true);
    expect(mergeReviews([...originals].reverse(), true)).toEqual(merged);
    const rows = [merged.primary, ...merged.recovery];
    expect(merged.primary).toEqual(recent);
    expect(merged.recovery[0].reactions).toEqual(["a"]);
    expect(resolveLink("legacy-entry", rows, false, true)).toBe("earlier");
    expect(resolveLink("legacy-entry", rows, false, false)).toBeUndefined();
    expect(resolveLink("new", rows, false, false)).toBeUndefined();
    expect(resolveLink("old", rows, true, true)).toBeUndefined();
    expect(resolveLink("legacy-entry", [recent], false, true)).toBeUndefined();
    expect(mergeReviews(rows, true)).toEqual(merged);
    expect(resolveLink("legacy-entry", originals, false, false)).toBe("earlier");
  });
  it("holds disputed mappings and ties for resolution", () => {
    expect(() => mergeReviews([old, recent], false)).toThrow("resolve");
    expect(() => mergeReviews([old, { ...recent, order: 2 }], true)).toThrow("resolve");
  });
  it("deduplicates exact editions while retaining conflicting choices", () => {
    const groups = new Map<string, Set<number>>();
    for (const [edition, slot] of [
      ["original", 1],
      ["deluxe", 3],
      ["legacy", 5],
    ] as const) {
      const key = edition === "legacy" ? "original" : edition;
      groups.set(key, (groups.get(key) ?? new Set<number>()).add(slot));
    }
    function choose(key: string, position?: number) {
      const options = groups.get(key)!;
      if (options.size === 1) return [...options][0];
      if (position === undefined || !options.has(position)) throw Error("resolve position");
      return position;
    }
    expect(() => choose("original")).toThrow("resolve position");
    expect(() => choose("original", 3)).toThrow("resolve position");
    expect(choose("original", 5)).toBe(5);
    expect(choose("deluxe")).toBe(3);
    expect([...groups]).toEqual([
      ["original", new Set([1, 5])],
      ["deluxe", new Set([3])],
    ]);
  });
});

type Intent = { owner: string; op: string; row: string; version: number; text: string; created: number };
// One account and one draft. The outbox controls eligibility, not server authorization.
class DraftModel {
  lastOperation?: string;
  rows = new Map<string, string>();
  receipts = new Map<string, { committed: number; digest: string }>();
  version = 0;
  sync(actor: string, i: Intent, day: number) {
    if (actor !== i.owner) return "locked";
    for (const [key, r] of this.receipts) if (day - r.committed >= 30) this.receipts.delete(key);
    const key = JSON.stringify([actor, i.op]);
    // Keep input text out of receipts.
    const digest = createHmac("sha256", "synthetic-key")
      .update(JSON.stringify([i.row, i.text, i.version]))
      .digest("hex");
    const receipt = this.receipts.get(key);

    if (receipt) return receipt.digest === digest ? "ack" : "reject";
    if (!Number.isFinite(i.created) || day < i.created || day - i.created >= 7)
      return this.lastOperation === key && this.rows.get(i.row) === i.text ? "confirmed from row" : "needs resolution";
    if (i.version !== this.version) return [this.rows.get(i.row), i.text];
    this.lastOperation = key;
    this.rows.set(i.row, i.text);
    this.version++;
    this.receipts.set(key, { committed: day, digest });
    return "saved privately";
  }
}
describe("milestone 2 private draft sync", () => {
  const intent = { owner: "a", op: "first", row: "review", version: 0, text: "mine", created: 0 };
  it("recovers a lost response without overwriting a later edit", () => {
    const model = new DraftModel();
    model.sync("a", intent, 1);
    expect(model.sync("a", { ...intent, version: 1, op: "second", text: "other" }, 2)).toBe("saved privately");
    expect(model.sync("a", intent, 6.99)).toBe("ack");
    expect(model.sync("a", { ...intent, text: "changed" }, 6.99)).toBe("reject");
    expect(model.sync("a", { ...intent, op: "third" }, 6.99)).toEqual(["other", "mine"]);
    expect(model.version).toBe(2);
    expect(model.rows.get("review")).toBe("other");
  });
  it("stops automatic replay at seven days even before receipt purge", () => {
    const model = new DraftModel();
    model.sync("a", intent, 1);
    expect(model.sync("a", intent, 7)).toBe("ack");
    expect(model.sync("a", intent, 30.99)).toBe("ack");
    expect(model.receipts.size).toBe(1);
    expect(JSON.stringify([...model.receipts])).not.toContain(intent.text);
    expect(model.sync("a", intent, 31)).toBe("confirmed from row");
    expect(model.receipts.size).toBe(0);
    expect(model.version).toBe(1);
    const empty = new DraftModel();
    expect(empty.sync("a", intent, 7)).toBe("needs resolution");
    expect(empty.sync("a", { ...intent, created: NaN }, 1)).toBe("needs resolution");
    expect(empty.version).toBe(0);
    expect(model.sync("a", { ...intent, op: "another" }, 31)).toBe("needs resolution");
  });
  it("locks pending work across expiry and account changes", () => {
    const model = new DraftModel();
    for (const actor of ["", "b"]) expect(model.sync(actor, intent, 1)).toBe("locked");
    expect(model.rows.size).toBe(0);
    expect(model.sync("a", intent, 2)).toBe("saved privately");
  });
  it("requires verified sync or explicit discard before clearing on sign-out", () => {
    const local = new Map([["a", intent]]);
    const model = new DraftModel();
    function signOut(actor: string, choice: "save" | "discard" | "cancel") {
      const work = local.get(actor);
      if (!work || choice === "cancel") return;
      if (
        choice === "save" &&
        (model.lastOperation !== JSON.stringify([actor, work.op]) || model.rows.get(work.row) !== work.text)
      )
        return;
      local.delete(actor);
    }
    signOut("a", "save");
    signOut("b", "discard");
    signOut("", "discard");
    expect(local.get("a")).toEqual(intent);
    model.sync("a", intent, 1);
    signOut("a", "cancel");
    expect(local.size).toBe(1);
    signOut("a", "save");
    expect(local.size).toBe(0);
    local.set("a", { ...intent, text: "unsaved", op: "later" });
    signOut("a", "save");
    expect(local.size).toBe(1);
    signOut("a", "discard");
    expect(local.size).toBe(0);
    expect(model.rows.get(intent.row)).toBe(intent.text);
  });
});

type Kind = "release-group" | "release" | "recording";
type Entity = { kind: Kind; mbid: string; validated: boolean };
type Redirect = { from: Entity; to: Entity; verifiedOfficial: boolean };
function sameIdentity(expected: Kind, a: Entity, b: Entity, redirect?: Redirect) {
  const valid = (item: Entity) => item.validated && item.kind === expected && item.mbid.length > 0;
  if (!valid(a) || !valid(b)) return false;
  if (a.mbid === b.mbid) return true;
  return (
    !!redirect?.verifiedOfficial &&
    valid(redirect.from) &&
    valid(redirect.to) &&
    redirect.from.mbid === a.mbid &&
    redirect.to.mbid === b.mbid
  );
}
describe("MusicBrainz reconciliation evidence", () => {
  const a: Entity = { kind: "release-group", mbid: "old-group", validated: true };
  const b: Entity = { ...a, mbid: "canonical-group" };
  const redirect = { from: a, to: b, verifiedOfficial: true };
  it("accepts only validated exact identities or verified redirects between the right entities", () => {
    expect(sameIdentity("release-group", a, { ...a })).toBe(true);
    expect(sameIdentity("release-group", a, b, redirect)).toBe(true);
    expect(sameIdentity("release-group", a, b, { ...redirect, verifiedOfficial: false })).toBe(false);
    expect(sameIdentity("release-group", b, a, redirect)).toBe(false);
    expect(sameIdentity("release-group", a, { ...a, validated: false })).toBe(false);
    expect(sameIdentity("recording", a, b, redirect)).toBe(false);
    expect(sameIdentity("release-group", a, b, { ...redirect, to: { ...b, kind: "release" } })).toBe(false);
  });
  it("rejects lookalikes and provider hints even when all supplementary metadata agrees", () => {
    const song = {
      ...a,
      kind: "recording" as const,
      title: "Song",
      artist: "Artist",
      seconds: 150,
      provider: "same",
      mbid: "studio",
    };
    expect(sameIdentity("recording", song, { ...song, mbid: "live" })).toBe(false);
    expect(sameIdentity("recording", song, { ...song, mbid: "" })).toBe(false);
  });
});
describe("1A local-only draft boundary", () => {
  class LocalDrafts {
    private items = new Map<string, string>();
    constructor(private actor?: string) {}
    authenticate(actor?: string) {
      this.actor = actor;
    }
    edit(text: string) {
      if (!this.actor) throw Error("locked");
      this.items.set(this.actor, text);
    }
    read() {
      return this.actor ? this.items.get(this.actor) : undefined;
    }
    signOut(choice?: "cancel" | "discard") {
      if (!this.actor) return "locked";
      if (this.items.has(this.actor)) {
        if (!choice) return "warn: 1 local review draft";
        if (choice === "cancel") return "retained";
        this.items.delete(this.actor);
      }
      this.actor = undefined;
      return "signed out";
    }
  }
  it("warns even online, cancels without losing text and discards only by explicit choice", () => {
    const local = new LocalDrafts("a");
    local.edit("unfinished");
    expect(local.signOut()).toBe("warn: 1 local review draft");
    expect(local.signOut("cancel")).toBe("retained");
    expect(local.read()).toBe("unfinished");
    expect(local.signOut("discard")).toBe("signed out");
    local.authenticate("a");
    expect(local.read()).toBeUndefined();
  });
  it("locks drafts across expiry and isolates sign-out by account", () => {
    const local = new LocalDrafts("a");
    local.edit("private");
    local.authenticate();
    expect(local.read()).toBeUndefined();
    expect(local.signOut("discard")).toBe("locked");
    local.authenticate("b");
    expect(local.read()).toBeUndefined();
    local.edit("other");
    local.signOut("discard");
    local.authenticate("a");
    expect(local.read()).toBe("private");
  });
});
