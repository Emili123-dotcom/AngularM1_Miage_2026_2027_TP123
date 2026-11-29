import test from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { createApp } from "../src/app.js";
import { Activity } from "../src/models/Activity.js";
import { Track } from "../src/models/Track.js";
import { User } from "../src/models/User.js";
import { buildFeed, feedLimit, isVisibleInFeed, toFeedItem } from "../src/activity.js";

/*
 * Jam Club — Mission 6 : le fil d'activité des amis.
 * Sans MongoDB : règles du fil (fonctions pures), schéma, route protégée.
 */

let server, base;
const SECRET = process.env.JWT_SECRET || "tp1-development-secret";

const emili = new mongoose.Types.ObjectId();
const karim = new mongoose.Types.ObjectId(); // ami d'Emili
const tom = new mongoose.Types.ObjectId(); // ami de Karim, PAS d'Emili
const lea = new mongoose.Types.ObjectId(); // inconnue d'Emili

/** Les amis d'Emili. */
const emiliFriends = new Set([String(karim)]);

function user(id, name) {
  return new User({ _id: id, name, email: `${name}@example.com`, passwordHash: "x" });
}

function track(ownerId, visibility = "public", sharedWith = []) {
  return new Track({
    ownerId,
    title: "Groove funk",
    originalName: "g.mp3",
    storedName: "x.mp3",
    mimeType: "audio/mpeg",
    size: 1,
    style: "funk",
    visibility,
    sharedWith,
  });
}

function activity(type, actorId, extra = {}) {
  return { _id: new mongoose.Types.ObjectId(), type, actorId, createdAt: new Date(), ...extra };
}

test.before(async () => {
  server = createApp().listen(0);
  await new Promise((r) => server.once("listening", r));
  base = `http://127.0.0.1:${server.address().port}`;
});

test.after(() => server.close());

// ---------------------------------------------------------------------------
// Schéma
// ---------------------------------------------------------------------------

test("une activité a un type connu et un auteur obligatoire", () => {
  assert.equal(new Activity({ actorId: emili, type: "friend_added" }).validateSync(), undefined);
  assert.ok(new Activity({ actorId: emili, type: "liked" }).validateSync()?.errors.type);
  assert.ok(new Activity({ type: "friend_added" }).validateSync()?.errors.actorId);
});

test("feedLimit() borne la taille du fil entre 1 et 50 (20 par défaut)", () => {
  assert.equal(feedLimit(undefined), 20);
  assert.equal(feedLimit("5"), 5);
  assert.equal(feedLimit("9999"), 50);
  assert.equal(feedLimit("-3"), 1);
  assert.equal(feedLimit("abc"), 20);
});

// ---------------------------------------------------------------------------
// Qui voit quoi dans le fil ?
// ---------------------------------------------------------------------------

test("track_published : visible si l'auteur est mon ami ET le fichier est visible", () => {
  const pub = track(karim, "public");
  const act = activity("track_published", karim, { trackId: pub._id });
  assert.equal(isVisibleInFeed(act, emili, emiliFriends, pub), true);
});

test("track_published : invisible si l'auteur n'est PAS mon ami (même fichier public)", () => {
  const pub = track(lea, "public");
  assert.equal(isVisibleInFeed(activity("track_published", lea, { trackId: pub._id }), emili, emiliFriends, pub), false);
});

test("track_published : disparaît si le fichier redevient privé ou est supprimé", () => {
  const nowPrivate = track(karim, "private");
  const act = activity("track_published", karim, { trackId: nowPrivate._id });
  assert.equal(isVisibleInFeed(act, emili, emiliFriends, nowPrivate), false);
  assert.equal(isVisibleInFeed(act, emili, emiliFriends, null), false, "fichier supprimé");
});

test("track_shared : visible UNIQUEMENT par le destinataire, tant que le partage existe", () => {
  const shared = track(karim, "private", [emili]);
  const act = activity("track_shared", karim, { trackId: shared._id, targetUserId: emili });
  assert.equal(isVisibleInFeed(act, emili, emiliFriends, shared), true, "Emili est la destinataire");
  assert.equal(isVisibleInFeed(act, tom, new Set([String(karim)]), shared), false, "Tom, ami de Karim, ne voit pas");

  shared.sharedWith.pull(emili); // Karim arrête le partage
  assert.equal(isVisibleInFeed(act, emili, emiliFriends, shared), false, "partage arrêté → disparaît");
});

test("friend_added : visible si l'un des deux est mon ami, ou si c'est moi", () => {
  const karimTom = activity("friend_added", tom, { targetUserId: karim });
  assert.equal(isVisibleInFeed(karimTom, emili, emiliFriends, null), true, "Karim (mon ami) a un nouvel ami");
  const leaTom = activity("friend_added", lea, { targetUserId: tom });
  assert.equal(isVisibleInFeed(leaTom, emili, emiliFriends, null), false, "deux inconnus");
  const meKarim = activity("friend_added", emili, { targetUserId: karim });
  assert.equal(isVisibleInFeed(meKarim, emili, emiliFriends, null), true, "c'est moi");
});

test("un type inconnu n'est jamais affiché", () => {
  assert.equal(isVisibleInFeed(activity("hacked", karim), emili, emiliFriends, null), false);
});

// ---------------------------------------------------------------------------
// Transformation en éléments du fil
// ---------------------------------------------------------------------------

test("toFeedItem() donne auteur, cible et fichier, sans email", () => {
  const pub = track(karim, "public");
  const users = new Map([[String(karim), user(karim, "Karim")]]);
  const tracks = new Map([[String(pub._id), pub]]);
  const item = toFeedItem(activity("track_published", karim, { trackId: pub._id }), users, tracks);

  assert.equal(item.actor.name, "Karim");
  assert.deepEqual(item.track, { id: String(pub._id), title: "Groove funk", kind: "audio", style: "funk", instrument: null });
  assert.equal(item.target, null);
  assert.equal(JSON.stringify(item).includes("@example.com"), false);
});

test("toFeedItem() renvoie null si le compte ou le fichier a disparu", () => {
  const pub = track(karim, "public");
  const act = activity("track_published", karim, { trackId: pub._id });
  assert.equal(toFeedItem(act, new Map(), new Map([[String(pub._id), pub]])), null, "auteur supprimé");
  assert.equal(toFeedItem(act, new Map([[String(karim), user(karim, "Karim")]]), new Map()), null, "fichier supprimé");
});

test("buildFeed() filtre, garde l'ordre, respecte la limite et indique hasMore", () => {
  const users = new Map([
    [String(karim), user(karim, "Karim")],
    [String(lea), user(lea, "Léa")],
  ]);
  const pubs = [track(karim), track(karim), track(lea), track(karim)];
  const tracks = new Map(pubs.map((t) => [String(t._id), t]));
  const acts = pubs.map((t) => activity("track_published", t.ownerId, { trackId: t._id }));

  const page = buildFeed(acts, emili, emiliFriends, users, tracks, 2);
  assert.equal(page.items.length, 2);
  assert.deepEqual(page.items.map((i) => i.id), [String(acts[0]._id), String(acts[1]._id)]);
  assert.equal(page.hasMore, true, "il reste la 4e activité (celle de Léa est écartée)");

  const all = buildFeed(acts, emili, emiliFriends, users, tracks, 10);
  assert.equal(all.items.length, 3, "l'activité de Léa (pas amie) est écartée");
  assert.equal(all.hasMore, false);
});

// ---------------------------------------------------------------------------
// Route
// ---------------------------------------------------------------------------

test("GET /api/feed exige un JWT (401)", async () => {
  const r = await fetch(base + "/api/feed");
  assert.equal(r.status, 401);
  const bad = await fetch(base + "/api/feed", { headers: { Authorization: `Bearer ${jwt.sign({ sub: "x" }, "mauvais-secret")}` } });
  assert.equal(bad.status, 401);
});
