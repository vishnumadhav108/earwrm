type Change = (items: string[]) => string[];

/**
 * Changes to one ordered collection (the queue, a list, the favorites), saved one at a time
 * in the order they were made. The screen always shows what the server confirmed with the
 * unsaved changes applied on top. So a change that fails takes back only itself, and a slow
 * one can't land on top of a newer one.
 */
export function itemWrites(confirmed: string[], show: (items: string[]) => void) {
  let saved = confirmed;
  let pending: Change[] = [];
  let last: Promise<unknown> = Promise.resolve();
  const now = () => pending.reduce((items, change) => change(items), saved);

  return {
    /** What is on screen. */
    now,
    /** Shows `change` at once. `write` gets the items as they should be saved, and never rejects. */
    change(change: Change, write: (items: string[]) => Promise<boolean>): Promise<boolean> {
      // A function of its own, so the same change made twice counts twice.
      const mine: Change = (items) => change(items);
      pending = [...pending, mine];
      show(now());
      const done = last.then(async () => {
        const target = mine(saved);
        // An earlier change can leave nothing to do.
        const ok = target.join("|") === saved.join("|") || (await write(target));
        if (ok) saved = target;
        pending = pending.filter((p) => p !== mine);
        show(now());
        return ok;
      });
      last = done;
      return done;
    },
  };
}

export type ItemWrites = ReturnType<typeof itemWrites>;
