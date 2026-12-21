require("dotenv").config();

const express = require("express");
const session = require("express-session");
const { TelegramClient } = require("telegram");
const { StringSession } = require("telegram/sessions");
const { Api } = require("telegram");
const crypto = require("crypto");

const app = express();
const PORT = Number(process.env.PORT || 3000);
const API_ID = Number(process.env.API_ID);
const API_HASH = process.env.API_HASH;
const SESSION_SECRET = process.env.SESSION_SECRET;

if (!API_ID || !API_HASH || !SESSION_SECRET) {
  console.error("Set API_ID, API_HASH and SESSION_SECRET in .env (see .env.example).");
  process.exit(1);
}

app.set("trust proxy", 1);
app.use(express.json({ limit: "1mb" }));
app.use(session({
  name: "telecore.sid",
  secret: SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 1000 * 60 * 60 * 12
  }
}));
app.use(express.static("public"));

const clients = new Map();
const pending = new Map();

function getClient(req) {
  return clients.get(req.sessionID);
}
function requireClient(req, res, next) {
  const client = getClient(req);
  if (!client || !client.connected) return res.status(401).json({ error: "Not logged in" });
  req.tg = client;
  next();
}
function safeError(err) {
  const msg = String(err && err.message || "Telegram request failed");
  if (/PHONE_CODE_INVALID|PHONE_CODE_EXPIRED|SESSION_PASSWORD_NEEDED|PASSWORD_HASH_INVALID/.test(msg)) return msg;
  return "Telegram request failed. Check the details and try again.";
}
function cleanText(value, max = 4000) {
  return String(value || "").trim().slice(0, max);
}

app.get("/api/status", (req, res) => {
  const client = getClient(req);
  res.json({ loggedIn: !!(client && client.connected) });
});

app.post("/api/auth/send-code", async (req, res) => {
  try {
    const phoneNumber = cleanText(req.body.phoneNumber, 32);
    if (!/^\+[1-9]\d{6,14}$/.test(phoneNumber)) {
      return res.status(400).json({ error: "Enter the phone number in international format, for example +77001234567." });
    }
    const client = new TelegramClient(new StringSession(""), API_ID, API_HASH, {
      connectionRetries: 5
    });
    await client.connect();
    const sent = await client.sendCode({ apiId: API_ID, apiHash: API_HASH }, phoneNumber);
    pending.set(req.sessionID, {
  client,
  phoneNumber,
  phoneCodeHash: sent.phoneCodeHash
});

req.session.authStarted = true;

await new Promise((resolve, reject) => {
  req.session.save(err => {
    if (err) reject(err);
    else resolve();
  });
});

res.json({
  ok: true,
  message: "Code request sent. Check Telegram."
});
    res.json({ ok: true, message:pending.set(req.sessionID "Code request sent. Check Telegram." });
  } catch (err) {
    res.status(400).json({ error: safeError(err) });
  }
});

app.post("/api/auth/sign-in", async (req, res) => {
  const item = pending.get(req.sessionID);
  if (!item) return res.status(400).json({ error: "Request a login code first." });
  const code = cleanText(req.body.code, 16).replace(/\s/g, "");
  if (!code) return res.status(400).json({ error: "Enter the login code." });
  try {
    await item.client.invoke(new Api.auth.SignIn({
      phoneNumber: item.phoneNumber,
      phoneCodeHash: item.phoneCodeHash,
      phoneCode: code
    }));
    clients.set(req.sessionID, item.client);
    pending.delete(req.sessionID);
    res.json({ ok: true });
  } catch (err) {
    const message = String(err && err.message || "");
    if (message.includes("SESSION_PASSWORD_NEEDED")) {
      return res.status(409).json({ needsPassword: true, error: "This account has two-step verification enabled. Enter its password." });
    }
    res.status(400).json({ error: safeError(err) });
  }
});

app.post("/api/auth/password", async (req, res) => {
  const item = pending.get(req.sessionID);
  if (!item) return res.status(400).json({ error: "Login session expired. Request a new code." });
  try {
    const password = String(req.body.password || "");
    const { computeCheck } = require("telegram/Password");
    const passwordInfo = await item.client.invoke(new Api.account.GetPassword());
    const passwordCheck = await computeCheck(passwordInfo, password);
    await item.client.invoke(new Api.auth.CheckPassword({ password: passwordCheck }));
    clients.set(req.sessionID, item.client);
    pending.delete(req.sessionID);
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: safeError(err) });
  }
});

app.get("/api/me", requireClient, async (req, res) => {
  try {
    const me = await req.tg.getMe();
    res.json({
      id: String(me.id),
      firstName: me.firstName || "",
      lastName: me.lastName || "",
      username: me.username || "",
      phone: me.phone || ""
    });
  } catch (err) { res.status(500).json({ error: safeError(err) }); }
});

app.get("/api/dialogs", requireClient, async (req, res) => {
  try {
    const dialogs = await req.tg.getDialogs({ limit: 80 });
    res.json(dialogs.map(d => ({
      id: String(d.id),
      title: d.title || d.name || "Unknown chat",
      unreadCount: d.unreadCount || 0,
      isUser: !!d.isUser,
      isGroup: !!d.isGroup,
      isChannel: !!d.isChannel,
      lastMessage: d.message && d.message.message ? d.message.message.slice(0, 100) : ""
    })));
  } catch (err) { res.status(500).json({ error: safeError(err) }); }
});

app.get("/api/messages/:id", requireClient, async (req, res) => {
  try {
    const messages = await req.tg.getMessages(req.params.id, { limit: 50 });
    res.json(messages.reverse().map(m => ({
      id: String(m.id),
      text: m.message || "",
      date: m.date ? new Date(m.date * 1000).toISOString() : null,
      outgoing: !!m.out
    })));
  } catch (err) { res.status(400).json({ error: safeError(err) }); }
});

app.post("/api/messages/:id", requireClient, async (req, res) => {
  try {
    const text = cleanText(req.body.text, 4096);
    if (!text) return res.status(400).json({ error: "Message cannot be empty." });
    await req.tg.sendMessage(req.params.id, { message: text });
    res.json({ ok: true });
  } catch (err) { res.status(400).json({ error: safeError(err) }); }
});

app.post("/api/logout", async (req, res) => {
  const client = getClient(req);
  try { if (client) await client.disconnect(); } catch {}
  clients.delete(req.sessionID);
  const item = pending.get(req.sessionID);
  try { if (item) await item.client.disconnect(); } catch {}
  pending.delete(req.sessionID);
  req.session.destroy(() => res.json({ ok: true }));
});

app.listen(PORT, () => console.log(`TeleCore Web running at http://localhost:${PORT}`));
