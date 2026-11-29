import test from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { createApp } from "../src/app.js";
import { Track } from "../src/models/Track.js";
import { canManage, canView, isOwner, visibleFilter } from "../src/access.js";
import { buildSearchFilter, escapeRegex, pagination, searchPattern } from "../src/search.js";
import { trackMetadata } from "../src/track-metadata.js";

/*
 * Jam Club — Mission 3 : public / privé, règles d'accès, recherche, nouveautés.
 * Sans MongoDB : fonctions pures + routes qui répondent avant la base.
 */

let server, base;
const SECRET = process.env.JWT_SECRET || "tp1-development-secret";

const emili = new mongoose.Types.ObjectId();
const karim = new mongoose.Types.ObjectId();

function authHeader(userId = new mongoose.Types.ObjectId()) {
  return { Authorization: `Bearer ${jwt.sign({ sub: String(userId), email: "t@example.com" }, SECRET)}` };
}

function trackOf(ownerId, visibility) {
  return new Track({
    ownerId,
    title: "Groove",
    originalName: "g.mp3",
    storedName: "x.mp3",
    mimeType: "audio/mpeg",
    size: 1,
    visibility,
  });
}

test.before(async () => {
  server = createApp().listen(0);
  await new Promise((r) => server.once("listening", r));
  base = `http://127.0.0.1:${server.address().port}`;
});

test.after(() => server.close());

// ---------------------------------------------------------------------------
// Modèle : visibilité
// ---------------------------------------------------------------------------

test("un nouveau fichier est privé par défaut", () => {
  const t = trackOf(emili);
  assert.equal(t.visibility, "private");
  assert.equal(t.toPublic().visibility, "private");
});

test("un ancien fichier sans visibilité est considéré comme privé", () => {
  const t = trackOf(emili);
  t.visibility = undefined;
  assert.equal(t.toPublic().visibility, "private");
  assert.equal(canView(karim, t), false);
});

test("le schéma refuse une visibilité inconnue", () => {
  assert.ok(trackOf(emili, "friends").validateSync()?.errors.visibility);
});

// ---------------------------------------------------------------------------
// Règles d'accès (access.js)
// ---------------------------------------------------------------------------

test("canView : l'auteur voit son fichier privé, les autres non", () => {
  const prive = trackOf(emili, "private");
  assert.equal(canView(emili, prive), true);
  assert.equal(canView(String(emili), prive), true, "ObjectId ou texte : même résultat");
  assert.equal(canView(karim, prive), false);
});

test("canView : un fichier public est visible par tout le monde", () => {
  const pub = trackOf(emili, "public");
  assert.equal(canView(emili, pub), true);
  assert.equal(canView(karim, pub), true);
});

test("canView : fichier inexistant ou utilisateur absent → refus", () => {
  assert.equal(canView(karim, null), false);
  assert.equal(canView(undefined, trackOf(emili, "private")), false);
});

test("canManage : seul l'auteur peut modifier, même un fichier public", () => {
  const pub = trackOf(emili, "public");
  assert.equal(canManage(emili, pub), true);
  assert.equal(canManage(karim, pub), false);
  assert.equal(canManage(emili, null), false);
  assert.equal(isOwner(karim, pub), false);
});

test("visibleFilter() exprime la même règle que canView pour MongoDB", () => {
  // Mission 5 : un 3e cas s'ajoute, « le fichier est partagé avec moi ».
  assert.deepEqual(visibleFilter(emili), {
    $or: [{ ownerId: String(emili) }, { sharedWith: String(emili) }, { visibility: "public" }],
  });
});

// ---------------------------------------------------------------------------
// Recherche (search.js)
// ---------------------------------------------------------------------------

test("escapeRegex() neutralise les caractères spéciaux", () => {
  assert.equal(escapeRegex("a.c"), "a\\.c");
  assert.equal(escapeRegex("(a+)+$"), "\\(a\\+\\)\\+\\$");
  assert.equal(new RegExp(escapeRegex("a.c")).test("abc"), false);
});

test("searchPattern() ignore les majuscules ET les accents (« ines » trouve « Inès »)", () => {
  assert.equal(searchPattern("ines").test("Inès Robert"), true);
  assert.equal(searchPattern("LEA").test("Léa Martin"), true);
  assert.equal(searchPattern("Inès").test("Ines"), true, "un accent tapé ne gêne pas non plus");
  assert.equal(searchPattern("ines").test("Karim Test"), false);
  // Les caractères spéciaux restent neutralisés (pas de ReDoS).
  assert.equal(searchPattern("a.c").test("abc"), false);
  assert.equal(searchPattern("(a+)+$").test("(a+)+$"), true);
});

test("buildSearchFilter() : « theme » trouve « thème », « electro » le style Électro", () => {
  const { filter } = buildSearchFilter(emili, { q: "theme" });
  assert.equal(filter.$and[1].$or[0].title.test("Mon thème principal"), true);
  const electro = buildSearchFilter(emili, { q: "électro" }).filter.$and[1].$or;
  assert.deepEqual(electro.find((c) => c.style).style.$in, ["electro"]);
});

test("buildSearchFilter() commence TOUJOURS par la règle de visibilité", () => {
  const { filter } = buildSearchFilter(emili, {});
  assert.deepEqual(filter.$and[0], visibleFilter(emili));
  assert.equal(filter.$and.length, 1, "sans critère : seulement la visibilité");
});

test("buildSearchFilter() cherche le texte sans tenir compte des majuscules", () => {
  const { filter } = buildSearchFilter(emili, { q: "  BLU  " });
  const textCondition = filter.$and[1].$or;
  assert.equal(textCondition[0].title.test("Blues en La"), true);
  assert.equal(textCondition[0].title.test("Funk"), false);
  assert.ok(textCondition[1].description && textCondition[2].originalName);
});

test("buildSearchFilter() : « blues » trouve aussi les fichiers de style Blues", () => {
  // Un fichier de style Blues intitulé « Mon solo (brouillon) » doit sortir.
  const { filter } = buildSearchFilter(emili, { q: "blues" });
  assert.deepEqual(filter.$and[1].$or.at(-1), { style: { $in: ["blues"] } });
});

test("buildSearchFilter() reconnaît les noms français des styles et instruments", () => {
  const anyOf = (q) => buildSearchFilter(emili, { q }).filter.$and[1].$or;
  assert.deepEqual(anyOf("guitare").at(-1), { instrument: { $in: ["guitar"] } });
  assert.deepEqual(anyOf("Classique").at(-1), { style: { $in: ["classical"] } });
  assert.deepEqual(anyOf("électro").at(-1), { style: { $in: ["electro"] } });
});

test("buildSearchFilter() n'ajoute pas de style quand aucun ne correspond", () => {
  const anyOf = buildSearchFilter(emili, { q: "Wonderwall" }).filter.$and[1].$or;
  assert.equal(anyOf.length, 3, "seulement titre, description et nom du fichier");
});

test("buildSearchFilter() combine type, style et instrument", () => {
  const { filter } = buildSearchFilter(emili, { kind: "pdf", style: "jazz", instrument: "piano" });
  assert.deepEqual(filter.$and.slice(1), [
    { mimeType: "application/pdf" },
    { style: "jazz" },
    { instrument: "piano" },
  ]);
});

test("buildSearchFilter() refuse les filtres invalides", () => {
  assert.match(buildSearchFilter(emili, { kind: "video" }).error, /kind/);
  assert.match(buildSearchFilter(emili, { style: "kpop" }).error, /Style/);
  assert.match(buildSearchFilter(emili, { instrument: "kazoo" }).error, /Instrument/);
  assert.match(buildSearchFilter(emili, { q: "a".repeat(101) }).error, /100 caractères/);
});

test("pagination() borne page (≥ 1) et limit (1 à 20)", () => {
  assert.deepEqual(pagination({}), { page: 1, limit: 10 });
  assert.deepEqual(pagination({ page: "-3", limit: "500" }), { page: 1, limit: 20 });
  assert.deepEqual(pagination({ page: "2", limit: "abc" }, 6), { page: 2, limit: 6 });
});

// ---------------------------------------------------------------------------
// Visibilité dans la validation des informations
// ---------------------------------------------------------------------------

test("trackMetadata() accepte private / public et refuse le reste", () => {
  assert.deepEqual(trackMetadata({ visibility: "public" }), { data: { visibility: "public" } });
  assert.deepEqual(trackMetadata({ visibility: "private" }, { partial: true }), {
    data: { visibility: "private" },
  });
  assert.deepEqual(trackMetadata({ visibility: "" }), { data: {} }, "vide à l'upload = défaut (privé)");
  assert.match(trackMetadata({ visibility: "friends" }).error, /Visibilité invalide/);
});

// ---------------------------------------------------------------------------
// Routes HTTP (réponses obtenues avant tout accès à MongoDB)
// ---------------------------------------------------------------------------

test("GET /api/search et /api/recent exigent un JWT (401)", async () => {
  for (const url of ["/api/search?q=blues", "/api/recent"]) {
    const r = await fetch(base + url);
    assert.equal(r.status, 401, url);
  }
});

test("GET /api/search refuse un filtre invalide (400)", async () => {
  const r = await fetch(`${base}/api/search?style=kpop`, { headers: authHeader() });
  assert.equal(r.status, 400);
  assert.match((await r.json()).message, /Style invalide/);
});

test("PUT /api/tracks/:id refuse une visibilité inconnue (400)", async () => {
  const r = await fetch(`${base}/api/tracks/${new mongoose.Types.ObjectId()}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", ...authHeader() },
    body: JSON.stringify({ visibility: "friends" }),
  });
  assert.equal(r.status, 400);
});
