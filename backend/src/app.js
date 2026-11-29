import express from "express";
import cors from "cors";
import multer from "multer";
import jwt from "jsonwebtoken";
import fs from "node:fs";
import fsPromises from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import mongoose from "mongoose";
import { User } from "./models/User.js";
import { profileChanges } from "./profile-changes.js";
import { kindOf, Track } from "./models/Track.js";
import { trackMetadata } from "./track-metadata.js";
import { canManage, canView, isSharedWith, shareError } from "./access.js";
import { PROFILE_FILES_LIMIT, profileFileFilter, profileStats } from "./profiles.js";
import { Activity } from "./models/Activity.js";
import { buildFeed, feedLimit } from "./activity.js";
import { parseReplyTo, replyError, replySharedWith, visibleReplies } from "./replies.js";
import { Conversation } from "./models/Conversation.js";
import { Message } from "./models/Message.js";
import {
  conversationSummary,
  lastReadOf,
  MESSAGES_PAGE_SIZE,
  messageText,
  otherParticipant,
  publicMessage,
  sendError,
} from "./messages.js";
import { buildSearchFilter, pagination, searchPattern } from "./search.js";
import { Friendship } from "./models/Friendship.js";
import {
  friendRequestError,
  friendsOverview,
  musicianSummary,
  otherId,
  pairKey,
  relationOf,
  USER_QUERY_MAX_LENGTH,
} from "./friends.js";

// Les fichiers audio restent sur le disque du serveur dans ce TP.
// MongoDB ne conserve que leurs métadonnées : titre, nom, taille, etc.
const UPLOADS = path.resolve("data/uploads");

try {
  // mkdirSync est utilisé au démarrage : l'application doit disposer de ce
  // dossier avant de pouvoir accepter le premier upload.
  fs.mkdirSync(UPLOADS, { recursive: true });
  console.log(`[startup] Dossier des uploads prêt : ${UPLOADS}`);
} catch (error) {
  console.error("[startup] Impossible de créer le dossier des uploads", error);
  throw error;
}

// Ce secret reste côté serveur. Il ne doit jamais être copié dans Angular.
const SECRET = process.env.JWT_SECRET || "tp1-development-secret";

// La taille maximale d'un fichier audio est de 25 Mo. Les fichiers plus gros
// sont refusés par Multer avant d'être écrits sur le disque.
const MAX_FILE_SIZE = 25 * 1024 * 1024;

// Les types MIME autorisés : les formats audio du sujet, et (Jam Club —
// Mission 2) le PDF pour les partitions et tablatures.
const allowed = new Set([
  "audio/mpeg",
  "audio/wav",
  "audio/x-wav",
  "audio/ogg",
  "audio/mp4",
  "audio/x-m4a",
  "application/pdf",
]);

/**
 * Crée un jeton JWT contenant uniquement l'identité nécessaire à l'API.
 * Le mot de passe n'est jamais placé dans le token. `sub` signifie subject
 * et contient l'identifiant MongoDB de l'utilisateur.
 */
function token(user) {
  console.log(`[auth] Création d'un token pour l'utilisateur ${user.id}`);
  return jwt.sign({ sub: user.id, email: user.email }, SECRET, {
    expiresIn: "2h",
  });
}

/** Middleware Express qui protège les routes privées. */
function auth(req, res, next) {
  const raw = req.headers.authorization;

  // Le token est transmis dans l'en-tête Authorization sous la forme
    // "Authorization: Bearer <token>". Le préfixe "Bearer " est obligatoire pour que
    // le middleware sache qu'il s'agit d'un JWT et non d'un autre type de jeton.
  if (!raw?.startsWith("Bearer ")) {
    console.warn(`[auth] Authorization absente pour ${req.method} ${req.path}`);
    return res.status(401).json({ message: "Authentification requise" });
  }

  try {
    // jwt.verify vérifie la signature et la date d'expiration du token.
    // On ne logue jamais sa valeur, car un JWT permettrait une usurpation.
    req.auth = jwt.verify(raw.slice(7), SECRET);
    console.log(`[auth] Token accepté pour ${req.auth.sub}`);
    next();
  } catch (error) {
    console.error("[auth] Token invalide ou expiré", error);
    return res.status(401).json({ message: "Jeton invalide ou expiré" });
  }
}

/*
 * Multer transforme une requête HTTP multipart/form-data en données exploitables
 * par Express et traite les fichiers envoyés par un formulaire HTML.
 * Documentation officielle : https://github.com/expressjs/multer
 *
 * diskStorage indique que Multer écrit directement le fichier sur disque.
 * Chaque callback doit appeler cb(error, value) : null signifie qu'il n'y a
 * pas d'erreur. Le nom aléatoire évite les collisions entre utilisateurs.
 */
const storage = multer.diskStorage({
  destination: (_request, _file, callback) => {
    console.debug(`[multer] Destination sélectionnée : ${UPLOADS}`);
    callback(null, UPLOADS);
  },
  filename: (_request, file, callback) => {
    const filename =
      crypto.randomUUID() + path.extname(file.originalname).toLowerCase();
    console.log(`[multer] Nom de stockage généré pour ${file.originalname}`);
    callback(null, filename);
  },
});

/*
 * limits.fileSize protège le serveur contre les fichiers trop volumineux.
 * fileFilter est appelé avant l'enregistrement : accepter le fichier appelle
 * callback(null, true), le refuser transmet une vraie Error à Express.
 */
const upload = multer({
  storage,
  limits: { fileSize: MAX_FILE_SIZE },
  fileFilter: (_request, file, callback) => {
    // Seuls les types MIME audio demandés dans le sujet sont acceptés.
    if (allowed.has(file.mimetype)) {
      console.log(`[multer] Type accepté : ${file.mimetype}`);
      return callback(null, true);
    }

    const error = new Error("Format non accepté (MP3, WAV, OGG, M4A ou PDF)");
    error.status = 400;
    console.error(`[multer] Type refusé : ${file.mimetype}`, error);
    return callback(error);
  },
});

// ---------- Projet Jam Club (TP4 — Mission 1) : photo de profil ----------
const MAX_IMAGE_SIZE = 5 * 1024 * 1024; // 5 Mo
const allowedImages = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

/** Même principe que `upload`, mais pour les images (photo de profil). */
const imageUpload = multer({
  storage,
  limits: { fileSize: MAX_IMAGE_SIZE },
  fileFilter: (_request, file, callback) => {
    if (allowedImages.has(file.mimetype)) {
      console.log(`[multer] Image acceptée : ${file.mimetype}`);
      return callback(null, true);
    }
    const error = new Error("Format d'image non accepté (JPG, PNG, WEBP ou GIF)");
    error.status = 400;
    console.error(`[multer] Image refusée : ${file.mimetype}`, error);
    return callback(error);
  },
});

/**
 * Jam Club — Mission 3 : ajoute à chaque fichier son auteur
 * ({ id, name, avatarUrl }) pour afficher « par Karim » dans la recherche.
 * UNE seule requête MongoDB pour tous les auteurs ($in), au lieu d'une
 * requête par fichier.
 */
/**
 * Jam Club — Mission 6 : enregistre une activité pour le fil des amis.
 * Une erreur ici ne doit JAMAIS faire échouer l'action principale (l'upload
 * ou le partage a bien eu lieu) : on la logue, sans la propager.
 */
async function recordActivity(data) {
  try {
    await Activity.create(data);
    console.log(`[activity] ${data.type} par ${data.actorId}`);
  } catch (error) {
    console.error("[activity] Activité non enregistrée", error);
  }
}

async function withOwners(tracks) {
  const ownerIds = [...new Set(tracks.map((track) => String(track.ownerId)))];
  const owners = await User.find({ _id: { $in: ownerIds } });
  const byId = new Map(owners.map((owner) => [owner.id, owner.toPublic()]));

  return tracks.map((track) => {
    const owner = byId.get(String(track.ownerId));
    return {
      ...track.toPublic(),
      // L'email n'est PAS renvoyé : seuls le nom et la photo sont utiles ici.
      owner: owner
        ? { id: owner.id, name: owner.name, avatarUrl: owner.avatarUrl }
        : { id: String(track.ownerId), name: "Musicien inconnu", avatarUrl: null },
    };
  });
}

/** Supprime un fichier du dossier uploads sans faire échouer la requête. */
async function removeStoredFile(storedName) {
  if (!storedName) return;
  const filePath = path.join(UPLOADS, storedName);
  try {
    await fsPromises.unlink(filePath);
    console.log(`[files] Fichier supprimé : ${filePath}`);
  } catch (error) {
    console.error(`[files] Fichier non supprimé : ${filePath}`, error);
  }
}

/**
 * Construit l'application Express sans ouvrir de port.
 * Cette séparation permet au serveur réel et aux tests de créer la même
 * application. Le port est ouvert uniquement dans server.js.
 */
export function createApp() {
  const app = express();

  // Journaliser la fin de chaque requête permet de suivre méthode, URL,
  // statut et durée sans exposer les corps contenant des mots de passe.
  app.use((req, res, next) => {
    const startedAt = Date.now();
    res.on("finish", () => {
      console.log(
        `[http] ${req.method} ${req.originalUrl} -> ${res.statusCode} (${Date.now() - startedAt} ms)`,
      );
    });
    next();
  });

  // CORS est nécessaire pour que le frontend Angular puisse appeler l'API.
  // C'est-à-dire que le navigateur autorise les requêtes cross-origin depuis localhost:4200.
  // Dans un vrai projet, il est recommandé de limiter les origines autorisées.
  app.use(cors());

  // Express ne gère pas nativement le JSON : ce middleware transforme le corps JSON en objet JavaScript 
  // accessible via req.body.
  // Il est placé avant les routes pour que toutes les requêtes JSON soient traitées.
  app.use(express.json());

  /** Endpoint public utilisé pour vérifier que l'API répond. */
  app.get("/api/health", (_req, res) => {
    console.log("[health] Vérification de l'API");
    res.json({ status: "ok" });
  });

  /** Requête POST pour "insertion" de donnée.
   * Inscrit un utilisateur et renvoie un token avec ses données publiques. 
   * @param {Object} req - La requête HTTP.
   * @param {Object} res - La réponse HTTP.
   * @param {Function} next - La fonction de middleware suivante.
   */
  app.post("/api/auth/register", async (req, res, next) => {
    try {
      const { name, email, password } = req.body || {};
      console.log(`[auth] Tentative d'inscription pour ${email || "email absent"}`);

      if (!name || !email || !password || password.length < 8) {
        console.warn("[auth] Inscription refusée : données invalides ou incomplètes");
        return res.status(400).json({
          message: "Nom, email et mot de passe de 8 caractères requis",
        });
      }

      // Vérifie si l'email est déjà utilisé avant de créer un nouvel utilisateur.
      if (await User.exists({ email: String(email).toLowerCase() })) {
        console.warn(`[auth] Email déjà utilisé : ${email}`);
        return res.status(409).json({ message: "Email déjà utilisé" });
      }

      // Crée l'utilisateur et le stocke dans MongoDB. Le mot de passe est haché
      // par le hook pre('validate') défini dans le schéma Mongoose.
      const user = await User.create({ name, email, password });
      console.log(`[auth] Utilisateur créé : ${user.id}`);
      res.status(201).json({ token: token(user), user: user.toPublic() });
    } catch (error) {
      console.error("[auth] Erreur pendant l'inscription", error);
      next(error);
    }
  });

  /** Vérifie les identifiants et ouvre une session JWT. Les identifiants sont envoyés dans le corps de la 
   * requête par un HTTP POST. */
  app.post("/api/auth/login", async (req, res, next) => {
    try {
        // req.body est déjà un objet JavaScript grâce au middleware express.json() placé plus haut.
        // il contient les champs email et password envoyés par le frontend Angular.
      const email = String(req.body?.email || "").toLowerCase();
      console.log(`[auth] Tentative de connexion pour ${email || "email absent"}`);

      // Sélectionne le mot de passe haché pour vérifier les identifiants.
      // User est un modèle Mongoose qui correspond au schéma défini dans models/User.js.
      // on envoie les requête à MongoDB via cet objet. Le mot de passe haché est stocké dans 
      // passwordHash, mais il n'est pas renvoyé par défaut dans les requêtes pour 
      // des raisons de sécurité.
      const user = await User.findOne({ email }).select("+passwordHash");

      if (!user || !(await user.verifyPassword(req.body?.password || ""))) {
        console.warn(`[auth] Identifiants incorrects pour ${email}`);
        return res.status(401).json({ message: "Identifiants incorrects" });
      }

      console.log(`[auth] Connexion réussie : ${user.id}`);
      res.json({ token: token(user), user: user.toPublic() });
    } catch (error) {
      console.error("[auth] Erreur pendant la connexion", error);
      next(error);
    }
  });

  /** Retourne le profil public de l'utilisateur identifié par le JWT. 
   * Les paramètres sont :
   * @param auth - Le middleware qui vérifie le JWT et ajoute req.auth. 
   * @param {Object} req - La requête HTTP.
   * @param {Object} res - La réponse HTTP.
   * @param {Function} next - La fonction de middleware suivante.
  */
  app.get("/api/users/me", auth, async (req, res, next) => {
    try {
        // req.auth.sub contient l'identifiant MongoDB de l'utilisateur 
        // extrait du JWT par le middleware auth. ici req.auth est un objet ajouté par le middleware 
        // auth à la requête, et sub est la propriété qui contient l'identifiant de l'utilisateur.
      const user = await User.findById(req.auth.sub);
      if (!user) {
        console.warn(`[user] Profil introuvable : ${req.auth.sub}`);
        return res.status(404).json({ message: "Utilisateur inconnu" });
      }

      console.log(`[user] Profil envoyé : ${user.id}`);
      res.json(user.toPublic());
    } catch (error) {
      console.error("[user] Erreur de lecture du profil", error);
      next(error);
    }
  });

  /**
   * Jam Club : modifie le nom, la bio et/ou l'instrument du musicien connecté.
   * L'email et le mot de passe ne sont PAS modifiables ici (sécurité).
   * La validation est faite par profileChanges() AVANT d'interroger MongoDB :
   * une donnée invalide reçoit tout de suite un 400 avec un message clair.
   */
  app.put("/api/users/me", auth, async (req, res, next) => {
    try {
      const result = profileChanges(req.body);
      if (result.error) {
        console.warn(`[user] Modification refusée pour ${req.auth.sub} : ${result.error}`);
        return res.status(400).json({ message: result.error });
      }
      const { changes } = result;

      const user = await User.findByIdAndUpdate(
        req.auth.sub,
        { $set: changes },
        { new: true, runValidators: true },
      );

      if (!user) {
        console.warn(`[user] Mise à jour impossible : ${req.auth.sub}`);
        return res.status(404).json({ message: "Utilisateur inconnu" });
      }

      console.log(`[user] Profil mis à jour : ${user.id}`);
      res.json(user.toPublic());
    } catch (error) {
      console.error("[user] Erreur de mise à jour du profil", error);
      next(error);
    }
  });

  /**
   * Jam Club : remplace la photo de profil du musicien.
   * Champ multipart : "avatar". L'ancienne photo est supprimée du disque.
   */
  app.post("/api/users/me/avatar", auth, imageUpload.single("avatar"), async (req, res, next) => {
    try {
      if (!req.file) {
        return res.status(400).json({ message: "Image requise" });
      }

      const user = await User.findById(req.auth.sub).select("+avatarStoredName");
      if (!user) {
        await removeStoredFile(req.file.filename);
        return res.status(404).json({ message: "Utilisateur inconnu" });
      }

      const previous = user.avatarStoredName;
      user.avatarStoredName = req.file.filename;
      user.avatarMimeType = req.file.mimetype;
      await user.save();
      await removeStoredFile(previous);

      console.log(`[user] Photo de profil mise à jour : ${user.id}`);
      res.json(user.toPublic());
    } catch (error) {
      console.error("[user] Erreur pendant l'envoi de la photo", error);
      if (req.file) await removeStoredFile(req.file.filename);
      next(error);
    }
  });

  /**
   * Jam Club : photo de profil d'un utilisateur. Route PUBLIQUE (sans JWT) car
   * une balise <img src="..."> ne peut pas envoyer l'en-tête Authorization.
   * Une photo de profil est de toute façon une information publique.
   */
  app.get("/api/users/:id/avatar", async (req, res, next) => {
    try {
      // Un identifiant mal formé ("abc") ne peut correspondre à aucun
      // utilisateur : on répond 404 sans interroger MongoDB.
      if (!mongoose.isValidObjectId(req.params.id)) {
        console.warn(`[user] Photo demandée avec un identifiant invalide : ${req.params.id}`);
        return res.status(404).json({ message: "Photo introuvable" });
      }

      const user = await User.findById(req.params.id).select("+avatarStoredName");
      if (!user?.avatarStoredName) {
        return res.status(404).json({ message: "Photo introuvable" });
      }
      res.type(user.avatarMimeType);
      res.sendFile(path.join(UPLOADS, user.avatarStoredName), (error) => {
        if (error && !res.headersSent) next(error);
      });
    } catch (error) {
      console.error("[user] Erreur de lecture de la photo", error);
      next(error);
    }
  });

  /**
   * Jam Club — page profil d'un musicien, comme sur Instagram :
   * GET /api/users/:id/profile
   *
   * Renvoie son identité (JAMAIS son email), ma relation avec lui, ses
   * chiffres (amis, morceaux, partitions, jams) et SES fichiers.
   * profileFileFilter choisit les fichiers : je ne vois et ne compte que ses
   * fichiers publics et ceux qu'il m'a partagés. Sur MON profil (ma vitrine),
   * seulement mes fichiers publics, comme le voit un musicien à qui je n'ai
   * rien partagé.
   */
  app.get("/api/users/:id/profile", auth, async (req, res, next) => {
    try {
      if (!mongoose.isValidObjectId(req.params.id)) {
        console.warn(`[profile] Profil demandé avec un identifiant invalide : ${req.params.id}`);
        return res.status(404).json({ message: "Musicien inconnu" });
      }
      const user = await User.findById(req.params.id);
      if (!user) return res.status(404).json({ message: "Musicien inconnu" });

      const me = req.auth.sub;
      const isMe = String(user.id) === String(me);
      const visible = profileFileFilter(me, isMe);
      const [friendsCount, friendship, files] = await Promise.all([
        Friendship.countDocuments({ status: "accepted", $or: [{ requesterId: user._id }, { recipientId: user._id }] }),
        isMe ? null : Friendship.findOne({ pairKey: pairKey(me, user.id) }),
        Track.find({ $and: [visible, { ownerId: user._id }] }).sort({ createdAt: -1 }),
      ]);
      // Les réponses des AUTRES à ses morceaux (pour le chiffre « jams »), filtrées de la même façon.
      const repliesReceived = await Track.find(
        { $and: [visible, { replyTo: { $in: files.map((file) => file._id) } }, { ownerId: { $ne: user._id } }] },
        { ownerId: 1, replyTo: 1 },
      );

      console.log(`[profile] Profil de ${user.id} vu par ${me} : ${files.length} fichier(s) visible(s)`);
      res.json({
        musician: musicianSummary(user),
        relation: isMe ? "self" : relationOf(friendship, me),
        friendshipId: friendship ? friendship.id : null,
        stats: profileStats(user.id, files, repliesReceived, friendsCount),
        files: files.slice(0, PROFILE_FILES_LIMIT).map((file) => file.toPublic()),
      });
    } catch (error) {
      console.error("[profile] Erreur de lecture d'un profil", error);
      next(error);
    }
  });

  // ===========================================================================
  // Jam Club — Mission 4 : les amis
  // ===========================================================================

  /**
   * Recherche de musiciens par nom : GET /api/users/search?q=lea
   * Renvoie au plus 20 musiciens (jamais soi-même, jamais d'email), chacun
   * avec la relation actuelle (none / outgoing / incoming / friends) pour que
   * la page sache quel bouton afficher.
   */
  app.get("/api/users/search", auth, async (req, res, next) => {
    try {
      const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
      if (q.length > USER_QUERY_MAX_LENGTH) {
        return res.status(400).json({ message: `Recherche limitée à ${USER_QUERY_MAX_LENGTH} caractères` });
      }

      const filter = { _id: { $ne: req.auth.sub } };
      if (q) filter.name = searchPattern(q); // sans majuscules ni accents : « ines » trouve « Inès »
      const users = await User.find(filter).sort({ name: 1 }).limit(20);

      // UNE requête pour toutes les relations entre moi et ces musiciens.
      const keys = users.map((user) => pairKey(req.auth.sub, user.id));
      const friendships = await Friendship.find({ pairKey: { $in: keys } });
      const byKey = new Map(friendships.map((f) => [f.pairKey, f]));

      console.log(`[friends] Recherche de musiciens « ${q} » : ${users.length} résultat(s)`);
      res.json(
        users.map((user) => {
          const friendship = byKey.get(pairKey(req.auth.sub, user.id));
          return {
            ...musicianSummary(user),
            relation: relationOf(friendship, req.auth.sub),
            friendshipId: friendship ? friendship.id : null,
          };
        }),
      );
    } catch (error) {
      console.error("[friends] Erreur de recherche de musiciens", error);
      next(error);
    }
  });

  /** Mes amis + demandes reçues + demandes envoyées : GET /api/friends */
  app.get("/api/friends", auth, async (req, res, next) => {
    try {
      const friendships = await Friendship.find({
        $or: [{ requesterId: req.auth.sub }, { recipientId: req.auth.sub }],
      });
      const ids = friendships.map((f) => otherId(f, req.auth.sub));
      const users = await User.find({ _id: { $in: ids } });
      const overview = friendsOverview(friendships, req.auth.sub, new Map(users.map((u) => [u.id, u])));

      console.log(
        `[friends] ${req.auth.sub} : ${overview.friends.length} ami(s), ` +
          `${overview.incoming.length} demande(s) reçue(s), ${overview.outgoing.length} envoyée(s)`,
      );
      res.json(overview);
    } catch (error) {
      console.error("[friends] Erreur de lecture des amis", error);
      next(error);
    }
  });

  /**
   * Envoyer une demande d'ami : POST /api/friends/requests { userId }
   * - 201 : demande créée ;
   * - 200 : cette personne m'avait DÉJÀ envoyé une demande → on l'accepte
   *         directement (les deux veulent être amis) ;
   * - 409 : demande déjà envoyée, ou déjà amis.
   */
  app.post("/api/friends/requests", auth, async (req, res, next) => {
    try {
      const targetId = req.body?.userId;
      const problem = friendRequestError(req.auth.sub, targetId);
      if (problem) {
        console.warn(`[friends] Demande refusée : ${problem}`);
        return res.status(400).json({ message: problem });
      }

      const target = await User.findById(targetId);
      if (!target) return res.status(404).json({ message: "Musicien inconnu" });

      const key = pairKey(req.auth.sub, targetId);
      const existing = await Friendship.findOne({ pairKey: key });
      if (existing) {
        const relation = relationOf(existing, req.auth.sub);
        if (relation === "incoming") {
          existing.status = "accepted";
          existing.acceptedAt = new Date();
          await existing.save();
          console.log(`[friends] Demande croisée acceptée : ${key}`);
          await recordActivity({ actorId: req.auth.sub, type: "friend_added", targetUserId: targetId });
          return res.json({ id: existing.id, relation: "friends", user: musicianSummary(target) });
        }
        const message = relation === "friends" ? "Vous êtes déjà amis" : "Demande déjà envoyée";
        return res.status(409).json({ message });
      }

      const friendship = await Friendship.create({
        requesterId: req.auth.sub,
        recipientId: targetId,
        pairKey: key,
      });
      console.log(`[friends] Demande envoyée : ${req.auth.sub} → ${targetId}`);
      res.status(201).json({ id: friendship.id, relation: "outgoing", user: musicianSummary(target) });
    } catch (error) {
      // Deux demandes simultanées : l'index unique pairKey bloque la seconde.
      if (error?.code === 11000) return res.status(409).json({ message: "Demande déjà envoyée" });
      console.error("[friends] Erreur d'envoi de demande", error);
      next(error);
    }
  });

  /** Accepter une demande REÇUE : POST /api/friends/requests/:id/accept */
  app.post("/api/friends/requests/:id/accept", auth, async (req, res, next) => {
    try {
      if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(404).json({ message: "Demande inconnue" });
      }
      // Seul le DESTINATAIRE d'une demande en attente peut l'accepter.
      const friendship = await Friendship.findOneAndUpdate(
        { _id: req.params.id, recipientId: req.auth.sub, status: "pending" },
        { $set: { status: "accepted", acceptedAt: new Date() } },
        { new: true },
      );
      if (!friendship) {
        console.warn(`[friends] Acceptation impossible : ${req.params.id}`);
        return res.status(404).json({ message: "Demande inconnue" });
      }
      const user = await User.findById(friendship.requesterId);
      console.log(`[friends] Demande acceptée : ${friendship.pairKey}`);
      // Mission 6 : « Léa et Karim sont maintenant amis » dans le fil.
      await recordActivity({ actorId: req.auth.sub, type: "friend_added", targetUserId: friendship.requesterId });
      res.json({ id: friendship.id, relation: "friends", user: user ? musicianSummary(user) : null });
    } catch (error) {
      console.error("[friends] Erreur d'acceptation", error);
      next(error);
    }
  });

  /**
   * Refuser une demande reçue OU annuler une demande envoyée :
   * DELETE /api/friends/requests/:id → 204. Ne concerne que les demandes
   * EN ATTENTE dont je suis l'expéditeur ou le destinataire.
   */
  app.delete("/api/friends/requests/:id", auth, async (req, res, next) => {
    try {
      if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(404).json({ message: "Demande inconnue" });
      }
      const deleted = await Friendship.findOneAndDelete({
        _id: req.params.id,
        status: "pending",
        $or: [{ requesterId: req.auth.sub }, { recipientId: req.auth.sub }],
      });
      if (!deleted) return res.status(404).json({ message: "Demande inconnue" });
      console.log(`[friends] Demande supprimée (refus ou annulation) : ${deleted.pairKey}`);
      res.status(204).end();
    } catch (error) {
      console.error("[friends] Erreur de suppression de demande", error);
      next(error);
    }
  });

  /** Retirer un ami : DELETE /api/friends/:userId → 204 (404 si nous ne sommes pas amis). */
  app.delete("/api/friends/:userId", auth, async (req, res, next) => {
    try {
      const problem = friendRequestError(req.auth.sub, req.params.userId);
      if (problem) return res.status(400).json({ message: problem });

      const deleted = await Friendship.findOneAndDelete({
        pairKey: pairKey(req.auth.sub, req.params.userId),
        status: "accepted",
      });
      if (!deleted) return res.status(404).json({ message: "Vous n'êtes pas amis" });
      console.log(`[friends] Amitié supprimée : ${deleted.pairKey}`);

      // Mission 5 : on ne partage qu'avec ses amis. Quand l'amitié se termine,
      // chacun perd l'accès aux fichiers que l'autre lui avait partagés.
      const [mine, theirs] = await Promise.all([
        Track.updateMany(
          { ownerId: req.auth.sub, sharedWith: req.params.userId },
          { $pull: { sharedWith: req.params.userId } },
        ),
        Track.updateMany(
          { ownerId: req.params.userId, sharedWith: req.auth.sub },
          { $pull: { sharedWith: req.auth.sub } },
        ),
      ]);
      console.log(`[friends] Partages retirés : ${mine.modifiedCount} + ${theirs.modifiedCount} fichier(s)`);

      // Mission 6 : l'activité « devenus amis » n'est plus vraie → on la retire du fil.
      await Activity.deleteMany({
        type: "friend_added",
        $or: [
          { actorId: req.auth.sub, targetUserId: req.params.userId },
          { actorId: req.params.userId, targetUserId: req.auth.sub },
        ],
      });
      res.status(204).end();
    } catch (error) {
      console.error("[friends] Erreur de suppression d'ami", error);
      next(error);
    }
  });

  /** Retourne une page des pistes appartenant exclusivement à l'utilisateur. */
  app.get("/api/tracks", auth, async (req, res, next) => {
    try {
      const page = Math.max(1, Number(req.query.page) || 1);
      const limit = Math.min(20, Math.max(1, Number(req.query.limit) || 5));
      const filter = { ownerId: req.auth.sub };

      // Jam Club — Mission 2 : filtre facultatif ?kind=audio ou ?kind=pdf.
      // Les anciens fichiers n'ont pas de champ kind : on filtre donc sur le type MIME.
      if (req.query.kind === "pdf") filter.mimeType = "application/pdf";
      else if (req.query.kind === "audio") filter.mimeType = { $ne: "application/pdf" };
      else if (req.query.kind !== undefined) {
        return res.status(400).json({ message: "Filtre kind invalide (audio ou pdf)" });
      }

      console.log(`[tracks] Lecture page=${page}, limit=${limit}, kind=${req.query.kind ?? "tous"}, user=${req.auth.sub}`);

      // La lecture des pistes et le comptage total sont parallélisés pour réduire la latence.
      // on utilise Promise.all pour exécuter les deux opérations en parallèle. 
      // Track.find() récupère les pistes de l'utilisateur avec pagination, 
      // tandis que Track.countDocuments() compte le nombre total de pistes pour cet utilisateur.
      // Promise.all attend que les deux opérations soient terminées avant de continuer et les résultats
        // sont stockés dans les variables items et total.
      const [items, total] = await Promise.all([
        Track.find(filter)
          .sort({ createdAt: -1 })
          .skip((page - 1) * limit)
          .limit(limit),
        Track.countDocuments(filter),
      ]);

      // Jam Club : on passe par toPublic(), la même fonction que pour les autres
      // routes. Chaque fichier a ainsi exactement la même forme JSON partout
      // (id, kind, style, instrument…) et storedName n'est jamais exposé.
      const publicItems = items.map((track) => track.toPublic());

      console.log(`[tracks] ${publicItems.length} piste(s) envoyée(s) sur ${total}`);

      // envoi de la réponse JSON avec les pistes publiques, la page actuelle, la limite par page, 
      // le nombre total de pistes et le nombre total de pages.
      res.json({
        items: publicItems,
        page,
        limit,
        total,
        pages: Math.max(1, Math.ceil(total / limit)),
      });
    } catch (error) {
      console.error("[tracks] Erreur de pagination", error);
      next(error);
    }
  });

  /**
   * Upload d'un fichier musical (audio ou PDF) + ses informations.
   *
   * Flux : multipart/form-data → Multer (type + taille) → écriture sur disque
   *        → trackMetadata() (titre, style, instrument, description) → MongoDB.
   *
   * Champ fichier : « file » (Jam Club). L'ancien nom « audio » des TP1-3 reste
   * accepté pour ne pas casser les clients existants : upload.fields() accepte
   * les deux, puis on prend celui qui est présent.
   * Champs texte : title, style, instrument, description (tous facultatifs).
   */
  app.post(
    "/api/tracks",
    auth,
    upload.fields([
      { name: "file", maxCount: 1 },
      { name: "audio", maxCount: 1 },
    ]),
    async (req, res, next) => {
      req.file = req.files?.file?.[0] ?? req.files?.audio?.[0];
      try {
        if (!req.file) {
          console.warn(`[tracks] Upload sans fichier par ${req.auth.sub}`);
          return res.status(400).json({ message: "Fichier requis (audio ou PDF)" });
        }

        // Le fichier est déjà sur le disque : si les informations sont
        // invalides, on le supprime pour ne pas laisser de fichier orphelin.
        const result = trackMetadata(req.body);
        if (result.error) {
          console.warn(`[tracks] Upload refusé pour ${req.auth.sub} : ${result.error}`);
          await removeStoredFile(req.file.filename);
          req.file = undefined; // déjà nettoyé : le catch ne doit pas recommencer
          return res.status(400).json({ message: result.error });
        }

        // Mission 7 : ce fichier est-il une RÉPONSE à un morceau ?
        const reply = parseReplyTo(req.body.replyTo);
        let root = null;
        if (reply.error) {
          await removeStoredFile(req.file.filename);
          req.file = undefined;
          return res.status(400).json({ message: reply.error });
        }
        if (reply.replyTo) {
          root = await Track.findById(reply.replyTo);
          // Répondre à une réponse → on remonte au morceau d'origine.
          if (root?.replyTo) root = await Track.findById(root.replyTo);
          const problem = replyError(req.auth.sub, root, req.file.mimetype);
          if (problem) {
            console.warn(`[tracks] Réponse refusée pour ${req.auth.sub} : ${problem.error}`);
            await removeStoredFile(req.file.filename);
            req.file = undefined;
            return res.status(problem.status).json({ message: problem.error });
          }
        }

        const track = await Track.create({
          ...result.data,
          ownerId: req.auth.sub,
          title: result.data.title || req.file.originalname,
          originalName: req.file.originalname,
          storedName: req.file.filename,
          mimeType: req.file.mimetype,
          size: req.file.size,
          kind: kindOf(req.file.mimetype),
          // Mission 7 : lien vers le morceau d'origine + accès donné à son auteur.
          replyTo: root ? root._id : null,
          sharedWith: root ? replySharedWith(req.auth.sub, root.ownerId) : [],
        });

        console.log(`[tracks] Upload enregistré : ${track.id}${root ? ` (réponse à ${root.id})` : ""}`);
        if (root) {
          // Mission 7 : « Karim a répondu à ton groove » (pour l'auteur, et ses amis si public).
          await recordActivity({
            actorId: req.auth.sub,
            type: "track_replied",
            trackId: track.id,
            targetUserId: root.ownerId,
          });
        } else if (track.visibility === "public") {
          // Mission 6 : un fichier PUBLIC apparaît dans le fil de mes amis.
          await recordActivity({ actorId: req.auth.sub, type: "track_published", trackId: track.id });
        }
        res.status(201).json(track.toPublic());
      } catch (error) {
        console.error("[tracks] Erreur après l'enregistrement du fichier", error);

        // Si MongoDB échoue après l'écriture sur disque, on tente de nettoyer
        // le fichier orphelin. L'erreur de nettoyage est elle aussi loguée.
        if (req.file) {
          const uploadedPath = path.join(UPLOADS, req.file.filename);
          try {
            await fsPromises.unlink(uploadedPath);
            console.log(`[tracks] Fichier temporaire supprimé : ${uploadedPath}`);
          } catch (cleanupError) {
            console.error(
              `[tracks] Impossible de supprimer le fichier temporaire ${uploadedPath}`,
              cleanupError,
            );
          }
        }
        next(error);
      }
    },
  );

  /**
   * Jam Club — Mission 3 : recherche de fichiers.
   * GET /api/search?q=blues&kind=audio&style=blues&instrument=guitar&page=1&limit=10
   * Ne renvoie QUE ce que l'utilisateur a le droit de voir (fichiers publics
   * de tout le monde + ses propres fichiers) : voir buildSearchFilter().
   */
  app.get("/api/search", auth, async (req, res, next) => {
    try {
      const result = buildSearchFilter(req.auth.sub, req.query);
      if (result.error) {
        console.warn(`[search] Recherche refusée : ${result.error}`);
        return res.status(400).json({ message: result.error });
      }
      const { page, limit } = pagination(req.query, 10);

      const [items, total] = await Promise.all([
        Track.find(result.filter)
          .sort({ createdAt: -1 })
          .skip((page - 1) * limit)
          .limit(limit),
        Track.countDocuments(result.filter),
      ]);

      console.log(`[search] « ${req.query.q ?? ""} » : ${items.length} résultat(s) sur ${total}`);
      res.json({
        items: await withOwners(items),
        page,
        limit,
        total,
        pages: Math.max(1, Math.ceil(total / limit)),
      });
    } catch (error) {
      console.error("[search] Erreur de recherche", error);
      next(error);
    }
  });

  /**
   * Jam Club — Mission 3 : « Nouveautés » = les derniers fichiers PUBLICS
   * ajoutés par tous les musiciens. GET /api/recent?limit=6 (1 à 20).
   */
  app.get("/api/recent", auth, async (req, res, next) => {
    try {
      const { limit } = pagination(req.query, 6);
      const items = await Track.find({ visibility: "public" }).sort({ createdAt: -1 }).limit(limit);
      console.log(`[recent] ${items.length} nouveauté(s) envoyée(s)`);
      res.json(await withOwners(items));
    } catch (error) {
      console.error("[recent] Erreur de lecture des nouveautés", error);
      next(error);
    }
  });

  /**
   * Informations d'un fichier (page « détail »).
   * Mission 3 : visible par son auteur, ou par tout le monde s'il est public
   * (règle canView). Sinon 404 (et pas 403) : on ne révèle pas qu'il existe.
   * La réponse contient aussi `owner` (nom et photo de l'auteur).
   */
  app.get("/api/tracks/:id", auth, async (req, res, next) => {
    try {
      if (!mongoose.isValidObjectId(req.params.id)) {
        console.warn(`[tracks] Détail demandé avec un identifiant invalide : ${req.params.id}`);
        return res.status(404).json({ message: "Piste inconnue" });
      }

      const track = await Track.findById(req.params.id);
      if (!canView(req.auth.sub, track)) {
        console.warn(`[tracks] Détail introuvable ou interdit : ${req.params.id}`);
        return res.status(404).json({ message: "Piste inconnue" });
      }

      console.log(`[tracks] Détail envoyé : ${track.id}`);
      const [publicTrack] = await withOwners([track]);

      // Mission 7 : si c'est une réponse, on donne le titre du morceau d'origine
      // (seulement si je peux le voir) pour afficher « En réponse à … ».
      let replyToTrack = null;
      if (track.replyTo) {
        const root = await Track.findById(track.replyTo);
        if (canView(req.auth.sub, root)) replyToTrack = { id: root.id, title: root.title };
      }
      res.json({ ...publicTrack, replyToTrack });
    } catch (error) {
      console.error("[tracks] Erreur de lecture du détail", error);
      next(error);
    }
  });

  /**
   * Jam Club — Mission 7 : les réponses à un morceau.
   * GET /api/tracks/:id/replies → les réponses que J'AI le droit de voir
   * (canView), de la plus ancienne à la plus récente, avec leur auteur.
   * 404 si je ne peux pas voir le morceau lui-même.
   */
  app.get("/api/tracks/:id/replies", auth, async (req, res, next) => {
    try {
      if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(404).json({ message: "Piste inconnue" });
      }
      const root = await Track.findById(req.params.id);
      if (!canView(req.auth.sub, root)) {
        return res.status(404).json({ message: "Piste inconnue" });
      }
      const replies = visibleReplies(req.auth.sub, await Track.find({ replyTo: root._id }));
      console.log(`[replies] ${replies.length} réponse(s) visibles pour ${root.id}`);
      res.json(await withOwners(replies));
    } catch (error) {
      console.error("[replies] Erreur de lecture des réponses", error);
      next(error);
    }
  });

  /**
   * Jam Club — Mission 2 : modifie le titre, le style, l'instrument et/ou la
   * description d'un fichier. Seul le propriétaire peut le faire. Le fichier
   * lui-même ne change pas (pour le remplacer : supprimer puis ré-importer).
   */
  app.put("/api/tracks/:id", auth, async (req, res, next) => {
    try {
      if (!mongoose.isValidObjectId(req.params.id)) {
        console.warn(`[tracks] Modification avec un identifiant invalide : ${req.params.id}`);
        return res.status(404).json({ message: "Piste inconnue" });
      }

      const result = trackMetadata(req.body, { partial: true });
      if (result.error) {
        console.warn(`[tracks] Modification refusée pour ${req.params.id} : ${result.error}`);
        return res.status(400).json({ message: result.error });
      }

      // findOne + save (plutôt que findOneAndUpdate) : on connaît ainsi
      // l'ANCIENNE visibilité, utile pour le fil d'activité (Mission 6).
      const track = await Track.findOne({ _id: req.params.id, ownerId: req.auth.sub });
      if (!track) {
        console.warn(`[tracks] Modification impossible (introuvable ou interdit) : ${req.params.id}`);
        return res.status(404).json({ message: "Piste inconnue" });
      }
      const wasPublic = track.visibility === "public";
      track.set(result.data);
      await track.save(); // save() applique les validateurs du schéma

      console.log(`[tracks] Informations mises à jour : ${track.id}`);
      // Mission 6 : passer un fichier de privé à PUBLIC le publie dans le fil des amis.
      if (!wasPublic && track.visibility === "public") {
        await recordActivity({ actorId: req.auth.sub, type: "track_published", trackId: track.id });
      }
      // Même forme que GET /api/tracks/:id (avec `owner`) : la page détail
      // remplace son fichier par cette réponse sans perdre l'auteur.
      const [publicTrack] = await withOwners([track]);
      res.json(publicTrack);
    } catch (error) {
      console.error("[tracks] Erreur de modification", error);
      next(error);
    }
  });

  // ===========================================================================
  // Jam Club — Mission 8 (bonus) : messagerie privée entre deux amis
  // ===========================================================================

  /** Vrai si une amitié ACCEPTÉE existe entre les deux musiciens. */
  async function areFriends(a, b) {
    return Boolean(await Friendship.exists({ pairKey: pairKey(a, b), status: "accepted" }));
  }

  /** Vérifie l'identifiant du correspondant dans l'URL. Répond 400 lui-même si besoin. */
  function checkOtherId(req, res) {
    if (!mongoose.isValidObjectId(req.params.userId)) {
      res.status(400).json({ message: "Identifiant de musicien invalide" });
      return false;
    }
    return true;
  }

  /**
   * Mes discussions : GET /api/messages
   * Pour chacune : l'autre musicien, le dernier message et le nombre de non lus,
   * de la plus récente à la plus ancienne. (Quelques requêtes par discussion :
   * suffisant pour un mini-projet ; à grande échelle on utiliserait une
   * agrégation MongoDB.)
   */
  app.get("/api/messages", auth, async (req, res, next) => {
    try {
      const conversations = await Conversation.find({
        participants: req.auth.sub,
        lastMessageAt: { $ne: null },
      }).sort({ lastMessageAt: -1 });

      const otherIds = conversations.map((c) => otherParticipant(c, req.auth.sub));
      const users = new Map((await User.find({ _id: { $in: otherIds } })).map((u) => [u.id, u]));

      const items = [];
      for (const conversation of conversations) {
        const other = users.get(otherParticipant(conversation, req.auth.sub));
        if (!other) continue; // compte supprimé
        const [lastMessage, unread] = await Promise.all([
          Message.findOne({ conversationId: conversation._id }).sort({ createdAt: -1 }),
          Message.countDocuments({
            conversationId: conversation._id,
            senderId: { $ne: req.auth.sub },
            createdAt: { $gt: lastReadOf(conversation, req.auth.sub) },
          }),
        ]);
        items.push(conversationSummary(conversation, req.auth.sub, other, lastMessage, unread));
      }
      res.json(items);
    } catch (error) {
      console.error("[messages] Erreur de lecture des discussions", error);
      next(error);
    }
  });

  /** Nombre TOTAL de messages non lus (pastille de l'en-tête) : GET /api/messages/unread */
  app.get("/api/messages/unread", auth, async (req, res, next) => {
    try {
      const conversations = await Conversation.find({ participants: req.auth.sub, lastMessageAt: { $ne: null } });
      const counts = await Promise.all(
        conversations.map((c) =>
          Message.countDocuments({
            conversationId: c._id,
            senderId: { $ne: req.auth.sub },
            createdAt: { $gt: lastReadOf(c, req.auth.sub) },
          }),
        ),
      );
      res.json({ count: counts.reduce((sum, n) => sum + n, 0) });
    } catch (error) {
      console.error("[messages] Erreur de comptage des non lus", error);
      next(error);
    }
  });

  /**
   * La discussion avec un musicien : GET /api/messages/:userId[?after=ISO]
   * → { other, canSend, messages } (les 50 derniers, dans l'ordre chronologique).
   * `after` : seulement les messages plus récents (le navigateur interroge
   * régulièrement le serveur pour voir arriver les nouveaux messages).
   */
  app.get("/api/messages/:userId", auth, async (req, res, next) => {
    try {
      if (!checkOtherId(req, res)) return;
      const other = await User.findById(req.params.userId);
      if (!other || String(other.id) === String(req.auth.sub)) {
        return res.status(404).json({ message: "Musicien inconnu" });
      }

      const friends = await areFriends(req.auth.sub, other.id);
      const conversation = await Conversation.findOne({ pairKey: pairKey(req.auth.sub, other.id) });
      // Ni amis, ni ancienne discussion : rien à montrer.
      if (!friends && !conversation) return res.status(404).json({ message: "Discussion introuvable" });

      let messages = [];
      if (conversation) {
        const filter = { conversationId: conversation._id };
        const after = req.query.after ? new Date(String(req.query.after)) : null;
        if (after && !Number.isNaN(after.getTime())) filter.createdAt = { $gt: after };
        // Les 50 plus RÉCENTS, puis remis dans l'ordre chronologique pour l'affichage.
        const latest = await Message.find(filter).sort({ createdAt: -1 }).limit(MESSAGES_PAGE_SIZE);
        messages = latest.reverse().map((m) => publicMessage(m, req.auth.sub));
      }
      res.json({ other: musicianSummary(other), canSend: friends, messages });
    } catch (error) {
      console.error("[messages] Erreur de lecture de la discussion", error);
      next(error);
    }
  });

  /**
   * Envoyer un message : POST /api/messages/:userId { text } → 201 message.
   * Seulement à un ami. La discussion est créée au premier message.
   */
  app.post("/api/messages/:userId", auth, async (req, res, next) => {
    try {
      if (!checkOtherId(req, res)) return;
      const content = messageText(req.body);
      if (content.error) return res.status(400).json({ message: content.error });

      const problem = sendError(
        req.auth.sub,
        req.params.userId,
        String(req.params.userId) !== String(req.auth.sub) && (await areFriends(req.auth.sub, req.params.userId)),
      );
      if (problem) {
        console.warn(`[messages] Envoi refusé : ${problem}`);
        return res.status(problem.includes("soi-même") ? 400 : 403).json({ message: problem });
      }

      const now = new Date();
      // upsert : crée la discussion si elle n'existe pas encore (une seule grâce à pairKey).
      const conversation = await Conversation.findOneAndUpdate(
        { pairKey: pairKey(req.auth.sub, req.params.userId) },
        {
          $setOnInsert: { participants: [req.auth.sub, req.params.userId] },
          // L'expéditeur a forcément « lu » sa propre discussion.
          $set: { lastMessageAt: now, [`lastReadAt.${req.auth.sub}`]: now },
        },
        { upsert: true, new: true },
      );
      const message = await Message.create({
        conversationId: conversation._id,
        senderId: req.auth.sub,
        text: content.text,
        createdAt: now,
      });
      console.log(`[messages] ${req.auth.sub} → ${req.params.userId} (${content.text.length} caractères)`);
      res.status(201).json(publicMessage(message, req.auth.sub));
    } catch (error) {
      console.error("[messages] Erreur d'envoi", error);
      next(error);
    }
  });

  /** Marquer la discussion comme lue : POST /api/messages/:userId/read → 204. */
  app.post("/api/messages/:userId/read", auth, async (req, res, next) => {
    try {
      if (!checkOtherId(req, res)) return;
      await Conversation.updateOne(
        { pairKey: pairKey(req.auth.sub, req.params.userId), participants: req.auth.sub },
        { $set: { [`lastReadAt.${req.auth.sub}`]: new Date() } },
      );
      res.status(204).end();
    } catch (error) {
      console.error("[messages] Erreur de lecture", error);
      next(error);
    }
  });

  // ===========================================================================
  // Jam Club — Mission 6 : le fil d'activité des amis
  // ===========================================================================

  /**
   * GET /api/feed?limit=20 → { items, hasMore }
   * Ce qu'ont fait mes amis récemment : fichiers publiés, nouveaux amis, et
   * fichiers qu'on m'a partagés. Les règles « qui voit quoi » sont dans
   * src/activity.js (isVisibleInFeed) et réutilisent canView.
   */
  app.get("/api/feed", auth, async (req, res, next) => {
    try {
      const limit = feedLimit(req.query.limit);

      // 1. Mes amis (amitiés acceptées).
      const friendships = await Friendship.find({
        status: "accepted",
        $or: [{ requesterId: req.auth.sub }, { recipientId: req.auth.sub }],
      });
      const friendIds = new Set(friendships.map((f) => otherId(f, req.auth.sub)));

      // 2. Les activités candidates, les plus récentes d'abord. On en lit un peu
      //    plus que `limit` car certaines seront écartées par les règles d'accès.
      const people = [...friendIds, req.auth.sub];
      const activities = await Activity.find({
        $or: [
          { actorId: { $in: people } },
          { type: "friend_added", targetUserId: { $in: people } },
          // Mission 7 : quelqu'un (même pas encore ami) a répondu à MON morceau.
          { type: "track_replied", targetUserId: req.auth.sub },
        ],
      })
        .sort({ createdAt: -1 })
        .limit(limit * 3 + 10);

      // 3. UNE requête pour tous les musiciens, UNE pour tous les fichiers.
      const userIds = new Set(activities.flatMap((a) => [String(a.actorId), a.targetUserId && String(a.targetUserId)]));
      userIds.delete(null);
      const trackIds = activities.filter((a) => a.trackId).map((a) => a.trackId);
      const [users, tracks] = await Promise.all([
        User.find({ _id: { $in: [...userIds] } }),
        Track.find({ _id: { $in: trackIds } }),
      ]);

      const feed = buildFeed(
        activities,
        req.auth.sub,
        friendIds,
        new Map(users.map((u) => [u.id, u])),
        new Map(tracks.map((t) => [t.id, t])),
        limit,
      );
      console.log(`[feed] ${feed.items.length} activité(s) pour ${req.auth.sub}`);
      res.json(feed);
    } catch (error) {
      console.error("[feed] Erreur de lecture du fil", error);
      next(error);
    }
  });

  // ===========================================================================
  // Jam Club — Mission 5 : partager un fichier avec des amis
  // ===========================================================================

  /**
   * Charge un fichier dont l'utilisateur connecté est l'AUTEUR.
   * Répond 404 lui-même (identifiant invalide, inconnu, ou fichier d'un autre)
   * et renvoie null dans ce cas.
   */
  async function findOwnTrack(req, res) {
    if (!mongoose.isValidObjectId(req.params.id)) {
      res.status(404).json({ message: "Piste inconnue" });
      return null;
    }
    const track = await Track.findById(req.params.id);
    if (!canManage(req.auth.sub, track)) {
      console.warn(`[shares] Fichier introuvable ou pas à moi : ${req.params.id}`);
      res.status(404).json({ message: "Piste inconnue" });
      return null;
    }
    return track;
  }

  /** La liste des musiciens qui ont accès au fichier (sans email). */
  async function sharesOf(track) {
    const users = await User.find({ _id: { $in: track.sharedWith } }).sort({ name: 1 });
    return users.map(musicianSummary);
  }

  /** Avec qui ce fichier est-il partagé ? GET /api/tracks/:id/shares (auteur seulement). */
  app.get("/api/tracks/:id/shares", auth, async (req, res, next) => {
    try {
      const track = await findOwnTrack(req, res);
      if (!track) return;
      res.json(await sharesOf(track));
    } catch (error) {
      console.error("[shares] Erreur de lecture des partages", error);
      next(error);
    }
  });

  /**
   * Partager avec un ami : PUT /api/tracks/:id/shares/:userId
   * PUT car l'opération est « idempotente » : la refaire ne change rien
   * ($addToSet n'ajoute pas de doublon).
   */
  app.put("/api/tracks/:id/shares/:userId", auth, async (req, res, next) => {
    try {
      const track = await findOwnTrack(req, res);
      if (!track) return;
      if (!mongoose.isValidObjectId(req.params.userId)) {
        return res.status(400).json({ message: "Identifiant de musicien invalide" });
      }

      const friendship = await Friendship.exists({
        pairKey: pairKey(req.auth.sub, req.params.userId),
        status: "accepted",
      });
      const problem = shareError(req.auth.sub, req.params.userId, Boolean(friendship));
      if (problem) {
        console.warn(`[shares] Partage refusé : ${problem}`);
        return res.status(400).json({ message: problem });
      }

      const alreadyShared = isSharedWith(req.params.userId, track);
      track.sharedWith.addToSet(req.params.userId);
      await track.save();
      // Mission 6 : « Emili vous a partagé … » dans le fil du destinataire (une seule fois).
      if (!alreadyShared) {
        await recordActivity({
          actorId: req.auth.sub,
          type: "track_shared",
          trackId: track.id,
          targetUserId: req.params.userId,
        });
      }
      console.log(`[shares] ${track.id} partagé avec ${req.params.userId}`);
      res.json(await sharesOf(track));
    } catch (error) {
      console.error("[shares] Erreur de partage", error);
      next(error);
    }
  });

  /**
   * ARRÊTER un partage : DELETE /api/tracks/:id/shares/:userId
   * L'ami perd l'accès immédiatement (toutes les routes relisent sharedWith).
   */
  app.delete("/api/tracks/:id/shares/:userId", auth, async (req, res, next) => {
    try {
      const track = await findOwnTrack(req, res);
      if (!track) return;
      if (!mongoose.isValidObjectId(req.params.userId)) {
        return res.status(400).json({ message: "Identifiant de musicien invalide" });
      }

      track.sharedWith.pull(req.params.userId);
      await track.save();
      console.log(`[shares] Partage arrêté : ${track.id} pour ${req.params.userId}`);
      res.json(await sharesOf(track));
    } catch (error) {
      console.error("[shares] Erreur d'arrêt du partage", error);
      next(error);
    }
  });

  /**
   * Les fichiers que mes amis ont partagés avec moi :
   * GET /api/shared?page=1&limit=5[&kind=audio|pdf] → Page<Track> (avec owner).
   */
  app.get("/api/shared", auth, async (req, res, next) => {
    try {
      const { page, limit } = pagination(req.query, 5);
      const filter = { sharedWith: req.auth.sub };
      if (req.query.kind === "pdf") filter.mimeType = "application/pdf";
      else if (req.query.kind === "audio") filter.mimeType = { $ne: "application/pdf" };
      else if (req.query.kind) return res.status(400).json({ message: "Filtre kind invalide (audio ou pdf)" });

      const [items, total] = await Promise.all([
        Track.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
        Track.countDocuments(filter),
      ]);
      console.log(`[shares] ${items.length} fichier(s) partagé(s) avec ${req.auth.sub} (sur ${total})`);
      res.json({
        items: await withOwners(items),
        page,
        limit,
        total,
        pages: Math.max(1, Math.ceil(total / limit)),
      });
    } catch (error) {
      console.error("[shares] Erreur de lecture des fichiers partagés", error);
      next(error);
    }
  });

  /**
   * Envoie le contenu binaire d'un fichier après vérification des droits
   * (Mission 3 : règle canView — auteur, ou fichier public).
   * Jam Club : la route s'appelle maintenant /file (audio OU PDF) ; l'ancienne
   * URL /audio des TP1-3 reste disponible (Express accepte un tableau de chemins).
   * Content-Disposition « inline » : le navigateur affiche le PDF au lieu de le
   * télécharger directement, et connaît le nom d'origine du fichier.
   */
  app.get(["/api/tracks/:id/file", "/api/tracks/:id/audio"], auth, async (req, res, next) => {
    try {
      if (!mongoose.isValidObjectId(req.params.id)) {
        console.warn(`[tracks] Fichier demandé avec un identifiant invalide : ${req.params.id}`);
        return res.status(404).json({ message: "Piste inconnue" });
      }

      const track = await Track.findById(req.params.id).select("+storedName");

      if (!canView(req.auth.sub, track)) {
        console.warn(`[tracks] Fichier introuvable ou interdit : ${req.params.id}`);
        return res.status(404).json({ message: "Piste inconnue" });
      }

      const audioPath = path.join(UPLOADS, track.storedName);
      res.type(track.mimeType);
      // encodeURIComponent : le nom peut contenir des accents ou des espaces.
      res.setHeader(
        "Content-Disposition",
        `inline; filename*=UTF-8''${encodeURIComponent(track.originalName)}`,
      );
      // Ce callback permet de loguer le succès ou l'erreur du transfert.
      res.sendFile(audioPath, (error) => {
        if (error) {
          console.error(`[tracks] Erreur d'envoi audio ${track.id}`, error);
          if (!res.headersSent) next(error);
          return;
        }
        console.log(`[tracks] Audio envoyé : ${track.id}`);
      });
    } catch (error) {
      console.error("[tracks] Erreur de préparation du flux audio", error);
      next(error);
    }
  });

  /** Supprime la métadonnée et le fichier physique correspondant. */
  app.delete("/api/tracks/:id", auth, async (req, res, next) => {
    try {
      const track = await Track.findOneAndDelete({
        _id: req.params.id,
        ownerId: req.auth.sub,
      }).select("+storedName");

      if (!track) {
        console.warn(`[tracks] Suppression impossible : ${req.params.id}`);
        return res.status(404).json({ message: "Piste inconnue" });
      }

      // Mission 6 : les activités qui parlaient de ce fichier n'ont plus de sens.
      await Activity.deleteMany({ trackId: track._id });
      // Mission 7 : les réponses à ce morceau restent des fichiers normaux de
      // leurs auteurs ; elles ne sont simplement plus rattachées à rien.
      await Track.updateMany({ replyTo: track._id }, { $set: { replyTo: null } });

      const audioPath = path.join(UPLOADS, track.storedName);
      try {
        await fsPromises.unlink(audioPath);
        console.log(`[tracks] Fichier supprimé : ${audioPath}`);
      } catch (error) {
        // L'exception n'est volontairement pas ignorée : l'administrateur doit
        // voir ce fichier orphelin si sa suppression échoue.
        console.error(`[tracks] Fichier audio non supprimé : ${audioPath}`, error);
        return res.status(500).json({
          message: "Métadonnée supprimée, mais fichier audio non supprimé",
        });
      }

      res.status(204).end();
    } catch (error) {
      console.error("[tracks] Erreur de suppression", error);
      next(error);
    }
  });

  /** Gestionnaire central des erreurs connues de l'application. */
  app.use((error, _req, res, next) => {
    console.error("[error] Erreur reçue par le gestionnaire central", error);

    if (error instanceof multer.MulterError || error?.status === 400) {
      return res.status(400).json({ message: error.message });
    }
    if (error?.name === "ValidationError") {
      return res.status(400).json({ message: error.message });
    }
    if (error?.name === "CastError") {
      return res.status(404).json({ message: "Ressource inconnue" });
    }

    next(error);
  });

  return app;
}