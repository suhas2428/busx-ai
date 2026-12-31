import { expect, test } from "./helpers";

test("the API refuses other sites, missing sessions, bad input and forged webhooks", async ({ request, baseURL }) => {
  const talk = { tz: "Asia/Kolkata", action: { type: "text", text: "hello" } };
  expect((await request.post("/api/voice/conversation", { data: talk, headers: { origin: "https://evil.example" } })).status()).toBe(403);
  expect((await request.post("/api/payments/order", { data: { bookingId: "x", approved: true } })).status()).toBe(401);
  expect((await request.post("/api/voice/conversation", { data: { tz: "Asia/Kolkata", action: { type: "nonsense" } }, headers: { origin: baseURL! } })).status()).toBe(422);
  expect((await request.post("/api/payments/webhook", { data: { event: "payment.captured" }, headers: { "x-razorpay-signature": "bad" } })).status()).toBeGreaterThanOrEqual(400);
  expect((await request.post("/api/cron/maintenance")).status()).toBe(403);
  expect((await request.post("/api/cron/maintenance", { headers: { authorization: "Bearer e2e-cron" } })).ok()).toBe(true);
});

test("pages send a strict content policy", async ({ request }) => {
  const h = (await request.get("/")).headers();
  expect(h["content-security-policy"]).toMatch(/script-src 'self' 'nonce-[^']+' 'strict-dynamic';/);
  expect(h["x-frame-options"]).toBe("DENY");
});

test("sign-in guesses are limited", async ({ request }) => {
  const email = `guess${Date.now()}${test.info().workerIndex}@example.com`;
  const codes: number[] = [];
  for (let i = 0; i < 12; i++) codes.push((await request.post("/api/auth/login", { data: { email, password: "nope" } })).status());
  expect(codes[0]).toBe(401); expect(codes.at(-1)).toBe(429);
});
