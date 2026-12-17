import { expect, test } from "@playwright/test";

test("private inbox, image upload, publication, deletion and logout", async ({ page, request, isMobile }) => {
  test.skip(isMobile, "Only one writer should publish to the shared test database.");
  expect((await request.get("/api/platform")).status()).toBe(401);
  expect((await request.post("/api/admin/inbox")).status()).toBe(401);
  expect((await request.put("/api/content", { data: {} })).status()).toBe(401);
  expect((await request.post("/api/uploads", { data: {} })).status()).toBe(401);

  const message = "Private prayer " + Date.now();
  const prayer = await request.post("/api/prayer", {
    data: { name: "Secret", email: "secret@example.org", message, anonymous: true, confidential: true },
  });
  expect(prayer.ok()).toBe(true);
  for (const email of ["Inbox@example.org", "inbox@example.org"]) {
    expect((await request.post("/api/subscribe", { data: { email } })).ok()).toBe(true);
  }
  await page.goto("/#admin");
  await page.getByLabel("Admin password").fill(process.env.CW_TEST_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByLabel("Search inbox").fill(message);
  const row = page.locator("details").filter({ hasText: message });
  await row.locator("summary").click();
  await expect(row).toContainText("Anonymous");
  await expect(row).toContainText("Confidential");
  await expect(row).not.toContainText("secret@example.org");
  await page.getByRole("button", { name: /Newsletter/ }).click();
  await expect(page.locator("summary").filter({ hasText: "inbox@example.org" })).toHaveCount(1);

  await page.getByRole("button", { name: "Events" }).click();
  await page.getByRole("button", { name: "Add Event" }).click();
  const lastEvent = page.locator("article").last();
  await lastEvent.getByLabel("Title").fill("New Gathering");
  await lastEvent.locator("input[type=file]").setInputFiles("public/ministry-gathering.jpg");
  await expect(lastEvent.locator("img")).toHaveAttribute("src", /^\/uploads\//);
  await page.getByRole("button", { name: "Publish changes" }).click();
  await expect(page.getByRole("status")).toContainText("Updates saved");
  const published = (await (await request.get("/api/content")).json()).content;
  expect(published.ministryEvents.at(-1).title).toBe("New Gathering");
  expect((await request.get(published.ministryEvents.at(-1).image)).ok()).toBe(true);
  expect(JSON.stringify(published)).not.toContain(message);
  const unsafe = { ...published, settings: { ...published.settings, youtube: "javascript:alert(1)" } };
  const invalidStatus = await page.evaluate(async (content) => {
    const response = await fetch("/api/content", {
      method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ content }),
    });
    return response.status;
  }, unsafe);
  expect(invalidStatus).toBe(400);
  await page.reload();
  await page.getByRole("button", { name: "Events" }).click();
  await expect(lastEvent.getByLabel("Title")).toHaveValue("New Gathering");
  await lastEvent.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("button", { name: "Publish changes" }).click();
  await expect(page.getByRole("status")).toContainText("Updates saved");
  expect(await (await request.get("/api/content")).text()).not.toContain("New Gathering");
  await page.getByRole("button", { name: "Sermons" }).click();
  const sermon = page.getByLabel("YouTube video link");
  await sermon.fill("https://example.org/video");
  await expect(page.getByRole("alert")).toBeVisible();
  await sermon.fill("https://www.youtube.com/watch?v=3pAcTlJ-u9M");
  await page.getByRole("button", { name: "Publish changes" }).click();
  await expect(page.getByRole("status")).toContainText("Updates saved");
  await expect(sermon).toHaveValue("https://youtu.be/3pAcTlJ-u9M");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByLabel("Admin password")).toBeVisible();
  expect(await page.evaluate(async () => (await fetch("/api/platform")).status)).toBe(401);
});
