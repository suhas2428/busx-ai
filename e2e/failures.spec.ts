import { expect, payButton, payDemo, prefs, sayTyped, searchForm, test, toPayment } from "./helpers";

test("a declined payment keeps the seats and can be retried", async ({ page }) => {
  await prefs(page); await toPayment(page);
  await payButton(page).click();
  await page.getByRole("button", { name: "Decline demo payment" }).click();
  await expect(page.getByText("Nothing was charged. Your seats are still held")).toBeVisible();
  await payDemo(page);
});

test("a lost reply after paying still ends in one confirmed booking", async ({ page }) => {
  await prefs(page); await toPayment(page);
  // The server checks the payment, but its answer never arrives.
  await page.route("**/api/payments/verify", async (r) => { await r.fetch(); await r.abort(); }, { times: 1 });
  await payDemo(page);
  await page.goto("/bookings");
  await expect(page.getByText("Confirmed")).toHaveCount(1);
});

test("a forged payment is refused and never confirms the booking", async ({ page }) => {
  await prefs(page); await toPayment(page);
  await page.route("**/api/payments/verify", (r) => r.continue({ postData: JSON.stringify({ ...r.request().postDataJSON(), signature: "0".repeat(64) }) }));
  await payButton(page).click();
  await page.getByRole("button", { name: "Approve demo payment" }).click();
  await expect(page.getByRole("heading", { name: "Your booking was not completed" })).toBeVisible();
  await page.goto("/bookings");
  await expect(page.getByText("Confirmed")).toHaveCount(0);
});

test("a slow connection shows progress and does not send twice", async ({ page }) => {
  await prefs(page); await searchForm(page);
  let sent = 0;
  await page.route("**/api/voice/conversation", async (r) => { sent++; await new Promise((f) => setTimeout(f, 1800)); await r.continue(); });
  const choose = page.getByRole("button", { name: /^Choose option 1,/ });
  await choose.click(); await choose.click(); 
  await expect(page.getByText("Working on it").first()).toBeAttached();
  await page.waitForURL("**/book/points");
  expect(sent).toBe(1);
});

test("going offline explains itself and recovers", async ({ page, context }) => {
  await prefs(page); await page.goto("/"); await page.getByRole("button", { name: "Start My Journey" }).click();
  await expect(page.getByLabel("Type your answer")).toBeVisible();
  await context.setOffline(true);
  await page.getByLabel("Type your answer").fill("Chennai to Bengaluru"); await page.getByLabel("Type your answer").press("Enter");
  await expect(page.getByRole("alert").filter({ hasText: /connection|internet|offline/i })).toBeVisible();
  await context.setOffline(false);
  await sayTyped(page, "Chennai to Bengaluru");
  await expect(page.getByText("travelling from Chennai to Bengaluru").first()).toBeVisible();
});

test("opening a later step directly is handled", async ({ page }) => {
  await prefs(page);
  for (const p of ["seats", "payment", "summary"]) { await page.goto(`/book/${p}`); await page.waitForURL((u) => !u.pathname.endsWith(p)); }
});

test("a seat taken by someone else is explained", async ({ page, browser }) => {
  await prefs(page); await searchForm(page);

  await page.getByRole("button", { name: /^Choose option 1,/ }).click(); await page.waitForURL("**/book/points");
  await page.getByRole("radio").first().check(); await page.getByRole("group", { name: "Dropping point" }).getByRole("radio").first().check();
  await page.getByRole("button", { name: "Confirm stops" }).click(); await page.waitForURL("**/book/seats");
  await page.getByRole("button", { name: "Any seat" }).click();
  await expect(page.locator('.seat[aria-pressed="true"]')).toHaveCount(1);
  const seat = await page.locator('.seat[aria-pressed="true"]').getAttribute("data-seat");
  // Someone else holds it first, through the public API.
  const journey = await page.evaluate(async () => (await (await fetch("/api/voice/conversation", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ tz: "Asia/Kolkata" }) })).json()) as { context: { selectedTripId?: string }; view: { trip: { id: string; boardingPoints: { id: string }[]; droppingPoints: { id: string }[] } } });
  const other = await browser.newContext({ baseURL: test.info().project.use.baseURL });
  const b = await (await other.request.post("/api/bookings", { data: { tripId: journey.view.trip.id, language: "en" } })).json();
  expect((await other.request.post(`/api/bookings/${b.bookingId ?? b.id}/lock`, { data: { seats: [seat], boardingPointId: journey.view.trip.boardingPoints[0].id, droppingPointId: journey.view.trip.droppingPoints[0].id } })).ok()).toBe(true);
  await page.getByRole("button", { name: /^Hold/ }).click();
  await expect(page.getByText("just taken by someone else").first()).toBeAttached();
  await expect(page.locator(`[data-seat="${seat}"]`)).toHaveAttribute("aria-label", /Held by someone else/);
  await other.close();

});
