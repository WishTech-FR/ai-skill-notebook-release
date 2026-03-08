"use strict";

let _deps = null;

function loadDeps() {
  if (_deps) return _deps;
  try {
    const imapMod = require("imapflow");
    const parserMod = require("mailparser");
    const smtpMod = require("nodemailer");
    const ImapFlow = imapMod && imapMod.ImapFlow;
    const simpleParser = parserMod && parserMod.simpleParser;
    if (typeof ImapFlow !== "function" || typeof simpleParser !== "function" || !smtpMod) {
      throw new Error("invalid-exports");
    }
    _deps = { ImapFlow, simpleParser, nodemailer: smtpMod };
    return _deps;
  } catch (e) {
    const msg = asString(e && e.message ? e.message : e) || "unknown";
    throw new Error(
      `Missing runtime deps (imapflow/mailparser/nodemailer): ${msg}. Install dependencies or bundle handler with ncc.`
    );
  }
}

function asString(v) {
  return String(v == null ? "" : v).trim();
}

function asInt(v, fallback) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.trunc(n);
}

function asBool(v, fallback = false) {
  if (typeof v === "boolean") return v;
  const s = asString(v).toLowerCase();
  if (!s) return !!fallback;
  if (["1", "true", "yes", "on"].includes(s)) return true;
  if (["0", "false", "no", "off"].includes(s)) return false;
  return !!fallback;
}

function asObject(v) {
  return v && typeof v === "object" && !Array.isArray(v) ? v : {};
}

function nowMs() {
  return Date.now();
}

function isoOrEmpty(v) {
  const s = asString(v);
  if (!s) return "";
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString();
}

function parseDateOrNull(v) {
  const s = isoOrEmpty(v);
  if (!s) return null;
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return null;
  return d;
}

function makeImapDate(v) {
  const d = parseDateOrNull(v);
  if (!d) return null;
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function normalizeSecret(secret) {
  const root = asObject(secret);
  const username = asString(root.username || root.user || root.email);
  const password = asString(root.password || root.pass);
  const hint = asString(root.hint || "");
  const createdAtMs = asInt(root.createdAtMs, 0) || nowMs();
  return {
    username,
    password,
    hint,
    createdAtMs,
  };
}

function normalizeStringList(value) {
  if (Array.isArray(value)) {
    return value.map((item) => asString(item)).filter(Boolean);
  }
  if (value instanceof Set) {
    return Array.from(value).map((item) => asString(item)).filter(Boolean);
  }
  return [];
}

function dedupePositiveInts(values) {
  const out = [];
  const seen = new Set();
  for (const value of values) {
    const n = asInt(value, 0);
    if (n <= 0 || seen.has(n)) continue;
    seen.add(n);
    out.push(n);
  }
  return out;
}

function getSingleUid(args) {
  return asInt(args.uid || args.id, 0);
}

function getUidList(args) {
  const input = asObject(args);
  const raw = [];
  if (input.uid != null) raw.push(input.uid);
  if (input.id != null) raw.push(input.id);
  if (Array.isArray(input.uids)) raw.push(...input.uids);
  if (Array.isArray(input.ids)) raw.push(...input.ids);
  return dedupePositiveInts(raw);
}

function readImapInput(args) {
  return asObject(asObject(args).imap);
}

function readSmtpInput(args) {
  return asObject(asObject(args).smtp);
}

function hasImapCredentials(args) {
  const imap = readImapInput(args);
  return !!(asString(imap.username) && asString(imap.password));
}

function hasSmtpCredentials(args) {
  const smtp = readSmtpInput(args);
  return !!(asString(smtp.username) && asString(smtp.password));
}

function resolveMailRuntimeConfig(args, secret) {
  const input = asObject(args);
  const imap = readImapInput(input);
  const smtp = readSmtpInput(input);
  const fallbackUsername = asString(secret.username);
  const fallbackPassword = asString(secret.password);
  const imapUsername = asString(imap.username || fallbackUsername);
  const imapPassword = asString(imap.password || fallbackPassword);
  const smtpUsername = asString(smtp.username || imapUsername || fallbackUsername);
  const smtpPassword = asString(smtp.password || imapPassword || fallbackPassword);

  return {
    username: imapUsername,
    password: imapPassword,
    imapHost: asString(imap.host),
    imapPort: Math.max(1, asInt(imap.port, 993)),
    imapSecure: imap.secure == null ? true : asBool(imap.secure, true),
    mailbox: asString(imap.mailbox || "INBOX") || "INBOX",
    smtpHost: asString(smtp.host),
    smtpPort: Math.max(1, asInt(smtp.port, 465)),
    smtpSecure: smtp.secure == null ? true : asBool(smtp.secure, true),
    smtpUsername,
    smtpPassword,
  };
}

function mergeRawQuery(baseQuery, afterIso, beforeIso) {
  const q = asString(baseQuery);
  const parts = [];
  if (q) parts.push(q);
  const after = parseDateOrNull(afterIso);
  if (after) parts.push(`after:${Math.floor(after.getTime() / 1000)}`);
  const before = parseDateOrNull(beforeIso);
  if (before) parts.push(`before:${Math.floor(before.getTime() / 1000)}`);
  return parts.join(" ").trim();
}

function isGmailHost(host) {
  return asString(host).toLowerCase().includes("gmail");
}

function buildImapSearch(args, runtime) {
  const query = asString(args.query || "");
  const queryMode = asString(args.queryMode || "auto").toLowerCase();
  const canUseGmailRaw = queryMode === "gmail_raw" || (queryMode === "auto" && isGmailHost(runtime.imapHost));
  const search = { all: true };
  const sinceDate = makeImapDate(args.afterIso);
  const beforeDate = makeImapDate(args.beforeIso);
  if (sinceDate) search.since = sinceDate;
  if (beforeDate) search.before = beforeDate;

  if (query && canUseGmailRaw) {
    const rawQuery = mergeRawQuery(query, args.afterIso, args.beforeIso);
    search.gmailRaw = rawQuery;
    return { search, rawQuery, queryMode: "gmail_raw" };
  }

  if (query) {
    search.body = query;
    return { search, rawQuery: query, queryMode: "imap_body" };
  }

  return { search, rawQuery: "", queryMode: "none" };
}

function parseAddressList(addr) {
  const rows = Array.isArray(addr && addr.value) ? addr.value : [];
  return rows.map((x) => asString(x && (x.address || x.name || ""))).filter(Boolean);
}

function firstAddress(addr) {
  const list = parseAddressList(addr);
  return list[0] || "";
}

function makeSnippet(text, maxLen = 240) {
  const s = asString(text).replace(/\s+/g, " ").trim();
  if (!s) return "";
  if (s.length <= maxLen) return s;
  return `${s.slice(0, maxLen)}...`;
}

async function parseSource(source) {
  const { simpleParser } = loadDeps();
  const parsed = await simpleParser(source);
  const from = firstAddress(parsed.from);
  const to = parseAddressList(parsed.to).join(", ");
  const cc = parseAddressList(parsed.cc).join(", ");
  const subject = asString(parsed.subject);
  const dateIso = (() => {
    try {
      return parsed.date instanceof Date && !Number.isNaN(parsed.date.getTime())
        ? parsed.date.toISOString()
        : "";
    } catch {
      return "";
    }
  })();
  const text = asString(parsed.text || "");
  const html = asString(parsed.html || "");
  const snippet = makeSnippet(text || html);
  const messageId = asString(parsed.messageId || "");
  const references = Array.isArray(parsed.references)
    ? parsed.references.map((x) => asString(x)).filter(Boolean)
    : [];
  const inReplyTo = asString(parsed.inReplyTo || "");
  const attachments = Array.isArray(parsed.attachments)
    ? parsed.attachments.map((a) => ({
      filename: asString(a && a.filename),
      contentType: asString(a && a.contentType),
      size: asInt(a && a.size, 0),
      contentDisposition: asString(a && a.contentDisposition),
    }))
    : [];

  return {
    from,
    to,
    cc,
    subject,
    dateIso,
    text,
    html,
    snippet,
    messageId,
    references,
    inReplyTo,
    attachments,
  };
}

function validateImapRuntime(config) {
  if (!asString(config.imapHost)) {
    throw new Error("imap.host is required");
  }
  if (!asString(config.username) || !asString(config.password)) {
    throw new Error("IMAP credentials are required. Provide imap.username/password or use accountRef.");
  }
}

async function withImapClient(config, fn) {
  validateImapRuntime(config);
  const { ImapFlow } = loadDeps();
  const client = new ImapFlow({
    host: config.imapHost,
    port: config.imapPort,
    secure: config.imapSecure,
    auth: {
      user: config.username,
      pass: config.password,
    },
    logger: false,
  });
  await client.connect();
  const mailbox = asString(config.mailbox || "INBOX") || "INBOX";
  const lock = await client.getMailboxLock(mailbox);
  try {
    return await fn(client);
  } finally {
    try {
      lock.release();
    } catch {
      // ignore
    }
    try {
      await client.logout();
    } catch {
      // ignore
    }
  }
}

async function resolveAccountSecret(context, accountRef) {
  if (!context || typeof context.resolveAccountRef !== "function") {
    throw new Error("resolveAccountRef is unavailable");
  }
  const payload = await Promise.resolve(context.resolveAccountRef(accountRef));
  const secret = normalizeSecret(payload);
  if (!secret.username || !secret.password) {
    throw new Error("Stored credentials are invalid.");
  }
  return secret;
}

function isAccountRefNotFoundError(error) {
  const msg = asString(error && error.message ? error.message : error).toLowerCase();
  return msg.includes("accountref not found") || msg.includes("account-not-found");
}

function sortRefsByUpdatedAtDesc(rows) {
  return rows
    .slice()
    .sort((a, b) => {
      const ta = Date.parse(asString(a.updatedAt || a.createdAt)) || 0;
      const tb = Date.parse(asString(b.updatedAt || b.createdAt)) || 0;
      return tb - ta;
    });
}

async function listStoredRefs(context) {
  if (!context) return [];
  const fetchRows = async () => {
    if (typeof context.listCredentialAccounts === "function") {
      const all = await Promise.resolve(context.listCredentialAccounts({}));
      return Array.isArray(all) ? all : [];
    }
    if (typeof context.listAccountRefs === "function") {
      const all = await Promise.resolve(context.listAccountRefs({}));
      return Array.isArray(all) ? all : [];
    }
    return [];
  };

  const arr = await fetchRows();
  return arr
    .map((row) => ({
      accountRef: asString(row.accountRef),
      provider: asString(row.provider),
      label: asString(row.label),
      hint: asString(row.hint),
      updatedAt: asString(row.updatedAt),
      createdAt: asString(row.createdAt),
    }))
    .filter((row) => !!row.accountRef);
}

async function resolveAccountSecretForAction(args, context) {
  const hasExplicitAccountRef = Object.prototype.hasOwnProperty.call(args || {}, "accountRef");
  const requestedRef = asString(args && args.accountRef);

  if (requestedRef) {
    try {
      const secret = await resolveAccountSecret(context, requestedRef);
      return { accountRef: requestedRef, secret };
    } catch (err) {
      if (!isAccountRefNotFoundError(err)) throw err;
      if (hasExplicitAccountRef) {
        throw new Error(`accountRef not found: ${requestedRef}. Please create it in Password Manager first.`);
      }
    }
  }

  const refs = await listStoredRefs(context);
  if (!refs.length) {
    throw new Error("No stored accountRef. Please create one in Password Manager first, or pass credentials in imap/smtp.");
  }
  const sorted = sortRefsByUpdatedAtDesc(refs);
  const preferred = sorted.find((x) => /\/main$/i.test(asString(x.accountRef))) || sorted[0];
  const fallbackRef = asString(preferred && preferred.accountRef);
  if (!fallbackRef) throw new Error("No stored accountRef.");
  const secret = await resolveAccountSecret(context, fallbackRef);
  return { accountRef: fallbackRef, secret };
}

function needsStoredSecret(args, needs) {
  const requestedRef = asString(args && args.accountRef);
  if (requestedRef) return true;
  const needImapSecret = !!(needs && needs.imap) && !hasImapCredentials(args);
  const needSmtpSecret = !!(needs && needs.smtp) && !hasSmtpCredentials(args) && !hasImapCredentials(args);
  return needImapSecret || needSmtpSecret;
}

async function resolveActionRuntime(args, context, needs) {
  let accountRef = "";
  let secret = normalizeSecret({});

  if (needsStoredSecret(args, needs)) {
    const resolved = await resolveAccountSecretForAction(args, context);
    accountRef = resolved.accountRef;
    secret = resolved.secret;
  }

  const runtime = resolveMailRuntimeConfig(args, secret);
  if (needs && needs.imap) validateImapRuntime(runtime);
  if (needs && needs.smtp) {
    if (!asString(runtime.smtpHost)) {
      throw new Error("smtp.host is required");
    }
    if (!asString(runtime.smtpUsername) || !asString(runtime.smtpPassword)) {
      throw new Error("SMTP credentials are required. Provide smtp.username/password or use accountRef.");
    }
  }

  return { accountRef, secret, runtime };
}

async function listMessages(args, context) {
  const { accountRef, runtime } = await resolveActionRuntime(args, context, { imap: true });
  const maxResults = Math.min(100, Math.max(1, asInt(args.maxResults, 20)));
  const includeBody = args.includeBody === true;
  const { search, rawQuery, queryMode } = buildImapSearch(args, runtime);

  const rows = await withImapClient(runtime, async (client) => {
    let uids = [];
    try {
      uids = await client.search(search, { uid: true });
    } catch {
      uids = await client.search({ all: true }, { uid: true });
    }

    const allUids = Array.isArray(uids) ? uids.slice().sort((a, b) => b - a) : [];
    const picked = allUids.slice(0, maxResults);
    if (!picked.length) {
      return { resultSizeEstimate: allUids.length, messages: [] };
    }

    const out = [];
    for await (const msg of client.fetch(
      picked,
      {
        uid: true,
        internalDate: true,
        flags: true,
        source: true,
      },
      { uid: true }
    )) {
      const parsed = await parseSource(msg.source);
      out.push({
        id: String(msg.uid),
        uid: asInt(msg.uid, 0),
        internalDateMs:
          msg.internalDate instanceof Date && !Number.isNaN(msg.internalDate.getTime())
            ? msg.internalDate.getTime()
            : 0,
        date: parsed.dateIso,
        from: parsed.from,
        to: parsed.to,
        subject: parsed.subject,
        snippet: parsed.snippet,
        flags: normalizeStringList(msg.flags),
        messageId: parsed.messageId,
        ...(includeBody ? { bodyText: parsed.text, bodyHtml: parsed.html } : {}),
      });
    }

    out.sort((a, b) => (b.internalDateMs || 0) - (a.internalDateMs || 0));
    return {
      resultSizeEstimate: allUids.length,
      messages: out,
    };
  });

  return {
    accountRef,
    query: rawQuery,
    queryMode,
    resultSizeEstimate: rows.resultSizeEstimate,
    messages: rows.messages,
  };
}

async function getMessage(args, context) {
  const { accountRef, runtime } = await resolveActionRuntime(args, context, { imap: true });
  const uid = getSingleUid(args);
  if (!uid) throw new Error("uid is required");

  const item = await withImapClient(runtime, async (client) => {
    let found = null;
    for await (const msg of client.fetch(
      [uid],
      {
        uid: true,
        internalDate: true,
        flags: true,
        source: true,
      },
      { uid: true }
    )) {
      const parsed = await parseSource(msg.source);
      found = {
        id: String(msg.uid),
        uid: asInt(msg.uid, 0),
        internalDateMs:
          msg.internalDate instanceof Date && !Number.isNaN(msg.internalDate.getTime())
            ? msg.internalDate.getTime()
            : 0,
        date: parsed.dateIso,
        from: parsed.from,
        to: parsed.to,
        cc: parsed.cc,
        subject: parsed.subject,
        snippet: parsed.snippet,
        bodyText: parsed.text,
        bodyHtml: parsed.html,
        messageId: parsed.messageId,
        inReplyTo: parsed.inReplyTo,
        references: parsed.references,
        flags: normalizeStringList(msg.flags),
        attachments: parsed.attachments,
      };
      break;
    }
    return found;
  });

  if (!item) throw new Error(`Message uid not found: ${uid}`);
  return {
    accountRef,
    ...item,
  };
}

async function markRead(args, context) {
  const { accountRef, runtime } = await resolveActionRuntime(args, context, { imap: true });
  const uids = getUidList(args);
  if (!uids.length) {
    throw new Error("At least one uid is required");
  }

  const result = await withImapClient(runtime, async (client) => {
    await client.messageFlagsAdd(uids, ["\\Seen"], { uid: true });

    const messages = [];
    for await (const msg of client.fetch(
      uids,
      {
        uid: true,
        flags: true,
      },
      { uid: true }
    )) {
      messages.push({
        id: String(msg.uid),
        uid: asInt(msg.uid, 0),
        flags: normalizeStringList(msg.flags),
      });
    }

    messages.sort((a, b) => a.uid - b.uid);
    return messages;
  });

  return {
    accountRef,
    updatedCount: result.length,
    messages: result,
  };
}

function buildSmtpTransport(runtime) {
  if (!asString(runtime.smtpHost)) {
    throw new Error("smtp.host is required");
  }
  const { nodemailer } = loadDeps();
  return nodemailer.createTransport({
    host: runtime.smtpHost,
    port: runtime.smtpPort,
    secure: runtime.smtpSecure !== false,
    auth: {
      user: runtime.smtpUsername,
      pass: runtime.smtpPassword,
    },
  });
}

async function sendEmail(args, context) {
  const { accountRef, secret, runtime } = await resolveActionRuntime(args, context, { smtp: true });
  const to = asString(args.to);
  const subject = asString(args.subject);
  const bodyText = asString(args.bodyText);
  const bodyHtml = asString(args.bodyHtml);
  if (!to || !subject || (!bodyText && !bodyHtml)) {
    throw new Error("to, subject, and bodyText/bodyHtml are required");
  }

  const transporter = buildSmtpTransport(runtime);
  const info = await transporter.sendMail({
    from: asString(args.from || runtime.smtpUsername || secret.username),
    to,
    cc: asString(args.cc),
    bcc: asString(args.bcc),
    subject,
    text: bodyText || undefined,
    html: bodyHtml || undefined,
    inReplyTo: asString(args.inReplyTo) || undefined,
    references: asString(args.references) || undefined,
  });

  return {
    accountRef,
    accepted: normalizeStringList(info.accepted),
    rejected: normalizeStringList(info.rejected),
    messageId: asString(info.messageId),
    response: asString(info.response),
  };
}

async function run(input) {
  const req = asObject(input);
  const action = asString(req.action);
  const args = asObject(req.args);
  const context = asObject(req.context);

  if (action === "mail_list_messages") {
    const data = await listMessages(args, context);
    return { ok: true, data };
  }

  if (action === "mail_get_message") {
    const data = await getMessage(args, context);
    return { ok: true, data };
  }

  if (action === "mail_mark_read") {
    const data = await markRead(args, context);
    return { ok: true, data };
  }

  if (action === "mail_send_email") {
    const data = await sendEmail(args, context);
    return { ok: true, data };
  }

  return { ok: false, error: `Unsupported action: ${action}` };
}

module.exports = { run };
