"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "./supabase/client";
import { PREVIEW_GUARD } from "./supabase/guard";
import { localDate } from "./dates";
import { demoData } from "./demo";
import { withEntry } from "./diary";
import { itemWrites, type ItemWrites } from "./itemWrites";
import { withOrder } from "./order";
import { DEFAULT_SETTINGS, type Entry, type ListRecord, type Release, type Settings } from "./types";

/** `position` is a plain ordinal, so any reordering renumbers from zero. */
const queueRows = (userId: string, ids: string[]) =>
  ids.map((release_id, position) => ({ user_id: userId, release_id, position }));

const WRITE_FAILED = "That change didn't save. Check your connection and try again.";
const RELEASE_FAILED =
  "Couldn't save that — the release details never reached the server. Check your connection and try again.";

/** Postgres's code for a row that already exists. */
const UNIQUE_VIOLATION = "23505";

const hasFeedback = (e: Entry | undefined) => !!e && (e.rating > 0 || !!e.review);
const without = (id: string) => (ids: string[]) => ids.filter((x) => x !== id);

/** For writes whose caller puts the screen right itself. */
const noRevert = () => {};

/** A write that failed, in words for the person using the app. */
export type SaveFailure = {
  title: string;
  body: string;
  /** Repeats only the step that failed. Absent when the person should redo the action. */
  retry?: () => void;
};

type Profile = { username: string; displayName: string; joined: string };

type Data = {
  ready: boolean;
  profile: Profile;
  releases: Record<string, Release>;
  entries: Entry[];
  queue: string[];
  lists: ListRecord[];
  favs: string[];
  liked: Record<string, boolean>;
  settings: Settings;
};

type Actions = {
  /** True in demo mode: every change stays in memory and dies with the tab. */
  demo: boolean;
  /** Non-null while the last write failed; the UI surfaces it and clears it. */
  error: SaveFailure | null;
  clearError: () => void;
  /** Caches release metadata; resolves false if the row could not be written. */
  remember: (r: Release) => Promise<boolean>;
  /** Resolves true once the diary entry is saved, false if it wasn't (and `error` says why). */
  setEntry: (id: string, rating: number, review: string) => Promise<boolean>;
  removeEntry: (id: string) => void;
  /** Logs a release or removes a bare listen. Returns "ask" instead when that would delete stars or a review. */
  toggleListened: (id: string) => "done" | "ask";
  toggleLike: (id: string) => void;
  toggleQueue: (id: string) => void;
  removeFromQueue: (id: string) => void;
  reorderQueue: (ids: string[]) => void;
  createList: (name: string, seedId?: string | null) => void;
  updateList: (listId: string, name: string, desc: string) => void;
  deleteList: (listId: string) => void;
  addToList: (listId: string, releaseId: string) => boolean;
  removeFromList: (listId: string, releaseId: string) => void;
  reorderList: (listId: string, ids: string[]) => void;
  toggleFav: (id: string) => "added" | "removed" | "full";
  reorderFavs: (ids: string[]) => void;
  setSettings: (patch: Partial<Settings>) => void;
  signOut: () => Promise<void>;
};

/**
 * Stand-in for the Supabase client where none may exist: demo mode (whose code paths never
 * use it) and preview-guard builds (where the proxy redirects every non-demo page, but the
 * page is still prerendered). If anything ever touches it, it throws instead of silently
 * reaching a database.
 */
function noClient(reason: string): ReturnType<typeof createClient> {
  return new Proxy({} as ReturnType<typeof createClient>, {
    get() {
      throw new Error(`The Supabase client is not available here (${reason}).`);
    },
  });
}

const Ctx = createContext<(Data & Actions) | null>(null);

export const useStore = () => {
  const v = useContext(Ctx);
  if (!v) throw new Error("useStore must be used inside <StoreProvider>");
  return v;
};

/**
 * `demo` swaps the Supabase-backed diary for an in-memory one: state is seeded
 * from `demoData()` and every persist call short-circuits to success, so the UI
 * behaves exactly as it does for a signed-in user while writing nothing. There
 * is no persistence layer to opt out of, so closing the tab is the reset.
 */
export function StoreProvider({ children, demo = false }: { children: React.ReactNode; demo?: boolean }) {
  const router = useRouter();
  // Demo mode never touches Supabase (every persist call short-circuits), so it doesn't
  // create a client at all. A preview-guard build may not create one either.
  const supabase = useMemo(
    () => (demo ? noClient("demo mode") : PREVIEW_GUARD ? noClient("preview guard") : createClient()),
    [demo],
  );
  const userId = useRef<string | null>(null);

  // What the server is known to hold, as opposed to what is optimistically on screen.
  const savedReleases = useRef(new Set<string>());
  const savedEntries = useRef(new Map<string, Entry>());
  /** The last diary write per release, so the next one can wait for it. */
  const entryWrites = useRef(new Map<string, Promise<boolean>>());

  const [d, setD] = useState<Data>(() =>
    demo
      ? demoData()
      : {
          ready: false,
          profile: { username: "", displayName: "", joined: "" },
          releases: {},
          entries: [],
          queue: [],
          lists: [],
          favs: [],
          liked: {},
          settings: DEFAULT_SETTINGS,
        },
  );

  const [error, setError] = useState<SaveFailure | null>(null);

  // Latest snapshot for event handlers, so a handler never reads stale state
  // through a closure when deciding what to write or what to roll back to.
  const dRef = useRef(d);
  useEffect(() => {
    dRef.current = d;
  });

  const patch = useCallback((p: Partial<Data> | ((s: Data) => Partial<Data>)) => {
    setD((s) => ({ ...s, ...(typeof p === "function" ? p(s) : p) }));
  }, []);

  /* ------------------------------------------------------------- hydrate -- */
  useEffect(() => {
    if (demo) return; // Already seeded; there is no session to read.
    let cancelled = false;
    (async () => {
      const { data: auth } = await supabase.auth.getUser();
      const uid = auth.user?.id;
      if (!uid) return;
      userId.current = uid;

      const [profile, releases, entries, queue, lists, listItems, favorites, likes] = await Promise.all([
        supabase.from("profiles").select("username, display_name, settings, created_at").eq("id", uid).maybeSingle(),
        supabase.from("releases").select("*"),
        supabase
          .from("entries")
          .select("release_id, rating, review, logged_on")
          .order("logged_on", { ascending: false }),
        supabase.from("queue").select("release_id, position").order("position"),
        supabase.from("lists").select("id, name, description, position").order("position"),
        supabase.from("list_items").select("list_id, release_id, position").order("position"),
        supabase.from("favorites").select("release_id, position").order("position"),
        supabase.from("likes").select("release_id"),
      ]);
      if (cancelled) return;

      const relMap: Record<string, Release> = {};
      for (const r of releases.data ?? []) {
        savedReleases.current.add(r.id);
        relMap[r.id] = {
          id: r.id,
          title: r.title,
          artist: r.artist,
          year: r.year,
          // The column is text, but the releases_type_check constraint limits it to RELEASE_TYPES.
          type: r.type as Release["type"],
          initials: r.initials,
          c1: r.c1,
          c2: r.c2,
          coverUrl: `https://coverartarchive.org/release-group/${r.id}/front-500`,
        };
      }

      const itemsByList = new Map<string, string[]>();
      for (const li of listItems.data ?? []) {
        const arr = itemsByList.get(li.list_id) ?? [];
        arr.push(li.release_id);
        itemsByList.set(li.list_id, arr);
      }

      const diary = (entries.data ?? []).map((e) => ({
        releaseId: e.release_id,
        rating: Number(e.rating),
        review: e.review ?? "",
        date: e.logged_on,
      }));
      savedEntries.current = new Map(diary.map((e) => [e.releaseId, e]));

      patch({
        ready: true,
        profile: {
          username: profile.data?.username ?? "",
          displayName: profile.data?.display_name ?? profile.data?.username ?? "",
          joined: (profile.data?.created_at ?? "").slice(0, 4),
        },
        // settings is jsonb (typed Json). The app only ever writes Settings-shaped objects into it.
        settings: { ...DEFAULT_SETTINGS, ...((profile.data?.settings as Partial<Settings> | null) ?? {}) },
        releases: relMap,
        entries: diary,
        queue: (queue.data ?? []).map((q) => q.release_id),
        lists: (lists.data ?? []).map((l) => ({
          id: l.id,
          name: l.name,
          desc: l.description ?? "",
          ids: itemsByList.get(l.id) ?? [],
        })),
        favs: (favorites.data ?? []).map((f) => f.release_id),
        liked: Object.fromEntries((likes.data ?? []).map((l) => [l.release_id, true])),
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [supabase, patch, demo]);

  /* -------------------------------------------------------------- actions -- */

  const uid = () => userId.current!;

  /**
   * Release metadata has to exist before anything can point at it: every user
   * table carries a foreign key to releases(id). The upsert used to be
   * fire-and-forget, so a queue insert could reach the database first — or the
   * cache write could fail outright — and the dependent insert then died on a
   * foreign key violation. Each in-flight upsert is tracked here so writes that
   * depend on it can wait, and back out cleanly when it failed.
   */
  const pendingRelease = useRef(new Map<string, Promise<boolean>>());

  const remember = useCallback(
    (r: Release): Promise<boolean> => {
      if (demo) {
        patch((s) => (s.releases[r.id] ? {} : { releases: { ...s.releases, [r.id]: r } }));
        return Promise.resolve(true);
      }
      const inflight = pendingRelease.current.get(r.id);
      if (inflight) return inflight;

      patch((s) => (s.releases[r.id] ? {} : { releases: { ...s.releases, [r.id]: r } }));

      const p = (async () => {
        try {
          const { error } = await supabase.from("releases").upsert({
            id: r.id,
            title: r.title,
            artist: r.artist,
            year: r.year,
            type: r.type,
            initials: r.initials,
            c1: r.c1,
            c2: r.c2,
          });
          if (error) throw error;
          savedReleases.current.add(r.id);
          return true;
        } catch (err) {
          // A dropped connection rejects rather than returning { error }, which is
          // how a bare "Failed to fetch" escaped before. Either way this resolves
          // false so dependent writes back out instead of hitting the FK.
          console.error("earwrm: cache release failed", err);
          // Forget the failure so a later attempt retries instead of reusing it.
          pendingRelease.current.delete(r.id);
          return false;
        }
      })();

      pendingRelease.current.set(r.id, p);
      return p;
    },
    [supabase, patch, demo],
  );

  /**
   * Resolves once the release row is known to exist (or known to have failed). Being in
   * `releases` proves nothing: metadata is shown there before its row is saved.
   */
  const ensureRelease = useCallback(
    async (id: string): Promise<boolean> => {
      if (savedReleases.current.has(id)) return true;
      const inflight = pendingRelease.current.get(id);
      if (inflight) return inflight;
      // An earlier attempt failed, so try it again before anything that depends on it.
      const shown = dRef.current.releases[id];
      return shown ? remember(shown) : false;
    },
    [remember],
  );

  /** Persists an already-applied optimistic change; rolls it back on failure. */
  const persist = useCallback(
    async (label: string, revert: () => void, run: () => PromiseLike<{ error: unknown }>): Promise<boolean> => {
      // Demo mode has already applied the change locally, and that is the whole
      // of it — `run` is never evaluated, so Supabase is never touched.
      if (demo) return true;
      try {
        const { error } = await run();
        if (error) throw error;
        return true;
      } catch (err) {
        // Covers both a returned { error } and an outright rejection (offline).
        console.error(`earwrm: ${label} failed`, err);
        revert();
        setError({ title: "Not saved", body: WRITE_FAILED });
        return false;
      }
    },
    [demo],
  );

  /** Same, but waits for the release row so the write cannot violate its FK. */
  const persistWithRelease = useCallback(
    async (
      id: string,
      label: string,
      revert: () => void,
      run: () => PromiseLike<{ error: unknown }>,
    ): Promise<boolean> => {
      if (demo) return true;
      if (!(await ensureRelease(id))) {
        revert();
        setError({ title: "Not saved", body: RELEASE_FAILED });
        return false;
      }
      return persist(label, revert, run);
    },
    [ensureRelease, persist, demo],
  );

  /** The queue, the favorites and each list. Every change to their items goes through these. */
  const collections = useRef(new Map<string, ItemWrites>());

  /** `what` is "queue", "favs" or a list's id. */
  const itemsOf = useCallback(
    (what: string): ItemWrites => {
      const known = collections.current.get(what);
      if (known) return known;
      const made =
        what === "queue" || what === "favs"
          ? itemWrites(dRef.current[what], (ids) => patch({ [what]: ids }))
          : itemWrites(dRef.current.lists.find((l) => l.id === what)?.ids ?? [], (ids) =>
              patch((s) => ({ lists: s.lists.map((l) => (l.id === what ? { ...l, ids } : l)) })),
            );
      collections.current.set(what, made);
      return made;
    },
    [patch],
  );

  const removeFromQueue = useCallback(
    (id: string) => {
      void itemsOf("queue").change(without(id), () =>
        persist("queue remove", noRevert, () =>
          supabase.from("queue").delete().eq("user_id", uid()).eq("release_id", id),
        ),
      );
    },
    [supabase, itemsOf, persist],
  );

  const toggleQueue = useCallback(
    (id: string) => {
      const queue = itemsOf("queue");
      if (queue.now().includes(id)) return removeFromQueue(id);
      // New items go to the front, which renumbers the queue. This used to seed
      // `position` with -Date.now() to force new rows to sort first; that is well
      // past int4 range, so every add failed with "value out of range for type
      // integer" (22003). Writing real ordinals keeps the column honest.
      void queue.change(
        (ids) => [id, ...without(id)(ids)],
        (next) =>
          persistWithRelease(id, "queue add", noRevert, () => supabase.from("queue").upsert(queueRows(uid(), next))),
      );
    },
    [supabase, itemsOf, removeFromQueue, persistWithRelease],
  );

  const reorderQueue = useCallback(
    (ids: string[]) => {
      void itemsOf("queue").change(
        (now) => withOrder(now, ids),
        (next) => persist("queue order", noRevert, () => supabase.from("queue").upsert(queueRows(uid(), next))),
      );
    },
    [supabase, itemsOf, persist],
  );

  /**
   * Takes a release the diary now holds out of the queue. The diary entry is already saved
   * by then, so a failure puts back only the queue item and offers this step again.
   */
  const clearFromQueue = useCallback(
    (id: string) => {
      const attempt = async () => {
        const queue = itemsOf("queue");
        // Only an album that is in the diary leaves the queue this way.
        if (!queue.now().includes(id) || !savedEntries.current.has(id)) return;
        const cleared = await queue.change(without(id), async () => {
          if (demo) return true;
          try {
            const { error } = await supabase.from("queue").delete().eq("user_id", uid()).eq("release_id", id);
            if (error) throw error;
            return true;
          } catch (err) {
            console.error("earwrm: queue clear failed", err);
            return false;
          }
        });
        // If the entry was deleted meanwhile, there is nothing left to tidy up.
        if (cleared || !savedEntries.current.has(id)) return;
        const title = dRef.current.releases[id]?.title ?? "This release";
        setError({
          title: "Still in your queue",
          body: `${title} is saved to your diary, but it couldn't be taken out of your queue.`,
          retry: () => void attempt(),
        });
      };
      void attempt();
    },
    [supabase, itemsOf, demo],
  );

  /**
   * Runs diary writes for one release in the order they were made, so a slow earlier write
   * can't land on top of a later one. `run` gets `showSaved`, which puts what the server last
   * confirmed back on screen. It does nothing once a later write has been queued: that one is
   * what's on screen now, and it settles the matter itself.
   */
  const inEntryOrder = useCallback(
    (id: string, run: (showSaved: () => void) => Promise<boolean>): Promise<boolean> => {
      const next: Promise<boolean> = (entryWrites.current.get(id) ?? Promise.resolve(true)).then(() =>
        run(() => {
          if (entryWrites.current.get(id) !== next) return;
          const saved = savedEntries.current.get(id);
          patch((s) => ({ entries: withEntry(s.entries, id, saved) }));
        }),
      );
      entryWrites.current.set(id, next);
      return next;
    },
    [patch],
  );

  const setEntry = useCallback(
    (id: string, rating: number, review: string): Promise<boolean> => {
      const old = dRef.current.entries.find((e) => e.releaseId === id);
      const entry: Entry = { releaseId: id, rating, review, date: old?.date ?? localDate() };
      patch((s) => ({ entries: withEntry(s.entries, id, entry) }));

      return inEntryOrder(id, async (showSaved) => {
        let date = entry.date;
        // An edit never sends a date. The server's is the one to keep, even if this tab is stale.
        const edit = async () => {
          const res = await supabase
            .from("entries")
            .update({ rating, review })
            .eq("user_id", uid())
            .eq("release_id", id)
            .select("logged_on")
            .maybeSingle();
          if (res.data) date = res.data.logged_on;
          return res;
        };
        const ok = await persistWithRelease(id, "log entry", showSaved, async () => {
          if (savedEntries.current.has(id)) {
            const edited = await edit();
            if (edited.error || edited.data) return edited;
            // Deleted in another tab since this one loaded it, so it has to be created again.
          }
          const created = await supabase
            .from("entries")
            .insert({ user_id: uid(), release_id: id, rating, review, logged_on: date });
          if (created.error?.code !== UNIQUE_VIOLATION) return created;
          // Already there: an earlier save whose reply was lost, or another tab.
          const edited = await edit();
          return edited.error || edited.data ? edited : created;
        });
        if (!ok) return false;
        savedEntries.current.set(id, { ...entry, date });
        if (date !== entry.date) showSaved();
        clearFromQueue(id);
        return true;
      });
    },
    [supabase, patch, persistWithRelease, inEntryOrder, clearFromQueue],
  );

  const removeEntry = useCallback(
    (id: string) => {
      patch((s) => ({ entries: withEntry(s.entries, id, undefined) }));
      void inEntryOrder(id, async (showSaved) => {
        const ok = await persist("delete entry", showSaved, () =>
          supabase.from("entries").delete().eq("user_id", uid()).eq("release_id", id),
        );
        if (ok) savedEntries.current.delete(id);
        return ok;
      });
    },
    [supabase, patch, persist, inEntryOrder],
  );

  /**
   * Deletes an entry that has neither stars nor a review, without asking. The server checks
   * that too: another tab may have added some since this one loaded.
   */
  const removeBareEntry = useCallback(
    (id: string) => {
      patch((s) => ({ entries: withEntry(s.entries, id, undefined) }));
      void inEntryOrder(id, async (showSaved) => {
        let kept: Entry | undefined;
        const ok = await persist("delete entry", showSaved, async () => {
          const mine = { user_id: uid(), release_id: id };
          const gone = await supabase
            .from("entries")
            .delete()
            .match({ ...mine, rating: 0, review: "" })
            .select("release_id");
          if (gone.error || gone.data.length) return gone;
          const left = await supabase.from("entries").select("rating, review, logged_on").match(mine).maybeSingle();
          if (left.data)
            kept = {
              releaseId: id,
              rating: Number(left.data.rating),
              review: left.data.review,
              date: left.data.logged_on,
            };
          return left;
        });
        if (!ok) return false;
        if (!kept) {
          savedEntries.current.delete(id);
          return true;
        }
        savedEntries.current.set(id, kept);
        showSaved();
        setError({ title: "Entry kept", body: "It has stars or a review from another tab or device." });
        return false;
      });
    },
    [supabase, patch, persist, inEntryOrder],
  );

  const toggleListened = useCallback(
    (id: string): "done" | "ask" => {
      const shown = dRef.current.entries.find((e) => e.releaseId === id);
      if (!shown) void setEntry(id, 0, "");
      // Clearing the stars or review may still fail, so what is saved counts as well.
      else if (hasFeedback(shown) || hasFeedback(savedEntries.current.get(id))) return "ask";
      else removeBareEntry(id);
      return "done";
    },
    [removeBareEntry, setEntry],
  );

  const toggleLike = useCallback(
    (id: string) => {
      const prev = dRef.current.liked;
      const on = !prev[id];
      patch({ liked: { ...prev, [id]: on } });
      const revert = () => patch({ liked: prev });
      void persistWithRelease(id, "like", revert, () =>
        on
          ? supabase.from("likes").upsert({ user_id: uid(), release_id: id })
          : supabase.from("likes").delete().eq("user_id", uid()).eq("release_id", id),
      );
    },
    [supabase, patch, persistWithRelease],
  );

  const createList = useCallback(
    (name: string, seedId?: string | null) => {
      const id = crypto.randomUUID();
      const position = dRef.current.lists.length;
      patch((s) => ({ lists: [...s.lists, { id, name, desc: "", ids: [] }] }));
      // Ordinal, appended to the end. This used to be Date.now() % 100000,
      // which put new lists in an effectively random position.
      const made = persist(
        "create list",
        () => patch((s) => ({ lists: s.lists.filter((l) => l.id !== id) })),
        () => supabase.from("lists").insert({ id, user_id: uid(), name, description: "", position }),
      );
      const items = itemWrites([], (ids) =>
        patch((s) => ({ lists: s.lists.map((l) => (l.id === id ? { ...l, ids } : l)) })),
      );
      collections.current.set(id, items);
      if (seedId)
        void items.change(
          () => [seedId],
          async () =>
            (await made) &&
            persistWithRelease(seedId, "seed list", noRevert, () =>
              supabase.from("list_items").insert({ list_id: id, release_id: seedId, position: 0 }),
            ),
        );
    },
    [supabase, patch, persist, persistWithRelease],
  );

  const updateList = useCallback(
    (listId: string, name: string, desc: string) => {
      const prev = dRef.current.lists.find((l) => l.id === listId);
      const rename = (to: { name: string; desc: string }) =>
        patch((s) => ({
          lists: s.lists.map((l) => (l.id === listId ? { ...l, name: to.name, desc: to.desc } : l)),
        }));
      rename({ name, desc });
      void persist(
        "update list",
        () => prev && rename(prev),
        () => supabase.from("lists").update({ name, description: desc }).eq("id", listId),
      );
    },
    [supabase, patch, persist],
  );

  const deleteList = useCallback(
    (listId: string) => {
      const at = dRef.current.lists.findIndex((l) => l.id === listId);
      const prev = dRef.current.lists[at];
      patch((s) => ({ lists: s.lists.filter((l) => l.id !== listId) }));
      void persist(
        "delete list",
        () =>
          prev &&
          patch((s) => ({
            lists: [...s.lists.slice(0, at), { ...prev, ids: itemsOf(listId).now() }, ...s.lists.slice(at)],
          })),
        () => supabase.from("lists").delete().eq("id", listId),
      );
    },
    [supabase, patch, persist, itemsOf],
  );

  /** Returns false when the release is already in the list, so the caller can say so. */
  const addToList = useCallback(
    (listId: string, releaseId: string): boolean => {
      const list = itemsOf(listId);
      if (!dRef.current.lists.some((l) => l.id === listId) || list.now().includes(releaseId)) return false;
      void list.change(
        (ids) => [...without(releaseId)(ids), releaseId],
        (next) =>
          persistWithRelease(releaseId, "list add", noRevert, () =>
            supabase.from("list_items").insert({ list_id: listId, release_id: releaseId, position: next.length - 1 }),
          ),
      );
      return true;
    },
    [supabase, itemsOf, persistWithRelease],
  );

  const removeFromList = useCallback(
    (listId: string, releaseId: string) => {
      void itemsOf(listId).change(without(releaseId), () =>
        persist("list remove", noRevert, () =>
          supabase.from("list_items").delete().eq("list_id", listId).eq("release_id", releaseId),
        ),
      );
    },
    [supabase, itemsOf, persist],
  );

  const reorderList = useCallback(
    (listId: string, ids: string[]) => {
      void itemsOf(listId).change(
        (now) => withOrder(now, ids),
        (next) =>
          persist("list order", noRevert, () =>
            supabase
              .from("list_items")
              .upsert(next.map((release_id, position) => ({ list_id: listId, release_id, position }))),
          ),
      );
    },
    [supabase, itemsOf, persist],
  );

  /** Profile favourites are capped at five, matching the prototype's dialog. */
  const toggleFav = useCallback(
    (id: string): "added" | "removed" | "full" => {
      const favs = itemsOf("favs");
      const has = favs.now().includes(id);
      if (!has && favs.now().length >= 5) return "full";
      void favs.change(
        (ids) => (has ? without(id)(ids) : [...without(id)(ids), id]),
        (next) =>
          persistWithRelease(id, "favourite", noRevert, () =>
            has
              ? supabase.from("favorites").delete().eq("user_id", uid()).eq("release_id", id)
              : supabase.from("favorites").upsert({ user_id: uid(), release_id: id, position: next.length - 1 }),
          ),
      );
      return has ? "removed" : "added";
    },
    [supabase, itemsOf, persistWithRelease],
  );

  const reorderFavs = useCallback(
    (ids: string[]) => {
      void itemsOf("favs").change(
        (now) => withOrder(now, ids),
        (next) =>
          persist("favourites order", noRevert, () =>
            supabase
              .from("favorites")
              .upsert(next.map((release_id, position) => ({ user_id: uid(), release_id, position }))),
          ),
      );
    },
    [supabase, itemsOf, persist],
  );

  const setSettings = useCallback(
    (p: Partial<Settings>) => {
      const prev = dRef.current.settings;
      const settings = { ...prev, ...p };
      patch({ settings });
      void persist(
        "settings",
        () => patch({ settings: prev }),
        () => supabase.from("profiles").update({ settings }).eq("id", uid()),
      );
    },
    [supabase, patch, persist],
  );

  const clearError = useCallback(() => setError(null), []);

  const signOut = useCallback(async () => {
    // Leaving the demo is just navigation: there is no session to end, and the
    // seeded diary is discarded with the unmounted provider.
    if (!demo) await supabase.auth.signOut();
    router.replace("/login");
    router.refresh();
  }, [supabase, router, demo]);

  const value = useMemo(
    () => ({
      ...d,
      demo,
      error,
      clearError,
      remember,
      setEntry,
      removeEntry,
      toggleListened,
      toggleLike,
      toggleQueue,
      removeFromQueue,
      reorderQueue,
      createList,
      updateList,
      deleteList,
      addToList,
      removeFromList,
      reorderList,
      toggleFav,
      reorderFavs,
      setSettings,
      signOut,
    }),
    [
      d,
      demo,
      error,
      clearError,
      remember,
      setEntry,
      removeEntry,
      toggleListened,
      toggleLike,
      toggleQueue,
      removeFromQueue,
      reorderQueue,
      createList,
      updateList,
      deleteList,
      addToList,
      removeFromList,
      reorderList,
      toggleFav,
      reorderFavs,
      setSettings,
      signOut,
    ],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
