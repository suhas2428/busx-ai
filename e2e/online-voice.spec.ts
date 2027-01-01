import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Page } from "@playwright/test";
import { clipName } from "../src/voice/clips";
import { expect, fakeSpeech, prefs, speech, test } from "./helpers";

/** 16-bit mono WAV of the given loudness over time. */
function wav(seconds: number, at: (t: number) => number, rate = 16_000) {
  const n = seconds * rate, b = Buffer.alloc(44 + n * 2);
  b.write("RIFF", 0); b.writeUInt32LE(36 + n * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(at(i / rate) * Math.sin(i / 6) * 32_000), 44 + i * 2);
  return b;
}
// The pretend microphone hears a second of talking, then three quiet seconds, over and over.
const voice = join(mkdtempSync(join(tmpdir(), "busx-")), "voice.wav");
writeFileSync(voice, wav(4, (t) => (t < 1 ? 0.35 + 0.2 * Math.sin(t * 25) : 0.0005)));
test.use({ permissions: ["microphone"], launchOptions: { args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", `--use-file-for-fake-audio-capture=${voice}`] } });

async function online(page: Page, o: { hears: string[][]; down?: "say" | "hear" }) {
  const log = { said: [] as string[], clips: [] as string[], heard: [] as { language: string; open: boolean }[] }, hears = [...o.hears];
  await page.route("**/api/voice/language", async (r) => { const a = await (await r.fetch()).json(); await r.fulfill({ json: { provider: "Whisper, run by Groq", languages: a.languages.map((l: object) => ({ ...l, listen: true, speak: true })) } }); });
  await page.route("**/voice/ta/*.mp3", (r) => { log.clips.push(new URL(r.request().url()).pathname); return r.fulfill({ contentType: "audio/wav", body: wav(1, () => 0.01) }); });
  await page.route("**/api/voice/synthesize", (r) => { if (o.down === "say") return r.fulfill({ status: 503, json: {} }); log.said.push(r.request().postDataJSON().text); return r.fulfill({ contentType: "audio/wav", body: wav(1, () => 0.01) }); });
  await page.route("**/api/voice/recognize", (r) => { const b = r.request().postDataJSON(); log.heard.push({ language: b.language, open: b.open }); return o.down === "hear" ? r.fulfill({ status: 503, json: {} }) : r.fulfill({ json: { guesses: hears.shift() ?? [] } }); });
  return log;
}
const body = (page: Page) => page.locator("body").click({ position: { x: 5, y: 300 } });

test("Whisper listens, an online voice answers, and the screen shows the same words", async ({ page }) => {
  await fakeSpeech(page); await prefs(page, { language: null });
  const log = await online(page, { hears: [["தமிழ்", "Tamil"], ["சென்னையிலிருந்து பெங்களூருக்கு"]] });
  await page.goto("/");
  await expect(page.getByText("Welcome to BUSX AI").first()).toBeVisible();
  await body(page);
  await expect(page.locator('p[lang="ta"]').filter({ hasText: "பெங்களூரு" }).first()).toBeVisible({ timeout: 25_000 });
  // The language is open until it has been chosen, and then it is Tamil.
  await expect.poll(() => log.heard.slice(0, 2), { timeout: 15_000 }).toEqual([{ language: "en", open: true }, { language: "ta", open: false }]);
  // The question is one of the sentences recorded in advance, so the server is not asked to say it.
  await expect.poll(() => log.clips).toContain(`/voice/ta/${clipName("நீங்கள் சென்னை நகரிலிருந்து பெங்களூரு நகருக்குப் பயணம் செய்கிறீர்கள்.")}-f.mp3`);
  expect(log.said.filter((t) => /பெங்களூரு/.test(t))).toEqual([]);
  expect((await speech(page).log()).spoken, "the device's own voice stays quiet").toEqual([]);
});

test("when the online voice is down, the device speaks and listens instead", async ({ page }) => {
  await fakeSpeech(page); await prefs(page);
  await online(page, { hears: [], down: "say" });
  await page.goto("/assistant");
  await expect.poll(async () => (await speech(page).log()).spoken.join(" ")).toMatch(/Welcome to Bus X/);
});
test("when Whisper is down, the browser's listener takes over", async ({ page }) => {
  await fakeSpeech(page); await prefs(page);
  await online(page, { hears: [], down: "hear" });
  await page.goto("/assistant"); await expect(page.getByText("Welcome to BUSX AI").first()).toBeVisible(); await body(page);
  await speech(page).hear("Chennai to Bengaluru");
  await expect(page.getByText("travelling from Chennai to Bengaluru").first()).toBeVisible();
});

test("a device with no Telugu voice still says the Telugu words on the screen", async ({ page }) => {
  await fakeSpeech(page, { voices: ["en-IN", "hi-IN"] }); await prefs(page, { language: "te" });
  await page.goto("/");
  await expect(page.locator('p[lang="te"]').first()).toContainText("నమస్కారం");
  await expect.poll(async () => (await speech(page).log()).spoken[0]).toMatch(/^नमस्कारं/);
  await speech(page).hear("నో నీడ్");
  await speech(page).waitListening();
  const log = await speech(page).log();
  expect(new Set(log.langs)).toEqual(new Set(["hi-IN"])); expect(log.spoken.join(" ")).not.toMatch(/no voice/);
});
test("what is heard is on the screen, even when only an English voice exists", async ({ page }) => {
  await fakeSpeech(page, { voices: ["en-IN"], endless: true }); await prefs(page, { language: "te" });
  await page.goto("/");
  await expect.poll(async () => (await speech(page).log()).spoken[0]).toMatch(/no voice for Telugu/);
  await expect(page.locator('p[lang="en"]').first()).toHaveText(/^This device has no voice for Telugu/);
});

test("the welcome does not wait for the browser's microphone question", async ({ page }) => {
  await fakeSpeech(page); await prefs(page); await page.context().clearPermissions();
  await page.addInitScript(() => { const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); let open: () => void; const wait = new Promise<void>((r) => { open = r; }); (window as unknown as { allow(): void }).allow = () => open(); navigator.mediaDevices.getUserMedia = async (c) => { await wait; return real(c); }; });
  await page.goto("/");
  await expect.poll(async () => (await speech(page).log()).spoken.join(" ")).toMatch(/Welcome to Bus X/);
  await expect(page.getByText("Choose Allow").first()).toBeVisible();
  expect((await speech(page).log()).listens).toBe(0);
  // Someone who has not noticed it is told, once.
  await expect.poll(async () => (await speech(page).log()).spoken.join(" "), { timeout: 12_000 }).toMatch(/Choose Allow/);
  await page.evaluate(() => (window as unknown as { allow(): void }).allow());
  await speech(page).hear("Chennai to Bengaluru");
  await expect(page.getByText("travelling from Chennai to Bengaluru").first()).toBeVisible();
});

test("Tamil is spoken by the real voice on the server and by its recordings", async ({ page }) => {
  await fakeSpeech(page); await prefs(page, { language: "ta" });
  const made: { url: string; status: number; type: string; size: number }[] = [];
  page.on("response", async (r) => { if (/\/voice\/ta\/|\/api\/voice\/synthesize/.test(r.url())) made.push({ url: new URL(r.url()).pathname, status: r.status(), type: r.headers()["content-type"] ?? "", size: (await r.body().catch(() => Buffer.alloc(0))).length }); });
  await page.goto("/"); await body(page);
  await expect.poll(() => made.some((m) => /^\/voice\/ta\//.test(m.url) && m.status < 300 && m.size > 3000), { timeout: 20_000 }).toBe(true);
  await expect.poll(() => made.some((m) => m.url.startsWith("/api/") && m.type === "audio/wav" && m.size > 10_000), { timeout: 20_000 }).toBe(true);
  expect(made.every((m) => m.status < 300)).toBe(true);
  expect((await speech(page).log()).spoken, "the device's own voice stays quiet").toEqual([]);
});
