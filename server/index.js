import express from "express";
import nodemailer from "nodemailer";
import "dotenv/config";
import crypto from "node:crypto";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  readPlatformRecords,
  readSiteContent,
  saveContactMessage,
  savePrayerRequest,
  saveSiteContent,
  saveSubscriber,
} from "./database.js";
import { mkdir, writeFile } from "node:fs/promises";
import { validateContent, imageExtension, submission, notification, InputError } from "../infra/lambda/email-handler/validation.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, "..");
const isProduction = process.env.NODE_ENV === "production";
const port = Number(process.env.PORT || 4173);
const ministryEmail = process.env.MINISTRY_EMAIL || "chosenwarriorsofficial@gmail.com";
const uploads = resolve(dirname(process.env.DATABASE_PATH || "data/chosen-warriors.sqlite"), "uploads");
const adminSessions = new Map();
const loginAttempts = new Map();
const sessionDuration = 8 * 3600 * 1000;
const cookieOptions = { httpOnly: true, sameSite: "strict", secure: isProduction, path: "/" };
const app = express();

app.disable("x-powered-by");
app.use("/api", (request, response, next) => {
  response.set("Cache-Control", "private, no-store");
  if (request.method !== "GET" && request.headers["sec-fetch-site"] === "cross-site") {
    return response.status(403).json({ ok: false, error: "Invalid origin." });
  }
  next();
});
app.use(express.json({ limit: "420kb" }));

function sessionId(request) {
  return request.headers.cookie?.match(/(?:^|;\s*)cw_admin_session=([^;]+)/)?.[1];
}

function requireAdmin(request, response, next) {
  const id = sessionId(request);
  if (!(adminSessions.get(id) > Date.now())) {
    adminSessions.delete(id);
    return response.status(401).json({ ok: false, error: "Admin login required." });
  }
  next();
}

app.get("/api/platform", requireAdmin, inbox);
app.post("/api/admin/inbox", requireAdmin, inbox);
function inbox(_request, response) {
  response.json({ ok: true, ...readPlatformRecords() });
}

app.get("/api/content", (_request, response) => {
  response.json({ ok: true, content: readSiteContent({}) });
});

app.post("/api/admin/login", (request, response) => {
  const password = process.env.ADMIN_PASSWORD;
  if (!password) return response.status(503).json({ ok: false, error: "Admin login is not configured on this server." });

  const now = Date.now();
  for (const [key, value] of loginAttempts) if (value.until <= now) loginAttempts.delete(key);
  const attempts = loginAttempts.get(request.ip) || { count: 0, until: now + 60000 };
  if (attempts.count >= 8) return response.status(429).json({ ok: false, error: "Too many attempts. Try again in one minute." });
  if (request.body?.password !== password) {
    attempts.count++;
    loginAttempts.set(request.ip, attempts);
    return response.status(401).json({ ok: false, error: "Invalid admin password." });
  }

  loginAttempts.delete(request.ip);
  for (const [id, expiry] of adminSessions) if (expiry <= now) adminSessions.delete(id);
  adminSessions.delete(sessionId(request));
  const token = crypto.randomUUID();
  adminSessions.set(token, now + sessionDuration);
  response.cookie("cw_admin_session", token, { ...cookieOptions, maxAge: sessionDuration }).json({ ok: true });
});

app.post("/api/admin/logout", (request, response) => {
  adminSessions.delete(sessionId(request));
  response.clearCookie("cw_admin_session", cookieOptions).json({ ok: true });
});

app.put("/api/content", requireAdmin, (request, response) => {
  const content = validateContent(request.body?.content);
  response.json({ ok: true, content: saveSiteContent(content) });
});

app.post("/api/uploads", requireAdmin, (request, response) => {
  const filename = crypto.randomUUID() + "." + imageExtension(request.body?.contentType);
  response.json({ ok: true, uploadUrl: "/api/uploads/" + filename, publicUrl: "/uploads/" + filename });
});

app.put("/api/uploads/:name", requireAdmin, express.raw({ type: "image/*", limit: "5mb" }), async (request, response) => {
  const extension = imageExtension(request.headers["content-type"]);
  const name = request.params.name;
  const bytes = request.body;
  const signatures = { jpg: "ffd8ff", png: "89504e470d0a1a0a", webp: "52494646" };
  if (!/^[a-f0-9-]{36}\.(jpg|png|webp)$/.test(name) || !name.endsWith("." + extension) ||
      !Buffer.isBuffer(bytes) || !bytes.subarray(0, 8).toString("hex").startsWith(signatures[extension]) ||
      (extension === "webp" && bytes.toString("ascii", 8, 12) !== "WEBP")) {
    throw new InputError("Invalid image file.");
  }
  await mkdir(uploads, { recursive: true });
  await writeFile(resolve(uploads, name), bytes, { flag: "wx" });
  response.json({ ok: true });
});

app.use("/uploads", express.static(uploads, { fallthrough: false, setHeaders: (res) => res.set("X-Content-Type-Options", "nosniff") }));

const handlers = { contact: saveContactMessage, prayer: savePrayerRequest, subscribe: saveSubscriber };
for (const [type, save] of Object.entries(handlers)) {
  app.post("/api/" + type, async (request, response) => {
    const record = submission(type, request.body);
    const inserted = save(record);
    if (inserted) {
      await sendMinistryEmail(notification(type, record)).catch(() => console.error("Ministry notification failed:", type));
    }
    response.json({ ok: true });
  });
}
app.use("/api", (_request, response) => response.status(404).json({ ok: false, error: "API route not found." }));
app.use((error, _request, response, _next) => {
  const code = error instanceof InputError ? 400 : error.status || 500;
  const message = error instanceof InputError ? error.message : code === 413 ? "Request too large." : "Unable to process this request.";
  response.status(code).json({ ok: false, error: message });
});

if (isProduction) {
  app.use(express.static(resolve(root, "dist")));
  app.get(/^(?!\/api).*/, (_request, response) => {
    response.sendFile(resolve(root, "dist", "index.html"));
  });
} else {
  const vite = await import("vite");
  const viteServer = await vite.createServer({
    appType: "spa",
    root,
    server: {
      middlewareMode: true,
      fs: { deny: [".env", ".env.*", "*.{crt,pem}", "**/.git/**", "**/data/**", "**/*.sqlite*", "**/infra/terraform/**"] },
    },
  });
  app.use(viteServer.middlewares);
}

app.listen(port, isProduction ? undefined : "127.0.0.1", () => {
  console.log(`Chosen Warriors server running at http://127.0.0.1:${port}`);
});

async function sendMinistryEmail({ fields, heading, replyTo, subject }) {
  const transporter = createTransporter();
  const text = Object.entries(fields).map(([label, value]) => `${label}: ${value}`).join("\n");
  const htmlRows = Object.entries(fields)
    .map(([label, value]) => `<p><strong>${escapeHtml(label)}:</strong><br />${escapeHtml(value)}</p>`)
    .join("");

  if (!transporter) {
    return { delivery: "dry-run" };
  }

  await transporter.sendMail({
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    to: ministryEmail,
    replyTo: replyTo || undefined,
    subject,
    text,
    html: `<h2>${escapeHtml(heading)}</h2>${htmlRows}`,
  });

  return { delivery: "sent" };
}

function createTransporter() {
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) {
    return null;
  }

  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === "true",
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;")
    .replace(/\n/g, "<br />");
}
