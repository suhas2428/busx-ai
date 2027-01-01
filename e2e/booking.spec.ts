import { axe, day, expect, fillPassengers, payDemo, prefs, sayTyped, searchForm, test, toPassengers } from "./helpers";

test("books by typed conversation, then cancels, with every screen passing axe", async ({ page }) => {
  test.setTimeout(75_000);
  await prefs(page, { language: null, screenReader: true });
  await page.goto("/");
  await axe(page, "home");
  await page.getByRole("link", { name: "Assistant" }).first().click(); await page.waitForURL("**/assistant");
  await expect(page.getByText("Which language would you prefer").first()).toBeVisible();
  await axe(page, "assistant");
  await sayTyped(page, "English");
  await sayTyped(page, `Chennai to Bengaluru on ${day().words} at night for one person`);
  await expect(page.getByText("travelling from Chennai to Bengaluru").first()).toBeVisible();
  await sayTyped(page, "yes"); await sayTyped(page, "yes"); await sayTyped(page, "any bus"); await sayTyped(page, "no");
  await page.waitForURL("**/book/results"); await axe(page, "results");
  await page.getByRole("link", { name: /^Details for option 1/ }).click();
  await page.waitForURL("**/book/bus/**"); await axe(page, "bus details");
  await page.getByRole("button", { name: "Choose this bus" }).click();
  await page.waitForURL("**/book/points"); await axe(page, "stops");
  await sayTyped(page, "the first one"); await sayTyped(page, "2");
  await expect(page.getByRole("group", { name: "Dropping point" }).getByRole("radio").nth(1)).toBeChecked();
  await sayTyped(page, "yes");
  await page.waitForURL("**/book/seats"); await axe(page, "seats");
  await sayTyped(page, "a window seat"); // the assistant suggests one
  await sayTyped(page, "yes");
  await expect(page.locator('.seat[aria-pressed="true"]')).toHaveCount(1);
  await sayTyped(page, "yes");
  await page.waitForURL("**/book/passengers"); await axe(page, "passengers");
  await page.getByRole("button", { name: "Continue to review" }).click();
  await expect(page.getByLabel("Full name")).toBeFocused();
  await axe(page, "passenger errors");
  await fillPassengers(page); await axe(page, "summary");
  await page.getByRole("button", { name: "Continue to payment" }).click();
  await page.waitForURL("**/book/payment"); await axe(page, "payment");
  // Words alone never charge.
  await sayTyped(page, "pay now");
  await expect(page.getByRole("button", { name: /^Pay ₹/ })).toBeVisible();
  await payDemo(page); await axe(page, "confirmation");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your journey is confirmed");
  const id = page.url().split("/").pop()!;

  const file = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download ticket" }).click();
  expect((await file).suggestedFilename()).toMatch(/^BUSX-.*\.pdf$/);
  await page.getByRole("button", { name: "Send to WhatsApp" }).click();
  await expect(page.getByText("Demo only: nothing was sent")).toBeVisible();

  await page.getByRole("link", { name: "View ticket" }).click();
  await page.waitForURL("**/ticket/**"); await axe(page, "ticket");
  await page.goto("/bookings"); await axe(page, "trips");
  await page.goto(`/bookings/${id}/assistance`); await axe(page, "travel help");
  await page.goto(`/bookings/${id}`); await axe(page, "booking details");
  await page.getByRole("link", { name: "Cancel booking" }).click();
  await page.waitForURL("**/cancel"); await axe(page, "cancel");
  await page.getByRole("button", { name: "Cancel booking" }).click();
  await expect(page.getByText("Tick the box to confirm first.")).toBeVisible();
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Cancel booking" }).click();
  await expect(page.getByText(/Demo refund of ₹/)).toBeVisible();
});

test("books two people from the form, then starts a second journey", async ({ page }) => {
  await prefs(page, { textOnly: true });
  await searchForm(page, { passengers: 2 });
  await page.getByText("Cheapest", { exact: true }).click();
  await expect(page.getByRole("radio", { name: "Cheapest" })).toBeChecked();
  const fares = (await page.locator("li h2 + p, li .text-right > span:first-child").allTextContents()).filter((t) => t.startsWith("₹")).map((t) => +t.replace(/\D/g, ""));
  expect(fares).toEqual([...fares].sort((a, b) => a - b));
  await toPassengers(page, 2, 2); await fillPassengers(page, ["Asha Rao", "Meera Das"]);
  await page.getByRole("button", { name: "Change passenger details" }).click();
  await page.waitForURL("**/book/passengers");
  await expect(page.getByLabel("Full name").first()).toHaveValue("Asha Rao");
  await page.getByRole("button", { name: "Continue to review" }).click();
  await page.waitForURL("**/book/summary");
  await page.getByRole("button", { name: "Continue to payment" }).click();
  await page.waitForURL("**/book/payment");
  await payDemo(page);
  await searchForm(page);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("buses found");
  await page.goto("/bookings");
  await expect(page.getByRole("heading", { name: "Upcoming" })).toBeVisible();
});

test("keeps the journey after a reload", async ({ page }) => {
  await prefs(page); await searchForm(page);
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("buses found");
});

test("a booking is invisible to anyone else", async ({ page, browser }) => {
  await prefs(page); await searchForm(page); await toPassengers(page); await fillPassengers(page);
  await page.getByRole("button", { name: "Continue to payment" }).click(); await page.waitForURL("**/book/payment");
  await payDemo(page);
  const id = page.url().split("/").pop()!, other = await browser.newContext({ baseURL: test.info().project.use.baseURL });
  const p2 = await other.newPage();
  await p2.goto("/assistant"); await p2.goto(`/ticket/${id}`);
  await expect(p2.getByRole("heading", { level: 1 })).toHaveText("We couldn't find that page");
  expect((await other.request.get(`/api/bookings/${id}`)).status()).toBeGreaterThanOrEqual(401);
  await other.close();
});

test("the open voice panel never blocks the page", async ({ page }) => {
  await prefs(page); await searchForm(page);
  const more = page.getByRole("button", { name: "More", exact: true });
  if (await more.isVisible()) await more.click();
  await page.getByRole("button", { name: /^Choose option/ }).last().click();
  await page.waitForURL("**/book/points");
  if (await more.isVisible()) await expect(more).toHaveAttribute("aria-expanded", "false");
});
