# Contrat HTTP - TP1

Base : `/api`. Sauf inscription et connexion, envoyer `Authorization: Bearer <token>`.

Le contrat HTTP ne dépend pas du choix de persistance : le backend fourni utilise Mongoose et MongoDB. MongoDB conserve les utilisateurs et métadonnées ; les octets des fichiers audio restent sur le disque du serveur.

| Méthode | Route | Requête | Réponse principale |
|---|---|---|---|
| GET | `/health` | - | `{ "status": "ok" }` |
| POST | `/auth/register` | `{name,email,password}` | `201 {token,user}` |
| POST | `/auth/login` | `{email,password}` | `200 {token,user}` |
| GET | `/users/me` | JWT | `200 User` |
| PUT | `/users/me` | `{name?, bio?, instrument?}` + JWT | `200 User` |
| POST | `/users/me/avatar` | multipart : `avatar` + JWT | `200 User` |
| GET | `/users/:id/avatar` | public (sans JWT) | image |
| GET | `/tracks?page=1&limit=5[&kind=audio\|pdf]` | JWT | `Page<Track>` |
| POST | `/tracks` | multipart : `file` (ou `audio`), `title`, `style`, `instrument`, `description` | `201 Track` |
| GET | `/tracks/:id` | JWT | `200 Track` |
| PUT | `/tracks/:id` | `{title?, style?, instrument?, description?}` + JWT | `200 Track` |
| GET | `/tracks/:id/file` (alias : `/tracks/:id/audio`) | JWT | fichier (audio ou PDF) |
| DELETE | `/tracks/:id` | JWT | `204` (bonus) |
| GET | `/search?q=&kind=&style=&instrument=&page=&limit=` | JWT | `Page<Track>` (avec `owner`) |
| GET | `/recent?limit=6` | JWT | `Track[]` publics (avec `owner`) |
| GET | `/users/search?q=` | JWT | `MusicianResult[]` (20 max) |
| GET | `/users/:id/profile` | JWT | `MusicianProfile` (page profil d'un musicien) |
| GET | `/friends` | JWT | `{friends, incoming, outgoing}` |
| POST | `/friends/requests` | `{userId}` + JWT | `201` (ou `200` si demande croisée) |
| POST | `/friends/requests/:id/accept` | JWT | `200` |
| DELETE | `/friends/requests/:id` | JWT | `204` (refuser / annuler) |
| DELETE | `/friends/:userId` | JWT | `204` (retirer un ami) |
| GET | `/tracks/:id/shares` | JWT (auteur) | `Musician[]` qui ont accès |
| PUT | `/tracks/:id/shares/:userId` | JWT (auteur) | `Musician[]` (partager avec un ami) |
| DELETE | `/tracks/:id/shares/:userId` | JWT (auteur) | `Musician[]` (arrêter le partage) |
| GET | `/shared?page=&limit=&kind=` | JWT | `Page<Track>` partagés avec moi (avec `owner`) |
| GET | `/feed?limit=20` | JWT | `{ items: FeedItem[], hasMore }` |
| GET | `/tracks/:id/replies` | JWT | `Track[]` réponses visibles (avec `owner`) |
| GET | `/messages` | JWT | `ConversationSummary[]` |
| GET | `/messages/unread` | JWT | `{ count }` |
| GET | `/messages/:userId[?after=]` | JWT | `{ other, canSend, messages }` |
| POST | `/messages/:userId` | `{text}` + JWT | `201 ChatMessage` |
| POST | `/messages/:userId/read` | JWT | `204` |

`Page<Track>` contient `items`, `page`, `limit`, `total` et `pages`. Formats acceptés : MP3, WAV, OGG, M4A et PDF, 25 Mo maximum.

Erreurs courantes : `400` validation, `401` authentification, `404` ressource, `409` email déjà utilisé.

## Jam Club (TP4) — profil du musicien

`User` contient : `id`, `name`, `email`, `instrument` (`"guitar" | "bass" | "piano" | "drums" | "voice" | "violin" | "other" | null`), `bio` (texte, 300 caractères max, `""` par défaut), `avatarUrl` (`string | null`), `createdAt`.

**PUT `/users/me`** (JWT obligatoire)
- Corps JSON : au moins un champ parmi `name` (≥ 2 caractères après `trim`), `bio` (≤ 300 caractères), `instrument` (valeur de la liste, ou `null` / `""` pour effacer). Les autres champs (`email`, `passwordHash`…) sont ignorés.
- `200` : `User` mis à jour.
- `400` : `{message}` (instrument invalide, bio trop longue, nom trop court, aucun champ reçu). `401` : JWT absent ou invalide. `404` : utilisateur supprimé.

**POST `/users/me/avatar`** (JWT obligatoire)
- Corps `multipart/form-data`, champ `avatar` : image JPG, PNG, WEBP ou GIF, 5 Mo maximum. L'ancienne photo est supprimée du disque.
- `200` : `User` avec `avatarUrl` = `/api/users/:id/avatar?v=<horodatage>` (le paramètre `v` force le navigateur à recharger la nouvelle photo).
- `400` : `{message}` (« Image requise », « Format d'image non accepté », fichier trop lourd). `401` : JWT absent ou invalide.

**GET `/users/:id/avatar`** (route **publique** : une balise `<img>` ne peut pas envoyer de JWT)
- `200` : le fichier image avec son type MIME.
- `404` : `{message: "Photo introuvable"}` (utilisateur sans photo, inconnu, ou identifiant mal formé).

## Jam Club (TP4) — Mission 2 : fichiers musicaux enrichis

`Track` contient : `id`, `ownerId`, `title`, `originalName`, `mimeType`, `size`, `kind` (`"audio" | "pdf"`, calculé par le serveur à partir du type MIME), `style` (`"rock" | "blues" | "jazz" | "funk" | "pop" | "metal" | "folk" | "reggae" | "hiphop" | "electro" | "classical" | "other" | null`), `instrument` (même liste que pour `User`, ou `null`), `description` (texte, 500 caractères max, `""` par défaut), `createdAt`, `updatedAt`.

Depuis la Mission 3, la lecture (détail et fichier) suit la règle `canView` décrite plus bas ; la modification et la suppression restent réservées à l'auteur.

**GET `/tracks`** (JWT)
- Paramètres : `page` (≥ 1), `limit` (1 à 20), `kind` facultatif (`audio` ou `pdf`).
- `200` : `Page<Track>`, du plus récent au plus ancien. `400` : `kind` invalide. `401` : JWT absent ou invalide.

**POST `/tracks`** (JWT)
- Corps `multipart/form-data` : fichier dans le champ `file` (l'ancien nom `audio` reste accepté), MP3, WAV, OGG, M4A ou PDF, 25 Mo maximum.
- Champs texte facultatifs : `title` (≤ 100 caractères ; vide = nom du fichier), `style`, `instrument` (`""` = non précisé), `description` (≤ 500 caractères).
- `201` : `Track` créé.
- `400` : `{message}` (« Fichier requis », « Format non accepté », style/instrument invalide, texte trop long). Le fichier déjà écrit sur le disque est alors supprimé. `401` : JWT absent ou invalide.

**GET `/tracks/:id`** (JWT)
- `200` : `Track` + `owner`. `404` : identifiant mal formé, fichier inconnu, ou fichier **privé** d'un autre utilisateur. `401` : JWT absent ou invalide.

**PUT `/tracks/:id`** (JWT)
- Corps JSON : au moins un champ parmi `title` (non vide, ≤ 100), `style`, `instrument` (`null` ou `""` pour effacer), `description` (≤ 500). Les autres champs (`ownerId`, `kind`, `storedName`…) sont ignorés. Le fichier lui-même ne change pas.
- `200` : `Track` mis à jour. `400` : `{message}`. `404` : comme pour GET. `401` : JWT absent ou invalide.

**GET `/tracks/:id/file`** (JWT) — alias historique : `/tracks/:id/audio`
- `200` : le fichier avec son type MIME et `Content-Disposition: inline; filename*=UTF-8''<nom d'origine>`.
- `404` : comme pour GET. `401` : JWT absent ou invalide.

## Jam Club (TP4) — Mission 3 : public / privé, recherche, nouveautés

`Track` contient en plus `visibility` : `"private"` (par défaut, et pour les fichiers créés avant la Mission 3) ou `"public"`. Les réponses de recherche, de nouveautés, de détail et de modification ajoutent `owner : { id, name, avatarUrl }` (jamais l'email).

**Règle d'accès (`backend/src/access.js`)**

| Fichier | Auteur | Autre utilisateur connecté |
|---|---|---|
| privé | voit, modifie, supprime | `404` |
| public | voit, modifie, supprime | voit et télécharge (`GET /tracks/:id`, `GET /tracks/:id/file`) ; `PUT`/`DELETE` → `404` |

`visibility` s'envoie à l'upload (champ multipart, `private` si absent ou vide) et avec `PUT /tracks/:id` ; toute autre valeur → `400`. `GET /tracks` (Mes pistes) ne liste toujours que les fichiers de l'utilisateur connecté.

**GET `/search`** (JWT)
- Paramètres facultatifs : `q` (≤ 100 caractères, cherché sans tenir compte des majuscules ni des accents dans le titre, la description, le nom du fichier, et le nom du style et de l'instrument en français ou en anglais : `blues` trouve aussi les fichiers de style Blues, `guitare` ceux de l'instrument `guitar` ; les caractères spéciaux sont neutralisés), `kind` (`audio` | `pdf`), `style`, `instrument`, `page` (≥ 1), `limit` (1 à 20, 10 par défaut).
- Ne renvoie que les fichiers **publics** de tous les musiciens + les fichiers de l'utilisateur connecté, du plus récent au plus ancien.
- `200` : `Page<Track>` (chaque fichier avec `owner`). `400` : `{message}` (filtre invalide, texte trop long). `401` : JWT absent ou invalide.

**GET `/recent`** (JWT)
- Paramètre : `limit` (1 à 20, 6 par défaut).
- `200` : tableau des derniers fichiers **publics** (avec `owner`), du plus récent au plus ancien. `401` : JWT absent ou invalide.

## Jam Club (TP4) — Mission 4 : les amis

Une relation `Friendship` relie deux musiciens : `pending` (demande en attente) ou `accepted` (amis). Refuser, annuler ou retirer un ami **supprime** la relation. Un index unique sur `pairKey` (les deux identifiants triés) garantit au plus une relation par paire.

`Musician` = `{ id, name, instrument, bio, avatarUrl }` (**jamais l'email**). `FriendEntry` = `{ id, user: Musician, since }` où `id` est l'identifiant de la relation et `since` la date d'acceptation (amis) ou de la demande. `relation` vaut `none`, `outgoing` (j'ai demandé), `incoming` (on m'a demandé) ou `friends`.

**GET `/users/search?q=`** (JWT)
- `q` facultatif (≤ 50 caractères), cherché dans le nom sans tenir compte des majuscules ni des accents (« ines » trouve « Inès »). Sans `q` : tous les musiciens. Jamais soi-même. 20 résultats max, par ordre alphabétique.
- `200` : `[{ ...Musician, relation, friendshipId }]`. `400` : texte trop long. `401`.

**GET `/users/:id/profile`** (JWT) — page profil d'un musicien, comme sur Instagram
- `200` : `{ musician: Musician, relation, friendshipId, stats: { friends, tracks, scores, jams }, files: Track[] }`.
  - `relation` vaut `self` sur mon propre profil, sinon `none` / `outgoing` / `incoming` / `friends`.
  - `files` : **ses** fichiers que j'ai le droit de voir (même règle `visibleFilter` que partout : publics et partagés avec moi), les plus récents d'abord, 50 max. Sur **mon propre** profil : **seulement mes fichiers publics**, comme me voit un musicien à qui je n'ai rien partagé.
  - `stats` ne compte **que** ces fichiers visibles : `tracks` = audio, `scores` = PDF, `jams` = ses réponses + les réponses des autres à ses morceaux ; `friends` = amitiés acceptées. Un chiffre ne révèle donc jamais un fichier privé.
- `404` : identifiant mal formé (sans interroger MongoDB) ou musicien inconnu. `401`.

**GET `/friends`** (JWT)
- `200` : `{ friends: FriendEntry[] (ordre alphabétique), incoming: FriendEntry[], outgoing: FriendEntry[] (plus récentes d'abord) }`. `401`.

**POST `/friends/requests`** (JWT) — corps `{ userId }`
- `201` : `{ id, relation: "outgoing", user }` (demande créée).
- `200` : `{ id, relation: "friends", user }` si cette personne m'avait déjà envoyé une demande (acceptée automatiquement).
- `400` : identifiant absent/invalide, ou soi-même. `404` : musicien inconnu. `409` : « Demande déjà envoyée » ou « Vous êtes déjà amis ». `401`.

**POST `/friends/requests/:id/accept`** (JWT)
- Seul le **destinataire** d'une demande **en attente** peut l'accepter.
- `200` : `{ id, relation: "friends", user }`. `404` : demande inconnue, déjà acceptée, ou dont je ne suis pas le destinataire (identifiant mal formé compris). `401`.

**DELETE `/friends/requests/:id`** (JWT)
- Refuser une demande reçue ou annuler une demande envoyée (en attente uniquement ; il faut en être l'expéditeur ou le destinataire).
- `204`. `404` sinon. `401`.

**DELETE `/friends/:userId`** (JWT)
- Retirer un ami (relation `accepted`).
- `204`. `400` : identifiant invalide ou soi-même. `404` : « Vous n'êtes pas amis ». `401`.

## Jam Club (TP4) — Mission 5 : partager un fichier avec des amis

`Track` contient en plus `sharedCount` : le **nombre** d'amis ayant accès. La liste des personnes n'est donnée qu'à l'auteur (`GET /tracks/:id/shares`).

**Règle d'accès complète (`backend/src/access.js`)** : un fichier est visible par son **auteur**, par les **amis avec qui il est partagé** (`sharedWith`), ou par **tout le monde s'il est public**. Seul l'auteur peut le modifier, le supprimer ou gérer son partage. Cette règle s'applique au détail, au téléchargement, à la recherche (`/search`) et à `/shared`.

**GET `/tracks/:id/shares`** (JWT, auteur seulement)
- `200` : `Musician[]` (sans email), par ordre alphabétique. `404` : identifiant mal formé, fichier inconnu ou d'un autre utilisateur. `401`.

**PUT `/tracks/:id/shares/:userId`** (JWT, auteur seulement) — idempotent : repartager ne crée pas de doublon.
- `200` : la nouvelle liste `Musician[]`.
- `400` : identifiant de musicien invalide, « Inutile de partager un fichier avec vous-même », « Vous ne pouvez partager qu'avec vos amis » (amitié acceptée obligatoire). `404` : comme ci-dessus. `401`.

**DELETE `/tracks/:id/shares/:userId`** (JWT, auteur seulement) — **arrêter le partage**.
- `200` : la nouvelle liste. L'ami perd l'accès immédiatement (détail et fichier → `404` pour lui). `400` : identifiant invalide. `404`. `401`.

**GET `/shared`** (JWT)
- Paramètres : `page`, `limit` (1 à 20, 5 par défaut), `kind` facultatif (`audio` | `pdf`).
- `200` : `Page<Track>` des fichiers dont je fais partie de `sharedWith` (avec `owner`), du plus récent au plus ancien. `400` : `kind` invalide. `401`.

**Effet sur les amis** : `DELETE /friends/:userId` retire aussi les partages **dans les deux sens** (mes fichiers partagés avec lui, et les siens partagés avec moi).

## Jam Club (TP4) — Mission 6 : le fil d'activité des amis

Le serveur enregistre une **activité** (`Activity`) lors de certaines actions :

| Action | Activité |
|---|---|
| upload d'un fichier `public`, ou passage de `private` à `public` (`PUT /tracks/:id`) | `track_published` (auteur, fichier) |
| `PUT /tracks/:id/shares/:userId` (nouveau partage seulement) | `track_shared` (auteur, fichier, destinataire) |
| acceptation d'une demande d'ami (ou demande croisée) | `friend_added` (celui qui accepte, l'autre) |

Nettoyage : supprimer un fichier supprime ses activités ; retirer un ami supprime l'activité `friend_added` correspondante.

**GET `/feed?limit=20`** (JWT)
- `limit` : 1 à 50 (20 par défaut). Activités les plus récentes d'abord.
- **Ce que je vois** (règles de `backend/src/activity.js`, calculées au moment de la lecture) :
  - `track_published` : si l'auteur est **mon ami** ET que je peux voir le fichier **aujourd'hui** (`canView`) — un fichier redevenu privé ou supprimé disparaît du fil ;
  - `track_shared` : **seulement si j'en suis le destinataire** et que le partage existe toujours ;
  - `friend_added` : si l'un des deux est mon ami, ou si c'est moi.
- `200` : `{ items: FeedItem[], hasMore: boolean }` avec `FeedItem = { id, type, createdAt, actor: Musician, target: Musician | null, track: { id, title, kind, style, instrument } | null }` (jamais d'email). `401`.

## Jam Club (TP4) — Mission 7 : « Réponds à mon riff »

Une **réponse** est un fichier audio normal qui joue par-dessus un autre morceau. `Track` contient `replyTo` (identifiant du morceau d'origine, ou `null`). `GET /tracks/:id` ajoute `replyToTrack: { id, title } | null` (seulement si je peux voir le morceau d'origine).

**Répondre** : `POST /tracks` (multipart) avec le champ texte supplémentaire `replyTo`.
- Il faut pouvoir **voir** le morceau d'origine (`canView`), sinon `404 « Morceau d'origine introuvable »`.
- La réponse doit être **audio** : un PDF → `400 « Une réponse doit être un enregistrement audio »`. `replyTo` mal formé → `400`. Dans tous ces cas, le fichier déjà reçu est supprimé du disque.
- Répondre à une réponse rattache au **morceau d'origine** (un seul niveau).
- L'auteur du morceau d'origine est ajouté automatiquement à `sharedWith` : il peut **toujours** écouter la réponse, même privée.
- Activité `track_replied` (auteur de la réponse → auteur du morceau d'origine) au lieu de `track_published`. Elle est visible par l'auteur du morceau d'origine, et par les amis de celui qui répond s'ils peuvent écouter la réponse.

**GET `/tracks/:id/replies`** (JWT)
- `200` : les réponses que **je** peux écouter (`canView`), de la plus ancienne à la plus récente, avec `owner`.
- `404` : identifiant mal formé, ou morceau que je ne peux pas voir. `401`.

**Suppression du morceau d'origine** : ses réponses restent des fichiers de leurs auteurs, simplement détachées (`replyTo` remis à `null`).

## Jam Club (TP4) — Mission 8 (bonus) : messagerie privée entre deux amis

`ChatMessage` = `{ id, text, senderId, mine, createdAt }` (`mine` : envoyé par moi). `ConversationSummary` = `{ id, other: Musician, lastMessage: ChatMessage | null, unread, lastMessageAt }`. Une discussion (`Conversation`) relie exactement deux musiciens (index unique `pairKey`) ; elle est créée au premier message.

Règles : on n'**écrit** qu'à un **ami** (amitié acceptée) ; on peut toujours **relire** une discussion dont on fait partie, même après la fin de l'amitié. Un message fait 1 à 1000 caractères (espaces de début/fin retirés). Les non lus d'une discussion = messages de l'autre plus récents que ma dernière lecture.

**GET `/messages`** (JWT) — mes discussions, de la plus récente à la plus ancienne. `200` : `ConversationSummary[]`. `401`.

**GET `/messages/unread`** (JWT) — `200` : `{ count }`, total des non lus (pastille de l'en-tête). `401`.

**GET `/messages/:userId`** (JWT)
- `after` facultatif (date ISO) : seulement les messages plus récents (le navigateur interroge le serveur toutes les 5 s).
- `200` : `{ other: Musician, canSend: boolean, messages: ChatMessage[] }` (50 derniers, ordre chronologique). `canSend` est faux si nous ne sommes plus amis.
- `400` : identifiant mal formé. `404` : musicien inconnu, moi-même, ou ni ami ni ancienne discussion. `401`.

**POST `/messages/:userId`** (JWT) — corps `{ text }`
- `201` : le `ChatMessage` créé (la discussion est créée si besoin ; l'expéditeur est considéré comme l'ayant lue).
- `400` : identifiant mal formé, texte absent / vide / > 1000 caractères, ou « s'écrire à soi-même ». `403` : « Vous ne pouvez écrire qu'à vos amis ». `401`.

**POST `/messages/:userId/read`** (JWT) — marque la discussion comme lue. `204`. `400` : identifiant mal formé. `401`.
