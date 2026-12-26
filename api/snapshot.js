// src/mcp/storedVersion.ts
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { gzipSync, gunzipSync } from "node:zlib";
import { get, put } from "@vercel/blob";
var digest = (key) => createHash("sha256").update(key).digest("hex");
var projectPath = (locator) => "mcp/" + locator + ".json";
var archivePath = (version) => "published/" + version + ".json";
var unpack = (file) => gunzipSync(Buffer.from(file, "base64"), { maxOutputLength: 15e5 });
async function read(storeId, path) {
  const blob = await get(path, { storeId, access: "private", useCache: false });
  if (blob?.statusCode === 200) return new Response(blob.stream).json();
}
async function published(storeId, locator, version) {
  const state = await read(storeId, projectPath(locator));
  const current = state?.review ? state.review.published : state;
  const saved = current?.openKey && digest(current.openKey) === version ? current : await read(storeId, archivePath(version));
  if (!saved?.openKey || !saved.packedFile || saved.expires <= Date.now() || !saved.openKey.startsWith(locator) || digest(saved.openKey) !== version) return null;
  return { key: saved.openKey, file: saved.packedFile };
}
var sign = (key, body) => createHmac("sha256", key).update(body).digest();
async function issueVersionTicket(storeId, key) {
  if (!/^[a-f0-9]{128}$/.test(key) || !await published(storeId, key.slice(0, 64), digest(key))) return null;
  return signTicket(key);
}
function signTicket(key) {
  const locator = key.slice(0, 64), version = digest(key);
  const body = locator + version + Date.now().toString(16).padStart(12, "0") + randomBytes(16).toString("hex");
  return body + sign(key, body).toString("hex");
}
async function redeemVersion(storeId, ticket) {
  if (!/^[a-f0-9]{236}$/.test(ticket)) return null;
  const issued = parseInt(ticket.slice(128, 140), 16);
  const age = Date.now() - issued;
  if (age < 0 || age >= 6e5) return null;
  const saved = await published(storeId, ticket.slice(0, 64), ticket.slice(64, 128));
  if (!saved || !timingSafeEqual(sign(saved.key, ticket.slice(0, -64)), Buffer.from(ticket.slice(-64), "hex"))) return null;
  const file = unpack(saved.file);
  const path = "redeemed/" + digest(ticket);
  try {
    await put(path, "used", { storeId, access: "private", ttlDays: 1, addRandomSuffix: false, allowOverwrite: false });
  } catch (error) {
    const claim = await get(path, { storeId, access: "private", useCache: false });
    await claim?.stream?.cancel();
    if (claim?.statusCode === 200) return null;
    throw error;
  }
  return file;
}

// src/mcp/snapshot.ts
import { randomBytes as randomBytes2 } from "node:crypto";
import { get as get2, put as put2, BlobPreconditionFailedError } from "@vercel/blob";
var snapshotPath = (key) => "snapshots/" + digest(key) + ".viiiz";
var ticketPath = (key) => "tickets/" + digest(key);
async function issueTicket(storeId, path) {
  if (!/^snapshots\/[a-f0-9]{64}\.viiiz$/.test(path)) return null;
  const file = await get2(path, { storeId, access: "private", useCache: false });
  await file?.stream?.cancel();
  if (file?.statusCode !== 200 || Date.now() >= file.blob.uploadedAt.getTime() + 7 * 864e5) return null;
  const ticket = randomBytes2(32).toString("hex");
  await put2(ticketPath(ticket), path, { storeId, access: "private", ttlDays: 1, addRandomSuffix: false });
  return ticket;
}
async function snapshot(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("Access-Control-Allow-Origin", "*");
  if (req.method === "OPTIONS") return res.writeHead(204, {
    "Access-Control-Allow-Headers": "Authorization",
    "Access-Control-Allow-Methods": "POST"
  }).end();
  if (req.method !== "POST") return res.writeHead(405, { Allow: "POST" }).end();
  const key = /^Bearer ([a-f0-9]{64}|[a-f0-9]{128}|[a-f0-9]{236})$/.exec(req.headers.authorization ?? "")?.[1];
  const storeId = process.env.MCP_STORE_ID;
  if (!storeId || !key) return res.writeHead(404).end();
  const read2 = { storeId, access: "private", useCache: false };
  const write = { storeId, access: "private", ttlDays: 1, addRandomSuffix: false };
  try {
    if (req.url?.split("?")[1] === "issue") {
      const ticket = key.length === 128 ? await issueVersionTicket(storeId, key) : key.length === 64 ? await issueTicket(storeId, snapshotPath(key)) : null;
      if (!ticket) return res.writeHead(404).end();
      return res.writeHead(200, { "Content-Type": "text/plain" }).end(ticket);
    }
    if (key.length === 236) {
      const file2 = await redeemVersion(storeId, key);
      if (!file2) return res.writeHead(404).end();
      return res.writeHead(200, { "Content-Type": "application/json", "X-Content-Type-Options": "nosniff" }).end(file2);
    }
    if (key.length !== 64) return res.writeHead(404).end();
    const token = await get2(ticketPath(key), read2);
    if (token?.statusCode !== 200 || Date.now() >= token.blob.uploadedAt.getTime() + 6e5) {
      await token?.stream?.cancel();
      return res.writeHead(404).end();
    }
    const path = await new Response(token.stream).text();
    if (!/^snapshots\/[a-f0-9]{64}\.viiiz$/.test(path)) return res.writeHead(404).end();
    await put2(ticketPath(key), "used", { ...write, ifMatch: token.blob.etag });
    const file = await get2(path, read2);
    if (file?.statusCode !== 200 || Date.now() >= file.blob.uploadedAt.getTime() + 7 * 864e5) {
      await file?.stream?.cancel();
      return res.writeHead(404).end();
    }
    const bytes = await new Response(file.stream).arrayBuffer();
    res.writeHead(200, { "Content-Type": "application/json", "X-Content-Type-Options": "nosniff" }).end(Buffer.from(bytes));
  } catch (error) {
    res.writeHead(error instanceof BlobPreconditionFailedError ? 404 : 503).end();
  }
}
export {
  snapshot as default,
  issueTicket,
  snapshotPath
};
