import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("landing, legal pages and fixture insight flow are usable", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/Sovereign Lens/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("digital life");
  await expect(page.getByRole("heading", { name: /One creator identity/ })).toBeVisible();
  await expect(page.getByText("0x078C759c7ca71F9b402f6A8344a03100341fA188")).toBeVisible();
  await expect(page.getByRole("link", { name: "Verify both signatures" })).toHaveAttribute("href", "/creator-proof");

  // @axe-core/playwright currently types against the SDK's older compatible playwright-core.
  const landingA11y = await new AxeBuilder({ page: page as never })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(landingA11y.violations.filter(({ impact }) => impact === "critical" || impact === "serious")).toEqual([]);

  await page.getByRole("button", { name: "Explore demo" }).click();
  // The first local run may compile the fixture API routes on demand.
  await expect(page.getByText(/6 signals · 3 periods/)).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText("Software & AI").first()).toBeVisible();

  await page.getByRole("button", { name: "Delete my profile" }).click();
  await expect(page.getByRole("status")).toContainText("cleared");
  await expect(page.getByRole("button", { name: "Export profile" })).toBeDisabled();

  for (const path of ["/privacy", "/terms", "/support"]) {
    await page.goto(path);
    await expect(page.locator("main h1")).toBeVisible();
  }
});

test("creator proof is public, accessible and pending before the owner signs", async ({ page }) => {
  await page.goto("/creator-proof");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("creator declaration you can verify");
  await expect(page.getByText("0x078C759c7ca71F9b402f6A8344a03100341fA188")).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign creator attestation" })).toBeVisible();
  const a11y = await new AxeBuilder({ page: page as never })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(a11y.violations.filter(({ impact }) => impact === "critical" || impact === "serious")).toEqual([]);
});
