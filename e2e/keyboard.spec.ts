import type { Locator, Page } from "@playwright/test";
import { day, expect, prefs, test } from "./helpers";

/** Moves with Tab alone, as a keyboard user would, and checks that focus can be seen. */
async function tabTo(page: Page, target: Locator) {
  for (let i = 0; i < 90; i++) {
    if (await target.evaluate((e) => e === document.activeElement).catch(() => false)) {
      expect(await target.evaluate((e) => { const s = getComputedStyle(e), p = e.closest("label") && getComputedStyle(e.closest("label")!); return s.outlineStyle !== "none" || (p && p.outlineStyle !== "none"); }), "focus is visible").toBeTruthy();
      return;
    }
    await page.keyboard.press("Tab");
  }
  throw new Error(`Could not reach ${target} with Tab`);
}
const press = async (page: Page, target: Locator) => { await tabTo(page, target); await page.keyboard.press("Enter"); };

test("books a ticket with the keyboard alone", async ({ page }) => {
  test.setTimeout(75_000);
  await prefs(page, { screenReader: true });
  await page.goto("/search");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  await tabTo(page, page.getByLabel("From")); await page.keyboard.type("Chennai");
  await tabTo(page, page.getByLabel("To", { exact: true })); await page.keyboard.type("Bengaluru");
  const [y, m, d] = day().iso.split("-");
  await tabTo(page, page.getByLabel("Travel date")); await page.keyboard.type(`${m}${d}${y}`);
  await press(page, page.getByRole("button", { name: "Find buses" }));
  await page.waitForURL("**/book/results");
  await press(page, page.getByRole("button", { name: /^Choose option 2,/ }));
  await page.waitForURL("**/book/points");
  await tabTo(page, page.getByRole("group", { name: "Boarding point" }).getByRole("radio").first()); await page.keyboard.press("Space");
  await tabTo(page, page.getByRole("group", { name: "Dropping point" }).getByRole("radio").first()); await page.keyboard.press("Space"); await page.keyboard.press("ArrowDown");
  await press(page, page.getByRole("button", { name: "Confirm stops" }));
  await page.waitForURL("**/book/seats");
  const seat = page.locator('.seat[tabindex="0"]').first();
  await tabTo(page, seat); await page.keyboard.press("ArrowDown"); await page.keyboard.press("ArrowUp"); await page.keyboard.press("Enter");
  await expect(page.locator('.seat[aria-pressed="true"]')).toHaveCount(1);
  await expect(page.locator('.seat[aria-pressed="true"]')).toBeFocused();
  await press(page, page.getByRole("button", { name: /^Hold/ }));
  await page.waitForURL("**/book/passengers");
  await tabTo(page, page.getByLabel("Full name")); await page.keyboard.type("Asha Rao");
  await tabTo(page, page.getByLabel("Age", { exact: true })); await page.keyboard.type("41");
  if (await page.getByRole("radio", { name: "Female" }).count()) { await tabTo(page, page.getByRole("radio", { name: "Female" })); await page.keyboard.press("Space"); }
  await tabTo(page, page.getByLabel("Mobile number")); await page.keyboard.type("9876543210");
  const id = page.getByLabel("Government ID number"); if (await id.count()) { await tabTo(page, id); await page.keyboard.type("ABCD1234"); }
  await press(page, page.getByRole("button", { name: "Continue to review" }));
  await page.waitForURL("**/book/summary");
  await press(page, page.getByRole("button", { name: "Continue to payment" }));
  await page.waitForURL("**/book/payment");
  await press(page, page.getByRole("button", { name: /^Pay ₹/ }));
  await expect(page.getByRole("heading", { name: "Demo payment" })).toBeFocused();
  await press(page, page.getByRole("button", { name: "Approve demo payment" }));
  await page.waitForURL("**/book/confirmation/**");
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
});
