import { test, expect } from "@playwright/test";

test("returns a 404 for an anime that isn't in the catalog", async ({
  request,
}) => {
  const response = await request.get("/anime/999999999");
  expect(response.status()).toBe(404);
});

test("opens an anime's page from the schedule", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { level: 1, name: "WEEKLY PREMIERES" }),
  ).toBeVisible();
  const firstCard = page.locator('a[href^="/anime/"]').first();
  await firstCard.click();
  await expect(page).toHaveURL(/\/anime\/\d+/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});
