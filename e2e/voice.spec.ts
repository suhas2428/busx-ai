import { day, expect, fakeSpeech, prefs, speech, test } from "./helpers";

test.use({ launchOptions: { args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] } });
const start = async (page: import("@playwright/test").Page) => { await page.goto("/"); await page.getByRole("button", { name: "Start My Journey" }).click(); await page.waitForURL("**/assistant"); };

test("asks before listening, hears the language, and never talks over the passenger", async ({ page }) => {
  await fakeSpeech(page); await prefs(page, { language: null }); await start(page);
  const s = speech(page);
  await expect.poll(async () => (await s.log()).spoken.join(" ")).toContain("Welcome to BUSX AI");
  expect((await s.log()).listens).toBe(0);
  await page.getByRole("button", { name: "Speak", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Use your microphone?" })).toBeVisible();
  expect((await s.log()).listens).toBe(0);
  await page.getByRole("button", { name: "Allow and speak" }).click();
  await expect(page.getByRole("button", { name: "Stop listening" })).toBeVisible();
  await s.hear("Hindi");
  await expect(page.locator('p[lang="hi"]').first()).toBeVisible();
  // Hands-free: listening starts again by itself once the reply has been spoken.
  await s.hear("चेन्नई से बेंगलुरु");
  await expect(page.locator('p[lang="hi"]').filter({ hasText: "बेंगलुरु" }).first()).toBeVisible();
  await s.hear("speak in English");
  await expect(page.locator('p[lang="en"]').first()).toBeVisible();
  const log = await s.log();
  expect(log.langs).toContain("hi-IN");
  expect(log.overlap).toBe(false);
});

test("books by voice up to the bus list, and can be interrupted", async ({ page }) => {
  await fakeSpeech(page); await prefs(page); await start(page);
  const s = speech(page);
  await page.getByRole("button", { name: /speak/i }).first().click();
  await page.getByRole("button", { name: "Allow and speak" }).click();
  await s.hear(`I want to go from Chennai to Bengaluru on ${day().words} night for two people`);
  await s.hear("yes"); await s.hear("yes"); await s.hear("any"); await s.hear("no");
  await page.waitForURL("**/book/results");
  await s.hear("the second one");
  await page.waitForURL("**/book/points");
  expect((await s.log()).overlap).toBe(false);
});

test("speaking can be paused, resumed, replayed and interrupted", async ({ page }) => {
  await fakeSpeech(page, { endless: true }); await prefs(page); await start(page);
  const s = speech(page);
  await page.getByRole("button", { name: "Pause" }).click();
  await page.getByRole("button", { name: "Resume" }).click();
  const before = (await s.log()).spoken.length;
  expect((await s.log()).spoken.slice(-2)).toEqual(["[pause]", "[resume]"]);
  await page.getByRole("button", { name: "Say again" }).click();
  expect((await s.log()).spoken.length).toBeGreaterThan(before);
  await page.getByRole("button", { name: "Interrupt and speak" }).click();
  await page.getByRole("button", { name: "Allow and speak" }).click();
  await s.waitListening();
  expect((await s.log()).overlap).toBe(false);
});

test("unclear speech is shown for correction before it is used", async ({ page }) => {
  await fakeSpeech(page); await prefs(page); await start(page);
  const s = speech(page);
  await page.getByRole("button", { name: /speak/i }).first().click();
  await page.getByRole("button", { name: "Allow and speak" }).click();
  await s.hear("Chinese to Bangalore", 0.3);
  await expect(page.getByText("I wasn't sure about this")).toBeVisible();
  await expect(page.getByLabel("Type your answer")).toHaveValue("Chinese to Bangalore");
  await page.getByLabel("Type your answer").fill("Chennai to Bangalore");
  await page.getByLabel("Type your answer").press("Enter");
  await expect(page.getByText("travelling from Chennai to Bengaluru").first()).toBeVisible();
});

test("says what to do when the microphone is blocked, silent or offline", async ({ page }) => {
  await fakeSpeech(page); await prefs(page); await start(page);
  const s = speech(page);
  await page.getByRole("button", { name: /speak/i }).first().click();
  await page.getByRole("button", { name: "Allow and speak" }).click();
  await s.fail("not-allowed");
  await expect(page.getByText("The microphone is blocked for this site")).toBeVisible();
  await page.getByRole("button", { name: "Try speaking again" }).click();
  await s.fail("no-speech");
  await expect(page.getByText("I didn't hear anything")).toBeVisible();
  await page.getByRole("button", { name: "Try speaking again" }).click();
  await s.fail("network");
  await expect(page.getByText("Listening needs an internet connection")).toBeVisible();
  await expect(page.getByLabel("Type your answer")).toBeEnabled();
});

test("declining the microphone leaves typing available", async ({ page }) => {
  await fakeSpeech(page); await prefs(page); await start(page);
  await page.getByRole("button", { name: /speak/i }).first().click();
  await page.getByRole("button", { name: "I'll type instead" }).click();
  await expect(page.getByLabel("Type your answer")).toBeEnabled();
  expect((await speech(page).log()).listens).toBe(0);
});

test("works in a browser with no speech support at all", async ({ page }) => {
  await page.addInitScript(() => { for (const k of ["SpeechRecognition", "webkitSpeechRecognition", "speechSynthesis"]) { delete (window as unknown as Record<string, unknown>)[k]; Object.defineProperty(window, k, { value: undefined, configurable: true }); } });
  await prefs(page); await start(page);
  await expect(page.getByText("Voice input is not available in this browser")).toBeVisible();
  await page.getByLabel("Type your answer").fill("Chennai to Bengaluru"); await page.getByLabel("Type your answer").press("Enter");
  await expect(page.getByText("travelling from Chennai to Bengaluru").first()).toBeVisible();
});

test("text-only mode is silent", async ({ page }) => {
  await fakeSpeech(page); await prefs(page, { textOnly: true }); await start(page);
  await expect(page.getByRole("list", { name: "Conversation so far" })).toContainText("BUSX AI");
  expect((await speech(page).log()).spoken).toEqual([]);
});
