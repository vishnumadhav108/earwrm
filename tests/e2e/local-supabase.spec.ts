import type { Page } from "@playwright/test";
import { RELEASES, expect, filledStars, rowWithTitle, searchAndPick, test } from "./fixtures";

async function signUp(page: Page, email: string) {
  await page.goto("/login");
  await page.getByRole("button", { name: /Sign up/ }).click();
  await page.getByPlaceholder("you@example.com").fill(email);
  await page.getByPlaceholder("••••••••").fill("e2e-local-only-password");
  await page.getByRole("button", { name: "Create account" }).click();

  // Email confirmations are off on the local stack, so sign-up lands in the app.
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("button", { name: "Log a release" })).toBeVisible();
}

test("same local part on different domains reaches the diary twice", async ({ page }) => {
  const name = "e2e-" + crypto.randomUUID();
  await signUp(page, name + "@a.test");
  // The profile button shows the first initial of the display name.
  await page.getByRole("button", { name: "E", exact: true }).click();
  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await signUp(page, name + "@b.test");
});

/**
 * The real app against the local Supabase stack (not /demo): sign up, log an entry,
 * reload, and the entry is still there. This exercises the session cookie, the proxy,
 * RLS and the release cache write together. Each run signs up a new user, so it doesn't
 * depend on database state.
 */
test("sign up, log an entry, reload, and it's still there", async ({ page }) => {
  const email = `e2e-${Date.now()}-${Math.floor(Math.random() * 1e6)}@earwrm.test`;

  await signUp(page, email);
  await page.getByRole("button", { name: "Log a release" }).click();
  await searchAndPick(page, "E2E Test Album");
  await page.getByRole("button", { name: "Review or log" }).click();

  const picker = page.locator("div[style*='touch-action: none']").first();
  const box = (await picker.boundingBox())!;
  await page.mouse.click(box.x + (box.width * 2.75) / 5, box.y + box.height / 2); // 3 stars
  await page.getByRole("button", { name: "Save" }).first().click();

  const logged = page.getByText("E2E Test Album", { exact: true });
  await expect(logged).toBeVisible();
  // No "Not saved" dialog means every write reached the database.
  await expect(page.getByText("Not saved")).toHaveCount(0);

  await page.reload();
  await expect(logged).toBeVisible();
  expect(await filledStars(rowWithTitle(page, "E2E Test Album"))).toBe(3);
});

test("a failed queue save rolls back, then a retry persists once in the correct order", async ({ page }) => {
  await signUp(page, `queue-${crypto.randomUUID()}@earwrm.test`);
  const queue = page.getByRole("button", { name: "Queue", exact: true });
  const add = async (title: string) => {
    await page.getByRole("button", { name: "Add to queue" }).click();
    await searchAndPick(page, title);
  };
  const endpoint = "/rest/v1/queue";
  const [first, second] = RELEASES;
  await queue.click();
  // Reject just the first POST. All retries and reads use the real local backend.
  const failOnce = async (route: import("@playwright/test").Route) => {
    if (route.request().method() !== "POST") return route.fallback();
    await page.unroute("**/rest/v1/queue**", failOnce);
    await route.fulfill({ status: 503, json: { message: "Temporary queue write failure" } });
  };
  await page.route("**/rest/v1/queue**", failOnce);
  await add(first.title);
  await expect(page.getByText("Not saved", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "OK", exact: true }).click();
  await expect(page.getByText(first.title, { exact: true })).toHaveCount(0);

  for (const release of [first, second]) {
    const saved = page.waitForResponse(
      (r) => new URL(r.url()).pathname === endpoint && r.request().method() === "POST",
    );
    await add(release.title);
    expect((await saved).ok()).toBe(true);
    await expect(page.getByText(release.title, { exact: true })).toBeVisible();
  }

  const fresh = page.waitForResponse((r) => new URL(r.url()).pathname === endpoint && r.request().method() === "GET");
  await page.reload();
  const response = await fresh;
  expect(response.ok()).toBe(true);
  expect(await response.json()).toEqual([
    { release_id: second.id, position: 0 },
    { release_id: first.id, position: 1 },
  ]);
  await queue.click();
  const items = page.getByText(first.title, { exact: true }).or(page.getByText(second.title, { exact: true }));
  await expect(items).toHaveText([second.title, first.title]);
  await expect(page.getByText("Not saved", { exact: true })).toHaveCount(0);
});
