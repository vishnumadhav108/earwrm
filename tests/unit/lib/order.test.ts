import { describe, expect, it } from "vitest";
import { withOrder } from "@/lib/order";

describe("withOrder", () => {
  it("applies the order when nothing else changed", () => {
    expect(withOrder(["a", "b", "c"], ["c", "a", "b"])).toEqual(["c", "a", "b"]);
  });

  it("doesn't bring back an item that was removed meanwhile", () => {
    expect(withOrder(["a", "c"], ["c", "b", "a"])).toEqual(["c", "a"]);
  });

  it("keeps an item that was added meanwhile, where it was added", () => {
    expect(withOrder(["new", "a", "b"], ["b", "a"])).toEqual(["new", "b", "a"]);
    expect(withOrder(["a", "b", "new"], ["b", "a"])).toEqual(["b", "a", "new"]);
  });

  it("handles empty lists and leaves its input alone", () => {
    const items = ["a", "b"];
    expect(withOrder([], ["a"])).toEqual([]);
    expect(withOrder(items, [])).toEqual(["a", "b"]);
    withOrder(items, ["b", "a"]);
    expect(items).toEqual(["a", "b"]);
  });
});
