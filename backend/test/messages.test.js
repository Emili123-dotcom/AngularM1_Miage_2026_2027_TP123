import test from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { createApp } from "../src/app.js";
import { Conversation } from "../src/models/Conversation.js";
import { Message, MESSAGE_MAX_LENGTH } from "../src/models/Message.js";
import { User } from "../src/models/User.js";
import { pairKey } from "../src/friends.js";
import {
  conversationSummary,
  isParticipant,
  lastReadOf,
  messageText,
  otherParticipant,
  publicMessage,
  sendError,
  unreadCount,
} from "../src/messages.js";

/*
 * Jam Club — Mission 8 (bonus) : messagerie privée entre deux amis.
 * Sans MongoDB : règles pures, schémas, routes qui répondent avant la base.
 */

let server, base;
const SECRET = process.env.JWT_SECRET || "tp1-development-secret";

const emili = new mongoose.Types.ObjectId();
const karim = new mongoose.Types.ObjectId();
const tom = new mongoose.Types.ObjectId();

function authHeader(userId = emili) {
  return { Authorization: `Bearer ${jwt.sign({ sub: String(userId), email: "t@example.com" }, SECRET)}` };
}

function conversation(lastReadAt = {}) {
  return new Conversation({ participants: [emili, karim], pairKey: pairKey(emili, karim), lastReadAt });
}

function msg(senderId, iso, text = "Salut !") {
  return { _id: new mongoose.Types.ObjectId(), senderId, text, createdAt: new Date(iso) };
}

test.before(async () => {
  server = createApp().listen(0);
  await new Promise((r) => server.once("listening", r));
  base = `http://127.0.0.1:${server.address().port}`;
});

test.after(() => server.close());

// ---------------------------------------------------------------------------
// Schémas
// ---------------------------------------------------------------------------

test("une discussion a exactement 2 participants et une pairKey unique", () => {
  assert.equal(conversation().validateSync(), undefined);
  const three = new Conversation({ participants: [emili, karim, tom], pairKey: "x" });
  assert.ok(three.validateSync()?.errors.participants);
  assert.equal(Conversation.schema.path("pairKey").options.unique, true);
});

test("un message est obligatoire, limité à 1000 caractères", () => {
  const base = { conversationId: new mongoose.Types.ObjectId(), senderId: emili };
  assert.equal(new Message({ ...base, text: "Salut" }).validateSync(), undefined);
  assert.ok(new Message({ ...base, text: "" }).validateSync()?.errors.text);
  assert.ok(new Message({ ...base, text: "a".repeat(MESSAGE_MAX_LENGTH + 1) }).validateSync()?.errors.text);
});

// ---------------------------------------------------------------------------
// Règles pures
// ---------------------------------------------------------------------------

test("messageText() nettoie le texte et refuse vide, trop long ou pas un texte", () => {
  assert.deepEqual(messageText({ text: "  On répète jeudi ?  " }), { text: "On répète jeudi ?" });
  assert.match(messageText({ text: "   " }).error, /vide/);
  assert.match(messageText({ text: "a".repeat(1001) }).error, /1000/);
  assert.match(messageText({ text: 42 }).error, /texte/);
  assert.match(messageText(null).error, /texte/);
});

test("sendError() : on n'écrit qu'à un ami, et pas à soi-même", () => {
  assert.equal(sendError(emili, karim, true), null);
  assert.match(sendError(emili, tom, false), /qu'à vos amis/);
  assert.match(sendError(emili, String(emili), true), /soi-même/);
});

test("isParticipant() / otherParticipant()", () => {
  const c = conversation();
  assert.equal(isParticipant(c, emili), true);
  assert.equal(isParticipant(c, tom), false);
  assert.equal(otherParticipant(c, emili), String(karim));
  assert.equal(otherParticipant(c, karim), String(emili));
});

test("unreadCount() : seulement les messages de l'AUTRE, après ma dernière lecture", () => {
  const c = conversation({ [String(emili)]: new Date("2026-11-20T10:00:00Z") });
  const messages = [
    msg(karim, "2026-11-20T09:00:00Z"), // avant ma lecture : lu
    msg(karim, "2026-11-20T11:00:00Z"), // après : NON LU
    msg(emili, "2026-11-20T12:00:00Z"), // le mien : jamais « non lu » pour moi
    msg(karim, "2026-11-20T13:00:00Z"), // NON LU
  ];
  assert.equal(unreadCount(messages, c, emili), 2);
  assert.equal(lastReadOf(conversation(), karim).getTime(), 0, "jamais lu : tout est non lu");
  assert.equal(unreadCount(messages, conversation(), karim), 1, "Karim n'a jamais lu : le message d'Emili");
});

test("publicMessage() indique si le message est le mien", () => {
  const m = msg(emili, "2026-11-20T10:00:00Z", "<script>alert(1)</script>");
  assert.equal(publicMessage(m, emili).mine, true);
  assert.equal(publicMessage(m, karim).mine, false);
  assert.equal(publicMessage(m, karim).text, "<script>alert(1)</script>", "texte brut : Angular l'échappera à l'affichage");
});

test("conversationSummary() : l'autre musicien SANS email, dernier message, non lus", () => {
  const other = new User({ _id: karim, name: "Karim", email: "karim@example.com", passwordHash: "x" });
  const summary = conversationSummary(conversation(), emili, other, msg(karim, "2026-11-20T10:00:00Z"), 3);
  assert.equal(summary.other.name, "Karim");
  assert.equal(summary.unread, 3);
  assert.equal(summary.lastMessage.mine, false);
  assert.equal(JSON.stringify(summary).includes("karim@example.com"), false);
});

// ---------------------------------------------------------------------------
// Routes HTTP (réponses obtenues avant tout accès à MongoDB)
// ---------------------------------------------------------------------------

test("toutes les routes de la messagerie exigent un JWT (401)", async () => {
  for (const [method, url] of [
    ["GET", "/api/messages"],
    ["GET", "/api/messages/unread"],
    ["GET", `/api/messages/${karim}`],
    ["POST", `/api/messages/${karim}`],
    ["POST", `/api/messages/${karim}/read`],
  ]) {
    const r = await fetch(base + url, { method });
    assert.equal(r.status, 401, `${method} ${url}`);
  }
});

test("identifiant de correspondant mal formé → 400", async () => {
  for (const [method, url] of [
    ["GET", "/api/messages/abc"],
    ["POST", "/api/messages/abc"],
    ["POST", "/api/messages/abc/read"],
  ]) {
    const r = await fetch(base + url, {
      method,
      headers: { "Content-Type": "application/json", ...authHeader() },
      body: method === "POST" ? JSON.stringify({ text: "Salut" }) : undefined,
    });
    assert.equal(r.status, 400, `${method} ${url}`);
  }
});

test("POST /api/messages/:userId : message vide ou trop long → 400", async () => {
  for (const text of ["   ", "a".repeat(1001)]) {
    const r = await fetch(`${base}/api/messages/${karim}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeader() },
      body: JSON.stringify({ text }),
    });
    assert.equal(r.status, 400);
  }
});

test("POST /api/messages/:userId : s'écrire à soi-même → 400", async () => {
  const r = await fetch(`${base}/api/messages/${emili}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeader(emili) },
    body: JSON.stringify({ text: "Coucou moi" }),
  });
  assert.equal(r.status, 400);
  assert.match((await r.json()).message, /soi-même/);
});
