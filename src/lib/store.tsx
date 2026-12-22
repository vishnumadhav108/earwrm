"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "./supabase/client";
import { PREVIEW_GUARD } from "./supabase/guard";
import { localDate } from "./dates";
import { demoData } from "./demo";
import { withEntry, withQueued } from "./diary";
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
  toggleListened: (id: string) => void;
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

  /** Orders still being saved, by what they order. */
  const reorders = useRef(new Map<string, { saved: string[]; last: Promise<void> }>());

  /**
   * Shows a new order at once and saves it after any earlier one, so the last drag is what
   * sticks. When the latest save fails, the order last confirmed comes back. Only the order:
   * whatever was added or removed meanwhile stays that way.
   */
  const saveOrder = useCallback(
    (
      what: string,
      ids: string[],
      current: () => string[],
      show: (ids: string[]) => void,
      write: (ids: string[]) => PromiseLike<{ error: unknown }>,
    ) => {
      const chain = reorders.current.get(what) ?? { saved: current(), last: Promise.resolve() };
      reorders.current.set(what, chain);
      show(ids);
      const last: Promise<void> = chain.last.then(async () => {
        const saved = await persist(
          `${what} order`,
          () => {
            if (chain.last === last) show(withOrder(current(), chain.saved));
          },
          () => write(withOrder(current(), ids)),
        );
        if (saved) chain.saved = ids;
        if (chain.last === last) reorders.current.delete(what);
      });
      chain.last = last;
    },
    [persist],
  );

  const removeFromQueue = useCallback(
    (id: string) => {
      const prev = dRef.current.queue;
      patch({ queue: prev.filter((q) => q !== id) });
      void persist(
        "queue remove",
        () => patch({ queue: prev }),
        () => supabase.from("queue").delete().eq("user_id", uid()).eq("release_id", id),
      );
    },
    [supabase, patch, persist],
  );

  const toggleQueue = useCallback(
    (id: string) => {
      const prev = dRef.current.queue;
      if (prev.includes(id)) return removeFromQueue(id);
      const next = [id, ...prev];
      patch({ queue: next });
      // New items go to the front, which renumbers the queue. This used to seed
      // `position` with -Date.now() to force new rows to sort first; that is well
      // past int4 range, so every add failed with "value out of range for type
      // integer" (22003). Writing real ordinals keeps the column honest.
      void persistWithRelease(
        id,
        "queue add",
        () => patch({ queue: prev }),
        () => supabase.from("queue").upsert(queueRows(uid(), next)),
      );
    },
    [supabase, patch, removeFromQueue, persistWithRelease],
  );

  const reorderQueue = useCallback(
    (ids: string[]) =>
      saveOrder(
        "queue",
        ids,
        () => dRef.current.queue,
        (queue) => patch({ queue }),
        (next) => supabase.from("queue").upsert(queueRows(uid(), next)),
      ),
    [supabase, patch, saveOrder],
  );

  /**
   * Takes a release the diary now holds out of the queue. The diary entry is already saved
   * by then, so a failure puts back only the queue item and offers this step again.
   */
  const clearFromQueue = useCallback(
    (id: string) => {
      const attempt = async () => {
        const at = dRef.current.queue.indexOf(id);
        // Only an album that is in the diary leaves the queue this way.
        if (at < 0 || !savedEntries.current.has(id)) return;
        patch((s) => ({ queue: s.queue.filter((q) => q !== id) }));
        if (demo) return;
        try {
          const { error } = await supabase.from("queue").delete().eq("user_id", uid()).eq("release_id", id);
          if (error) throw error;
        } catch (err) {
          console.error("earwrm: queue clear failed", err);
          patch((s) => ({ queue: withQueued(s.queue, id, at) }));
          // The entry was deleted meanwhile, so there is nothing left to tidy up.
          if (!savedEntries.current.has(id)) return;
          const title = dRef.current.releases[id]?.title ?? "This release";
          setError({
            title: "Still in your queue",
            body: `${title} is saved to your diary, but it couldn't be taken out of your queue.`,
            retry: () => void attempt(),
          });
        }
      };
      void attempt();
    },
    [supabase, patch, demo],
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

  const toggleListened = useCallback(
    (id: string) => {
      if (dRef.current.entries.some((e) => e.releaseId === id)) removeEntry(id);
      else void setEntry(id, 0, "");
    },
    [removeEntry, setEntry],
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
      const prev = dRef.current.lists;
      patch({ lists: [...prev, { id, name, desc: "", ids: seedId ? [seedId] : [] }] });
      void (async () => {
        const revert = () => patch({ lists: prev });
        // Ordinal, appended to the end. This used to be Date.now() % 100000,
        // which put new lists in an effectively random position.
        const ok = await persist("create list", revert, () =>
          supabase.from("lists").insert({ id, user_id: uid(), name, description: "", position: prev.length }),
        );
        if (ok && seedId) {
          await persistWithRelease(seedId, "seed list", revert, () =>
            supabase.from("list_items").insert({ list_id: id, release_id: seedId, position: 0 }),
          );
        }
      })();
    },
    [supabase, patch, persist, persistWithRelease],
  );

  const updateList = useCallback(
    (listId: string, name: string, desc: string) => {
      const prev = dRef.current.lists;
      patch({ lists: prev.map((l) => (l.id === listId ? { ...l, name, desc } : l)) });
      void persist(
        "update list",
        () => patch({ lists: prev }),
        () => supabase.from("lists").update({ name, description: desc }).eq("id", listId),
      );
    },
    [supabase, patch, persist],
  );

  const deleteList = useCallback(
    (listId: string) => {
      const prev = dRef.current.lists;
      patch({ lists: prev.filter((l) => l.id !== listId) });
      void persist(
        "delete list",
        () => patch({ lists: prev }),
        () => supabase.from("lists").delete().eq("id", listId),
      );
    },
    [supabase, patch, persist],
  );

  /** Returns false when the release is already in the list, so the caller can say so. */
  const addToList = useCallback(
    (listId: string, releaseId: string): boolean => {
      const prev = dRef.current.lists;
      const list = prev.find((l) => l.id === listId);
      if (!list || list.ids.includes(releaseId)) return false;
      patch({ lists: prev.map((l) => (l.id === listId ? { ...l, ids: [...l.ids, releaseId] } : l)) });
      void persistWithRelease(
        releaseId,
        "list add",
        () => patch({ lists: prev }),
        () => supabase.from("list_items").insert({ list_id: listId, release_id: releaseId, position: list.ids.length }),
      );
      return true;
    },
    [supabase, patch, persistWithRelease],
  );

  const removeFromList = useCallback(
    (listId: string, releaseId: string) => {
      const prev = dRef.current.lists;
      patch({ lists: prev.map((l) => (l.id === listId ? { ...l, ids: l.ids.filter((x) => x !== releaseId) } : l)) });
      void persist(
        "list remove",
        () => patch({ lists: prev }),
        () => supabase.from("list_items").delete().eq("list_id", listId).eq("release_id", releaseId),
      );
    },
    [supabase, patch, persist],
  );

  const reorderList = useCallback(
    (listId: string, ids: string[]) =>
      saveOrder(
        `list ${listId}`,
        ids,
        () => dRef.current.lists.find((l) => l.id === listId)?.ids ?? [],
        (next) => patch((s) => ({ lists: s.lists.map((l) => (l.id === listId ? { ...l, ids: next } : l)) })),
        (next) =>
          supabase
            .from("list_items")
            .upsert(next.map((release_id, position) => ({ list_id: listId, release_id, position }))),
      ),
    [supabase, patch, saveOrder],
  );

  /** Profile favourites are capped at five, matching the prototype's dialog. */
  const toggleFav = useCallback(
    (id: string): "added" | "removed" | "full" => {
      const prev = dRef.current.favs;
      const has = prev.includes(id);
      if (!has && prev.length >= 5) return "full";
      const next = has ? prev.filter((x) => x !== id) : [...prev, id];
      patch({ favs: next });
      const revert = () => patch({ favs: prev });
      void persistWithRelease(id, "favourite", revert, () =>
        has
          ? supabase.from("favorites").delete().eq("user_id", uid()).eq("release_id", id)
          : supabase.from("favorites").upsert({ user_id: uid(), release_id: id, position: next.length - 1 }),
      );
      return has ? "removed" : "added";
    },
    [supabase, patch, persistWithRelease],
  );

  const reorderFavs = useCallback(
    (ids: string[]) =>
      saveOrder(
        "favourites",
        ids,
        () => dRef.current.favs,
        (favs) => patch({ favs }),
        (next) =>
          supabase
            .from("favorites")
            .upsert(next.map((release_id, position) => ({ user_id: uid(), release_id, position }))),
      ),
    [supabase, patch, saveOrder],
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
