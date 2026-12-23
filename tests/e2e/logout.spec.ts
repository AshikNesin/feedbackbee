import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

test("logging out ends the session", async ({ page }) => {
  await signIn(page);
  await page
    .getByRole("button", { name: /demo user/i })
    .last()
    .click();
  await page.getByRole("menuitem", { name: /log out/i }).click();
  await expect(page).toHaveURL(/\/app\/login/);

  await page.goto("/app/projects");
  await expect(page).toHaveURL(/\/app\/login/);
});
