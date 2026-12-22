import type { Entry } from "./types";

/** The diary with one release's entry replaced, added or (undefined) removed, newest first. */
export function withEntry(entries: Entry[], id: string, entry: Entry | undefined): Entry[] {
  const rest = entries.filter((e) => e.releaseId !== id);
  if (!entry) return rest;
  return [entry, ...rest].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

/** The queue with `id` back where it was. Anything else that changed meanwhile is kept. */
export function withQueued(queue: string[], id: string, at: number): string[] {
  return queue.includes(id) ? queue : [...queue.slice(0, at), id, ...queue.slice(at)];
}
