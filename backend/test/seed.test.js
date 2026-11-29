import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  makePdf,
  SEED_FRIENDSHIPS,
  SEED_MESSAGES,
  SEED_PREFIX,
  SEED_TRACKS,
  SEED_USERS,
  seedFileName,
} from "../scripts/seed-data.js";
import { trackMetadata } from "../src/track-metadata.js";
import { canView } from "../src/access.js";
import { profileChanges } from "../src/profile-changes.js";
import { messageText } from "../src/messages.js";

/*
 * Jam Club — vérifie le jeu de fichiers de test AVANT de l'écrire dans la base :
 * données valides, cas variés (public / privé, audio / PDF), PDF bien formés.
 */

test("chaque fichier de test passe la même validation que l'API", () => {
  for (const seed of SEED_TRACKS) {
    const { title, style, instrument, description, visibility } = seed;
    const result = trackMetadata({ title, style, instrument, description, visibility });
    assert.equal(result.error, undefined, `${title} : ${result.error}`);
  }
});

test("chaque musicien a au moins un fichier public ET un fichier privé", () => {
  for (const owner of Object.keys(SEED_USERS)) {
    const mine = SEED_TRACKS.filter((track) => track.owner === owner);
    assert.ok(mine.some((t) => t.visibility === "public"), `${owner} : un public`);
    assert.ok(mine.some((t) => t.visibility === "private"), `${owner} : un privé`);
  }
});

test("Demo et Karim ont en plus de l'audio ET des PDF (cas de test complets)", () => {
  for (const owner of ["demo", "karim"]) {
    const mine = SEED_TRACKS.filter((track) => track.owner === owner);
    assert.ok(mine.some((t) => t.source === "pdf"), `${owner} : un PDF`);
    assert.ok(mine.some((t) => t.source !== "pdf"), `${owner} : un audio`);
  }
});

test("chaque fichier appartient à un musicien connu, et chaque musicien a des fichiers", () => {
  const owners = new Set(Object.keys(SEED_USERS));
  assert.ok(SEED_TRACKS.every((t) => owners.has(t.owner)));
  for (const owner of owners) {
    assert.ok(SEED_TRACKS.some((t) => t.owner === owner), `${owner} n'a aucun fichier`);
  }
});

test("les comptes de test ont des emails uniques et un profil valide", () => {
  const users = Object.values(SEED_USERS);
  const emails = users.map((u) => u.email);
  assert.equal(new Set(emails).size, emails.length, "emails uniques");
  for (const user of users) {
    assert.ok(user.email.endsWith("@example.com"), `${user.email} : domaine réservé aux exemples`);
    assert.ok(user.password.length >= 8, `${user.email} : mot de passe de 8 caractères minimum`);
    // Même validation que PUT /api/users/me : nom, bio et instrument.
    const { name, bio, instrument } = user;
    const result = profileChanges({ name, ...(bio !== undefined && { bio }), ...(instrument && { instrument }) });
    assert.equal(result.error, undefined, `${user.email} : ${result.error}`);
  }
});

test("tous les styles et instruments utiles sont représentés (recherche plus riche)", () => {
  const styles = new Set(SEED_TRACKS.map((t) => t.style));
  const instruments = new Set(SEED_TRACKS.map((t) => t.instrument));
  assert.ok(styles.size >= 10, `seulement ${styles.size} styles`);
  for (const instrument of ["guitar", "bass", "piano", "drums", "voice", "violin"]) {
    assert.ok(instruments.has(instrument), `aucun fichier pour ${instrument}`);
  }
});

test("assez de fichiers visibles par Karim pour tester la pagination (plus de 10)", () => {
  // Karim voit : ses propres fichiers + les fichiers publics de Demo (règle canView).
  const visible = SEED_TRACKS.filter((t) =>
    canView("karim", { ownerId: t.owner, visibility: t.visibility }),
  );
  assert.ok(visible.length > 10, `seulement ${visible.length} fichiers visibles`);
  assert.ok(visible.every((t) => t.owner === "karim" || t.visibility === "public"));
});

test("les vrais enregistrements utilisés (« file: ») existent bien sur le disque", () => {
  const dir = path.resolve("../frontend-starter/fichiers-audio-de-test");
  const files = SEED_TRACKS.map((t) => t.source).filter((s) => s.startsWith("file:"));
  assert.ok(files.length > 0);
  for (const source of new Set(files)) {
    assert.ok(fs.existsSync(path.join(dir, source.slice(5))), `${source} manquant`);
  }
});

test("chaque vrai enregistrement est cité dans CREDITS.md, avec son interprète", () => {
  const credits = fs.readFileSync(path.resolve("../frontend-starter/fichiers-audio-de-test/CREDITS.md"), "utf8");
  for (const track of SEED_TRACKS.filter((t) => t.source.startsWith("file:"))) {
    assert.ok(credits.includes(track.source.slice(5)), `${track.source} absent des crédits`);
  }
});

test("seedFileName() donne un nom sans accent ni espace, avec le préfixe et la bonne extension", () => {
  assert.equal(
    seedFileName({ title: "Tablature — Blues en La", source: "pdf" }),
    `${SEED_PREFIX}tablature-blues-en-la.pdf`,
  );
  assert.equal(seedFileName({ title: "Ma reprise (privée)", source: "gen:voice-ballad" }), `${SEED_PREFIX}ma-reprise-privee.wav`);
  assert.equal(seedFileName({ title: "Chopin — Nocturne", source: "file:chopin.ogg" }), `${SEED_PREFIX}chopin-nocturne.ogg`);
  const names = SEED_TRACKS.map(seedFileName);
  assert.equal(new Set(names).size, names.length, "noms de fichiers uniques");
});

test("Mission 4 : les amitiés de test sont cohérentes (comptes connus, pas soi-même, pas de doublon)", () => {
  const users = new Set(Object.keys(SEED_USERS));
  const keys = SEED_FRIENDSHIPS.map(([a, b]) => [a, b].sort().join("_"));
  assert.equal(new Set(keys).size, keys.length, "une seule relation par paire");
  for (const [from, to, status] of SEED_FRIENDSHIPS) {
    assert.ok(users.has(from) && users.has(to), `${from} → ${to} : compte inconnu`);
    assert.notEqual(from, to, "pas d'amitié avec soi-même");
    assert.ok(["pending", "accepted"].includes(status));
  }
});

test("Mission 4 : Demo a des amis, une demande reçue ET une demande envoyée (démo complète)", () => {
  const demo = SEED_FRIENDSHIPS.filter(([a, b]) => a === "demo" || b === "demo");
  assert.ok(demo.some(([, , s]) => s === "accepted"), "au moins un ami");
  assert.ok(demo.some(([a, b, s]) => s === "pending" && b === "demo"), "une demande reçue");
  assert.ok(demo.some(([a, , s]) => s === "pending" && a === "demo"), "une demande envoyée");
});

test("Mission 5 : les fichiers de test ne sont partagés qu'avec des AMIS de leur auteur", () => {
  const friendsOf = (user) =>
    SEED_FRIENDSHIPS.filter(([a, b, s]) => s === "accepted" && (a === user || b === user)).map(([a, b]) =>
      a === user ? b : a,
    );
  const shared = SEED_TRACKS.filter((t) => t.sharedWith?.length);
  assert.ok(shared.length >= 3, "au moins 3 fichiers partagés pour la démo");
  for (const track of shared) {
    for (const friend of track.sharedWith) {
      assert.ok(friendsOf(track.owner).includes(friend), `${track.title} : ${friend} n'est pas ami avec ${track.owner}`);
    }
    assert.equal(track.visibility, "private", `${track.title} : le partage n'a d'intérêt que pour un fichier privé`);
  }
});

test("Mission 5 : Emili a partagé un fichier ET reçu un partage (démo complète)", () => {
  assert.ok(SEED_TRACKS.some((t) => t.owner === "demo" && t.sharedWith?.length), "Emili partage");
  assert.ok(SEED_TRACKS.some((t) => t.owner !== "demo" && t.sharedWith?.includes("demo")), "Emili reçoit");
});

test("Mission 7 : chaque réponse de test vise un morceau AUDIO existant, défini AVANT elle, et visible par son auteur", () => {
  const replies = SEED_TRACKS.filter((t) => t.replyTo);
  assert.ok(replies.length >= 2, "au moins 2 réponses pour la démo");
  for (const reply of replies) {
    const index = SEED_TRACKS.indexOf(reply);
    const root = SEED_TRACKS.findIndex((t) => t.title === reply.replyTo);
    assert.ok(root !== -1, `${reply.title} : morceau d'origine inconnu`);
    assert.ok(root < index, `${reply.title} : le morceau d'origine doit être créé avant`);
    const rootTrack = SEED_TRACKS[root];
    assert.notEqual(rootTrack.source, "pdf", "on répond à un morceau audio");
    assert.notEqual(reply.source, "pdf", "une réponse est un enregistrement audio");
    assert.equal(rootTrack.replyTo, undefined, "un seul niveau de réponse");
    const canSee = rootTrack.visibility === "public" || rootTrack.owner === reply.owner || rootTrack.sharedWith?.includes(reply.owner);
    assert.ok(canSee, `${reply.owner} ne peut pas voir « ${rootTrack.title} »`);
  }
});

test("Mission 8 : les messages de test sont valides et TOUJOURS entre amis", () => {
  const friends = new Set(
    SEED_FRIENDSHIPS.filter(([, , s]) => s === "accepted").map(([a, b]) => [a, b].sort().join("_")),
  );
  assert.ok(SEED_MESSAGES.length >= 5);
  for (const [from, to, text, minutesAgo] of SEED_MESSAGES) {
    assert.ok(friends.has([from, to].sort().join("_")), `${from} → ${to} : pas amis`);
    assert.equal(messageText({ text }).error, undefined, text);
    assert.ok(minutesAgo > 0);
  }
});

test("Mission 8 : le dernier message de la discussion Karim ↔ Emili vient de Karim (non lu pour la démo)", () => {
  const thread = SEED_MESSAGES.filter(([a, b]) => [a, b].sort().join() === ["demo", "karim"].sort().join());
  const last = thread.reduce((x, y) => (y[3] < x[3] ? y : x));
  assert.equal(last[0], "karim");
});

test("makePdf() produit un PDF bien formé (en-tête, fin, table xref exacte)", () => {
  const pdf = makePdf("Test (essai)", ["e|---5---|", "B|-5-8---|"]);
  assert.ok(pdf.startsWith("%PDF-1.4\n"));
  assert.ok(pdf.trimEnd().endsWith("%%EOF"));
  assert.ok(pdf.includes("(Test \\(essai\\))"), "parenthèses échappées dans le texte");

  // Chaque position annoncée dans la table xref doit pointer exactement sur « N 0 obj ».
  const xrefStart = Number(pdf.match(/startxref\n(\d+)/)[1]);
  assert.ok(pdf.slice(xrefStart).startsWith("xref"));
  const offsets = [...pdf.matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => Number(m[1]));
  assert.equal(offsets.length, 6);
  offsets.forEach((offset, i) => assert.ok(pdf.slice(offset).startsWith(`${i + 1} 0 obj`), `objet ${i + 1}`));

  // /Length doit correspondre à la taille réelle du contenu.
  const [, length, content] = pdf.match(/\/Length (\d+) >>\nstream\n([\s\S]*?)\nendstream/);
  assert.equal(Number(length), content.length);
});
