import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

test("a signed-out visitor is sent to the login page", async ({ page }) => {
  await page.goto("/app/projects");
  await expect(page).toHaveURL(/\/app\/login/);
  await expect(page.getByRole("heading", { name: /welcome back/i })).toBeVisible();
});

test("signs in with email and password", async ({ page }) => {
  await signIn(page);
  await expect(page.getByRole("heading", { name: "Projects" })).toBeVisible();
});

test("wrong credentials show an error and stay on the login page", async ({ page }) => {
  await page.goto("/app/login");
  await page.getByLabel(/email/i).fill("wrong@example.com");
  await page.getByLabel(/password/i).fill("wrongpassword");
  await page.getByRole("button", { name: "Sign In", exact: true }).click();
  await expect(page.getByText("Invalid email or password.")).toBeVisible();
  await expect(page).toHaveURL(/\/app\/login/);
});

test("a deployment without users opens the first-account form", async ({ page }) => {
  await page.route("**/api/v1/auth/setup", (route) =>
    route.fulfill({ json: { success: true, data: { needsSetup: true } } }),
  );
  await page.goto("/app");
  await expect(page).toHaveURL(/\/app\/setup$/);
  await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();
});
