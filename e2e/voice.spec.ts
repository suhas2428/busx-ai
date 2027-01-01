import { day, expect, fakeSpeech, payButton, prefs, sayTyped, speech, test, toPayment } from "./helpers";
import type { Page } from "@playwright/test";

test.use({ launchOptions: { args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] } });
/** One touch on an empty part of the page. Nothing after this presses anything. */
const touch = (page: Page) => page.locator("body").click({ position: { x: 5, y: 300 } });
/** Opening the app is all it takes. */
const start = async (page: Page) => { await page.goto("/"); };
/** The voice bar folds its typing box away on small screens. */
const more = (page: Page) => page.getByRole("button", { name: "More", exact: true }).click();
const heardAloud = (page: Page, text: string | RegExp) => expect.poll(async () => (await speech(page).log()).spoken.join(" "), { timeout: 15_000 }).toMatch(text);

test("a blind passenger opens the app and books a whole ticket by ear alone", async ({ page }) => {
  test.setTimeout(90_000);
  await fakeSpeech(page); await prefs(page, { language: null }); await start(page);
  const s = speech(page);
  // Nothing is said about permission. The first words are the welcome.
  await heardAloud(page, /Which language/);
  expect((await s.log()).spoken[0]).toMatch(/^Hello! Welcome/); expect((await s.log()).spoken.join(" ")).not.toMatch(/Allow|microphone/);
  await s.hear("English");
  await s.hear(`I want to go from Chennai to Bengaluru on ${day().words} night for one person`);
  await s.hear("S", 0.5, ["yes"]);
  for (const t of ["yes", "any", "no"]) await s.hear(t);
  await heardAloud(page, /Option 1/);
  await s.hear("option to", 0.6);
  await heardAloud(page, /Where would you like to board/);
  for (const t of ["first one", "second one", "yes", "any seat", "yes", "yes"]) await s.hear(t);
  await heardAloud(page, /full name of passenger 1/);
  await s.hear("Asha Rao", 0.3);
  await s.hear("thirty two");
  await s.waitListening();
  if (/Male, female/.test((await s.log()).spoken.at(-1)!)) await s.hear("female");
  await heardAloud(page, /mobile number/);
  // A number given in two halves, with a breath between them, is one number.
  await s.hear("98765"); await s.hear("43210");
  await heardAloud(page, /Spelled A S H A/);
  await s.hear("yes"); await s.hear("no");
  await heardAloud(page, /complete booking summary/);
  await s.hear("yes");
  await heardAloud(page, /The total is \d+ rupees/);
  await expect(page).toHaveURL(/book\/payment/);
  await s.hear("yes");
  await expect(page).toHaveURL(/book\/payment/);
  await s.hear("pay now");
  await page.waitForURL("**/book/confirmation/**");
  await heardAloud(page, /Your P N R is/); await heardAloud(page, /demo booking/);
  await s.hear("where do I board");
  await heardAloud(page, /Please be at/);
  expect((await s.log()).overlap).toBe(false);
});

test("the booking form fills in as the passenger speaks", async ({ page }) => {
  await fakeSpeech(page); await prefs(page); await start(page);
  const s = speech(page), d = day();
  await s.hear("Chennai to Madurai");
  await expect(page.getByLabel("From")).toHaveValue("chennai"); await expect(page.getByLabel("To", { exact: true })).toHaveValue("madurai");
  await s.hear("yes"); await s.hear(d.words);
  await expect(page.getByLabel("Travel date")).toHaveValue(d.iso);
  // A box changed by hand stays as it was set, and the search uses it.
  await page.getByLabel("To", { exact: true }).selectOption("bengaluru");
  await page.getByRole("button", { name: "Search buses" }).click();
  await page.waitForURL("**/book/results");
  await expect(page.getByText("Chennai to Bengaluru").first()).toBeVisible();
  await page.getByRole("link", { name: "Home" }).first().click();
  await expect(page.getByLabel("To", { exact: true })).toHaveValue("bengaluru");
  await page.getByRole("link", { name: "Continue booking" }).click();
  await page.waitForURL("**/book/results");
});

test("the conversation picks itself up after a reload", async ({ page }) => {
  await page.context().grantPermissions(["microphone"]);
  await fakeSpeech(page); await prefs(page, { voiceStarted: true }); await page.goto("/");
  await heardAloud(page, /Welcome to Bus X/);
  await speech(page).hear("Chennai to Bengaluru");
  await heardAloud(page, /travelling from Chennai to Bengaluru/);
  await page.reload();
  await expect.poll(async () => (await speech(page).log()).spoken.join(" ")).toMatch(/travelling from Chennai/);
  await speech(page).waitListening();
});

test("when the browser holds back sound, the first touch or key starts the talking", async ({ page }) => {
  await page.context().grantPermissions(["microphone"]);
  await fakeSpeech(page, { needsTouch: true }); await prefs(page, { voiceStarted: true }); await page.goto("/assistant");
  await expect(page.getByText("Welcome to BUSX AI").first()).toBeVisible();
  expect((await speech(page).log()).spoken).toEqual([]);
  await touch(page);
  await heardAloud(page, /Welcome to Bus X/);
  await speech(page).waitListening();
});

test("follows the passenger's language", async ({ page }) => {
  await fakeSpeech(page); await prefs(page, { language: null }); await start(page);
  const s = speech(page);
  await s.hear("Hindi");
  await expect(page.locator('p[lang="hi"]').first()).toBeVisible();
  await s.hear("चेन्नई से बेंगलुरु");
  await expect(page.locator('p[lang="hi"]').filter({ hasText: "बेंगलुरु" }).first()).toBeVisible();
  await s.hear("speak in English");
  await expect(page.locator('p[lang="en"]').first()).toBeVisible();
  const log = await s.log();
  expect(log.langs).toContain("hi-IN"); expect(log.overlap).toBe(false);
});

test("a touch cuts a long reply short, and pause, replay and stop work", async ({ page }) => {
  await fakeSpeech(page, { endless: true }); await prefs(page, { voiceStarted: true }); await page.context().grantPermissions(["microphone"]); await page.goto("/assistant");
  const s = speech(page);
  await page.getByRole("button", { name: "Pause" }).click();
  await page.getByRole("button", { name: "Resume" }).click();
  expect((await s.log()).spoken.slice(-2)).toEqual(["[pause]", "[resume]"]);
  const before = (await s.log()).spoken.length;
  await page.getByRole("button", { name: "Say again" }).click();
  await expect.poll(async () => (await s.log()).spoken.length).toBeGreaterThan(before);
  await page.locator("p.text-center").first().click();
  await s.waitListening();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Stop listening" })).toHaveCount(0);
  expect((await s.log()).overlap).toBe(false);
});

test("silence and lost connections never leave the passenger looking for a button", async ({ page }) => {
  await fakeSpeech(page); await prefs(page); await start(page);
  const s = speech(page);
  await s.fail("no-speech"); await s.fail("no-speech");
  await s.fail("network");
  await heardAloud(page, /internet connection is weak/);
  await s.hear("repeat");
  await s.hear("stop listening");
  await heardAloud(page, /stopped listening/);
  await expect(page.getByRole("button", { name: "Stop listening" })).toHaveCount(0);
  const n = (await s.log()).listens;
  await page.waitForTimeout(1500);
  expect((await s.log()).listens).toBe(n);
  await page.getByRole("heading", { level: 1 }).click();
  await s.hear("Chennai to Bengaluru");
  await heardAloud(page, /travelling from Chennai/);
});

test("typing is not interrupted by the microphone, and leaving closes it", async ({ page }) => {
  await fakeSpeech(page); await prefs(page); await start(page);
  const s = speech(page);
  await s.waitListening(); await more(page);
  await page.getByLabel("Type your answer").fill("Chennai to Bengaluru");
  await expect(page.getByRole("button", { name: "Stop listening" })).toHaveCount(0);
  await page.getByLabel("Type your answer").press("Enter");
  await heardAloud(page, /travelling from Chennai/);
  await s.waitListening();
  await page.getByRole("link", { name: /^Help/ }).first().click(); await page.waitForURL("**/help");
  await expect.poll(() => page.evaluate(() => (window as unknown as { __speech: { listening(): boolean } }).__speech.listening())).toBe(false);
});

test("pay now pays only when it is said aloud, never when typed or after a reload", async ({ page }) => {
  await fakeSpeech(page); await prefs(page); await toPayment(page);
  await sayTyped(page, "pay now");
  await expect(payButton(page)).toBeFocused();
  await page.reload();
  await expect(payButton(page)).toBeVisible();
  await page.waitForTimeout(800);
  await expect(page).toHaveURL(/book\/payment/); await expect(page.getByText("Demo payment", { exact: true })).toHaveCount(0);
});

test("a blocked microphone is explained aloud, and typing still works", async ({ page }) => {
  await fakeSpeech(page); await prefs(page);
  await page.addInitScript(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("no", "NotAllowedError")); });
  await start(page);
  await heardAloud(page, /microphone is blocked/);
  await expect(page.getByText("The microphone is blocked").first()).toBeVisible();
  expect((await speech(page).log()).listens).toBe(0); await more(page);
  await page.getByLabel("Type your answer").fill("Chennai to Bengaluru"); await page.getByLabel("Type your answer").press("Enter");
  await expect(page.getByText("travelling from Chennai to Bengaluru").first()).toBeVisible();
});

test("works in a browser with no speech support at all", async ({ page }) => {
  await page.addInitScript(() => { for (const k of ["SpeechRecognition", "webkitSpeechRecognition", "speechSynthesis"]) { delete (window as unknown as Record<string, unknown>)[k]; Object.defineProperty(window, k, { value: undefined, configurable: true }); } });
  await prefs(page); await start(page);
  await expect(page.getByRole("button", { name: "Voice is not available" })).toBeDisabled(); await more(page);
  await page.getByLabel("Type your answer").fill("Chennai to Bengaluru"); await page.getByLabel("Type your answer").press("Enter");
  await expect(page.getByText("travelling from Chennai to Bengaluru").first()).toBeVisible();
});

test("text-only mode is silent", async ({ page }) => {
  await fakeSpeech(page); await prefs(page, { textOnly: true });
  await page.goto("/"); await page.getByRole("link", { name: "Assistant" }).first().click(); await page.waitForURL("**/assistant");
  await expect(page.getByRole("list", { name: "Conversation so far" })).toContainText("BUSX AI");
  const log = await speech(page).log();
  expect(log.spoken).toEqual([]); expect(log.listens).toBe(0);
});
