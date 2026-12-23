import { expect, type Page } from "@playwright/test";

/** The user `scripts/seed.ts` creates. */
const DEMO = "demo@example.com";

/** Sign in with the keyboard and land on the projects list. */
export async function signIn(page: Page) {
  await page.goto("/app/login");
  await page.getByLabel(/email/i).fill(DEMO);
  await page.getByLabel(/password/i).fill(DEMO);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/app\/projects$/);
}

/** `/demo` provisions the `demo` project; post one report to it as a visitor would. */
export async function submitReport(page: Page, text: string) {
  await page.request.get("/demo");
  const response = await page.request.post("/api/v1/feedback", {
    multipart: {
      project: "demo",
      kind: "issue",
      text,
      email: "reporter@example.com",
      url: "https://shop.example.com/cart",
    },
  });
  // No GitHub App here: the report is stored, its issue is not filed.
  expect(response.status()).toBe(202);
}
