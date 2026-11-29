/**
 * Jam Club — remplit la base avec les fichiers de TEST de seed-data.js.
 *
 *   cd backend
 *   npm run seed:demo
 *
 * Le script peut être relancé autant de fois que l'on veut : il supprime
 * d'abord les fichiers de test créés précédemment (nom commençant par
 * « jamclub-demo- »), puis les recrée. Les AUTRES fichiers des utilisateurs
 * ne sont jamais touchés.
 */
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import mongoose from "mongoose";
import { User } from "../src/models/User.js";
import { kindOf, Track } from "../src/models/Track.js";
import { Friendship } from "../src/models/Friendship.js";
import { Activity } from "../src/models/Activity.js";
import { Conversation } from "../src/models/Conversation.js";
import { Message } from "../src/models/Message.js";
import { pairKey } from "../src/friends.js";
import { replySharedWith } from "../src/replies.js";
import {
  makeScorePdf,
  SEED_FRIENDSHIPS,
  SEED_MESSAGES,
  SEED_PREFIX,
  SEED_TRACKS,
  SEED_USERS,
  seedFileName,
  sourceMimeType,
} from "./seed-data.js";
import { renderPreset } from "./synth.js";

const UPLOADS = path.resolve("data/uploads");
const AUDIO_DIR = path.resolve("../frontend-starter/fichiers-audio-de-test");

const uri = process.env.MONGODB_URI;
if (!uri) {
  console.error("[seed] MONGODB_URI manque : lancez le script avec `npm run seed:demo` depuis backend/");
  process.exit(1);
}

/**
 * Retrouve un compte de test, ou le crée s'il n'existe pas encore.
 * Pour un compte de test déjà présent, le nom, l'instrument et la bio sont
 * remis aux valeurs de seed-data.js. Pour le compte de démonstration, SEUL le
 * nom est mis à jour (« Emili ») : son instrument, sa bio et sa photo
 * appartiennent à celle qui fait la démo et ne sont jamais écrasés.
 */
async function ensureUser(key, { name, email, password, instrument, bio }) {
  const existing = await User.findOne({ email });
  if (existing) {
    if (key === "demo") {
      existing.set({ name });
    } else {
      existing.set({ name, instrument: instrument ?? null, bio: bio ?? "" });
    }
    if (existing.isModified()) await existing.save();
    console.log(`[seed] Compte présent : ${email}`);
    return existing;
  }
  const user = await User.create({ name, email, password, instrument: instrument ?? null, bio: bio ?? "" });
  console.log(`[seed] Compte créé : ${email}`);
  return user;
}

try {
  await mongoose.connect(uri);
  await fs.mkdir(UPLOADS, { recursive: true });
  console.log("[seed] Connecté à MongoDB");

  const users = {};
  for (const [key, data] of Object.entries(SEED_USERS)) {
    users[key] = await ensureUser(key, data);
  }

  // 1. Supprime les fichiers de test d'un lancement précédent (base + disque).
  const old = await Track.find({ originalName: { $regex: `^${SEED_PREFIX}` } }).select("+storedName");
  for (const track of old) {
    await fs.rm(path.join(UPLOADS, track.storedName), { force: true });
  }
  await Track.deleteMany({ _id: { $in: old.map((track) => track._id) } });
  console.log(`[seed] ${old.length} ancien(s) fichier(s) de test supprimé(s)`);

  // 2. Crée les nouveaux fichiers de test.
  const created = []; // [{ seed, track, date }] : sert aux activités (étape 4)
  for (const seed of SEED_TRACKS) {
    const originalName = seedFileName(seed);
    const storedName = crypto.randomUUID() + path.extname(originalName);
    const target = path.join(UPLOADS, storedName);

    // Le contenu dépend de la source : partition dessinée, son généré, ou vrai enregistrement.
    const mimeType = sourceMimeType(seed.source);
    if (seed.source === "pdf") {
      await fs.writeFile(target, makeScorePdf(seed.score), "latin1");
    } else if (seed.source.startsWith("gen:")) {
      await fs.writeFile(target, renderPreset(seed.source.slice(4)));
    } else {
      await fs.copyFile(path.join(AUDIO_DIR, seed.source.slice(5)), target);
    }
    const { size } = await fs.stat(target);
    const date = new Date(Date.now() - seed.minutesAgo * 60_000);

    // Mission 7 : une réponse est rattachée au morceau d'origine (créé avant
    // elle dans la liste), et son auteur reçoit l'accès (comme dans l'API).
    const root = seed.replyTo ? created.find((c) => c.seed.title === seed.replyTo)?.track : null;
    if (seed.replyTo && !root) throw new Error(`Morceau d'origine introuvable : ${seed.replyTo}`);
    const sharedWith = (seed.sharedWith ?? []).map((key) => users[key].id);
    if (root) sharedWith.push(...replySharedWith(users[seed.owner].id, root.ownerId));

    const track = await Track.create({
      ownerId: users[seed.owner].id,
      title: seed.title,
      description: seed.description,
      style: seed.style,
      instrument: seed.instrument,
      visibility: seed.visibility,
      originalName,
      storedName,
      mimeType,
      size,
      kind: kindOf(mimeType),
      sharedWith,
      replyTo: root ? root._id : null,
      createdAt: date,
      updatedAt: date,
    });
    created.push({ seed, track, date });
    const shared = seed.sharedWith?.length ? `  (partagé avec ${seed.sharedWith.join(", ")})` : "";
    console.log(`[seed] + ${seed.owner.padEnd(6)} ${seed.visibility.padEnd(7)} ${seed.title}${shared}`);
  }

  // 3. Mission 4 : amitiés de test. On remplace UNIQUEMENT les relations
  //    entre deux comptes du jeu de test (celles des autres comptes restent).
  const seedIds = Object.values(users).map((user) => user._id);
  const removed = await Friendship.deleteMany({
    requesterId: { $in: seedIds },
    recipientId: { $in: seedIds },
  });
  const friendDates = []; // [{ from, to, date }] : sert aux activités (étape 4)
  for (const [index, [from, to, status]] of SEED_FRIENDSHIPS.entries()) {
    // Des dates étalées dans le passé, pour un fil d'activité réaliste.
    const date = new Date(Date.now() - (30 + index * 47) * 60_000);
    await Friendship.create({
      requesterId: users[from].id,
      recipientId: users[to].id,
      status,
      pairKey: pairKey(users[from].id, users[to].id),
      acceptedAt: status === "accepted" ? date : null,
      createdAt: date,
    });
    if (status === "accepted") friendDates.push({ from, to, date });
    console.log(`[seed] ♪ ${from} ${status === "accepted" ? "<->" : "-->"} ${to} (${status})`);
  }
  console.log(`[seed] ${removed.deletedCount} ancienne(s) relation(s) remplacée(s) par ${SEED_FRIENDSHIPS.length}`);

  // 4. Mission 6 : historique d'activités cohérent avec les données ci-dessus.
  //    On remplace les activités qui concernent les comptes de test.
  const oldActivities = await Activity.deleteMany({
    $or: [{ actorId: { $in: seedIds } }, { targetUserId: { $in: seedIds } }],
  });
  const activities = [];
  for (const { seed, track, date } of created) {
    if (track.replyTo) {
      // Mission 7 : une réponse crée « X a répondu à … » (comme dans l'API).
      const root = created.find((c) => String(c.track._id) === String(track.replyTo)).track;
      activities.push({
        actorId: track.ownerId, type: "track_replied", trackId: track._id, targetUserId: root.ownerId, createdAt: date,
      });
    } else if (seed.visibility === "public") {
      activities.push({ actorId: track.ownerId, type: "track_published", trackId: track._id, createdAt: date });
    }
    for (const key of seed.sharedWith ?? []) {
      activities.push({
        actorId: track.ownerId,
        type: "track_shared",
        trackId: track._id,
        targetUserId: users[key]._id,
        createdAt: new Date(date.getTime() + 60_000), // partagé une minute après l'import
      });
    }
  }
  for (const { from, to, date } of friendDates) {
    // C'est le destinataire qui accepte : il est l'auteur de l'activité.
    activities.push({ actorId: users[to]._id, type: "friend_added", targetUserId: users[from]._id, createdAt: date });
  }
  await Activity.insertMany(activities);
  console.log(`[seed] ${oldActivities.deletedCount} ancienne(s) activité(s) remplacée(s) par ${activities.length}`);

  // 5. Mission 8 : discussions privées de test (on remplace celles entre comptes de test).
  const oldConversations = await Conversation.find({ participants: { $in: seedIds } });
  const testConversations = oldConversations.filter((c) =>
    c.participants.every((id) => seedIds.some((seedId) => String(seedId) === String(id))),
  );
  await Message.deleteMany({ conversationId: { $in: testConversations.map((c) => c._id) } });
  await Conversation.deleteMany({ _id: { $in: testConversations.map((c) => c._id) } });

  // On envoie les messages dans l'ordre chronologique (du plus ancien au plus récent).
  const ordered = [...SEED_MESSAGES].sort((a, b) => b[3] - a[3]);
  for (const [from, to, text, minutesAgo] of ordered) {
    const date = new Date(Date.now() - minutesAgo * 60_000);
    const sender = users[from].id;
    const conversation = await Conversation.findOneAndUpdate(
      { pairKey: pairKey(sender, users[to].id) },
      {
        $setOnInsert: { participants: [sender, users[to].id] },
        // Comme dans l'API : envoyer un message = avoir lu la discussion.
        $set: { lastMessageAt: date, [`lastReadAt.${sender}`]: date },
      },
      { upsert: true, new: true },
    );
    await Message.create({ conversationId: conversation._id, senderId: sender, text, createdAt: date });
  }
  console.log(
    `[seed] ${testConversations.length} ancienne(s) discussion(s) remplacée(s) ; ` +
      `${SEED_MESSAGES.length} messages de test`,
  );

  const publics = SEED_TRACKS.filter((track) => track.visibility === "public").length;
  console.log(
    `[seed] Terminé : ${Object.keys(SEED_USERS).length} musiciens, ` +
      `${SEED_TRACKS.length} fichiers (${publics} publics, ${SEED_TRACKS.length - publics} privés)`,
  );
} catch (error) {
  console.error("[seed] Échec", error);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
