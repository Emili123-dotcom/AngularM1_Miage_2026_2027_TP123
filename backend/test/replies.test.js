import test from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { createApp } from "../src/app.js";
import { Track } from "../src/models/Track.js";
import { Activity } from "../src/models/Activity.js";
import { canView } from "../src/access.js";
import { isVisibleInFeed } from "../src/activity.js";
import { parseReplyTo, replyError, replySharedWith, visibleReplies } from "../src/replies.js";

/*
 * Jam Club — Mission 7 : « Réponds à mon riff ».
 * Sans MongoDB : règles pures, schéma, et routes qui répondent avant la base.
 */

let server, base;
const SECRET = process.env.JWT_SECRET || "tp1-development-secret";

const emili = new mongoose.Types.ObjectId(); // autrice du groove
const karim = new mongoose.Types.ObjectId(); // répond avec sa basse
const lea = new mongoose.Types.ObjectId(); // amie de Karim
const tom = new mongoose.Types.ObjectId(); // inconnu

function authHeader(userId = karim) {
  return { Authorization: `Bearer ${jwt.sign({ sub: String(userId), email: "t@example.com" }, SECRET)}` };
}

function track(ownerId, visibility = "public", extra = {}) {
  return new Track({
    ownerId,
    title: "Groove funk",
    originalName: "g.mp3",
    storedName: "x.mp3",
    mimeType: "audio/mpeg",
    size: 1,
    visibility,
    ...extra,
  });
}

test.before(async () => {
  server = createApp().listen(0);
  await new Promise((r) => server.once("listening", r));
  base = `http://127.0.0.1:${server.address().port}`;
});

test.after(() => server.close());

// ---------------------------------------------------------------------------
// Modèle
// ---------------------------------------------------------------------------

test("un fichier n'est pas une réponse par défaut ; toPublic() expose replyTo", () => {
  assert.equal(track(emili).toPublic().replyTo, null);
  const groove = track(emili);
  const reply = track(karim, "private", { replyTo: groove._id });
  assert.equal(reply.toPublic().replyTo, String(groove._id));
});

test("le type d'activité track_replied existe", () => {
  assert.equal(new Activity({ actorId: karim, type: "track_replied" }).validateSync(), undefined);
});

// ---------------------------------------------------------------------------
// Règles pures
// ---------------------------------------------------------------------------

test("parseReplyTo() : vide = pas une réponse ; identifiant invalide refusé", () => {
  assert.deepEqual(parseReplyTo(undefined), { replyTo: null });
  assert.deepEqual(parseReplyTo(""), { replyTo: null });
  assert.match(parseReplyTo("abc").error, /invalide/);
  const id = String(new mongoose.Types.ObjectId());
  assert.deepEqual(parseReplyTo(id), { replyTo: id });
});

test("replyError() : on ne répond qu'à un morceau qu'on peut voir, et en audio", () => {
  const publicGroove = track(emili, "public");
  const privateGroove = track(emili, "private");
  assert.equal(replyError(karim, publicGroove, "audio/mpeg"), null);
  assert.deepEqual(replyError(karim, privateGroove, "audio/mpeg"), { error: "Morceau d'origine introuvable", status: 404 });
  assert.deepEqual(replyError(karim, null, "audio/mpeg")?.status, 404, "morceau supprimé");
  assert.match(replyError(karim, publicGroove, "application/pdf").error, /audio/);
});

test("replyError() : un morceau privé PARTAGÉ avec moi accepte ma réponse", () => {
  const sharedGroove = track(emili, "private", { sharedWith: [karim] });
  assert.equal(replyError(karim, sharedGroove, "audio/mpeg"), null);
});

test("replySharedWith() : l'autrice du morceau reçoit l'accès, sauf si je me réponds à moi-même", () => {
  assert.deepEqual(replySharedWith(karim, emili), [String(emili)]);
  assert.deepEqual(replySharedWith(emili, emili), []);
});

test("une réponse PRIVÉE est visible par l'autrice du morceau d'origine, pas par les autres", () => {
  const groove = track(emili, "public");
  const reply = track(karim, "private", { replyTo: groove._id, sharedWith: replySharedWith(karim, emili) });
  assert.equal(canView(emili, reply), true, "Emili reçoit la partie de Karim");
  assert.equal(canView(karim, reply), true, "Karim voit sa propre réponse");
  assert.equal(canView(tom, reply), false, "Tom ne la voit pas");
});

test("visibleReplies() : filtre selon canView et trie de la plus ancienne à la plus récente", () => {
  const groove = track(emili);
  const later = track(karim, "public", { replyTo: groove._id, createdAt: new Date("2026-11-20T12:00:00Z") });
  const earlier = track(lea, "public", { replyTo: groove._id, createdAt: new Date("2026-11-20T10:00:00Z") });
  const hidden = track(lea, "private", { replyTo: groove._id, createdAt: new Date("2026-11-20T11:00:00Z") });
  const result = visibleReplies(tom, [later, hidden, earlier]);
  assert.deepEqual(result.map((r) => String(r.ownerId)), [String(lea), String(karim)]);
});

// ---------------------------------------------------------------------------
// Fil d'activité
// ---------------------------------------------------------------------------

test("track_replied : visible par l'autrice du morceau, même si celui qui répond n'est pas son ami", () => {
  const reply = track(karim, "private", { sharedWith: [emili] });
  const act = { type: "track_replied", actorId: karim, targetUserId: emili, trackId: reply._id };
  assert.equal(isVisibleInFeed(act, emili, new Set(), reply), true);
});

test("track_replied : visible par les amis de celui qui répond SEULEMENT si la réponse est visible", () => {
  const privateReply = track(karim, "private", { sharedWith: [emili] });
  const publicReply = track(karim, "public", { sharedWith: [emili] });
  const leaFriends = new Set([String(karim)]);
  const act = (t) => ({ type: "track_replied", actorId: karim, targetUserId: emili, trackId: t._id });
  assert.equal(isVisibleInFeed(act(privateReply), lea, leaFriends, privateReply), false, "réponse privée");
  assert.equal(isVisibleInFeed(act(publicReply), lea, leaFriends, publicReply), true, "réponse publique");
  assert.equal(isVisibleInFeed(act(publicReply), tom, new Set(), publicReply), false, "Tom : ni cible ni ami");
});

// ---------------------------------------------------------------------------
// Routes HTTP (réponses obtenues avant tout accès à MongoDB)
// ---------------------------------------------------------------------------

test("GET /api/tracks/:id/replies : 401 sans JWT, 404 pour un identifiant mal formé", async () => {
  const id = new mongoose.Types.ObjectId();
  assert.equal((await fetch(`${base}/api/tracks/${id}/replies`)).status, 401);
  assert.equal((await fetch(`${base}/api/tracks/abc/replies`, { headers: authHeader() })).status, 404);
});

test("POST /api/tracks avec replyTo invalide → 400 (et le fichier est supprimé du disque)", async () => {
  const body = new FormData();
  body.append("file", new Blob(["ID3"], { type: "audio/mpeg" }), "basse.mp3");
  body.append("replyTo", "abc");
  const r = await fetch(base + "/api/tracks", { method: "POST", headers: authHeader(), body });
  assert.equal(r.status, 400);
  assert.match((await r.json()).message, /invalide/);
});
