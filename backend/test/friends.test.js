import test from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { createApp } from "../src/app.js";
import { Friendship } from "../src/models/Friendship.js";
import { User } from "../src/models/User.js";
import {
  friendRequestError,
  friendsOverview,
  musicianSummary,
  otherId,
  pairKey,
  relationOf,
} from "../src/friends.js";

/*
 * Jam Club — Mission 4 : les amis.
 * Sans MongoDB : fonctions pures, schéma (validateSync) et routes qui
 * répondent avant d'interroger la base.
 */

let server, base;
const SECRET = process.env.JWT_SECRET || "tp1-development-secret";

const emili = new mongoose.Types.ObjectId();
const karim = new mongoose.Types.ObjectId();
const lea = new mongoose.Types.ObjectId();

function authHeader(userId = emili) {
  return { Authorization: `Bearer ${jwt.sign({ sub: String(userId), email: "t@example.com" }, SECRET)}` };
}

function friendship(requesterId, recipientId, status = "pending", extra = {}) {
  return {
    _id: new mongoose.Types.ObjectId(),
    requesterId,
    recipientId,
    status,
    pairKey: pairKey(requesterId, recipientId),
    createdAt: new Date("2026-11-20T10:00:00Z"),
    acceptedAt: status === "accepted" ? new Date("2026-11-20T11:00:00Z") : null,
    ...extra,
  };
}

test.before(async () => {
  server = createApp().listen(0);
  await new Promise((r) => server.once("listening", r));
  base = `http://127.0.0.1:${server.address().port}`;
});

test.after(() => server.close());

// ---------------------------------------------------------------------------
// Fonctions pures (friends.js)
// ---------------------------------------------------------------------------

test("pairKey() ne dépend pas de l'ordre : une seule relation par paire", () => {
  assert.equal(pairKey(emili, karim), pairKey(karim, emili));
  assert.notEqual(pairKey(emili, karim), pairKey(emili, lea));
  assert.match(pairKey(emili, karim), /^[0-9a-f]{24}_[0-9a-f]{24}$/);
});

test("friendRequestError() refuse soi-même et un identifiant invalide", () => {
  assert.match(friendRequestError(emili, String(emili)), /soi-même/);
  assert.match(friendRequestError(emili, "abc"), /invalide/);
  assert.match(friendRequestError(emili, undefined), /invalide/);
  assert.equal(friendRequestError(emili, String(karim)), null);
});

test("relationOf() : none / outgoing / incoming / friends selon le point de vue", () => {
  const pending = friendship(emili, karim);
  assert.equal(relationOf(null, emili), "none");
  assert.equal(relationOf(pending, emili), "outgoing", "Emili a envoyé la demande");
  assert.equal(relationOf(pending, karim), "incoming", "Karim l'a reçue");
  assert.equal(relationOf(friendship(emili, karim, "accepted"), karim), "friends");
});

test("otherId() renvoie toujours l'AUTRE personne", () => {
  const f = friendship(emili, karim);
  assert.equal(otherId(f, emili), String(karim));
  assert.equal(otherId(f, karim), String(emili));
});

test("musicianSummary() n'expose jamais l'email ni le mot de passe", () => {
  const user = new User({ name: "Léa", email: "lea@example.com", passwordHash: "secret", instrument: "piano" });
  const summary = musicianSummary(user);
  assert.deepEqual(Object.keys(summary).sort(), ["avatarUrl", "bio", "id", "instrument", "name"]);
  assert.equal(summary.instrument, "piano");
  assert.equal(JSON.stringify(summary).includes("lea@example.com"), false);
});

test("friendsOverview() range amis, demandes reçues et envoyées", () => {
  const users = new Map([
    [String(karim), new User({ _id: karim, name: "Karim", email: "k@example.com", passwordHash: "x" })],
    [String(lea), new User({ _id: lea, name: "Léa", email: "l@example.com", passwordHash: "x" })],
  ]);
  const ghost = new mongoose.Types.ObjectId(); // compte supprimé : ignoré
  const overview = friendsOverview(
    [
      friendship(emili, karim, "accepted"),
      friendship(lea, emili),
      friendship(emili, ghost),
    ],
    emili,
    users,
  );
  assert.deepEqual(overview.friends.map((f) => f.user.name), ["Karim"]);
  assert.deepEqual(overview.incoming.map((f) => f.user.name), ["Léa"]);
  assert.deepEqual(overview.outgoing, []);
  assert.equal(overview.friends[0].since.toISOString(), "2026-11-20T11:00:00.000Z", "amis depuis l'acceptation");
});

test("friendsOverview() trie les amis par ordre alphabétique (accents compris)", () => {
  const a = new mongoose.Types.ObjectId();
  const b = new mongoose.Types.ObjectId();
  const users = new Map([
    [String(a), new User({ _id: a, name: "Zoé", email: "z@example.com", passwordHash: "x" })],
    [String(b), new User({ _id: b, name: "Élodie", email: "e@example.com", passwordHash: "x" })],
  ]);
  const overview = friendsOverview(
    [friendship(emili, a, "accepted"), friendship(b, emili, "accepted")],
    emili,
    users,
  );
  assert.deepEqual(overview.friends.map((f) => f.user.name), ["Élodie", "Zoé"]);
});

// ---------------------------------------------------------------------------
// Schéma Friendship
// ---------------------------------------------------------------------------

test("une nouvelle relation est « pending » ; un statut inconnu est refusé", () => {
  const f = new Friendship({ requesterId: emili, recipientId: karim, pairKey: pairKey(emili, karim) });
  assert.equal(f.status, "pending");
  assert.equal(f.validateSync(), undefined);
  f.status = "blocked";
  assert.ok(f.validateSync()?.errors.status);
});

test("pairKey est obligatoire et unique (index)", () => {
  assert.ok(new Friendship({ requesterId: emili, recipientId: karim }).validateSync()?.errors.pairKey);
  assert.equal(Friendship.schema.path("pairKey").options.unique, true);
});

// ---------------------------------------------------------------------------
// Routes HTTP (réponses obtenues avant tout accès à MongoDB)
// ---------------------------------------------------------------------------

test("toutes les routes des amis exigent un JWT (401)", async () => {
  const id = new mongoose.Types.ObjectId();
  for (const [method, url] of [
    ["GET", "/api/users/search?q=lea"],
    ["GET", "/api/friends"],
    ["POST", "/api/friends/requests"],
    ["POST", `/api/friends/requests/${id}/accept`],
    ["DELETE", `/api/friends/requests/${id}`],
    ["DELETE", `/api/friends/${id}`],
  ]) {
    const r = await fetch(base + url, { method });
    assert.equal(r.status, 401, `${method} ${url}`);
  }
});

test("POST /api/friends/requests : s'ajouter soi-même → 400", async () => {
  const r = await fetch(base + "/api/friends/requests", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeader(emili) },
    body: JSON.stringify({ userId: String(emili) }),
  });
  assert.equal(r.status, 400);
  assert.match((await r.json()).message, /soi-même/);
});

test("POST /api/friends/requests : identifiant absent ou invalide → 400", async () => {
  for (const body of [{}, { userId: "abc" }]) {
    const r = await fetch(base + "/api/friends/requests", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeader() },
      body: JSON.stringify(body),
    });
    assert.equal(r.status, 400, JSON.stringify(body));
  }
});

test("accepter / refuser une demande avec un identifiant mal formé → 404", async () => {
  const accept = await fetch(base + "/api/friends/requests/abc/accept", { method: "POST", headers: authHeader() });
  assert.equal(accept.status, 404);
  const decline = await fetch(base + "/api/friends/requests/abc", { method: "DELETE", headers: authHeader() });
  assert.equal(decline.status, 404);
});

test("DELETE /api/friends/:userId : identifiant invalide ou soi-même → 400", async () => {
  for (const id of ["abc", String(emili)]) {
    const r = await fetch(`${base}/api/friends/${id}`, { method: "DELETE", headers: authHeader(emili) });
    assert.equal(r.status, 400, id);
  }
});

test("GET /api/users/search : texte trop long → 400", async () => {
  const r = await fetch(`${base}/api/users/search?q=${"a".repeat(51)}`, { headers: authHeader() });
  assert.equal(r.status, 400);
});
