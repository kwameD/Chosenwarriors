import crypto from "node:crypto";
import { InputError, imageExtension, notification, submission, validateContent } from "./validation.mjs";

const ministryEmail = process.env.MINISTRY_EMAIL || "chosenwarriorsofficial@gmail.com";
const region = process.env.AWS_REGION || "us-east-1";
const sesFromEmail = process.env.SES_FROM_EMAIL || ministryEmail;
const siteContentTable = process.env.SITE_CONTENT_TABLE;
const uploadBucket = process.env.UPLOAD_BUCKET;
const adminPassword = process.env.ADMIN_PASSWORD;

const inboxTable = process.env.INBOX_TABLE;

const corsHeaders = {
  "Access-Control-Allow-Headers": "Content-Type,Authorization",
  "Access-Control-Allow-Methods": "GET,OPTIONS,POST,PUT",
  "Access-Control-Allow-Origin": "*",
  "Cache-Control": "private, no-store",
  "Content-Type": "application/json",
};

const folders = { contact: "contactMessages", prayer: "prayerRequests", subscribe: "subscribers" };

export async function handler(event) {
  const method = event.requestContext?.http?.method || "";
  const path = event.rawPath || "";
  const route = method + " " + path;
  if (method === "OPTIONS") return jsonResponse(204, {});

  try {
    const body = JSON.parse(event.body || "{}");
    if (route === "GET /api/content") return jsonResponse(200, { ok: true, content: await readSiteContent() });

    if (route === "POST /api/admin/login") {
      if (!adminPassword) return jsonResponse(503, { ok: false, error: "Admin login is not configured on this server." });
      if (body?.password !== adminPassword) return jsonResponse(401, { ok: false, error: "Invalid admin password." });

      // Amplify's no-cookie proxy uses a bearer token. Only its digest is stored.
      const adminToken = crypto.randomBytes(32).toString("hex");
      await dynamodbRequest("DynamoDB_20120810.PutItem", {
        TableName: inboxTable,
        Item: { ...sessionKey(adminToken), expires_at: { N: String(Math.floor(Date.now() / 1000) + 28800) } },
      });
      return jsonResponse(200, { ok: true, adminToken });
    }

    const type = path.split("/").at(-1);
    if (method === "POST" && path === "/api/" + type && Object.hasOwn(folders, type)) {
      const record = submission(type, body);
      const inserted = await saveSubmission(type, record);
      if (inserted) {
        await sendMinistryEmail(notification(type, record)).catch(() => console.error("Ministry notification failed:", type));
      }
      return jsonResponse(200, { ok: true });
    }

    const token = String(event.headers?.authorization || event.headers?.Authorization || "").replace(/^Bearer\s+/i, "");
    if (route === "POST /api/admin/logout") {
      if (token && adminPassword) await dynamodbRequest("DynamoDB_20120810.DeleteItem", { TableName: inboxTable, Key: sessionKey(token) });
      return jsonResponse(200, { ok: true });
    }
    if (!(await isAdmin(token))) return jsonResponse(401, { ok: false, error: "Admin login required." });

    if (route === "POST /api/admin/inbox") {
      const records = await Promise.all(Object.entries(folders).map(async ([type, key]) => [key, await readFolder(type)]));
      return jsonResponse(200, { ok: true, ...Object.fromEntries(records) });
    }
    if (route === "PUT /api/content") {
      const content = validateContent(body.content);
      await saveSiteContent(content);
      return jsonResponse(200, { ok: true, content });
    }
    if (route === "POST /api/uploads") return jsonResponse(200, { ok: true, ...(await createUploadTarget(body)) });
    return jsonResponse(404, { ok: false, error: "API route not found." });
  } catch (error) {
    if (error instanceof InputError) return jsonResponse(400, { ok: false, error: error.message });
    if (error instanceof SyntaxError) return jsonResponse(400, { ok: false, error: "Invalid JSON." });
    console.error("Ministry API failed:", error.name);
    return jsonResponse(500, { ok: false, error: "Ministry service unavailable. Please try again." });
  }
}

function sessionKey(token) {
  return { folder: { S: "session" }, id: { S: crypto.createHmac("sha256", adminPassword).update(token).digest("hex") } };
}

async function isAdmin(token) {
  if (!adminPassword || !/^[a-f0-9]{64}$/.test(token)) return false;
  const result = await dynamodbRequest("DynamoDB_20120810.GetItem", {
    TableName: inboxTable, Key: sessionKey(token), ConsistentRead: true,
  });
  return Number(result.Item?.expires_at?.N) > Date.now() / 1000;
}

async function saveSubmission(type, record) {
  const id = type === "subscribe" ? sha256(record.email) : record.id;
  try {
    await dynamodbRequest("DynamoDB_20120810.PutItem", {
      TableName: inboxTable,
      Item: { folder: { S: type }, id: { S: id }, payload: { S: JSON.stringify(record) } },
      ConditionExpression: "attribute_not_exists(id)",
    });
    return true;
  } catch (error) {
    if (type === "subscribe" && error.name.endsWith("ConditionalCheckFailedException")) return false;
    throw error;
  }
}

async function readFolder(type) {
  let cursor;
  const records = [];
  do {
    const page = await dynamodbRequest("DynamoDB_20120810.Query", {
      TableName: inboxTable,
      KeyConditionExpression: "#folder = :type",
      ExpressionAttributeNames: { "#folder": "folder" },
      ExpressionAttributeValues: { ":type": { S: type } },
      ExclusiveStartKey: cursor,
      ConsistentRead: true,
    });
    for (const item of page.Items) records.push(JSON.parse(item.payload.S));
    cursor = page.LastEvaluatedKey;
  } while (cursor);
  return records.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

async function readSiteContent() {
  if (!siteContentTable) {
    return {};
  }

  const response = await dynamodbRequest("DynamoDB_20120810.GetItem", {
    TableName: siteContentTable,
    ConsistentRead: true,
    Key: {
      content_key: { S: "editable" },
    },
  });

  const value = response.Item?.content_json?.S;
  return value ? JSON.parse(value) : {};
}

async function saveSiteContent(content) {
  if (!siteContentTable) {
    throw new Error("Site content storage is not configured.");
  }

  await dynamodbRequest("DynamoDB_20120810.PutItem", {
    TableName: siteContentTable,
    Item: {
      content_key: { S: "editable" },
      content_json: { S: JSON.stringify(content) },
      updated_at: { S: new Date().toISOString() },
    },
  });
}

async function createUploadTarget(body = {}) {
  if (!uploadBucket) {
    throw new Error("Image upload storage is not configured.");
  }

  const contentType = String(body.contentType || "").trim();

  const objectKey = "uploads/" + crypto.randomUUID() + "." + imageExtension(contentType);

  return {
    uploadUrl: createPresignedS3PutUrl({
      bucket: uploadBucket,
      contentType,
      key: objectKey,
    }),
    publicUrl: `https://${uploadBucket}.s3.${region}.amazonaws.com/${encodeS3Key(objectKey)}`,
  };
}

async function dynamodbRequest(target, body) {
  const response = await signedAwsRequest({
    body: JSON.stringify(body),
    headers: {
      "content-type": "application/x-amz-json-1.0",
      "x-amz-target": target,
    },
    method: "POST",
    service: "dynamodb",
  });
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const error = new Error("DynamoDB request failed.");
    error.name = data.__type || "DynamoDBError";
    throw error;
  }

  return data;
}

function createPresignedS3PutUrl({ bucket, contentType, key }) {
  const service = "s3";
  const host = `${bucket}.s3.${region}.amazonaws.com`;
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const canonicalUri = `/${encodeS3Key(key)}`;
  const queryParams = {
    "X-Amz-Algorithm": "AWS4-HMAC-SHA256",
    "X-Amz-Credential": `${process.env.AWS_ACCESS_KEY_ID}/${credentialScope}`,
    "X-Amz-Date": amzDate,
    "X-Amz-Expires": "300",
    "X-Amz-SignedHeaders": "content-type;host",
  };

  if (process.env.AWS_SESSION_TOKEN) {
    queryParams["X-Amz-Security-Token"] = process.env.AWS_SESSION_TOKEN;
  }

  const canonicalQuery = canonicalizeQuery(queryParams);
  const canonicalHeaders = `content-type:${contentType}\nhost:${host}\n`;
  const canonicalRequest = ["PUT", canonicalUri, canonicalQuery, canonicalHeaders, "content-type;host", "UNSIGNED-PAYLOAD"].join("\n");
  const stringToSign = ["AWS4-HMAC-SHA256", amzDate, credentialScope, sha256(canonicalRequest)].join("\n");
  const signature = hmac(getSigningKey(dateStamp, region, service), stringToSign, "hex");

  return `https://${host}${canonicalUri}?${canonicalQuery}&X-Amz-Signature=${signature}`;
}

function canonicalizeQuery(params) {
  return Object.entries(params)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
    .join("&");
}

function encodeS3Key(key) {
  return key.split("/").map((part) => encodeURIComponent(part)).join("/");
}

function getSigningKey(dateStamp, signingRegion, service) {
  const dateKey = hmac(`AWS4${process.env.AWS_SECRET_ACCESS_KEY}`, dateStamp);
  const dateRegionKey = hmac(dateKey, signingRegion);
  const dateRegionServiceKey = hmac(dateRegionKey, service);
  return hmac(dateRegionServiceKey, "aws4_request");
}

function hmac(key, value, encoding) {
  return crypto.createHmac("sha256", key).update(value).digest(encoding);
}

function sha256(value) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

async function sendMinistryEmail({ fields, heading, replyTo, subject }) {
  const text = Object.entries(fields).map(([label, value]) => `${label}: ${value}`).join("\n");
  const htmlRows = Object.entries(fields)
    .map(([label, value]) => `<p><strong>${escapeHtml(label)}:</strong><br />${escapeHtml(value)}</p>`)
    .join("");
  const payload = new URLSearchParams({
    Action: "SendEmail",
    Source: `Chosen Warriors <${sesFromEmail}>`,
    "Destination.ToAddresses.member.1": ministryEmail,
    "Message.Subject.Data": subject,
    "Message.Subject.Charset": "UTF-8",
    "Message.Body.Text.Data": text,
    "Message.Body.Text.Charset": "UTF-8",
    "Message.Body.Html.Data": `<h2>${escapeHtml(heading)}</h2>${htmlRows}`,
    "Message.Body.Html.Charset": "UTF-8",
    Version: "2010-12-01",
  });

  if (replyTo) {
    payload.set("ReplyToAddresses.member.1", replyTo);
  }

  const response = await signedAwsRequest({
    body: payload.toString(),
    headers: {
      "content-type": "application/x-www-form-urlencoded; charset=utf-8",
    },
    method: "POST",
    service: "email",
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`SES error: ${errorText}`);
  }
}

function jsonResponse(statusCode, payload, extraHeaders = {}) {
  return {
    statusCode,
    headers: { ...corsHeaders, ...extraHeaders },
    body: statusCode === 204 ? "" : JSON.stringify(payload),
  };
}

async function signedAwsRequest({ body, headers = {}, method, service }) {
  const host = `${service}.${region}.amazonaws.com`;
  const payload = body || "";
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const requestHeaders = {
    ...headers,
    host,
    "x-amz-date": amzDate,
  };

  if (process.env.AWS_SESSION_TOKEN) {
    requestHeaders["x-amz-security-token"] = process.env.AWS_SESSION_TOKEN;
  }

  const signedHeaders = Object.keys(requestHeaders).sort().join(";");
  const canonicalHeaders = Object.keys(requestHeaders)
    .sort()
    .map((key) => `${key}:${requestHeaders[key]}\n`)
    .join("");
  const canonicalRequest = [method, "/", "", canonicalHeaders, signedHeaders, sha256(payload)].join("\n");
  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = ["AWS4-HMAC-SHA256", amzDate, credentialScope, sha256(canonicalRequest)].join("\n");
  const signature = hmac(getSigningKey(dateStamp, region, service), stringToSign, "hex");

  requestHeaders.authorization = `AWS4-HMAC-SHA256 Credential=${process.env.AWS_ACCESS_KEY_ID}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  return fetch(`https://${host}/`, {
    method,
    headers: requestHeaders,
    body: payload,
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
