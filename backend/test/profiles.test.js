import test from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { createApp } from "../src/app.js";
import { profileFileFilter, profileStats } from "../src/profiles.js";
import { visibleFilter } from "../src/access.js";
import { musicianSummary } from "../src/friends.js";

/*
 * Jam Club — page profil d'un musicien (comme Instagram).
 * Sans MongoDB : fonction pure et routes qui répondent avant d'interroger la base.
 */

let server, base;
const SECRET = process.env.JWT_SECRET || "tp1-development-secret";

const karim = new mongoose.Types.ObjectId();
const yanis = new mongoose.Types.ObjectId();

function authHeader(userId = karim) {
  return { Authorization: `Bearer ${jwt.sign({ sub: String(userId), email: "t@example.com" }, SECRET)}` };
}

/** Un fichier minimal, tel que la route le passe à profileStats(). */
function file(ownerId, mimeType = "audio/mpeg", replyTo = null) {
  return { _id: new mongoose.Types.ObjectId(), ownerId, mimeType, replyTo };
}

test.before(async () => {
  server = createApp().listen(0);
  await new Promise((r) => server.once("listening", r));
  base = `http://127.0.0.1:${server.address().port}`;
});

test.after(() => server.close());

test("profileFileFilter() : MON profil public ne montre que mes fichiers publics", () => {
  assert.deepEqual(profileFileFilter(karim, true), { visibility: "public" });
});

test("profileFileFilter() : le profil d'un autre suit la règle habituelle (publics + partagés avec moi)", () => {
  assert.deepEqual(profileFileFilter(karim, false), visibleFilter(karim));
});

test("profileStats() compte les amis, les morceaux, les partitions et les jams", () => {
  const groove = file(karim);
  const files = [
    groove,
    file(karim, "audio/wav"),
    file(karim, "application/pdf"),
    file(karim, "audio/ogg", new mongoose.Types.ObjectId()), // une réponse faite par Karim
  ];
  const repliesReceived = [file(yanis, "audio/wav", groove._id)]; // Yanis répond au groove
  assert.deepEqual(profileStats(karim, files, repliesReceived, 3), { friends: 3, tracks: 3, scores: 1, jams: 2 });
});

test("profileStats() : un profil vide donne des zéros", () => {
  assert.deepEqual(profileStats(karim, [], [], 0), { friends: 0, tracks: 0, scores: 0, jams: 0 });
});

test("profileStats() ignore les fichiers d'un autre et ne compte pas ses propres réponses en double", () => {
  const files = [file(karim), file(yanis)]; // le fichier de Yanis ne doit pas compter
  const repliesReceived = [file(karim, "audio/wav", files[0]._id)]; // Karim se répond à lui-même
  assert.deepEqual(profileStats(karim, files, repliesReceived, 0), { friends: 0, tracks: 1, scores: 0, jams: 0 });
});

test("le résumé d'un musicien sur son profil n'expose jamais l'email", () => {
  const summary = musicianSummary({ _id: karim, name: "Karim", email: "karim@example.com", bio: "Bassiste" });
  assert.equal("email" in summary, false);
  assert.equal(summary.bio, "Bassiste");
});

test("GET /api/users/:id/profile exige un JWT (401)", async () => {
  const r = await fetch(`${base}/api/users/${yanis}/profile`);
  assert.equal(r.status, 401);
});

test("GET /api/users/:id/profile : identifiant mal formé → 404 sans interroger MongoDB", async () => {
  const r = await fetch(`${base}/api/users/abc/profile`, { headers: authHeader() });
  assert.equal(r.status, 404);
  assert.equal((await r.json()).message, "Musicien inconnu");
});
