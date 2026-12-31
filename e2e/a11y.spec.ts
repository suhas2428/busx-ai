import { axe, expect, prefs, searchForm, test } from "./helpers";

const PAGES = ["/", "/assistant", "/search", "/language", "/bookings", "/profile", "/settings", "/help", "/how-it-works", "/login", "/register", "/missing-page"];
for (const theme of ["dark", "light", "contrast"]) test(`every open page passes axe in the ${theme} theme`, async ({ page }) => {
  await prefs(page, { theme });
  for (const p of PAGES) { await page.goto(p); await axe(page, p); }
  await searchForm(page); await axe(page, "results");
});

test("nothing scrolls sideways at 320 pixels or with the largest text, and targets are 44 pixels", async ({ page }) => {
  await prefs(page, { textScale: 1.5 });
  await page.setViewportSize({ width: 320, height: 640 });
  const check = async (p: string) => {
    await page.waitForTimeout(250);
    const r = await page.evaluate(() => ({
      wide: document.documentElement.scrollWidth - innerWidth,
      out: [...document.querySelectorAll("body *")].filter((e) => { const b = e.getBoundingClientRect(); return b.right > innerWidth + 1 && b.width > 0 && !e.closest(".sr-only,svg"); }).slice(0, 4).map((e) => `${e.tagName}.${String((e as HTMLElement).className).slice(0, 60)}`),
      // Links inside a sentence are exempt, as in WCAG 2.5.8.
      small: [...document.querySelectorAll<HTMLElement>("button, a[href], select, input:not([type=radio]):not([type=checkbox]), summary")].filter((e) => { const b = e.getBoundingClientRect(); return b.width > 1 && (b.height < 43.5 || b.width < 43.5) && !e.closest("p, .sr-only") && !e.matches(".sr-only") && getComputedStyle(e).visibility !== "hidden"; }).map((e) => `${e.tagName} ${e.innerText?.slice(0, 30)} ${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`),
    }));
    expect({ p, ...r }).toEqual({ p, wide: 0, out: [], small: [] });
  };
  for (const p of PAGES) { await page.goto(p); await check(p); }
  await searchForm(page); await check("results");
});

test("reduced motion skips the intro and settings survive a reload", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Start My Journey" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Skip intro" })).toHaveCount(0);
  await page.goto("/settings");
  await page.getByText("High contrast", { exact: true }).click();
  await page.getByText("Largest", { exact: true }).click();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "contrast");
  await expect(page.getByRole("radio", { name: "Largest" })).toBeChecked();
});

test("the intro can be skipped and is shown once", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Skip intro" }).click();
  await expect(page.getByRole("button", { name: "Start My Journey" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Skip intro" })).toHaveCount(0);
});

test("replies are announced when the assistant's voice is off", async ({ page }) => {
  await prefs(page, { screenReader: true });
  await page.goto("/assistant");
  await expect(page.locator('[aria-live="polite"]').filter({ hasText: /BUSX AI|travel/ })).toHaveCount(1);
});
