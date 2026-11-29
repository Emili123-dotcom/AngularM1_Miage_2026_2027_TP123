import test from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { createApp } from "../src/app.js";
import { Track } from "../src/models/Track.js";
import { canManage, canView, isSharedWith, shareError, visibleFilter } from "../src/access.js";

/*
 * Jam Club — Mission 5 : partager un fichier privé avec des amis, et arrêter
 * le partage. Sans MongoDB : règles d'accès (fonctions pures), schéma, et
 * routes qui répondent avant d'interroger la base.
 */

let server, base;
const SECRET = process.env.JWT_SECRET || "tp1-development-secret";

const emili = new mongoose.Types.ObjectId();
const karim = new mongoose.Types.ObjectId();
const lea = new mongoose.Types.ObjectId();

function authHeader(userId = emili) {
  return { Authorization: `Bearer ${jwt.sign({ sub: String(userId), email: "t@example.com" }, SECRET)}` };
}

/** Le brouillon PRIVÉ d'Emili, partagé avec Karim seulement. */
function privateDraft(sharedWith = [karim]) {
  return new Track({
    ownerId: emili,
    title: "Mon solo (brouillon)",
    originalName: "solo.mp3",
    storedName: "x.mp3",
    mimeType: "audio/mpeg",
    size: 1,
    visibility: "private",
    sharedWith,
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

test("un nouveau fichier n'est partagé avec personne", () => {
  const t = new Track({ ownerId: emili, title: "t", originalName: "t.mp3", storedName: "s", mimeType: "audio/mpeg", size: 1 });
  assert.deepEqual([...t.sharedWith], []);
  assert.equal(t.toPublic().sharedCount, 0);
});

test("toPublic() donne le NOMBRE de partages, jamais la liste des personnes", () => {
  const json = privateDraft([karim, lea]).toPublic();
  assert.equal(json.sharedCount, 2);
  assert.equal(json.sharedWith, undefined);
  assert.equal(JSON.stringify(json).includes(String(karim)), false);
});

// ---------------------------------------------------------------------------
// Règles d'accès avec partage
// ---------------------------------------------------------------------------

test("un fichier privé partagé est visible par l'ami choisi, pas par les autres", () => {
  const draft = privateDraft();
  assert.equal(isSharedWith(karim, draft), true);
  assert.equal(canView(karim, draft), true, "Karim : ami avec qui il est partagé");
  assert.equal(canView(String(karim), draft), true, "identifiant en texte : même résultat");
  assert.equal(canView(lea, draft), false, "Léa : pas dans la liste");
  assert.equal(canView(emili, draft), true, "l'autrice voit toujours son fichier");
});

test("arrêter le partage coupe l'accès immédiatement", () => {
  const draft = privateDraft();
  assert.equal(canView(karim, draft), true);
  draft.sharedWith.pull(karim); // ce que fait DELETE /api/tracks/:id/shares/:userId
  assert.equal(canView(karim, draft), false);
});

test("un ami avec qui le fichier est partagé ne peut PAS le modifier ni le repartager", () => {
  assert.equal(canManage(karim, privateDraft()), false);
  assert.equal(canManage(emili, privateDraft()), true);
});

test("sans utilisateur identifié, aucun accès (même à un fichier public)", () => {
  const pub = privateDraft();
  pub.visibility = "public";
  assert.equal(canView(undefined, pub), false);
  assert.equal(canView(null, pub), false);
});

test("visibleFilter() inclut les fichiers partagés avec moi", () => {
  const conditions = visibleFilter(karim).$or;
  assert.ok(conditions.some((c) => c.sharedWith === String(karim)));
});

test("shareError() : on ne partage qu'avec un ami, et pas avec soi-même", () => {
  assert.match(shareError(emili, String(emili), true), /vous-même/);
  assert.match(shareError(emili, String(lea), false), /qu'avec vos amis/);
  assert.equal(shareError(emili, String(karim), true), null);
});

// ---------------------------------------------------------------------------
// Routes HTTP (réponses obtenues avant tout accès à MongoDB)
// ---------------------------------------------------------------------------

test("les routes de partage exigent un JWT (401)", async () => {
  const id = new mongoose.Types.ObjectId();
  for (const [method, url] of [
    ["GET", `/api/tracks/${id}/shares`],
    ["PUT", `/api/tracks/${id}/shares/${karim}`],
    ["DELETE", `/api/tracks/${id}/shares/${karim}`],
    ["GET", "/api/shared"],
  ]) {
    const r = await fetch(base + url, { method });
    assert.equal(r.status, 401, `${method} ${url}`);
  }
});

test("partager un fichier dont l'identifiant est mal formé → 404", async () => {
  for (const method of ["GET", "PUT", "DELETE"]) {
    const url = method === "GET" ? "/api/tracks/abc/shares" : `/api/tracks/abc/shares/${karim}`;
    const r = await fetch(base + url, { method, headers: authHeader() });
    assert.equal(r.status, 404, method);
  }
});

test("GET /api/shared?kind=video → 400", async () => {
  const r = await fetch(`${base}/api/shared?kind=video`, { headers: authHeader() });
  assert.equal(r.status, 400);
});
