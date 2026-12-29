import { setupClerkTestingToken } from "@clerk/testing/playwright";
import { expect, test } from "@playwright/test";

test("signs in with an email and password", async ({ page }) => {
  // Lets the form past Clerk's bot detection. It doesn't sign anyone in.
  await setupClerkTestingToken({ page });

  await page.goto("/sign-in");
  await page.getByLabel("Username or Email").fill(process.env.USER_EMAIL!);
  // exact, because the "Show password" button's label also contains "password"
  await page
    .getByLabel("Password", { exact: true })
    .fill(process.env.PASSWORD!);
  await page.getByRole("button", { name: "Sign In" }).click();

  // Back on the home page, with the signed-in header
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("link", { name: "Profile" })).toBeVisible();

  // The server accepts the session too
  const list = await page.request.get("/api/my-list");
  expect(list.status()).toBe(200);
});
