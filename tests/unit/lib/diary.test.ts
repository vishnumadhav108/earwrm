import { describe, expect, it } from "vitest";
import { withEntry, withQueued } from "@/lib/diary";
import type { Entry } from "@/lib/types";

const entry = (releaseId: string, date: string, rating = 0): Entry => ({ releaseId, date, rating, review: "" });

describe("withEntry", () => {
  const diary = [entry("a", "2026-12-20"), entry("b", "2026-12-10")];

  it("replaces an entry without duplicating it, and keeps date order", () => {
    expect(withEntry(diary, "b", entry("b", "2026-12-10", 4))).toEqual([diary[0], entry("b", "2026-12-10", 4)]);
  });

  it("adds a new entry ahead of others from the same day", () => {
    expect(withEntry(diary, "c", entry("c", "2026-12-20")).map((e) => e.releaseId)).toEqual(["c", "a", "b"]);
  });

  it("removes only the named entry when there is nothing to restore", () => {
    expect(withEntry(diary, "a", undefined)).toEqual([diary[1]]);
  });
});

describe("withQueued", () => {
  it("puts an item back in its place", () => {
    expect(withQueued(["a", "c"], "b", 1)).toEqual(["a", "b", "c"]);
  });

  it("keeps changes made since, and never duplicates", () => {
    expect(withQueued(["new"], "b", 5)).toEqual(["new", "b"]);
    expect(withQueued(["b", "a"], "b", 1)).toEqual(["b", "a"]);
  });
});
