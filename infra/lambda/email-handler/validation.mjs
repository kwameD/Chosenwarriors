import { randomUUID } from "node:crypto";

import { sermonId } from "./sermon.mjs";

export class InputError extends Error {}

function field(value, max = 5000) {
  if (typeof value !== "string" || value.length > max) throw new InputError("Invalid or overlong field.");
  return value.trim();
}

function emailAddress(value) {
  const email = field(value, 254).toLowerCase();
  if (!/^[^\s@,;<>?&#]+@[^\s@,;<>?&#]+\.[^\s@,;<>?&#]+$/.test(email)) {
    throw new InputError("Enter a valid email address.");
  }
  return email;
}

export function submission(type, body) {
  const createdAt = new Date().toISOString();
  if (type === "subscribe") return { email: emailAddress(body?.email || ""), createdAt };
  const prayer = type === "prayer";
  const anonymous = prayer && Boolean(body?.anonymous);
  const message = field(body?.message || "");
  if (!message) throw new InputError("Message is required.");
  return {
    id: randomUUID(),
    name: anonymous ? "Anonymous" : field(body.name || "", 120) || (prayer ? "Anonymous" : "Website Visitor"),
    email: anonymous || !body.email ? "" : emailAddress(body.email),
    message, createdAt,
    ...(prayer && { anonymous, confidential: Boolean(body.confidential) }),
  };
}

export function notification(type, record) {
  const heading = { contact: "New Contact Message", prayer: "New Prayer Request", subscribe: "New Newsletter Signup" }[type];
  const fields = {};
  if (record.name) fields.Name = record.name;
  fields.Email = record.email || "Not provided";
  if (type === "prayer") fields.Confidential = record.confidential ? "Yes" : "No";
  if (record.message) fields.Message = record.message;
  return { heading, subject: "Chosen Warriors: " + heading, fields, replyTo: record.email };
}

export function imageExtension(type) {
  const formats = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
  if (typeof type !== "string" || !Object.hasOwn(formats, type)) throw new InputError("Choose a JPG, PNG or WebP image.");
  return formats[type];
}

function link(value, image = false) {
  const address = field(value, 2048);
  if (image && /^\/(?:uploads\/)?[\w.-]+\.(?:png|webp|jpe?g)$/i.test(address)) return address;
  if (!/^https:\/\/[^\s\\]+$/i.test(address) || !URL.canParse(address)) {
    throw new InputError("Use a valid HTTPS address for each link.");
  }
  return address;
}

function position(value) {
  return Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 50;
}

function crop(item) {
  return { cropX: position(item?.cropX), cropY: position(item?.cropY) };
}

function rows(items, keys, required) {
  if (!Array.isArray(items) || items.length > 200) throw new InputError("Invalid content list.");
  return items.map((item) => {
    const row = { ...crop(item), image: item?.image ? link(item.image, true) : "" };
    for (const key of keys) row[key] = field(item?.[key] ?? "");
    if (!row[required]) throw new InputError("Missing " + required + ".");
    return row;
  });
}

export function validateContent(content) {
  if (!content?.settings || !content.siteImages) throw new InputError("Site settings are required.");
  const { siteImages, siteImageCrops, settings } = content;
  const events = rows(content.ministryEvents, ["title", "date", "time", "location", "description", "password", "slug"], "title");
  const slugs = new Set();
  events.forEach((event, index) => {
    const { link: address, capacity } = content.ministryEvents[index];
    if (!/^[a-z0-9-]+$/.test(event.slug) || slugs.has(event.slug)) throw new InputError("Invalid or duplicate event slug.");
    slugs.add(event.slug);
    event.link = address ? link(address) : "";
    if (capacity && (!Number.isSafeInteger(capacity) || capacity < 1)) throw new InputError("Enter a positive capacity.");
    event.capacity = capacity || "";
  });
  if (!sermonId(settings.sermon)) throw new InputError("Enter a valid YouTube video link for the featured sermon.");
  const result = {
    siteImages: {
      welcome: link(siteImages.welcome || "/worship-service.jpg", true),
      hero: link(siteImages.hero, true),
      foundationHero: link(siteImages.foundationHero, true),
    },
    siteImageCrops: {
      welcome: crop(siteImageCrops?.welcome),
      hero: crop(siteImageCrops?.hero),
      foundationHero: crop(siteImageCrops?.foundationHero),
    },
    ministryEvents: events,
    leadershipProfiles: rows(content.leadershipProfiles, ["name", "role", "intro", "bio"], "name"),
    testimonyStories: rows(content.testimonyStories, ["name", "headline", "date", "text"], "text"),
    settings: {
      sermon: "https://youtu.be/" + sermonId(settings.sermon),
      featuredEventSlug: slugs.has(settings.featuredEventSlug) ? settings.featuredEventSlug : events[0]?.slug || "",
      ...Object.fromEntries(["whatsapp", "instagram", "tiktok", "zoom", "youtube"].map((key) => [key, link(settings[key])])),
    },
  };
  if (Buffer.byteLength(JSON.stringify(result)) > 380000) throw new InputError("Site content exceeds the storage limit.");
  return result;
}
