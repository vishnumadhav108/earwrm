/**
 * `items` rearranged into `order`. Only the order comes from `order`: anything it doesn't
 * mention keeps its place, and anything no longer in `items` stays gone.
 */
export function withOrder(items: string[], order: string[]): string[] {
  const here = new Set(items);
  const wanted = new Set(order);
  const out = order.filter((id) => here.has(id));
  items.forEach((id, at) => {
    if (!wanted.has(id)) out.splice(at, 0, id);
  });
  return out;
}
