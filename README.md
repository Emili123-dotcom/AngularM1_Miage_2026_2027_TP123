<p align="center">
  <img src="captures/banniere.svg" alt="Jam Club, le réseau social des musiciens" width="100%">
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Angular-22-141414?logo=angular&logoColor=white" alt="Angular 22">
  <img src="https://img.shields.io/badge/Node.js-22-141414?logo=nodedotjs&logoColor=white" alt="Node.js 22">
  <img src="https://img.shields.io/badge/Express-5-141414?logo=express&logoColor=white" alt="Express 5">
  <img src="https://img.shields.io/badge/MongoDB-Atlas-141414?logo=mongodb&logoColor=white" alt="MongoDB Atlas">
  <img src="https://img.shields.io/badge/tests-162%20back%20%2B%20126%20front-d4874a" alt="288 tests">
</p>

<p align="center">
  <b>Partagez vos morceaux, répondez à ceux de vos amis, jouez ensemble.</b><br>
  Mini-projet des TP 4 à 6 — Master 1 MIAGE, Angular 2026-2027 — Emili MERAHI
</p>

---

**Jam Club** est un réseau social pour musiciens. Chacun dépose ses
**backing tracks**, ses **partitions PDF** et ses **enregistrements**, et
choisit qui peut les voir : lui seul, certains amis, ou tout le monde. Un ami
peut **répondre à un morceau** avec sa propre partie, et l'on écoute
**toutes les parties ensemble**, comme un groupe.

## 🎬 Vidéo de démonstration

▶️ **[Voir la vidéo de démonstration](https://drive.google.com/file/d/1C84yx5dvLaTEmGxsuDFW1Odg0NPeGq-F/view?usp=sharing)** (Google Drive)

## 🌟 Ce qui rend Jam Club original

- **Répondre à un morceau, puis jouer ensemble.** Un ami enregistre sa
  partie (basse, guitare, piano…) par-dessus mon morceau. On coche les
  parties, et elles repartent toutes **en même temps**, comme un groupe.
- **De vraies partitions.** Les partitions de démonstration (portées, clés,
  notes, accords, paroles, tablature, piano, batterie) sont **dessinées en
  PDF par le projet**, sans aucune bibliothèque.
- **Une identité « encre et partition ».** Les dessins à l'encre (chef
  d'orchestre, trio de jazz, clé de sol…) sont **originaux**, en SVG.
- **Une seule règle de confidentialité**, testée et appliquée partout :
  un fichier interdit répond « introuvable » (404), même à quelqu'un qui
  connaît son adresse.
- **Une démo prête en une commande** : `npm run seed:demo` crée 7 musiciens,
  32 fichiers, des amitiés, des partages, des réponses et des messages.

## 📸 Aperçu

| Explorer et rechercher | Jouer ensemble |
|:---:|:---:|
| ![Page Explorer](captures/explorer.png) | ![Jouer ensemble](captures/jouer-ensemble.png) |
| **De vraies partitions** | **Fil d'activité** |
| ![Partition PDF](captures/partition.png) | ![Activité](captures/activite.png) |
| **Amis** | **Messages** |
| ![Amis](captures/amis.png) | ![Messages](captures/messages.png) |

<details>
<summary>Connexion et version mobile</summary>

| Connexion | Mobile |
|:---:|:---:|
| ![Connexion](captures/connexion.png) | <img src="captures/mobile.png" alt="Version mobile" width="260"> |

</details>

<a id="fonctionnalites"></a>

## ✨ Fonctionnalités

| Consigne du TP4 | Dans Jam Club | Mission |
|---|---|---|
| Gestion des utilisateurs | inscription, connexion (JWT), profil : photo, bio, instrument | [1](REPORT.md#mission-1) |
| Upload / download de fichiers | audio et partitions PDF, style, instrument, description, téléchargement | [2](REPORT.md#mission-2) |
| Fichiers publics, recherchables par tous | visibilité 🌍 public ; recherche par texte, type, style, instrument | [3](REPORT.md#mission-3) |
| Fichiers récemment ajoutés | bloc « Nouveautés » sur la page Explorer | [3](REPORT.md#mission-3) |
| Inviter, ajouter, supprimer des amis | page Amis : demandes, acceptation, refus, suppression | [4](REPORT.md#mission-4) |
| Fichiers privés, partagés avec des amis | visibilité 🔒 privé par défaut ; partage avec certains amis | [5](REPORT.md#mission-5) |
| Arrêter un partage | bouton « Retirer l'accès » : l'ami reçoit 404 immédiatement | [5](REPORT.md#mission-5) |
| Voir l'activité des amis | fil d'activité : publications, partages reçus, amitiés, réponses ; pastille des nouveautés | [6](REPORT.md#mission-6) |
| Tests unitaires | 162 tests backend, 126 tests frontend | [tests](REPORT.md#tests) |
| *Original* | répondre à un morceau, puis **jouer ensemble** | [7](REPORT.md#mission-7) |
| *Bonus* | messagerie privée entre amis | [8](REPORT.md#mission-8) |
| *Bonus* | **page profil de chaque musicien**, comme Instagram : amis, morceaux, partitions, jams et ses fichiers | [Profil](REPORT.md#profil-musicien) |

## 🏗️ Architecture

```text
 Angular 22 (frontend-starter)              Express 5 (backend)                 MongoDB Atlas
┌──────────────────────────────┐  HTTP   ┌─────────────────────────────┐     ┌──────────────┐
│ composants (pages)           │  JSON   │ routes          app.js      │     │ users        │
│   └─ services (HttpClient)   │ ──────► │ JWT + Multer (fichiers)     │ ──► │ tracks       │
│   └─ intercepteur JWT        │ ◄────── │ règles métier (fonctions    │     │ friendships  │
│   └─ garde de route          │         │  pures : access.js, …)      │     │ activities   │
└──────────────────────────────┘         │ modèles Mongoose            │     │ conversations│
                                         └──────────────┬──────────────┘     │ messages     │
                                                        ▼                    └──────────────┘
                                             data/uploads/ (audio, PDF, photos)
```

- **Frontend :** Angular 22, composants standalone, `inject()`, **Signals**,
  Reactive Forms, `@if` / `@for`. Un service par domaine ; l'intercepteur
  ajoute le JWT à chaque requête et renvoie vers la connexion sur un 401.
- **Backend :** Express 5, Mongoose 9, Multer, JWT (2 h), bcrypt. Une
  trentaine de routes, toutes décrites dans [API_CONTRACT.md](API_CONTRACT.md).
- **Stockage :** les fichiers restent sur le disque (`backend/data/uploads`),
  MongoDB ne garde que leurs informations. Le modèle de données est décrit
  dans le [cahier des charges](REPORT.md#cahier-des-charges) (partie 1.10).

## 🔑 Choix techniques importants

| Choix | Où |
|---|---|
| **Une seule règle d'accès** (`canView`, `canManage`, `visibleFilter`) pour toutes les routes de lecture | [access.js](backend/src/access.js) |
| **404 plutôt que 403** sur une ressource interdite, pour ne pas révéler qu'elle existe | toutes les routes de lecture |
| **Validation côté serveur** par listes blanches, avant MongoDB | [profile-changes.js](backend/src/profile-changes.js), [track-metadata.js](backend/src/track-metadata.js) |
| Fichiers privés chargés en **Blob avec le JWT** | [track.service.ts](frontend-starter/src/app/shared/services/track.service.ts) |
| Type audio / PDF **calculé par le serveur** (`kindOf`) | [Track.js](backend/src/models/Track.js) |
| Fil d'activité **filtré au moment de la lecture** | [activity.js](backend/src/activity.js) |
| **`pairKey` unique** pour les amitiés et les discussions | [friends.js](backend/src/friends.js) |
| Messagerie par **interrogation toutes les 5 s** (polling) | [messages-page](frontend-starter/src/app/components/messages-page/) |
| Partitions de démo **dessinées en PDF**, sans bibliothèque | [score-pdf.js](backend/scripts/score-pdf.js) |

Pourquoi ces choix : voir le [Bilan du REPORT](REPORT.md#choix-techniques).

## 🗺️ Où trouver quoi

| Fonctionnalité | Backend | Angular | Tests | Expliqué dans |
|---|---|---|---|---|
| Connexion, JWT | [app.js](backend/src/app.js), [User.js](backend/src/models/User.js) | [auth.service](frontend-starter/src/app/shared/services/auth.service.ts), [auth.interceptor](frontend-starter/src/app/shared/interceptors/auth.interceptor.ts), [auth.guard](frontend-starter/src/app/shared/guards/auth.guard.ts) | [api.test.js](backend/test/api.test.js) | [Mission 1](REPORT.md#mission-1) |
| Profil | [profile-changes.js](backend/src/profile-changes.js) | [profile-page](frontend-starter/src/app/components/profile-page/) | [profile.test.js](backend/test/profile.test.js) | [Mission 1](REPORT.md#mission-1) |
| Page profil d'un musicien | [profiles.js](backend/src/profiles.js), [app.js](backend/src/app.js) | [musician-page](frontend-starter/src/app/components/musician-page/), [friend.service](frontend-starter/src/app/shared/services/friend.service.ts) | [profiles.test.js](backend/test/profiles.test.js) | [Page profil](REPORT.md#profil-musicien) |
| Fichiers audio et PDF | [track-metadata.js](backend/src/track-metadata.js), [Track.js](backend/src/models/Track.js) | [tracks-page](frontend-starter/src/app/components/tracks-page/), [track-detail-page](frontend-starter/src/app/components/track-detail-page/) | [tracks.test.js](backend/test/tracks.test.js) | [Mission 2](REPORT.md#mission-2) |
| Public / privé | [access.js](backend/src/access.js) | [track-detail-page](frontend-starter/src/app/components/track-detail-page/) | [visibility.test.js](backend/test/visibility.test.js) | [Mission 3](REPORT.md#mission-3) |
| Recherche, Nouveautés | [search.js](backend/src/search.js) | [explore-page](frontend-starter/src/app/components/explore-page/) | [visibility.test.js](backend/test/visibility.test.js) | [Mission 3](REPORT.md#mission-3) |
| Amis | [friends.js](backend/src/friends.js), [Friendship.js](backend/src/models/Friendship.js) | [friends-page](frontend-starter/src/app/components/friends-page/), [friend.service](frontend-starter/src/app/shared/services/friend.service.ts) | [friends.test.js](backend/test/friends.test.js) | [Mission 4](REPORT.md#mission-4) |
| Partage, arrêt du partage | [access.js](backend/src/access.js) | [track-detail-page](frontend-starter/src/app/components/track-detail-page/), [tracks-page](frontend-starter/src/app/components/tracks-page/) | [shares.test.js](backend/test/shares.test.js) | [Mission 5](REPORT.md#mission-5) |
| Activité des amis | [activity.js](backend/src/activity.js), [Activity.js](backend/src/models/Activity.js) | [feed-page](frontend-starter/src/app/components/feed-page/), [activity.service](frontend-starter/src/app/shared/services/activity.service.ts) | [activity.test.js](backend/test/activity.test.js) | [Mission 6](REPORT.md#mission-6) |
| Répondre, jouer ensemble | [replies.js](backend/src/replies.js) | [jam-panel](frontend-starter/src/app/components/jam-panel/) | [replies.test.js](backend/test/replies.test.js) | [Mission 7](REPORT.md#mission-7) |
| Messagerie (bonus) | [messages.js](backend/src/messages.js), [Conversation.js](backend/src/models/Conversation.js), [Message.js](backend/src/models/Message.js) | [messages-page](frontend-starter/src/app/components/messages-page/), [message.service](frontend-starter/src/app/shared/services/message.service.ts) | [messages.test.js](backend/test/messages.test.js) | [Mission 8](REPORT.md#mission-8) |
| Données de démo, partitions, sons | [seed-data.js](backend/scripts/seed-data.js), [seed-demo.js](backend/scripts/seed-demo.js), [score-pdf.js](backend/scripts/score-pdf.js), [scores.js](backend/scripts/scores.js), [synth.js](backend/scripts/synth.js), [crédits audio](frontend-starter/fichiers-audio-de-test/CREDITS.md) | — | [seed.test.js](backend/test/seed.test.js), [score.test.js](backend/test/score.test.js), [synth.test.js](backend/test/synth.test.js) | [Jeu de test](REPORT.md#jeu-de-test), [Sons](REPORT.md#sons), [Partitions](REPORT.md#partitions) |
| Design et dessins | — | [styles.css](frontend-starter/src/styles.css), [illustrations](frontend-starter/public/illustrations/) | — | [Identité visuelle](REPORT.md#identite-visuelle) |

Les tests Angular (`*.spec.ts`) sont rangés à côté de chaque composant et service.

## 🚀 Lancer le projet

Prérequis : Node.js 22 et une base MongoDB Atlas ([ATLAS_SETUP.md](ATLAS_SETUP.md)).

```bash
# Terminal 1 : l'API (http://localhost:3000)
cd backend && cp .env.example .env    # renseigner l'URI MongoDB et le secret JWT
npm install && npm run seed:demo && npm start

# Terminal 2 : l'application (http://localhost:4200)
cd frontend-starter && npm install && npm start
```

> ⚠️ `npm run seed:demo` crée les données de démonstration et les **remet à
> zéro** (fichiers, amitiés, activité, messages des comptes de démo).

## 👥 Comptes de démonstration

> Ces comptes n'existent qu'après `npm run seed:demo`.

| Musicien | Email | Mot de passe |
|---|---|---|
| **Emili** (compte principal) | `demo@example.com` | `Demo1234!` |
| Karim Test (basse) | `karim.test@example.com` | `Karim1234!` |
| Léa (piano), Sarah (chant), Tom (batterie), Inès (violon), Yanis (guitare) | `lea.test@example.com`, `sarah.test@…`, `tom.test@…`, `ines.test@…`, `yanis.test@…` | `Jamclub1234!` |

32 fichiers (dont 8 vraies partitions, 4 vrais enregistrements libres de
droits et 20 sons générés qui jouent ensemble), des amitiés, des partages,
des réponses et des messages. Pour tester le partage, ouvrez Emili et Karim dans
deux fenêtres (l'une en navigation privée).

## 🧪 Tests

| | Commande | Résultat |
|---|---|---|
| Backend | `cd backend && npm test` | **162 tests** (`node --test`, sans base de données) |
| Frontend | `cd frontend-starter && npm test` | **126 tests** (Vitest) |
| Build | `cd frontend-starter && npx ng build` | réussit |

Les tests de chaque mission sont dans la [partie 2 du REPORT](REPORT.md#mission-1), et le total dans le [Bilan](REPORT.md#tests).

## 📚 Documentation

| Document | Contenu |
|---|---|
| [REPORT.md](REPORT.md) | **1.** [cahier des charges](REPORT.md#cahier-des-charges) (exigences, règles, écrans, données) · **2.** réalisation et tests, mission par mission · **3.** données de démo et design · **4.** bilan |
| [RAPPORT_IA.md](RAPPORT_IA.md) | l'usage de l'assistant IA : prompts, décisions, erreurs corrigées |
| [API_CONTRACT.md](API_CONTRACT.md) | toutes les routes : méthode, URL, corps, réponses, erreurs |

<details>
<summary>Historique : TP 1 à 3</summary>

Jam Club prolonge le prototype *Guitar Practice Cloud* des TP 1 à 3. Les
sujets, mes réponses, l'ancien rapport IA et ses captures restent dans
l'historique : TP1 `21cd3eb`, TP2 `66d3e4b`, TP3 `1a924fa`.

</details>
