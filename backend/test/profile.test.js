import test from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { createApp } from "../src/app.js";
import { User, INSTRUMENTS } from "../src/models/User.js";
import { profileChanges } from "../src/profile-changes.js";

/*
 * Jam Club — Mission 1 : profil du musicien (instrument, bio, photo).
 *
 * Comme les tests fournis, ces tests ne dépendent PAS de MongoDB :
 * - les schémas sont vérifiés avec validateSync() (aucune requête) ;
 * - profileChanges() est une fonction pure ;
 * - les routes testées répondent AVANT d'interroger la base (401, 400, 404).
 */

let server, base;

// Même secret que src/app.js lorsque JWT_SECRET n'est pas défini (cas des tests).
const SECRET = process.env.JWT_SECRET || "tp1-development-secret";

/** Fabrique un en-tête Authorization valide pour un utilisateur fictif. */
function authHeader() {
  const id = new mongoose.Types.ObjectId().toString();
  return { Authorization: `Bearer ${jwt.sign({ sub: id, email: "t@example.com" }, SECRET)}` };
}

test.before(async () => {
  server = createApp().listen(0);
  await new Promise((r) => server.once("listening", r));
  base = `http://127.0.0.1:${server.address().port}`;
});

test.after(() => server.close());

// ---------------------------------------------------------------------------
// Schéma User
// ---------------------------------------------------------------------------

test("un nouveau musicien n'a pas d'instrument, une bio vide et pas de photo", () => {
  const u = new User({ name: "Emili", email: "emili@example.com", password: "12345678" });
  assert.equal(u.instrument, null);
  assert.equal(u.bio, "");
  assert.equal(u.toPublic().instrument, null);
  assert.equal(u.toPublic().avatarUrl, null);
});

test("chaque instrument de la liste est accepté par le schéma", () => {
  for (const instrument of INSTRUMENTS) {
    const u = new User({ name: "Zoé", email: "z@example.com", passwordHash: "x", instrument });
    assert.equal(u.validateSync(), undefined, `${instrument} devrait être accepté`);
  }
});

test("un instrument inconnu est refusé par le schéma", () => {
  const u = new User({ name: "Zoé", email: "z@example.com", passwordHash: "x", instrument: "kazoo" });
  assert.ok(u.validateSync()?.errors.instrument);
});

test("la bio est limitée à 300 caractères par le schéma", () => {
  const u = new User({ name: "Long", email: "l@example.com", passwordHash: "x", bio: "a".repeat(301) });
  assert.ok(u.validateSync()?.errors.bio);
});

test("toPublic() expose l'URL de la photo mais jamais le nom de stockage ni le hash", () => {
  const u = new User({
    name: "Sarah",
    email: "s@example.com",
    passwordHash: "hash-secret",
    instrument: "bass",
    avatarStoredName: "secret-uuid.png",
    avatarMimeType: "image/png",
  });
  const json = u.toPublic();
  assert.equal(json.instrument, "bass");
  assert.match(json.avatarUrl, new RegExp(`^/api/users/${u.id}/avatar`));
  assert.equal(JSON.stringify(json).includes("secret-uuid"), false);
  assert.equal(JSON.stringify(json).includes("hash-secret"), false);
});

// ---------------------------------------------------------------------------
// profileChanges() : validation de PUT /api/users/me
// ---------------------------------------------------------------------------

test("profileChanges() garde name, bio et instrument (nettoyés)", () => {
  const result = profileChanges({ name: "  Emili ", bio: " Batteuse ", instrument: "drums" });
  assert.deepEqual(result, { changes: { name: "Emili", bio: "Batteuse", instrument: "drums" } });
});

test("profileChanges() ignore les champs non autorisés (email, passwordHash)", () => {
  const result = profileChanges({ bio: "ok", email: "pirate@example.com", passwordHash: "x" });
  assert.deepEqual(result, { changes: { bio: "ok" } });
});

test("profileChanges() accepte d'effacer l'instrument avec null ou une chaîne vide", () => {
  assert.deepEqual(profileChanges({ instrument: null }), { changes: { instrument: null } });
  assert.deepEqual(profileChanges({ instrument: "" }), { changes: { instrument: null } });
});

test("profileChanges() refuse les données invalides avec un message", () => {
  assert.match(profileChanges({ instrument: "kazoo" }).error, /Instrument invalide/);
  assert.match(profileChanges({ bio: "a".repeat(301) }).error, /300 caractères/);
  assert.match(profileChanges({ bio: 42 }).error, /texte/);
  assert.match(profileChanges({ name: " E " }).error, /2 caractères/);
  assert.match(profileChanges({}).error, /Aucune modification/);
  assert.match(profileChanges(null).error, /Aucune modification/);
});

// ---------------------------------------------------------------------------
// Routes HTTP (réponses obtenues avant tout accès à MongoDB)
// ---------------------------------------------------------------------------

test("PUT /api/users/me exige un JWT (401)", async () => {
  const r = await fetch(base + "/api/users/me", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ instrument: "guitar" }),
  });
  assert.equal(r.status, 401);
});

test("PUT /api/users/me refuse un instrument inconnu (400)", async () => {
  const r = await fetch(base + "/api/users/me", {
    method: "PUT",
    headers: { "Content-Type": "application/json", ...authHeader() },
    body: JSON.stringify({ instrument: "kazoo" }),
  });
  assert.equal(r.status, 400);
  assert.match((await r.json()).message, /Instrument invalide/);
});

test("PUT /api/users/me refuse une bio trop longue (400)", async () => {
  const r = await fetch(base + "/api/users/me", {
    method: "PUT",
    headers: { "Content-Type": "application/json", ...authHeader() },
    body: JSON.stringify({ bio: "a".repeat(301) }),
  });
  assert.equal(r.status, 400);
});

test("POST /api/users/me/avatar exige un JWT (401)", async () => {
  const r = await fetch(base + "/api/users/me/avatar", { method: "POST" });
  assert.equal(r.status, 401);
});

test("POST /api/users/me/avatar refuse un fichier qui n'est pas une image (400)", async () => {
  const body = new FormData();
  body.append("avatar", new Blob(["pas une image"], { type: "text/plain" }), "note.txt");
  const r = await fetch(base + "/api/users/me/avatar", { method: "POST", headers: authHeader(), body });
  assert.equal(r.status, 400);
  assert.match((await r.json()).message, /Format d'image/);
});

test("POST /api/users/me/avatar sans fichier répond 400", async () => {
  const r = await fetch(base + "/api/users/me/avatar", {
    method: "POST",
    headers: authHeader(),
    body: new FormData(),
  });
  assert.equal(r.status, 400);
  assert.match((await r.json()).message, /Image requise/);
});

test("GET /api/users/:id/avatar avec un identifiant mal formé répond 404", async () => {
  const r = await fetch(base + "/api/users/abc/avatar");
  assert.equal(r.status, 404);
});
