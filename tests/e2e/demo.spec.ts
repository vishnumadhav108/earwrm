import {
  BLURB,
  expect,
  filledStars,
  openDemo,
  rowAction,
  rowWithTitle,
  searchAndPick,
  swipeOpen,
  swipeRow,
  test,
  WIKIPEDIA_SOURCE,
} from "./fixtures";

/** Clicks a 0-5 star picker at the position for `stars` whole stars. */
async function rate(page: import("@playwright/test").Page, stars: number) {
  const picker = page.locator("div[style*='touch-action: none']").first();
  const box = await picker.boundingBox();
  if (!box) throw new Error("star picker not visible");
  await page.mouse.click(box.x + (box.width * (stars - 0.25)) / 5, box.y + box.height / 2);
}

test("log an album with a rating, and it shows at the top of the diary", async ({ page }) => {
  await openDemo(page);
  const previousTop = page.getByText("In Rainbows", { exact: true });
  await expect(previousTop).toBeVisible();

  await page.getByRole("button", { name: "Log a release" }).click();
  await searchAndPick(page, "E2E Test Album");
  await page.getByRole("button", { name: "Review or log" }).click();
  await expect(page.getByText("New log")).toBeVisible();
  await rate(page, 4);
  await page.getByRole("button", { name: "Save" }).first().click();

  const logged = page.getByText("E2E Test Album", { exact: true });
  await expect(logged).toBeVisible();
  const [a, b] = [await logged.boundingBox(), await previousTop.boundingBox()];
  expect(a!.y, "the new entry is above the previous top entry").toBeLessThan(b!.y);
  expect(await filledStars(rowWithTitle(page, "E2E Test Album"))).toBe(4);
});

test("add an album to the queue, then remove it", async ({ page }) => {
  await openDemo(page);
  await page.getByRole("button", { name: "Queue" }).click();
  await page.getByRole("button", { name: "Add to queue" }).click();
  await searchAndPick(page, "Second Fixture EP");

  const item = page.getByText("Second Fixture EP", { exact: true });
  await expect(item).toBeVisible();

  await swipeOpen(page, swipeRow(page, "Second Fixture EP"));
  await rowAction(page, "Second Fixture EP", "DELETE").click();
  await expect(item).toHaveCount(0);
});

test("create a list, add an album to it, then delete the list", async ({ page }) => {
  await openDemo(page);
  await page.getByRole("button", { name: "Lists" }).click();
  await page.getByRole("button", { name: "New list" }).click();
  await page.getByPlaceholder("Sunday morning").fill("E2E list");
  await page.getByRole("button", { name: "Create" }).click();

  const listTitle = page.getByText("E2E list", { exact: true });
  await expect(listTitle).toBeVisible();
  await listTitle.click();
  await page.getByRole("button", { name: "Add to list" }).click();
  await searchAndPick(page, "E2E Test Album");
  await expect(page.getByText("E2E Test Album", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Back" }).click();
  await expect(listTitle).toBeVisible();
  await swipeOpen(page, swipeRow(page, "E2E list"));
  await rowAction(page, "E2E list", "DELETE").click();
  await expect(page.getByText("Delete this list?")).toBeVisible();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(listTitle).toHaveCount(0);
});

/** Adds a fixture release to the queue and opens its release screen from there. */
async function openReleaseFromQueue(page: import("@playwright/test").Page, title: string) {
  await openDemo(page);
  await page.getByRole("button", { name: "Queue" }).click();
  await page.getByRole("button", { name: "Add to queue" }).click();
  await searchAndPick(page, title);
  await page.getByRole("button", { name: new RegExp(title) }).click();
  // The tracklist and label arrive with the detail lookup; wait for them so "absent" assertions are meaningful.
  await expect(page.getByText("Fixture Records")).toBeVisible();
}

test("a release screen credits the Wikipedia blurb and links the article and the licence", async ({ page }) => {
  await openReleaseFromQueue(page, "E2E Test Album");
  await expect(page.getByText(BLURB)).toBeVisible();

  const article = page.getByRole("link", { name: "From Wikipedia" });
  await expect(article).toHaveAttribute("href", WIKIPEDIA_SOURCE.url);
  await expect(article).toHaveAttribute("target", "_blank");
  await expect(article).toHaveAttribute("rel", /noopener/);
  await expect(article).toHaveAttribute("rel", /noreferrer/);

  const licence = page.getByRole("link", { name: "CC BY-SA 4.0" });
  await expect(licence).toHaveAttribute("href", "https://creativecommons.org/licenses/by-sa/4.0/");
  await expect(licence).toHaveAttribute("target", "_blank");
  await expect(licence).toHaveAttribute("rel", /noopener/);

  await expect(page.getByText("Excerpt", { exact: true })).toBeVisible();

  await article.focus();
  await page.keyboard.press("Tab");
  await expect(licence).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(article).toBeFocused();
});

test("a release whose blurb has no source shows neither the blurb nor the credit", async ({ page }) => {
  await openReleaseFromQueue(page, "Second Fixture EP");
  await expect(page.getByText(BLURB)).toHaveCount(0);
  await expect(page.getByRole("link", { name: "From Wikipedia" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "CC BY-SA 4.0" })).toHaveCount(0);
});

// Opt in locally. Only deterministic demo content may be captured, never signed-in pages.
if (process.env.EARWRM_UI_EVIDENCE === "1" && !process.env.CI) {
  for (const width of [390, 768, 1440]) {
    test.describe("Release layout at " + width, () => {
      test.use({
        viewport: { width, height: width === 390 ? 844 : 900 },
        isMobile: width === 390,
        hasTouch: width !== 1440,
      });
      test("demo credit fits the release page", async ({ page }, info) => {
        await openReleaseFromQueue(page, "E2E Test Album");
        await page.evaluate(async () => {
          await document.fonts.ready;
        });
        const article = page.getByRole("link", { name: "From Wikipedia", exact: true });
        const licence = page.getByRole("link", { name: "CC BY-SA 4.0", exact: true });
        await article.scrollIntoViewIfNeeded();
        for (const link of [article, licence]) await expect(link).toBeInViewport({ ratio: 0.99 });
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        await page.screenshot({ path: info.outputPath("release-" + width + ".png"), animations: "disabled" });
      });
    });
  }
}
