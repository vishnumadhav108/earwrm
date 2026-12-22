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
  await stars(page).dispatchEvent("pointercancel");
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

test("a queue drag that fails to save goes back to the order before the drag", async ({ page }) => {
  const THIRD = "Third Fixture LP";
  const third = { ...RELEASES[0], id: "e2e00000-0000-4000-8000-000000000003", title: THIRD, initials: "TF" };
  await page.route("**/api/mb/search**", (route) => route.fulfill({ json: { results: [...RELEASES, third] } }));
  await page.route(`**/api/mb/release-group/${third.id}`, (route) =>
    route.fulfill({ json: { release: { ...third, label: "", blurb: null, blurbSource: null, tracks: ["One"] } } }),
  );
  await start(page);
  await queueBoth(page);
  await button(page, "Add to queue").click();
  const added = response(page, "POST", "queue");
  await searchAndPick(page, THIRD);
  expect((await added).ok()).toBe(true);
  const titles = () =>
    page
      .locator("[data-queue-row]")
      .evaluateAll((els) => els.map((el) => /Third|Second|E2E/.exec(el.textContent!)?.[0]));
  await expect.poll(titles).toEqual(["Third", "Second", "E2E"]);

  // Nothing answers until the drag ends. Then each save fails, in the order it was sent.
  const writes = recordWrites(page);
  let failed = 0;
  let release = () => {};
  let last = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/rest/v1/queue**", (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    last = last.then(async () => {
      await route.fulfill({ status: 503, json: { message: "Fixture failure" } });
      await page.waitForTimeout(100);
      failed++;
    });
    return last;
  });
  // Top to bottom, passing the middle row on the way.
  const rows = page.locator("[data-queue-row]");
  const [from, to] = [(await rows.nth(0).boundingBox())!, (await rows.nth(2).boundingBox())!];
  const grip = (await rows.nth(0).getByTitle("Drag to reorder").boundingBox())!;
  const [x, y] = [grip.x + grip.width / 2, grip.y + grip.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + to.y - from.y, { steps: 12 });
  expect(await titles()).toEqual(["Second", "E2E", "Third"]);
  await page.mouse.up();
  release();
  await expect(page.getByText("Not saved", { exact: true })).toBeVisible();
  await expect.poll(() => failed === writes("POST queue").length).toBe(true);
  await button(page, "OK").click();
  expect(await titles()).toEqual(["Third", "Second", "E2E"]);
});

test("a drag that fails late neither undoes nor outlasts a newer one", async ({ page }) => {
  await start(page);
  await queueBoth(page);
  // The first save waits, then fails. The second is real.
  let fail = () => {};
  const held = new Promise<void>((resolve) => (fail = resolve));
  let first = true;
  await page.route("**/rest/v1/queue**", async (route) => {
    if (!first || route.request().method() !== "POST") return route.fallback();
    first = false;
    await held;
    await route.fulfill({ status: 503, json: { message: "Fixture failure" } });
  });
  await dragFirstPastSecond(page, "data-queue-row");
  await page.mouse.up();
  expect(await shownOrder(page, "data-queue-row")).toEqual(["first", "second"]);
  await dragFirstPastSecond(page, "data-queue-row");
  await page.mouse.up();
  expect(await shownOrder(page, "data-queue-row")).toEqual(["second", "first"]);
  const saved = page.waitForResponse((r) => r.request().method() === "POST" && table(r) === "queue" && r.ok());
  fail();
  await saved;
  await button(page, "OK").click();
  expect(await shownOrder(page, "data-queue-row")).toEqual(["second", "first"]);
  expect(await savedOrder(page, "queue")).toEqual(["second", "first"]);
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
  const cleared = response(page, "DELETE", "queue");
  await button(page, "LISTENED").click();
  expect((await cleared).ok()).toBe(true);
  fail();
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
