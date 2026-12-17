import { expect, test } from "@playwright/test";

async function expectPortraits(frames) {
  await expect(frames.first()).toBeAttached();
  const measurements = await frames.evaluateAll((items) => items.map((frame) => ({
    ratio: frame.offsetWidth / frame.offsetHeight,
    fit: getComputedStyle(frame.querySelector("img")).objectFit,
  })));
  for (const { ratio, fit } of measurements) {
    expect(ratio).toBeCloseTo(0.75, 2);
    expect(fit).toBe("contain");
  }
}

test("fits complete artwork into the same 3:4 frame in the editor and public pages", async ({ page }) => {
  await page.goto("/#admin");
  await page.getByLabel("Admin password").fill(process.env.CW_TEST_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  for (const name of ["Pictures", "Leadership", "Events"]) {
    await page.getByRole("button", { name, exact: true }).click();
    await expectPortraits(page.locator(".photo-editor .photo"));
  }
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.getByLabel("Admin password").waitFor();
  for (const route of ["home", "events", "event-daily-prayer-meeting", "leadership", "about", "foundation", "give"]) {
    await page.goto("/#" + route);
    await expect(page.locator("#" + route)).toBeAttached();
    await expectPortraits(page.locator("main .photo"));
  }
});

test("shows uploaded slide artwork and testimony photos without cropping", async ({ page }) => {
  const image = "/founder-davina-bonsu.jpg";
  await page.route("**/api/content", (route) => route.fulfill({
    json: { ok: true, content: {
      siteImages: { welcome: image, foundationHero: "/ministry-gathering.jpg" },
      testimonyStories: [{ image: "/rescue.jpg", headline: "Our story", text: "Thank you." }],
    } },
  }));
  await page.goto("/");
  await expectPortraits(page.locator("#home .photo"));
  await page.getByRole("button", { name: "Previous highlight" }).click();
  await expect(page.locator("#home .photo img")).toHaveAttribute("src", "/ministry-gathering.jpg");
  await expectPortraits(page.locator("#home .photo"));
  await page.goto("/#testimonials");
  await expectPortraits(page.locator(".story .photo"));
});

test("reveals pictures and text once on scroll without hiding the first screen", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  await expect(page.locator(".hero-copy")).toHaveCSS("opacity", "1");
  const photo = page.locator("#partner .photo");
  const heading = page.locator("#partner h2");
  for (const item of [photo, heading]) {
    await expect(item).toHaveCSS("opacity", "0");
    await item.evaluate((node) => {
      node.addEventListener("animationstart", () => {
        node.dataset.starts = String(Number(node.dataset.starts || 0) + 1);
      });
    });
  }
  for (const item of [photo, heading]) {
    await item.evaluate((node) => node.scrollIntoView({ block: "center", behavior: "instant" }));
    await expect(item).toHaveAttribute("data-starts", "1");
    await expect(item).toHaveCSS("opacity", "1");
  }
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await expect(photo).not.toBeInViewport();
  await photo.evaluate((node) => node.scrollIntoView({ behavior: "instant" }));
  await expect(photo).toHaveCSS("opacity", "1");
  await expect(photo).toHaveAttribute("data-starts", "1");
});

test("keeps content visible without motion or an intersection observer", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const photo = page.locator("#partner .photo");
  await expect(photo).toHaveCSS("opacity", "1");
  await expect(photo).toHaveCSS("animation-name", "none");
  await expect(page.locator("html")).toHaveCSS("scroll-behavior", "auto");
  await page.addInitScript(() => { window.IntersectionObserver = undefined; });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.reload();
  await expect(photo).toHaveCSS("opacity", "1");
});
