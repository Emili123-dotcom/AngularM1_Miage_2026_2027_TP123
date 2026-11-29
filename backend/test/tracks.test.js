import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { createApp } from "../src/app.js";
import { kindOf, STYLES, Track } from "../src/models/Track.js";
import { trackMetadata } from "../src/track-metadata.js";

/*
 * Jam Club — Mission 2 : fichiers musicaux enrichis (audio + PDF, style,
 * instrument, description, page détail, modification).
 *
 * Comme les autres tests, ils ne dépendent PAS de MongoDB : schéma vérifié
 * avec validateSync(), fonctions pures, et routes qui répondent AVANT
 * d'interroger la base (401, 400, 404).
 */

let server, base;
const SECRET = process.env.JWT_SECRET || "tp1-development-secret";
const UPLOADS = path.resolve("data/uploads");

function authHeader() {
  const id = new mongoose.Types.ObjectId().toString();
  return { Authorization: `Bearer ${jwt.sign({ sub: id, email: "t@example.com" }, SECRET)}` };
}

/** Exemple de fichier musical valide (sans accès à la base). */
function sampleTrack(extra = {}) {
  return new Track({
    ownerId: new mongoose.Types.ObjectId(),
    title: "Groove funk",
    originalName: "groove.mp3",
    storedName: "uuid-secret.mp3",
    mimeType: "audio/mpeg",
    size: 42,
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
// Modèle Track
// ---------------------------------------------------------------------------

test("kindOf() reconnaît un PDF et considère le reste comme de l'audio", () => {
  assert.equal(kindOf("application/pdf"), "pdf");
  assert.equal(kindOf("audio/mpeg"), "audio");
  assert.equal(kindOf("audio/x-m4a"), "audio");
});

test("un fichier a par défaut : style et instrument null, description vide", () => {
  const t = sampleTrack();
  assert.equal(t.validateSync(), undefined);
  const json = t.toPublic();
  assert.equal(json.kind, "audio");
  assert.equal(json.style, null);
  assert.equal(json.instrument, null);
  assert.equal(json.description, "");
  assert.equal(JSON.stringify(json).includes("uuid-secret"), false, "storedName jamais exposé");
});

test("toPublic() renvoie kind = pdf pour une partition, même si kind manque en base", () => {
  const t = sampleTrack({ mimeType: "application/pdf", originalName: "tab.pdf" });
  t.kind = undefined; // simule un document enregistré avant la Mission 2
  assert.equal(t.toPublic().kind, "pdf");
});

test("le schéma refuse un style ou un instrument inconnu", () => {
  assert.ok(sampleTrack({ style: "kpop" }).validateSync()?.errors.style);
  assert.ok(sampleTrack({ instrument: "kazoo" }).validateSync()?.errors.instrument);
  for (const style of STYLES) {
    assert.equal(sampleTrack({ style }).validateSync(), undefined, `${style} devrait être accepté`);
  }
});

test("le schéma limite le titre (100) et la description (500)", () => {
  assert.ok(sampleTrack({ title: "a".repeat(101) }).validateSync()?.errors.title);
  assert.ok(sampleTrack({ description: "a".repeat(501) }).validateSync()?.errors.description);
});

// ---------------------------------------------------------------------------
// trackMetadata() : validation des informations d'un fichier
// ---------------------------------------------------------------------------

test("trackMetadata() garde les 4 champs autorisés, nettoyés, et ignore le reste", () => {
  const result = trackMetadata({
    title: "  Blues en La ",
    style: "blues",
    instrument: "guitar",
    description: " 80 BPM ",
    ownerId: "pirate",
    storedName: "../../etc/passwd",
    kind: "pdf",
  });
  assert.deepEqual(result, {
    data: { title: "Blues en La", style: "blues", instrument: "guitar", description: "80 BPM" },
  });
});

test("trackMetadata() convertit « non précisé » (\"\") en null", () => {
  assert.deepEqual(trackMetadata({ style: "", instrument: "" }), {
    data: { style: null, instrument: null },
  });
});

test("à l'upload, un titre vide est accepté (le nom du fichier sera utilisé)", () => {
  assert.deepEqual(trackMetadata({ title: "   " }), { data: {} });
});

test("en modification, un titre vide ou un corps vide sont refusés", () => {
  assert.match(trackMetadata({ title: " " }, { partial: true }).error, /titre/);
  assert.match(trackMetadata({}, { partial: true }).error, /Aucune modification/);
});

test("trackMetadata() refuse les valeurs invalides avec un message clair", () => {
  assert.match(trackMetadata({ style: "kpop" }).error, /Style invalide/);
  assert.match(trackMetadata({ instrument: "kazoo" }).error, /Instrument invalide/);
  assert.match(trackMetadata({ title: "a".repeat(101) }).error, /100 caractères/);
  assert.match(trackMetadata({ description: "a".repeat(501) }).error, /500 caractères/);
  assert.match(trackMetadata({ description: 12 }).error, /texte/);
});

// ---------------------------------------------------------------------------
// Routes HTTP (réponses obtenues avant tout accès à MongoDB)
// ---------------------------------------------------------------------------

test("les nouvelles routes exigent un JWT (401)", async () => {
  const id = new mongoose.Types.ObjectId();
  for (const [method, url] of [
    ["GET", `/api/tracks/${id}`],
    ["PUT", `/api/tracks/${id}`],
    ["GET", `/api/tracks/${id}/file`],
  ]) {
    const r = await fetch(base + url, { method });
    assert.equal(r.status, 401, `${method} ${url}`);
  }
});

test("un identifiant mal formé répond 404 sur détail, modification et fichier", async () => {
  for (const [method, url] of [
    ["GET", "/api/tracks/abc"],
    ["PUT", "/api/tracks/abc"],
    ["GET", "/api/tracks/abc/file"],
    ["GET", "/api/tracks/abc/audio"],
  ]) {
    const r = await fetch(base + url, {
      method,
      headers: { "Content-Type": "application/json", ...authHeader() },
      body: method === "PUT" ? JSON.stringify({ title: "x" }) : undefined,
    });
    assert.equal(r.status, 404, `${method} ${url}`);
  }
});

test("PUT /api/tracks/:id refuse un style inconnu (400)", async () => {
  const r = await fetch(`${base}/api/tracks/${new mongoose.Types.ObjectId()}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", ...authHeader() },
    body: JSON.stringify({ style: "kpop" }),
  });
  assert.equal(r.status, 400);
  assert.match((await r.json()).message, /Style invalide/);
});

test("GET /api/tracks?kind=video est refusé (400)", async () => {
  const r = await fetch(`${base}/api/tracks?kind=video`, { headers: authHeader() });
  assert.equal(r.status, 400);
});

test("POST /api/tracks refuse un fichier ni audio ni PDF (400)", async () => {
  const body = new FormData();
  body.append("file", new Blob(["hello"], { type: "text/plain" }), "notes.txt");
  const r = await fetch(base + "/api/tracks", { method: "POST", headers: authHeader(), body });
  assert.equal(r.status, 400);
  assert.match((await r.json()).message, /Format non accepté/);
});

test("POST /api/tracks sans fichier répond 400", async () => {
  const body = new FormData();
  body.append("title", "Sans fichier");
  const r = await fetch(base + "/api/tracks", { method: "POST", headers: authHeader(), body });
  assert.equal(r.status, 400);
  assert.match((await r.json()).message, /Fichier requis/);
});

test("POST /api/tracks : un PDF avec un style invalide est refusé ET supprimé du disque", async () => {
  const before = fs.readdirSync(UPLOADS).length;

  const body = new FormData();
  body.append("file", new Blob(["%PDF-1.4"], { type: "application/pdf" }), "tab.pdf");
  body.append("style", "kpop");
  const r = await fetch(base + "/api/tracks", { method: "POST", headers: authHeader(), body });

  assert.equal(r.status, 400);
  assert.match((await r.json()).message, /Style invalide/);
  assert.equal(fs.readdirSync(UPLOADS).length, before, "aucun fichier orphelin ne doit rester");
});
