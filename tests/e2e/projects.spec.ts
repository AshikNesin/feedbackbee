import { expect, test } from "@playwright/test";
import { signIn, submitReport } from "./helpers";

const REPOS = ["octo-example/alpha", "octo-example/beta"];

test.beforeEach(async ({ page }) => {
  await page.route("**/api/v1/github/repositories**", (route) =>
    route.fulfill({
      json: {
        success: true,
        data: REPOS.map((fullName) => ({ fullName, installationId: 1, private: false })),
      },
    }),
  );
  await signIn(page);
});

test("the new project form picks a repository by keyboard", async ({ page }) => {
  let created: unknown;
  await page.route("**/api/v1/projects", (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    created = route.request().postDataJSON();
    return route.fulfill({
      status: 503,
      json: { success: false, error: { code: "SERVICE_UNAVAILABLE", message: "No GitHub App" } },
    });
  });
  await page.getByRole("button", { name: "New project" }).first().click();
  const dialog = page.getByRole("dialog", { name: "New project" });
  await expect(dialog.getByLabel("Name")).toBeFocused();
  await page.keyboard.type("My shop");
  await expect(dialog.getByLabel("Project id")).toHaveValue("my-shop");

  await dialog.getByRole("button", { name: "Create project" }).click();
  await expect(dialog.getByText("Choose an accessible GitHub repository.")).toBeVisible();

  await dialog.getByLabel("GitHub repo").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("option")).toHaveCount(REPOS.length);
  await page.keyboard.type("beta");
  await expect(page.getByRole("option")).toHaveCount(1);
  await page.keyboard.press("Enter");
  await expect(dialog.getByLabel("GitHub repo")).toContainText("octo-example/beta");
  await expect(dialog).toBeVisible();

  await dialog.getByRole("button", { name: "Create project" }).click();
  await expect(dialog.getByText("No GitHub App")).toBeVisible();
  expect(created).toEqual({ name: "My shop", slug: "my-shop", githubRepo: "octo-example/beta" });

  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(/\/app\/projects$/);
});

test("a report opens in the inbox and filters by status", async ({ page }) => {
  const text = `Checkout does nothing ${Date.now()}`;
  await submitReport(page, text);
  await page.goto("/app/projects/demo");
  await page.getByRole("button", { name: new RegExp(text) }).click();
  await expect(page).toHaveURL(/feedback=/);
  await expect(page.getByText(/Couldn't create the GitHub issue/)).toBeVisible();

  await page.getByRole("combobox", { name: "Filter by status" }).click();
  await page.getByRole("option", { name: "Done" }).click();
  await expect(page.getByText(text)).toBeHidden();
});

test("Back closes project settings, which keep the form on a failed save", async ({ page }) => {
  await page.request.get("/demo");
  await page.goto("/app/projects/demo");
  const dialog = page.getByRole("dialog");
  const settings = page.getByRole("button", { name: "Project settings" });

  await settings.click();
  await expect(dialog).toBeVisible();
  await page.goBack();
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(/\/app\/projects\/demo$/);

  // Saving checks the repository, and there is no GitHub App here.
  await settings.click();
  await dialog.getByLabel("Name", { exact: true }).fill("Renamed");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog.getByText(/Connect a GitHub App/)).toBeVisible();
  await expect(dialog.getByLabel("Name", { exact: true })).toHaveValue("Renamed");
});

test("deleting a project asks first, then returns to the list", async ({ page }) => {
  await page.request.get("/demo");
  await page.goto("/app/projects/demo");
  await page.getByRole("button", { name: "Project settings" }).click();
  await page.getByRole("button", { name: "Delete project" }).click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: /delete/i })
    .click();
  await expect(page).toHaveURL(/\/app\/projects$/);
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page.getByRole("link", { name: /octocat\/hello-world/ })).toBeHidden();
});

test("the setup dialog shows the embed snippet", async ({ page }) => {
  await page.request.get("/demo");
  await page.goto("/app/projects/demo");
  const setup = page.getByRole("button", { name: "Setup", exact: true }).first();
  await setup.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText('data-project="demo"').first()).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(setup).toBeFocused();
});

test("the command menu navigates by keyboard", async ({ page }) => {
  await page.keyboard.press("ControlOrMeta+k");
  await expect(page.getByPlaceholder(/type a command/i)).toBeFocused();
  await page.keyboard.type("settings");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/app\/settings/);
  await expect(page.getByRole("dialog")).toBeHidden();
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test("the sidebar opens and closes as a drawer", async ({ page }) => {
    await page.getByRole("button", { name: "Toggle sidebar" }).click();
    const drawer = page.getByRole("complementary");
    await expect(drawer).toBeInViewport();
    await drawer.getByRole("button", { name: "Close sidebar" }).click();
    await expect(drawer).not.toBeInViewport();
  });
});
