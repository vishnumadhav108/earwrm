import type { Page, Request, Route } from "@playwright/test";
import { RELEASES, expect, filledStars, rowWithTitle, searchAndPick, test } from "./fixtures";

/**
 * What the diary does when a save partly or wholly fails, against the real local backend.
 * Only the failing request is faked. Every retry, reload and read is real.
 */

const TITLE = RELEASES[0].title;
const REVIEW = "Keep this sentence.";

/** A zone whose calendar date differs from UTC's right now, whatever time the test runs. */
const OFF_UTC_ZONE = new Date().getUTCHours() < 12 ? "Etc/GMT+12" : "Pacific/Kiritimati";
const dateIn = (timeZone: string) => new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date());

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const table = (r: { url(): string }) => new URL(r.url()).pathname.replace("/rest/v1/", "");
const response = (page: Page, method: string, name: string) =>
  page.waitForResponse((r) => r.request().method() === method && table(r) === name);

/** A new user, and an album id nobody has saved, so its catalog row has to be written first. */
async function start(page: Page) {
  Object.assign(RELEASES[0], { id: crypto.randomUUID() });
  await page.goto("/login");
  await page.getByRole("button", { name: /Sign up/ }).click();
  await page.getByPlaceholder("you@example.com").fill(`save-${crypto.randomUUID()}@earwrm.test`);
  await page.getByPlaceholder("••••••••").fill("e2e-local-only-password");
  await button(page, "Create account").click();
  await expect(button(page, "Log a release")).toBeVisible();
}

/** Counts writes the app attempts, by "METHOD table". */
function countWrites(page: Page) {
  const seen: Record<string, number> = {};
  page.on("request", (r: Request) => {
    if (!r.url().includes("/rest/v1/") || r.method() === "GET") return;
    const key = `${r.method()} ${table(r)}`;
    seen[key] = (seen[key] ?? 0) + 1;
  });
  return (key: string) => seen[key] ?? 0;
}

/** Fails every `method` request to `name` until the returned function is called. */
async function failWrites(page: Page, method: string, name: string) {
  const pattern = `**/rest/v1/${name}**`;
  const handler = (route: Route) =>
    route.request().method() === method
      ? route.fulfill({ status: 503, json: { message: "Fixture failure" } })
      : route.fallback();
  await page.route(pattern, handler);
  return () => page.unroute(pattern, handler);
}

/** Sets three stars and a review on the open rating screen. */
async function fillRating(page: Page) {
  const box = (await page.locator("div[style*='touch-action: none']").first().boundingBox())!;
  await page.mouse.click(box.x + (box.width * 2.75) / 5, box.y + box.height / 2);
  await page.locator("textarea").fill(REVIEW);
}

/** The rating screen is still open with everything that was typed. */
async function expectInputKept(page: Page) {
  await expect(page.locator("textarea")).toHaveValue(REVIEW);
  const picker = page.locator("div[style*='touch-action: none']").first();
  expect(await filledStars(picker)).toBe(3);
}

/** Reloads and returns the rows the server really has. */
async function reloadRows(page: Page) {
  const reads = ["entries", "queue"].map((name) => response(page, "GET", name));
  await page.reload();
  const [entries, queue] = await Promise.all(reads.map(async (r) => (await r).json()));
  return { entries, queue };
}

async function queueAlbum(page: Page) {
  await button(page, "Queue").click();
  await button(page, "Add to queue").click();
  const queued = response(page, "POST", "queue");
  await searchAndPick(page, TITLE);
  expect((await queued).ok()).toBe(true);
}

async function rateFromQueue(page: Page) {
  await page.getByRole("button", { name: new RegExp(TITLE) }).click();
  await button(page, "Actions").click();
  await button(page, "Review or log").click();
  await fillRating(page);
}

test("an album whose details never saved is not logged, and the typed review survives to a retry", async ({ page }) => {
  await start(page);
  const writes = countWrites(page);
  const restore = await failWrites(page, "POST", "releases");
  await button(page, "Log a release").click();
  const failed = response(page, "POST", "releases");
  await searchAndPick(page, TITLE);
  await (await failed).finished();
  await button(page, "Review or log").click();
  await fillRating(page);
  await button(page, "Save").click();

  await expect(page.getByText("Not saved", { exact: true })).toBeVisible();
  await expect(page.getByText(/release details never reached/)).toBeVisible();
  expect(writes("POST entries")).toBe(0);
  await button(page, "OK").click();
  await expectInputKept(page);

  await restore();
  await button(page, "Save").click();
  await expect(page.locator("textarea")).toHaveCount(0);
  await expect(page.getByText(TITLE, { exact: true })).toBeVisible();
  expect(writes("POST entries")).toBe(1);

  const { entries } = await reloadRows(page);
  expect(entries).toHaveLength(1);
  expect(entries[0]).toMatchObject({ release_id: RELEASES[0].id, rating: 3, review: REVIEW });
  await expect(page.getByText(TITLE, { exact: true })).toHaveCount(1);
  expect(await filledStars(rowWithTitle(page, TITLE))).toBe(3);
});

test("Save waits for album details still in flight, then keeps the review when they fail", async ({ page }) => {
  await start(page);
  const writes = countWrites(page);
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/rest/v1/releases**", async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    await held;
    await route.fulfill({ status: 503, json: { message: "Fixture failure" } });
  });
  await button(page, "Log a release").click();
  await searchAndPick(page, TITLE);
  await button(page, "Review or log").click();
  await fillRating(page);
  await button(page, "Save").click();

  // The result isn't known yet, so the screen says so and can't be submitted twice.
  await expect(button(page, "Saving…").first()).toBeDisabled();
  await expect(page.locator("textarea")).toHaveValue(REVIEW);
  release();
  await expect(page.getByText("Not saved", { exact: true })).toBeVisible();
  await button(page, "OK").click();
  await expectInputKept(page);
  expect(writes("POST entries")).toBe(0);
});

test("a diary save whose reply is lost can be retried without a duplicate or a new date", async ({ page }) => {
  await start(page);
  await button(page, "Log a release").click();
  await searchAndPick(page, TITLE);
  await button(page, "Review or log").click();
  await fillRating(page);
  // The row is really written, but the app never hears back.
  await page.route(
    "**/rest/v1/entries**",
    async (route) => {
      await route.fetch();
      await route.abort("connectionreset");
    },
    { times: 1 },
  );
  await button(page, "Save").click();
  await expect(page.getByText("Not saved", { exact: true })).toBeVisible();
  await button(page, "OK").click();
  await expectInputKept(page);

  await page.locator("textarea").fill("Second attempt.");
  await button(page, "Save").click();
  await expect(page.locator("textarea")).toHaveCount(0);
  await expect(page.getByText("Not saved", { exact: true })).toHaveCount(0);
  const { entries } = await reloadRows(page);
  expect(entries).toHaveLength(1);
  expect(entries[0]).toMatchObject({ rating: 3, review: "Second attempt." });
});

test("a failed edit keeps the typed text and leaves the saved entry alone", async ({ page }) => {
  await start(page);
  await button(page, "Log a release").click();
  await searchAndPick(page, TITLE);
  await button(page, "Review or log").click();
  await fillRating(page);
  await button(page, "Save").click();
  await expect(page.locator("textarea")).toHaveCount(0);

  await page.getByRole("button", { name: new RegExp(TITLE) }).click();
  await button(page, "Actions").click();
  await button(page, "Edit review or log").click();
  await page.locator("textarea").fill("An edit that fails.");
  await failWrites(page, "POST", "entries");
  await button(page, "Save").click();
  await expect(page.getByText("Not saved", { exact: true })).toBeVisible();
  await button(page, "OK").click();
  await expect(page.locator("textarea")).toHaveValue("An edit that fails.");

  const { entries } = await reloadRows(page);
  expect(entries).toHaveLength(1);
  expect(entries[0]).toMatchObject({ rating: 3, review: REVIEW });
});

test("a failed queue cleanup keeps the diary entry and retries only the cleanup", async ({ page }) => {
  await start(page);
  await queueAlbum(page);
  const writes = countWrites(page);
  const restore = await failWrites(page, "DELETE", "queue");
  await rateFromQueue(page);
  await button(page, "Save").click();

  await expect(page.getByText("Still in your queue", { exact: true })).toBeVisible();
  await expect(page.getByText(/saved to your diary/)).toBeVisible();
  await expect(page.getByText("Not saved", { exact: true })).toHaveCount(0);
  // Behind the message, both halves are shown as they really are.
  await expect(page.getByText(TITLE, { exact: true })).toBeVisible();
  expect(await filledStars(rowWithTitle(page, TITLE))).toBe(3);

  // A retry that fails again says so again, and never repeats the diary write.
  await button(page, "Try again").click();
  await expect.poll(() => writes("DELETE queue")).toBe(2);
  await expect(page.getByText("Still in your queue", { exact: true })).toBeVisible();

  await restore();
  const cleaned = response(page, "DELETE", "queue");
  await button(page, "Try again").click();
  expect((await cleaned).ok()).toBe(true);
  await expect(page.getByText("Still in your queue", { exact: true })).toHaveCount(0);
  expect(writes("POST entries")).toBe(1);

  const { entries, queue } = await reloadRows(page);
  expect(entries).toHaveLength(1);
  expect(entries[0]).toMatchObject({ rating: 3, review: REVIEW });
  expect(queue).toEqual([]);
});

test("declining the cleanup retry leaves the album in both places, before and after a reload", async ({ page }) => {
  await start(page);
  await queueAlbum(page);
  await failWrites(page, "DELETE", "queue");
  await rateFromQueue(page);
  await button(page, "Save").click();
  await button(page, "Leave it").click();
  await expect(page.getByText(TITLE, { exact: true })).toBeVisible();
  await button(page, "Queue").click();
  await expect(page.getByText(TITLE, { exact: true })).toBeVisible();

  const { entries, queue } = await reloadRows(page);
  expect(entries).toHaveLength(1);
  expect(queue).toEqual([{ release_id: RELEASES[0].id, position: 0 }]);
});

test.describe("when the local date isn't the UTC date", () => {
  test.use({ timezoneId: OFF_UTC_ZONE });

  test("a new entry gets the local date, and an edit elsewhere keeps it", async ({ page, browser, baseURL }) => {
    await start(page);
    await button(page, "Log a release").click();
    await searchAndPick(page, TITLE);
    await button(page, "Review or log").click();
    await fillRating(page);
    const expected = dateIn(OFF_UTC_ZONE);
    expect(expected).not.toBe(dateIn("UTC"));
    await button(page, "Save").click();
    await expect(page.locator("textarea")).toHaveCount(0);
    const created = await reloadRows(page);
    expect(created.entries).toHaveLength(1);
    expect(created.entries[0].logged_on).toBe(expected);

    // The same account in a zone where today is a different day.
    const context = await browser.newContext({
      baseURL,
      timezoneId: "UTC",
      storageState: await page.context().storageState(),
    });
    await context.route("**/*", (route) =>
      ["127.0.0.1", "localhost"].includes(new URL(route.request().url()).hostname)
        ? route.fallback()
        : route.abort("blockedbyclient"),
    );
    const other = await context.newPage();
    await other.route("**/api/mb/**", (route) => route.fulfill({ status: 503, json: {} }));
    await other.goto("/");
    await other.getByRole("button", { name: new RegExp(TITLE) }).click();
    await button(other, "Actions").click();
    await button(other, "Edit review or log").click();
    await other.locator("textarea").fill("Edited on another day.");
    await button(other, "Save").click();
    await expect(other.locator("textarea")).toHaveCount(0);
    const edited = await reloadRows(other);
    expect(edited.entries).toHaveLength(1);
    expect(edited.entries[0]).toMatchObject({ review: "Edited on another day.", logged_on: expected });
    await context.close();
  });
});
