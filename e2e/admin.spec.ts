import { axe, expect, prefs, test } from "./helpers";

test("only administrators reach the dashboard", async ({ page }) => {
  await prefs(page);
  await page.goto("/admin"); await page.waitForURL("**/login?next=/admin");
  const email = `p${Date.now()}${Math.random().toString(36).slice(2, 6)}@example.com`;
  await page.goto("/register?next=/admin");
  await page.getByLabel("Name").fill("Ravi K"); await page.getByLabel("Email").fill(email); await page.getByLabel("Password", { exact: true }).fill("a-long-password");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("We couldn't find that page");
  expect((await page.request.get("/api/admin/overview")).status()).toBe(403);
  await page.goto("/profile");
  await page.getByRole("button", { name: "Sign out" }).click(); await page.waitForURL((u) => u.pathname === "/");
  await page.goto("/profile");
  await expect(page.getByText("You are using BUSX AI as a guest")).toBeVisible();
});

test("the dashboard works and passes axe", async ({ page }) => {
  await prefs(page);
  await page.goto("/login?next=/admin");
  await page.getByLabel("Email").fill("admin@example.com"); await page.getByLabel("Password", { exact: true }).fill("wrong-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("The email or password is incorrect.")).toBeVisible();
  await page.getByLabel("Password", { exact: true }).fill("e2e-admin-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((u) => u.pathname === "/admin");
  for (const p of ["/admin", "/admin/bookings", "/admin/users", "/admin/support", "/admin/providers", "/admin/settings"]) { await page.goto(p); await expect(page.getByRole("heading", { level: 1 })).toHaveText("Admin dashboard"); await axe(page, p); }
  await page.getByLabel("Service fee per seat, in rupees").fill("9999");
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByLabel("Service fee per seat, in rupees")).toHaveAttribute("aria-invalid", "true");
  await page.getByLabel("Service fee per seat, in rupees").fill("20");
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByText("Saved.")).toBeVisible();
});
