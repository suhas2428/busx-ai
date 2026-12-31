import AxeBuilder from "@axe-core/playwright";
import { test as base, expect, type Page } from "@playwright/test";

const rand = (n: number) => Math.floor(Math.random() * n);
/** Every test is its own visitor, so rate limits and seats do not clash between tests. */
export const test = base.extend<{ quietErrors: void }>({
  extraHTTPHeaders: async ({}, use) => use({ "x-forwarded-for": `10.${rand(255)}.${rand(255)}.${rand(255)}` }),
  quietErrors: [async ({ page }, use) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => { if (m.type() === "error" && /Content Security Policy|Hydration|unique "key"/i.test(m.text())) errors.push(m.text()); });
    await use();
    expect(errors, "page errors").toEqual([]);
  }, { auto: true }],
});
export { expect };

export const day = (n = 3 + rand(50)) => { const d = new Date(Date.now() + n * 864e5 + 5.5 * 36e5); return { iso: d.toISOString().slice(0, 10), words: `${d.getUTCDate()} ${d.toLocaleString("en-GB", { month: "long", timeZone: "UTC" })}` }; };

export async function prefs(page: Page, p: object = {}) {
  await page.context().addCookies([{ name: "busx_prefs", value: encodeURIComponent(JSON.stringify({ language: "en", introSeen: true, ...p })), url: test.info().project.use.baseURL! }]);
}
export async function axe(page: Page, what: string) {
  // Colours are measured once entrance animations have settled.
  await page.waitForTimeout(450);
  const r = await new AxeBuilder({ page: page as never }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]).analyze();
  expect(r.violations.map((v) => `${what}: ${v.id} – ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")} ${v.nodes[0].any[0]?.message ?? ""}`)).toEqual([]);
}
export async function sayTyped(page: Page, text: string) {
  const more = page.getByRole("button", { name: "More", exact: true });
  if (await more.isVisible().catch(() => false)) await more.click();
  const done = page.waitForResponse((r) => r.url().endsWith("/api/voice/conversation"));
  await page.getByLabel("Type your answer").fill(text);
  await page.getByLabel("Type your answer").press("Enter");
  await done;
}
export async function searchForm(page: Page, o: { date?: string; passengers?: number } = {}) {
  await page.goto("/search");
  await page.getByLabel("From").selectOption({ label: "Chennai, Tamil Nadu" });
  await page.getByLabel("To", { exact: true }).selectOption({ label: "Bengaluru, Karnataka" });
  await page.getByLabel("Travel date").fill(o.date ?? day().iso);
  for (let i = 1; i < (o.passengers ?? 1); i++) await page.getByRole("button", { name: "One more" }).click();
  await page.getByRole("button", { name: "Find buses" }).click();
  await page.waitForURL("**/book/results");
}
export async function toPassengers(page: Page, seats = 1, option = 1 + rand(6)) {
  await page.getByRole("button", { name: new RegExp(`^Choose option ${option},`) }).click();
  await page.waitForURL("**/book/points");
  await page.getByRole("group", { name: "Boarding point" }).getByRole("radio").first().check();
  await page.getByRole("group", { name: "Dropping point" }).getByRole("radio").nth(1).check();
  await page.getByRole("button", { name: "Confirm stops" }).click();
  await page.waitForURL("**/book/seats");
  for (let i = 0; i < seats; i++) { await page.getByRole("button", { name: "Any seat" }).click(); await expect(page.locator('.seat[aria-pressed="true"]')).toHaveCount(i + 1); }
  await page.getByRole("button", { name: /^Hold/ }).click();
  await page.waitForURL("**/book/passengers");
}
export async function fillPassengers(page: Page, names = ["Asha Rao"]) {
  for (const [i, n] of names.entries()) {
    const box = page.getByRole("group", { name: new RegExp(`^Passenger ${i + 1},`) });
    await box.getByLabel("Full name").fill(n);
    await box.getByLabel("Age", { exact: true }).fill(String(30 + i));
    const g = box.getByRole("radio", { name: "Female" });
    if (await g.count()) await g.check();
    const id = box.getByLabel("Government ID number");
    if (await id.count()) await id.fill("ABCD1234");
  }
  await page.getByLabel("Mobile number").fill("9876543210");
  await page.getByRole("button", { name: "Continue to review" }).click();
  await page.waitForURL("**/book/summary");
}
export async function toPayment(page: Page) {
  await searchForm(page); await toPassengers(page); await fillPassengers(page);
  await page.getByRole("button", { name: "Continue to payment" }).click();
  await page.waitForURL("**/book/payment");
}
export const payButton = (page: Page) => page.getByRole("button", { name: /^Pay ₹/ });
export async function payDemo(page: Page) {
  await payButton(page).click();
  await page.getByRole("button", { name: "Approve demo payment" }).click();
  await page.waitForURL("**/book/confirmation/**");
}

/** Stands in for the browser's speech engines. Tests decide what was "heard" and when speaking ends. */
export async function fakeSpeech(page: Page, o: { voices?: string[]; endless?: boolean; needsTouch?: boolean } = {}) {
  await page.addInitScript(({ voices, endless, needsTouch }) => {
    const w = window as unknown as Record<string, unknown>;
    const log: { spoken: string[]; langs: string[]; listens: number; overlap: boolean } = { spoken: [], langs: [], listens: 0, overlap: false };
    // Reading the page from a test counts as a gesture to the browser, so real touches and keys are noted here.
    let touched = false;
    for (const t of ["pointerdown", "keydown"]) addEventListener(t, (e) => { touched ||= e.isTrusted; }, true);
    let speaking: { onend?: () => void; onerror?: (e: { error: string }) => void } | null = null, listening = false;
    const synth = new EventTarget() as EventTarget & Record<string, unknown>;
    Object.assign(synth, {
      getVoices: () => voices.map((lang) => ({ lang, name: `Test ${lang}` })), pause() { log.spoken.push("[pause]"); }, resume() { log.spoken.push("[resume]"); },
      cancel() { const s = speaking; speaking = null; s?.onerror?.({ error: "canceled" }); },
      speak(u: { text: string; lang: string; onstart?: () => void; onend?: () => void; onerror?: (e: { error: string }) => void }) { if (needsTouch && !touched) { setTimeout(() => u.onerror?.({ error: "not-allowed" }), 5); return; } u.onstart?.(); if (listening) log.overlap = true; log.spoken.push(u.text); log.langs.push(u.lang); speaking = u; if (!endless) setTimeout(() => { if (speaking === u) { speaking = null; u.onend?.(); } }, 25); },
    });
    Object.defineProperty(window, "speechSynthesis", { value: synth, configurable: true });
    w.SpeechSynthesisUtterance = class { voice = null; lang = ""; rate = 1; onend = null; onerror = null; constructor(public text: string) {} };
    let current: Record<string, (e?: unknown) => void> | null = null;
    w.webkitSpeechRecognition = w.SpeechRecognition = class {
      start() { if (speaking) log.overlap = true; listening = true; log.listens++; current = this as never; }
      stop() { this.abort(); }
      abort() { listening = false; const c = this as unknown as { onend?: () => void }; if (current === (this as never)) { current = null; c.onend?.(); } }
    };
    w.__speech = {
      log,
      hear(text: string, confidence = 0.95, others: string[] = []) { const c = current!; c.onresult({ resultIndex: 0, results: [Object.assign([text, ...others].map((transcript) => ({ transcript, confidence })), { isFinal: true })] }); current = null; listening = false; c.onend(); },
      fail(error: string) { const c = current!; c.onerror({ error }); current = null; listening = false; c.onend(); },
      listening: () => current !== null,
    };
  }, { voices: o.voices ?? ["en-IN", "hi-IN", "ta-IN"], endless: o.endless ?? false, needsTouch: o.needsTouch ?? false });
}
type Speech = { log: { spoken: string[]; langs: string[]; listens: number; overlap: boolean }; hear(t: string, c?: number, others?: string[]): void; fail(e: string): void; listening(): boolean };
export const speech = (page: Page) => ({
  log: () => page.evaluate(() => (window as unknown as { __speech: Speech }).__speech.log),
  waitListening: () => page.waitForFunction(() => (window as unknown as { __speech: Speech }).__speech.listening()),
  hear: async (t: string, c?: number, others?: string[]) => { await page.waitForFunction(() => (window as unknown as { __speech: Speech }).__speech.listening()); await page.evaluate(([t, c, o]) => (window as unknown as { __speech: Speech }).__speech.hear(t as string, c as number | undefined, o as string[] | undefined), [t, c, others] as const); },
  fail: async (e: string) => { await page.waitForFunction(() => (window as unknown as { __speech: Speech }).__speech.listening()); await page.evaluate((e) => (window as unknown as { __speech: Speech }).__speech.fail(e), e); },
});
