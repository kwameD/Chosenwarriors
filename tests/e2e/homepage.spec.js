import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => window.localStorage.clear());
});

const primarySections = [
  "home",
  "ministry-overview",
  "events",
  "testimonials",
  "partner",
];

test.describe("homepage flow", () => {
  test("loads the core page content and supports primary CTA navigation", async ({ page }) => {
    await page.goto("/");

    await expect(page).toHaveTitle(/Chosen Warriors/);
    await expect(page.getByRole("heading", { name: "Chosen Warriors" })).toBeVisible();

    for (const sectionId of primarySections) {
      await expect(page.locator(`#${sectionId}`)).toBeAttached();
    }

    await page.getByRole("link", { name: "Join Us" }).first().click();
    await expect(page.getByRole("heading", { name: "Connect With Us" })).toBeVisible();

    await page.getByRole("link", { name: "Submit Prayer Request" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Request Prayer" })).toBeVisible();
  });

  test("keeps the page layout within the viewport", async ({ page }) => {
    await page.goto("/");

    const hasHorizontalOverflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth > window.innerWidth;
    });

    expect(hasHorizontalOverflow).toBe(false);
  });
});

test.describe("navigation", () => {
  test("keeps desktop dropdowns open while moving into submenu links", async ({ page, isMobile }) => {
    test.skip(isMobile, "Desktop dropdowns are only visible on desktop viewports.");

    await page.goto("/");

    const primaryNavigation = page.getByRole("navigation", { name: "Primary navigation" });
    await primaryNavigation.getByRole("link", { name: "About" }).hover();
    await expect(primaryNavigation.getByRole("link", { name: "Mission & Vision" })).toBeVisible();

    await primaryNavigation.getByRole("link", { name: "Mission & Vision" }).hover();
    await expect(primaryNavigation.getByRole("link", { name: "Mission & Vision" })).toBeVisible();

    await primaryNavigation.getByRole("link", { name: "Contact" }).hover();
    await expect(primaryNavigation.getByRole("link", { name: "Prayer Requests" })).toBeVisible();

    await primaryNavigation.getByRole("link", { name: "Prayer Requests" }).hover();
    await expect(primaryNavigation.getByRole("link", { name: "Prayer Requests" })).toBeVisible();
  });

  test("opens the mobile menu and navigates across primary pages", async ({ page, isMobile }) => {
    test.skip(!isMobile, "Mobile menu is only visible on mobile viewports.");

    await page.goto("/");

    const menuButton = page.getByRole("button", { name: "Toggle menu" });
    await expect(menuButton).toHaveAttribute("aria-expanded", "false");

    await menuButton.click();

    await expect(menuButton).toHaveAttribute("aria-expanded", "true");

    const mobileNavigation = page.getByRole("navigation", { name: "Mobile navigation" });
    await expect(mobileNavigation.getByRole("link", { name: "Events" })).toBeVisible();

    await mobileNavigation.getByRole("link", { name: "Events" }).click();

    await expect(menuButton).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator("#events")).toBeInViewport();

    await menuButton.click();
    await page.getByRole("navigation", { name: "Mobile navigation" }).getByRole("link", { name: "About" }).click();
    await expect(menuButton).toHaveAttribute("aria-expanded", "false");
    await expect(page.getByRole("heading", { level: 1, name: "About Us" })).toBeVisible();

    await menuButton.click();
    await page.getByRole("navigation", { name: "Mobile navigation" }).getByRole("link", { name: "Contact" }).click();
    await expect(menuButton).toHaveAttribute("aria-expanded", "false");
    await expect(page.getByRole("heading", { level: 1, name: "Connect With Us" })).toBeVisible();
  });
});

test.describe("forms and ministry flows", () => {
  test("accepts user input in contact, prayer, and newsletter forms", async ({ page }) => {
    await page.goto("/");

    await page.goto("/#contact");
    const contactForm = page.getByRole("form", { name: "Contact form" });
    await contactForm.getByLabel("Name").fill("Test Visitor");
    await contactForm.getByLabel("Email").fill("visitor@example.com");
    await contactForm.getByLabel("Message").fill("I would like to connect.");
    await expect(contactForm.getByLabel("Message")).toHaveValue("I would like to connect.");
    await contactForm.getByRole("button", { name: "Send Message" }).click();
    await expect(page.getByRole("status")).toContainText("Thanks for reaching out");

    await page.goto("/#prayer-requests");
    const prayerForm = page.getByRole("form", { name: "Prayer request form" });
    await prayerForm.getByLabel("Name").fill("Prayer Partner");
    await prayerForm.getByLabel("Email").fill("prayer@example.com");
    await prayerForm.getByLabel("Prayer request").fill("Please pray for clarity.");
    await prayerForm.getByLabel("Submit anonymously").check();
    await expect(prayerForm.getByLabel("Email")).toBeDisabled();
    await expect(prayerForm.getByLabel("Prayer request")).toHaveValue("Please pray for clarity.");
    await prayerForm.getByRole("button", { name: "Submit Prayer Request" }).click();
    await expect(page.getByRole("status")).toContainText("prayer request has been received");

    await page.goto("/");
    const newsletterForm = page.getByRole("form", { name: "Newsletter signup form" });
    await newsletterForm.getByLabel("Email address").fill("news@example.com");
    await expect(newsletterForm.getByLabel("Email address")).toHaveValue("news@example.com");
    await newsletterForm.getByRole("button", { name: "Subscribe" }).click();
    await expect(page.getByRole("status")).toContainText("signed up");
  });

  test("supports partner and event workflows", async ({ page }) => {
    await page.goto("/#partner");
    await expect(page.getByRole("heading", { name: "Chosen to Rescue" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Give & Partner" }).first()).toHaveAttribute("href", "#give");
    await expect(page.getByRole("link", { name: "Our foundation" })).toHaveAttribute("href", "#foundation");

    await page.goto("/#events");
    await expect(page.locator("#events").getByRole("link", { name: "Join" }).first()).toHaveAttribute("href", /zoom|chat\.whatsapp/);

    await page.goto("/#event-daily-prayer-meeting");
    await expect(page.getByRole("heading", { level: 1, name: "Daily Prayer Meeting" })).toBeVisible();
    await expect(page.getByText("Monday - Friday")).toBeVisible();
    await expect(page.getByText("6:00 AM EST")).toBeVisible();
    await expect(page.getByText("Online")).toBeVisible();
    await expect(page.getByText("Join us for daily prayer as we seek God together.")).toBeVisible();
    await expect(page.getByRole("form", { name: "Daily Prayer Meeting registration form" })).toHaveCount(0);
  });

  test("does not expose the removed member portal and protects admin editing", async ({ page }) => {
    await page.goto("/#member-portal");
    await expect(page.getByRole("heading", { level: 1, name: "Chosen Warriors" })).toBeVisible();
    await expect(page.getByRole("form", { name: "Member signup form" })).toHaveCount(0);

    await page.goto("/#admin");
    await expect(page.getByRole("heading", { level: 1, name: "Ministry Admin" })).toBeVisible();
    await expect(page.getByRole("form", { name: "Admin login form" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Preview Admin Dashboard" })).toHaveCount(0);
  });

  test("does not expose the removed media route", async ({ page }) => {
    await page.goto("/#media");
    await expect(page.getByRole("heading", { level: 1, name: "Chosen Warriors" })).toBeVisible();
    await expect(page.locator("#media")).toHaveCount(0);
  });
});

test("opens the featured sermon and switches highlights", async ({ page }) => {
  await page.route("https://www.youtube-nocookie.com/**", (route) => route.fulfill({ body: "" }));
  await page.getByRole("button", { name: "Next highlight" }).click();
  await expect(page.getByRole("heading", { name: "Pray Together" })).toBeVisible();
  await page.getByRole("button", { name: "Previous highlight" }).click();
  await page.getByRole("button", { name: "Watch Sermon" }).click();
  await expect(page.locator("dialog iframe")).toHaveAttribute("src", /3pAcTlJ-u9M/);
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog iframe")).toHaveCount(0);
});

test("keeps navigation, hero and pathways within narrow and wide viewports", async ({ page, isMobile }) => {
  test.skip(isMobile, "Desktop browser with varying viewport dimensions.");
  await page.evaluate(() => document.fonts.ready);
  for (const width of [320, 375, 414, 540, 768, 1024, 1152, 1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 860 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    for (const name of await page.locator(".pathways h2").all()) {
      expect(await name.evaluate((el) => el.offsetHeight / parseFloat(getComputedStyle(el).lineHeight))).toBeLessThan(1.1);
    }
    expect(await page.locator(".btn-gold").first().evaluate((el) => getComputedStyle(el).backgroundColor)).not.toBe("rgba(0, 0, 0, 0)");
  }
});
