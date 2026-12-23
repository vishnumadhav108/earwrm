import { describe, expect, it } from "vitest";
import { itemWrites } from "@/lib/itemWrites";
import { withOrder } from "@/lib/order";

/** A writer whose saves wait to be settled by hand, and a server that applies the ones that succeed. */
function setup(items: string[]) {
  let shown = items;
  const waiting: { items: string[]; settle: (ok: boolean) => void }[] = [];
  const writer = itemWrites(items, (next) => (shown = next));
  const write = (next: string[]) => new Promise<boolean>((resolve) => waiting.push({ items: next, settle: resolve }));
  const flush = () => new Promise((resolve) => setTimeout(resolve));
  return {
    writer,
    shown: () => shown.join(""),
    sent: () => waiting.map((w) => w.items.join("")),
    order: (ids: string) => void writer.change((i) => withOrder(i, [...ids]), write),
    remove: (id: string) => void writer.change((i) => i.filter((x) => x !== id), write),
    add: (id: string) => void writer.change((i) => (i.includes(id) ? i : [id, ...i]), write),
    settle: async (nth: number, ok: boolean) => {
      await flush();
      waiting[nth].settle(ok);
      await flush();
    },
    flush,
  };
}

describe("itemWrites", () => {
  it("sends one save at a time, in order", async () => {
    const s = setup(["a", "b", "c"]);
    s.order("bac");
    s.order("bca");
    await s.flush();
    expect(s.shown()).toBe("bca");
    expect(s.sent()).toEqual(["bac"]);
    await s.settle(0, true);
    expect(s.sent()).toEqual(["bac", "bca"]);
    await s.settle(1, true);
    expect(s.shown()).toBe("bca");
  });

  it("goes back to the last confirmed order, whichever saves fail", async () => {
    for (const [first, second, end] of [
      [true, false, "bac"],
      [false, false, "abc"],
      [false, true, "bca"],
    ] as const) {
      const s = setup(["a", "b", "c"]);
      s.order("bac");
      s.order("bca");
      await s.settle(0, first);
      expect(s.shown()).toBe("bca");
      await s.settle(1, second);
      expect(s.shown()).toBe(end);
    }
  });

  it("doesn't save a removed item again, or show it again when a reorder fails", async () => {
    for (const ok of [true, false]) {
      const s = setup(["a", "b", "c"]);
      s.order("cba");
      s.remove("a");
      expect(s.shown()).toBe("cb");
      await s.settle(0, ok);
      await s.settle(1, true);
      s.order("bc");
      if (ok) await s.settle(2, true);
      expect(s.shown()).toBe("bc");
      expect(s.sent().slice(1).join()).not.toContain("a");
    }
  });

  it("keeps a successful reorder when an earlier removal fails", async () => {
    const s = setup(["a", "b", "c"]);
    s.remove("a");
    s.order("cb");
    await s.settle(0, false);
    await s.settle(1, true);
    expect([...s.shown()].filter((x) => x !== "a").join("")).toBe("cb");
    expect(s.shown()).toContain("a");
    expect(s.sent()[1]).toHaveLength(3);
  });

  it("applies an order that still mentions an item removed since, and keeps one added since", async () => {
    const s = setup(["a", "b", "c"]);
    s.remove("b");
    s.add("n");
    s.order("cba");
    expect(s.shown()).toBe("nca");
    await s.settle(0, true);
    await s.settle(1, true);
    await s.settle(2, true);
    expect(s.sent()[2]).toBe("nca");
  });

  it("skips a save that has nothing left to do", async () => {
    const s = setup(["a", "b"]);
    s.add("n");
    s.remove("n");
    await s.settle(0, false);
    expect(s.sent()).toHaveLength(1);
    expect(s.shown()).toBe("ab");
  });
});
