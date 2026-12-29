import { clerk } from "@clerk/testing/playwright";
import test, { expect } from "@playwright/test";

test("adds an anime to the list and removes it again", async ({ page }) => {
  await page.goto("/");
  await clerk.signIn({ page, emailAddress: process.env.USER_EMAIL! });
  await page.goto("/");

  await expect(
    page.getByRole("heading", { level: 1, name: "WEEKLY PREMIERES" }),
  ).toBeVisible();
  const first = page.locator('a[href^="/anime/"]').first();
  await first.click();
  await expect(page).toHaveURL(/\/anime\/\d+/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  await page
    .getByRole("button", {
      name: "Add to Watchlist",
    })
    .click();
  await page
    .getByRole("button", {
      name: "Add to My List",
    })
    .click();
  await expect(
    page.getByRole("button", { name: "Edit My List" }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Edit My List" }).click();
  await page.getByRole("button", { name: "Remove from list" }).click();
  await page.getByRole("button", { name: "Remove", exact: true }).click();

  await expect(
    page.getByRole("button", { name: "Add to Watchlist" }),
  ).toBeVisible();
});
