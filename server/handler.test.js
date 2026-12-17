// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { defaultEditableContent } from "../src/services/editableContent";
import { submission, validateContent } from "../infra/lambda/email-handler/validation.mjs";

describe("shared ministry validation", () => {
  it("keeps intentional deletions, crops and valid video links", () => {
    const draft = {
      ...defaultEditableContent,
      ministryEvents: [],
      testimonyStories: [],
      settings: { ...defaultEditableContent.settings, sermon: "https://www.youtube.com/watch?v=3pAcTlJ-u9M&t=15" },
    };
    const result = validateContent(draft);
    expect(result.settings.sermon).toBe("https://youtu.be/3pAcTlJ-u9M");
    expect(result.settings.featuredEventSlug).toBe("");
    expect(result.ministryEvents).toEqual([]);
    expect(result.testimonyStories).toEqual([]);
    expect(result.siteImageCrops).toEqual(draft.siteImageCrops);
    expect(result.leadershipProfiles).toEqual(draft.leadershipProfiles);
    draft.settings.sermon = "https://fake.example/watch?v=3pAcTlJ-u9M";
    expect(() => validateContent(draft)).toThrow(/YouTube/);
  });

  it("ignores caller IDs and removes identifying fields for anonymous requests", () => {
    const record = submission("prayer", { id: "override", anonymous: true, name: "Visitor", email: "private@example.org", message: " Guidance " });
    expect(record).toMatchObject({ name: "Anonymous", email: "", message: "Guidance" });
    expect(record.id).not.toBe("override");
    expect(() => submission("contact", { message: " " })).toThrow(/required/);
  });
});

describe("Lambda API", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("keeps prayer details private, handles SES failure and revokes admin access", async () => {
    vi.stubEnv("ADMIN_PASSWORD", "lambda-test-only");
    vi.stubEnv("INBOX_TABLE", "inbox");
    vi.stubEnv("SITE_CONTENT_TABLE", "public");
    const items = new Map();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    let email;
    vi.stubGlobal("fetch", vi.fn(async (url, options) => {
      if (url.startsWith("https://email.")) {
        email = options.body;
        return new Response("SES unavailable", { status: 503 });
      }
      const command = options.headers["x-amz-target"].split(".").at(-1);
      const { Item, Key, ExpressionAttributeValues } = JSON.parse(options.body);
      if (command === "PutItem") items.set(Item.id.S, Item);
      if (command === "DeleteItem") items.delete(Key.id.S);
      if (command === "GetItem") return Response.json({ Item: items.get(Key.id?.S) });
      if (command === "Query") {
        const folder = ExpressionAttributeValues[":type"].S;
        return Response.json({ Items: [...items.values()].filter((item) => item.folder.S === folder) });
      }
      return Response.json({});
    }));
    const { handler } = await import("../infra/lambda/email-handler/index.mjs");
    const call = (path, body = {}, token = "", method = "POST") => handler({
      requestContext: { http: { method } }, rawPath: "/api/" + path,
      headers: { authorization: "Bearer " + token }, body: JSON.stringify(body),
    });

    expect((await call("admin/inbox")).statusCode).toBe(401);
    const result = await call("prayer", { name: "Visitor", email: "private@example.org", anonymous: true, message: "Please pray." });
    expect(result.statusCode).toBe(200);
    expect(email).toContain("Anonymous");
    expect(email).not.toContain("private");
    expect(log).toHaveBeenCalledWith("Ministry notification failed:", "prayer");
    log.mockRestore();
    const login = await call("admin/login", { password: "lambda-test-only" });
    const token = JSON.parse(login.body).adminToken;
    const inbox = await call("admin/inbox", {}, token);
    expect(inbox.headers["Cache-Control"]).toContain("no-store");
    expect(JSON.parse(inbox.body).prayerRequests[0]).toMatchObject({ email: "", name: "Anonymous", message: "Please pray." });
    expect((await call("content", {}, "", "GET")).body).not.toContain("Please pray");
    expect((await call("admin/logout", {}, token)).statusCode).toBe(200);
    expect((await call("admin/inbox", {}, token)).statusCode).toBe(401);
  });
});
