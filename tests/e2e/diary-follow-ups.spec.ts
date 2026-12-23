import type { Page } from "@playwright/test";
import { RELEASES, expect, filledStars, rowWithTitle, searchAndPick, test } from "./fixtures";

/**
 * One gesture is one save, and nothing written is deleted without asking. Runs against the
 * real local backend: only failing requests are faked, and every reload and read is real.
 */

const [FIRST, SECOND] = [RELEASES[0].title, RELEASES[1].title];
const REVIEW = "Keep this sentence.";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const table = (r: { url(): string }) => new URL(r.url()).pathname.replace("/rest/v1/", "");
const response = (page: Page, method: string, name: string) =>
  page.waitForResponse((r) => r.request().method() === method && table(r) === name);
const stars = (page: Page) => page.locator("div[style*='touch-action: none']").first();
const removal = (page: Page) => page.getByText("Delete this entry?", { exact: true });

async function start(page: Page) {
  await page.goto("/login");
  await page.getByRole("button", { name: /Sign up/ }).click();
  await page.getByPlaceholder("you@example.com").fill(`follow-${crypto.randomUUID()}@earwrm.test`);
  await page.getByPlaceholder("••••••••").fill("e2e-local-only-password");
  await button(page, "Create account").click();
  await expect(button(page, "Log a release")).toBeVisible();
}

/** Records every write the app attempts. The result gives the bodies sent as, say, "POST queue". */
function recordWrites(page: Page) {
  const seen: { what: string; body: unknown }[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/rest/v1/") && r.method() !== "GET")
      seen.push({ what: `${r.method()} ${table(r)}`, body: r.postDataJSON() });
  });
  return (what: string) => seen.filter((w) => w.what === what).map((w) => w.body);
}

/** Fails every `method` request to `name` from now on. */
const failWrites = (page: Page, method: string, name: string) =>
  page.route(`**/rest/v1/${name}**`, (route) =>
    route.request().method() === method
      ? route.fulfill({ status: 503, json: { message: "Fixture failure" } })
      : route.fallback(),
  );

/** From the diary to the action sheet of an album found by searching. */
async function openSheet(page: Page, title: string = FIRST) {
  await button(page, "Log a release").click();
  const cached = response(page, "POST", "releases");
  await searchAndPick(page, title);
  await (await cached).finished();
}

/** Presses on the first star, drags to the fifth in small steps, and doesn't let go. */
async function dragStars(page: Page) {
  const box = (await stars(page).boundingBox())!;
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + box.width * 0.15, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.95, y, { steps: 12 });
}

/** Reloads and returns the rows the server really has. */
async function reloadRows(page: Page, name: string) {
  const read = response(page, "GET", name);
  await page.reload();
  return (await read).json();
}

/** Which fixture album is where, as shown. Covers show initials, since images are blocked. */
const shownOrder = (page: Page, attr: string) =>
  page
    .locator(`[${attr}]`)
    .evaluateAll((els) => els.map((el) => (/Second Fixture EP|SF/.test(el.textContent!) ? "second" : "first")));

/** Drags item 0 onto item 1, back, and onto it again, and doesn't let go: three reorders on screen. */
async function dragFirstPastSecond(page: Page, attr: string) {
  const item = (i: number) => page.locator(`[${attr}]`).nth(i);
  const [a, b] = [(await item(0).boundingBox())!, (await item(1).boundingBox())!];
  const handle = item(0).getByTitle("Drag to reorder");
  const grip = (await handle.count()) ? (await handle.boundingBox())! : a;
  const [x, y] = [grip.x + grip.width / 2, grip.y + grip.height / 2];
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 6 });
  await page.mouse.move(x, y, { steps: 6 });
  await page.mouse.move(x + dx, y + dy, { steps: 6 });
}

async function queueBoth(page: Page) {
  await button(page, "Queue").click();
  for (const title of [FIRST, SECOND]) {
    await button(page, "Add to queue").click();
    const saved = response(page, "POST", "queue");
    await searchAndPick(page, title);
    expect((await saved).ok()).toBe(true);
  }
  await expect.poll(() => shownOrder(page, "data-queue-row")).toEqual(["second", "first"]);
}

/** Release ids in the order the server has them. */
async function savedOrder(page: Page, name: string) {
  const rows: { release_id: string }[] = await reloadRows(page, name);
  return rows.map((r) => (r.release_id === RELEASES[0].id ? "first" : "second"));
}

test("logging clears the queue even for an account that had turned that off", async ({ page }) => {
  // What such an account still has stored from when the setting existed.
  await page.route("**/rest/v1/profiles**", async (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    const res = await route.fetch();
    const profile = await res.json();
    await route.fulfill({ response: res, json: { ...profile, settings: { ...profile.settings, autoQueue: false } } });
  });
  await start(page);
  await queueBoth(page);
  const cleared = page.waitForResponse((r) => r.request().method() === "DELETE" && table(r) === "queue", {
    timeout: 5_000,
  });
  await page.getByRole("button", { name: new RegExp(FIRST) }).click();
  await button(page, "Actions").click();
  await button(page, "LISTENED").click();
  expect((await cleared).ok()).toBe(true);
  expect(await savedOrder(page, "queue")).toEqual(["second"]);
});

test("the queue-clearing setting is gone from Settings", async ({ page }) => {
  await start(page);
  await page.locator("button").first().click();
  await button(page, "Settings").click();
  await expect(page.getByRole("switch", { name: "Half-star ratings" })).toBeVisible();
  await expect(page.getByRole("switch", { name: "Clear from queue on log" })).toHaveCount(0);
});

test("LISTENED asks before deleting an entry with a review", async ({ page }) => {
  await start(page);
  await openSheet(page);
  const writes = recordWrites(page);
  await button(page, "Review or log").click();
  await page.locator("textarea").fill(REVIEW);
  await button(page, "Save").click();
  await expect(page.locator("textarea")).toHaveCount(0);

  await page.getByRole("button", { name: new RegExp(FIRST) }).click();
  await button(page, "Actions").click();
  await button(page, "LISTENED").click();
  await expect(removal(page)).toBeVisible();
  await button(page, "Cancel").click();
  await expect(removal(page)).toHaveCount(0);
  // Cancelling leaves the sheet open and the entry alone.
  await expect(button(page, "Edit review or log")).toBeVisible();
  expect(writes("DELETE entries")).toHaveLength(0);

  await button(page, "LISTENED").click();
  const deleted = response(page, "DELETE", "entries");
  await button(page, "Delete").click();
  expect((await deleted).ok()).toBe(true);
  // Still on the sheet, which now shows the album as not listened to.
  await expect(button(page, "Review or log")).toBeVisible();
  expect(await reloadRows(page, "entries")).toEqual([]);
});

test("LISTENED asks when there are only stars, and never for a bare listen", async ({ page }) => {
  await start(page);
  await openSheet(page);
  const writes = recordWrites(page);
  const listened = button(page, "LISTENED");
  await listened.click();
  await expect.poll(() => writes("POST entries").length).toBe(1);
  await listened.click();
  await expect(removal(page)).toHaveCount(0);
  await expect.poll(() => writes("DELETE entries").length).toBe(1);

  await dragStars(page);
  await page.mouse.up();
  await expect(button(page, "Edit review or log")).toBeVisible();
  await listened.click();
  await expect(removal(page)).toBeVisible();
  expect(writes("DELETE entries")).toHaveLength(1);
});

test("dragging across the stars saves once, when the pointer lifts", async ({ page }) => {
  await start(page);
  await openSheet(page);
  const writes = recordWrites(page);
  await dragStars(page);
  // The stars follow the pointer, but nothing is saved yet.
  expect(await filledStars(stars(page))).toBe(5);
  expect([...writes("POST entries"), ...writes("PATCH entries")]).toEqual([]);
  const saved = response(page, "POST", "entries");
  await page.mouse.up();
  expect((await saved).ok()).toBe(true);
  expect(await reloadRows(page, "entries")).toEqual([expect.objectContaining({ rating: 5 })]);
  expect(await filledStars(rowWithTitle(page, FIRST))).toBe(5);
  expect(writes("POST entries")).toEqual([expect.objectContaining({ rating: 5 })]);
  expect(writes("PATCH entries")).toEqual([]);
});

test("a star drag the system interrupts saves nothing", async ({ page }) => {
  await start(page);
  await openSheet(page);
  const writes = recordWrites(page);
  await dragStars(page);
  await stars(page).dispatchEvent("pointercancel", { pointerId: 1 });
  await expect.poll(() => filledStars(stars(page))).toBe(0);
  await page.mouse.up();
  // A later write getting through shows there was time for a stray one.
  const liked = response(page, "POST", "likes");
  await button(page, "LIKE").click();
  expect((await liked).ok()).toBe(true);
  expect(writes("POST entries")).toEqual([]);
});

test("a queue drag saves once, on release", async ({ page }) => {
  await start(page);
  await queueBoth(page);
  const writes = recordWrites(page);
  await dragFirstPastSecond(page, "data-queue-row");
  expect(await shownOrder(page, "data-queue-row")).toEqual(["first", "second"]);
  expect(writes("POST queue")).toEqual([]);
  const saved = response(page, "POST", "queue");
  await page.mouse.up();
  expect((await saved).ok()).toBe(true);
  expect(await savedOrder(page, "queue")).toEqual(["first", "second"]);
  expect(writes("POST queue")).toHaveLength(1);
});

const third = {
  ...RELEASES[0],
  id: "e2e00000-0000-4000-8000-000000000003",
  title: "Third Fixture LP",
  initials: "TF",
};

/** A new account with three albums queued. Search results are kept, so the third is offered from the start. */
async function startWithThree(page: Page) {
  await page.route("**/api/mb/search**", (route) => route.fulfill({ json: { results: [...RELEASES, third] } }));
  await page.route(`**/api/mb/release-group/${third.id}`, (route) =>
    route.fulfill({ json: { release: { ...third, label: "", blurb: null, blurbSource: null, tracks: ["One"] } } }),
  );
  await start(page);
  await queueBoth(page);
  await button(page, "Add to queue").click();
  const added = response(page, "POST", "queue");
  await searchAndPick(page, third.title);
  expect((await added).ok()).toBe(true);
  await expect.poll(() => titles(page)).toEqual(["Third", "Second", "E2E"]);
}

const titles = (page: Page) =>
  page.locator("[data-queue-row]").evaluateAll((els) => els.map((el) => /Third|Second|E2E/.exec(el.textContent!)?.[0]));

/** Presses on the handle of queue row `from`, moves it over row `to`, and doesn't let go. */
async function dragRow(page: Page, from: number, to: number) {
  const rows = page.locator("[data-queue-row]");
  const [a, b] = [(await rows.nth(from).boundingBox())!, (await rows.nth(to).boundingBox())!];
  const grip = (await rows.nth(from).getByTitle("Drag to reorder").boundingBox())!;
  const [x, y] = [grip.x + grip.width / 2, grip.y + grip.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + b.y - a.y, { steps: 12 });
}

/** Holds every `method` request to `name` until its turn is decided: true lets it through, false fails it. */
async function gate(page: Page, method: string, name: string) {
  const waiting: ((ok: boolean) => void)[] = [];
  await page.route(`**/rest/v1/${name}**`, async (route) => {
    if (route.request().method() !== method) return route.fallback();
    const ok = await new Promise<boolean>((resolve) => waiting.push(resolve));
    return ok ? route.fallback() : route.fulfill({ status: 503, json: { message: "Fixture failure" } });
  });
  return {
    held: () => waiting.length,
    /** Settles the oldest held request once there is one. */
    settle: async (ok: boolean) => {
      await expect.poll(() => waiting.length).toBeGreaterThan(0);
      waiting.shift()!(ok);
    },
  };
}

test("a queue drag that fails to save goes back to the order before the drag", async ({ page }) => {
  await startWithThree(page);
  // Nothing answers until the drag ends. Then every save fails, in the order it was sent.
  let release = () => {};
  let last = new Promise<void>((resolve) => (release = resolve));
  let open = 0;
  await page.route("**/rest/v1/queue**", (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    open++;
    last = last.then(async () => {
      const seen = page.waitForResponse((r) => r.request() === route.request());
      await route.fulfill({ status: 503, json: { message: "Fixture failure" } });
      await (await seen).finished();
      open--;
    });
    return last;
  });
  await dragRow(page, 0, 2);
  expect(await titles(page)).toEqual(["Second", "E2E", "Third"]);
  await page.mouse.up();
  release();
  await expect(page.getByText("Not saved", { exact: true })).toBeVisible();
  await expect.poll(() => open).toBe(0);
  await button(page, "OK").click();
  expect(await titles(page)).toEqual(["Third", "Second", "E2E"]);
});

test("two drags save one after the other, and a failed first one changes nothing", async ({ page }) => {
  await startWithThree(page);
  const writes = recordWrites(page);
  const saves = await gate(page, "POST", "queue");
  await dragRow(page, 0, 1);
  await page.mouse.up();
  await expect.poll(saves.held).toBe(1);
  await dragRow(page, 1, 2);
  await page.mouse.up();
  expect(await titles(page)).toEqual(["Second", "E2E", "Third"]);
  // The second waits its turn instead of racing the first.
  expect(writes("POST queue")).toHaveLength(1);
  await saves.settle(false);
  await button(page, "OK").click();
  expect(await titles(page)).toEqual(["Second", "E2E", "Third"]);
  const saved = response(page, "POST", "queue");
  await saves.settle(true);
  expect((await saved).ok()).toBe(true);
  await page.reload();
  await button(page, "Queue").click();
  await expect.poll(() => titles(page)).toEqual(["Second", "E2E", "Third"]);
});

test("a slow drag that does save can't put a logged album back in the queue", async ({ page }) => {
  await start(page);
  await queueBoth(page);
  const saves = await gate(page, "POST", "queue");
  await dragFirstPastSecond(page, "data-queue-row");
  await page.mouse.up();
  await expect.poll(saves.held).toBe(1);
  await page.getByRole("button", { name: new RegExp(FIRST) }).click();
  await button(page, "Actions").click();
  const logged = response(page, "POST", "entries");
  await button(page, "LISTENED").click();
  expect((await logged).ok()).toBe(true);
  const cleared = response(page, "DELETE", "queue");
  await page.waitForTimeout(300); // Time for a delete that doesn't wait to get ahead.
  await saves.settle(true);
  expect((await cleared).ok()).toBe(true);
  expect(await savedOrder(page, "queue")).toEqual(["second"]);
});

test("an album logged in the middle of a drag stays out of the queue when it ends", async ({ page }) => {
  await startWithThree(page);
  const logs = await gate(page, "POST", "entries");
  await page.getByRole("button", { name: new RegExp(FIRST) }).click();
  await button(page, "Actions").click();
  await button(page, "LISTENED").click();
  await expect.poll(logs.held).toBe(1);
  await page.getByRole("button", { name: "Close" }).click({ position: { x: 5, y: 5 } });
  await button(page, "Back").click();
  await dragRow(page, 0, 1);
  await logs.settle(true);
  await expect.poll(() => titles(page)).toEqual(["Second", "Third"]);
  const saved = response(page, "POST", "queue");
  await page.mouse.up();
  expect((await saved).ok()).toBe(true);
  expect(await titles(page)).toEqual(["Second", "Third"]);
  await page.reload();
  await button(page, "Queue").click();
  await expect.poll(() => titles(page)).toEqual(["Second", "Third"]);
});

test("LISTENED asks while cleared stars aren't saved yet, so a failure can't cost them", async ({ page }) => {
  await start(page);
  await openSheet(page);
  await dragStars(page);
  const rated = response(page, "POST", "entries");
  await page.mouse.up();
  expect((await rated).ok()).toBe(true);
  const edits = await gate(page, "PATCH", "entries");
  await stars(page).click({ position: { x: 2, y: 10 } });
  await expect.poll(edits.held).toBe(1);
  await button(page, "LISTENED").click();
  await expect(removal(page)).toBeVisible();
  await button(page, "Cancel").click();
  await edits.settle(false);
  await button(page, "OK").click();
  await expect.poll(() => filledStars(stars(page))).toBe(5);
});

test("LISTENED in a stale tab keeps a review written elsewhere", async ({ page, context }) => {
  await start(page);
  await openSheet(page);
  const logged = response(page, "POST", "entries");
  await button(page, "LISTENED").click();
  expect((await logged).ok()).toBe(true);
  // The other tab: same account, and it writes a review this one never sees.
  const other = await context.newPage();
  await other.route("https://coverartarchive.org/**", (route) => route.abort());
  await other.goto("/");
  await other.getByRole("button", { name: new RegExp(FIRST) }).click();
  await button(other, "Actions").click();
  await button(other, "Review or log").click();
  await other.getByRole("textbox").fill(REVIEW);
  const edited = response(other, "PATCH", "entries");
  await other.getByRole("button", { name: /^Save/ }).click();
  expect((await edited).ok()).toBe(true);
  await other.close();

  await button(page, "LISTENED").click();
  await expect(page.getByText("Entry kept", { exact: true })).toBeVisible();
  await button(page, "OK").click();
  // Now that it knows about the review, it asks.
  await button(page, "LISTENED").click();
  await expect(removal(page)).toBeVisible();
  const rows = await reloadRows(page, "entries");
  expect(rows).toEqual([expect.objectContaining({ review: REVIEW })]);
});

test("a second finger can't move, finish or start a drag, and leaving cancels it", async ({ page }) => {
  await startWithThree(page);
  const writes = recordWrites(page);
  const pointer = (type: string, init: object) =>
    page.evaluate(([t, i]) => window.dispatchEvent(new PointerEvent(t as string, i as object)), [type, init] as const);
  await dragRow(page, 0, 1);
  await pointer("pointermove", { pointerId: 7, clientX: 0, clientY: 2000 });
  expect(await titles(page)).toEqual(["Second", "Third", "E2E"]);
  await pointer("pointerup", { pointerId: 7 });
  await page
    .locator("[data-queue-row]")
    .nth(2)
    .getByTitle("Drag to reorder")
    .dispatchEvent("pointerdown", { pointerId: 7 });
  expect(await titles(page)).toEqual(["Second", "Third", "E2E"]);
  expect(writes("POST queue")).toEqual([]);
  // Leaves the queue while the pointer is still down.
  await button(page, "Diary").dispatchEvent("click");
  await expect(page.locator("[data-queue-row]")).toHaveCount(0);
  await page.mouse.up();
  await button(page, "Queue").click();
  await expect.poll(() => titles(page)).toEqual(["Third", "Second", "E2E"]);
  expect(writes("POST queue")).toEqual([]);
});

test("a second finger can't change the stars, and losing the pointer changes nothing", async ({ page }) => {
  await start(page);
  await openSheet(page);
  const writes = recordWrites(page);
  await dragStars(page);
  const box = (await stars(page).boundingBox())!;
  const second = { pointerId: 7, clientX: box.x + box.width * 0.3, clientY: box.y + 5, bubbles: true };
  await stars(page).dispatchEvent("pointermove", second);
  await stars(page).dispatchEvent("pointerup", second);
  expect(await filledStars(stars(page))).toBe(5);
  await stars(page).dispatchEvent("lostpointercapture", { pointerId: 1, bubbles: true });
  await expect.poll(() => filledStars(stars(page))).toBe(0);
  await page.mouse.up();
  const liked = response(page, "POST", "likes");
  await button(page, "LIKE").click();
  expect((await liked).ok()).toBe(true);
  expect(writes("POST entries")).toEqual([]);
});

test("an album logged while a drag is still saving stays out of the queue", async ({ page }) => {
  await start(page);
  await queueBoth(page);
  let fail = () => {};
  const held = new Promise<void>((resolve) => (fail = resolve));
  await page.route("**/rest/v1/queue**", async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    await held;
    await route.fulfill({ status: 503, json: { message: "Fixture failure" } });
  });
  await dragFirstPastSecond(page, "data-queue-row");
  await page.mouse.up();
  await page.getByRole("button", { name: new RegExp(FIRST) }).click();
  await button(page, "Actions").click();
  const logged = response(page, "POST", "entries");
  await button(page, "LISTENED").click();
  expect((await logged).ok()).toBe(true);
  const cleared = response(page, "DELETE", "queue");
  fail();
  expect((await cleared).ok()).toBe(true);
  await button(page, "OK").click();
  await page.getByRole("button", { name: "Close" }).click({ position: { x: 5, y: 5 } });
  await button(page, "Back").click();
  // Going back to the old order doesn't bring the album back with it.
  await expect.poll(() => shownOrder(page, "data-queue-row")).toEqual(["second"]);
  expect(await savedOrder(page, "queue")).toEqual(["second"]);
});

test("a list drag saves once on release, and goes back if that fails", async ({ page }) => {
  await start(page);
  await button(page, "Lists").click();
  await button(page, "New list").click();
  await page.getByPlaceholder("Sunday morning").fill("Fixture list");
  const made = response(page, "POST", "lists");
  await page.getByRole("button", { name: /^Create/ }).click();
  expect((await made).ok()).toBe(true);
  await page.getByRole("button", { name: /Fixture list/ }).click();
  for (const title of [FIRST, SECOND]) {
    await button(page, "Add to list").click();
    const added = response(page, "POST", "list_items");
    await searchAndPick(page, title);
    expect((await added).ok()).toBe(true);
  }
  const writes = recordWrites(page);
  await dragFirstPastSecond(page, "data-list-row");
  expect(writes("POST list_items")).toEqual([]);
  const saved = response(page, "POST", "list_items");
  await page.mouse.up();
  expect((await saved).ok()).toBe(true);
  expect(writes("POST list_items")).toHaveLength(1);

  await failWrites(page, "POST", "list_items");
  await dragFirstPastSecond(page, "data-list-row");
  await page.mouse.up();
  await button(page, "OK").click();
  expect(await shownOrder(page, "data-list-row")).toEqual(["second", "first"]);
  expect(await savedOrder(page, "list_items")).toEqual(["second", "first"]);
});

test("a favorites drag saves once on release, and goes back if that fails", async ({ page }) => {
  await start(page);
  for (const title of [FIRST, SECOND]) {
    await openSheet(page, title);
    const added = response(page, "POST", "favorites");
    await button(page, "Add to favorites").click();
    expect((await added).ok()).toBe(true);
    await button(page, "Back").click();
    // Picking from a search leaves the search underneath.
    await button(page, "Back").click();
  }
  await page.locator("button").first().click();
  const writes = recordWrites(page);
  await dragFirstPastSecond(page, "data-fav");
  expect(writes("POST favorites")).toEqual([]);
  const saved = response(page, "POST", "favorites");
  await page.mouse.up();
  expect((await saved).ok()).toBe(true);
  expect(writes("POST favorites")).toHaveLength(1);
  expect(await savedOrder(page, "favorites")).toEqual(["second", "first"]);

  await page.locator("button").first().click();
  await failWrites(page, "POST", "favorites");
  await dragFirstPastSecond(page, "data-fav");
  await page.mouse.up();
  await expect(page.getByText("Not saved", { exact: true })).toBeVisible();
  expect(await shownOrder(page, "data-fav")).toEqual(["second", "first"]);
});
