# REPORT — Mini-projet TP4 : « Jam Club »

## En résumé

- **Jam Club** est un réseau social de partage de fichiers musicaux entre
  musiciens : fichiers publics ou privés, partage avec des amis, recherche,
  nouveautés, fil d'activité, et une idée originale : **répondre à un
  morceau et jouer toutes les parties ensemble**. Bonus : une messagerie et une
  page profil pour chaque musicien.
- **Toutes les consignes du TP4 sont réalisées**, en 8 missions.
- **Tests :** 162 tests backend et 126 tests frontend réussis ; le build
  réussit ; chaque fonctionnalité a aussi été vérifiée dans le navigateur,
  avec plusieurs comptes.
- **Plan du rapport :** 1. cahier des charges · 2. réalisation et tests,
  mission par mission · 3. données de démonstration et design · 4. bilan. L'usage de l'assistant IA
  est détaillé dans [RAPPORT_IA.md](RAPPORT_IA.md).

<a id="cahier-des-charges"></a>

## 1. Cahier des charges

> Cette partie a été écrite **avant** l'implémentation, avec l'assistant IA,
> comme le demandent les consignes du TP4 : fonctionnalités, interfaces,
> implémentation et découpage. Les exigences sont numérotées (EF-…, RG-…,
> ENF-…) et reprises dans la suite du rapport et dans
> [RAPPORT_IA.md](RAPPORT_IA.md).

### 1.1 Contexte

Les TP 1 à 3 ont produit un prototype, *Guitar Practice Cloud*. C'est une
application Angular reliée à une API Express / MongoDB qui gère :
- des comptes utilisateurs (inscription, connexion par JWT, profil) ;
- des fichiers audio (upload, liste paginée, écoute, suppression).

À partir du TP4, l'enseignant demande de faire évoluer ce prototype en un
**mini-projet libre** : un réseau social de partage de fichiers. Il fixe
des **consignes obligatoires** :
- gestion des utilisateurs ;
- upload et download de fichiers ;
- fichiers publics, que tout le monde peut chercher ;
- fichiers récemment ajoutés ;
- inviter, ajouter et supprimer des amis ;
- fichiers privés, partagés avec certains amis ;
- arrêter un partage ;
- voir l'activité de ses amis.

### 1.2 Le projet et le choix du thème

**Jam Club** est un réseau social de partage de fichiers musicaux entre
musiciens, tous instruments confondus. Chaque musicien dépose :
- des backing tracks (pistes d'accompagnement) ;
- des partitions ou tablatures en PDF ;
- ses propres enregistrements.

Il décide qui peut les voir : lui seul, certains amis, ou tout le monde. Ses
amis peuvent **répondre à un morceau** avec leur propre partie, et l'on peut
**écouter toutes les parties ensemble**, comme un groupe.

**Pourquoi ce thème ?** Jam Club a été retenu pour trois raisons (la
comparaison des thèmes avec l'assistant est dans [RAPPORT_IA.md](RAPPORT_IA.md)) :

1. **Il correspond au projet du cours.** Le sujet du TP1 annonce une application
   pour s'entraîner à la guitare et « rejouer par-dessus » une piste, et la
   slide du TP4 cite la musique comme spécialité de l'enseignant.
2. **Il réutilise le prototype des TP1-3** : upload audio, lecture, pagination
   et tests.
3. **Les consignes y trouvent leur place naturellement.** Un jeu aurait éloigné
   le projet du partage de fichiers.

### 1.3 Objectifs

| # | Objectif |
|---|---|
| O1 | Couvrir **toutes** les exigences de partage demandées par l'enseignant (fichiers publics / privés, amis, partage et arrêt du partage, activité, récents, recherche). |
| O2 | Réutiliser et prolonger le prototype des TP1-3, sans le réécrire. |
| O3 | Garantir la **confidentialité** : un fichier privé ne doit jamais être visible par une personne non autorisée. |
| O4 | Tester chaque fonctionnalité (tests unitaires backend et frontend) et documenter le travail (`REPORT.md`). |
| O5 | Proposer une fonctionnalité originale en lien avec la musique (« Réponds à mon riff »). |

### 1.4 Utilisateurs

| Acteur | Description | Ce qu'il peut faire |
|---|---|---|
| **Visiteur** | personne non connectée | s'inscrire, se connecter |
| **Musicien** | utilisateur connecté | gérer son profil, ses fichiers, ses amis, ses partages, ses messages ; explorer les fichiers publics |
| **Auteur** (d'un fichier) | le musicien qui a importé le fichier | le modifier, le supprimer, choisir sa visibilité, le partager, retirer un accès |
| **Ami** | musicien lié par une amitié **acceptée** | recevoir des partages, voir l'activité, échanger des messages |

<a id="exigences"></a>

### 1.5 Exigences fonctionnelles

Priorités : **M** = indispensable (demandé par l'enseignant), **S** =
important, **C** = bonus.

#### Comptes et profil

| Réf. | Exigence | Priorité |
|---|---|---|
| EF-01 | S'inscrire (nom, email unique, mot de passe de 8 caractères ou plus) et se connecter ; la session est un JWT de 2 h. | M |
| EF-02 | Modifier son profil : nom, bio (300 caractères max), instrument principal (guitare, basse, piano, batterie, chant, violon, autre). | S |
| EF-03 | Ajouter ou remplacer sa photo de profil (JPG, PNG, WEBP, GIF ; 5 Mo max). | S |
| EF-04 | Être déconnecté et renvoyé vers la connexion si la session a expiré. | M |
| EF-05 | Voir la **page profil** d'un musicien : bio, chiffres (amis, morceaux, partitions, jams), ses fichiers visibles et le bon bouton d'amitié. | C |

#### Fichiers

| Réf. | Exigence | Priorité |
|---|---|---|
| EF-10 | Importer un fichier audio (MP3, WAV, OGG, M4A) ou une partition PDF, 25 Mo max, avec une barre de progression. | M |
| EF-11 | Renseigner un titre (100 caractères max), un style, un instrument et une description (500 caractères max). | S |
| EF-12 | Lister ses fichiers avec une pagination côté serveur et un filtre Tout / Audio / Partitions. | M |
| EF-13 | Consulter un fichier sur sa page : écouter l'audio ou lire la partition, la télécharger. | M |
| EF-14 | Modifier les informations d'un fichier, ou le supprimer (auteur seulement). | M |

#### Public / privé, recherche, nouveautés

| Réf. | Exigence | Priorité |
|---|---|---|
| EF-20 | Un fichier est **privé par défaut** ; l'auteur peut le rendre **public**, et inversement. | M |
| EF-21 | Un fichier public peut être **trouvé par tout le monde** avec la recherche. | M |
| EF-22 | **Rechercher** des fichiers par texte (titre, description, nom du fichier, nom du style ou de l'instrument, sans tenir compte des majuscules ni des accents), type, style et instrument, avec pagination. | M |
| EF-23 | Afficher les **fichiers récemment ajoutés** (les 6 derniers fichiers publics) sur la page d'accueil. | M |
| EF-24 | Le fichier public d'un autre musicien s'affiche en **lecture seule**, avec le nom de son auteur. | S |

#### Amis

| Réf. | Exigence | Priorité |
|---|---|---|
| EF-30 | Chercher un musicien par son nom. | M |
| EF-31 | **Inviter** un musicien (demande d'ami). | M |
| EF-32 | **Accepter** ou **refuser** une demande reçue, **annuler** une demande envoyée. | M |
| EF-33 | **Supprimer** un ami. | M |
| EF-34 | Voir le nombre de demandes reçues en attente (pastille dans l'en-tête). | S |

#### Partage

| Réf. | Exigence | Priorité |
|---|---|---|
| EF-40 | **Partager** un fichier privé avec un ou plusieurs **amis**. | M |
| EF-41 | **Arrêter un partage** : l'ami perd l'accès **immédiatement**. | M |
| EF-42 | Voir les fichiers que des amis m'ont partagés (« Partagés avec moi »). | M |
| EF-43 | Supprimer un ami retire les partages **dans les deux sens**. | S |

#### Activité des amis

| Réf. | Exigence | Priorité |
|---|---|---|
| EF-50 | **Voir l'activité de ses amis** : fichiers publiés, nouvelles amitiés, réponses à un morceau. | M |
| EF-51 | Être informé des fichiers qu'un ami m'a partagés (visible par moi seul). | S |
| EF-52 | Une activité disparaît du fil si le fichier redevient privé, est supprimé, ou si le partage est arrêté. | S |

#### Réponses à un morceau (fonctionnalité originale)

| Réf. | Exigence | Priorité |
|---|---|---|
| EF-60 | **Répondre** à un morceau audio que l'on peut voir, avec son propre enregistrement audio. | S |
| EF-61 | Lister les réponses d'un morceau (seulement celles que l'on a le droit d'écouter). | S |
| EF-62 | **Jouer ensemble** le morceau et les réponses choisies : lecture synchronisée, toutes depuis le début. | S |
| EF-63 | L'auteur du morceau d'origine peut toujours écouter une réponse, même privée. | S |

#### Messagerie (bonus)

| Réf. | Exigence | Priorité |
|---|---|---|
| EF-70 | Échanger des messages privés **avec un ami** (discussion à deux). | C |
| EF-71 | Voir ses discussions, le dernier message et le nombre de messages non lus (pastille dans l'en-tête). | C |
| EF-72 | Voir arriver les nouveaux messages sans recharger la page. | C |
| EF-73 | Relire une discussion après la fin d'une amitié, sans pouvoir y répondre. | C |

### 1.6 Règles de gestion

| Réf. | Règle |
|---|---|
| RG-01 | Un fichier est visible par : son **auteur**, OU un **ami avec qui il est partagé**, OU **tout le monde** s'il est public. Personne d'autre. |
| RG-02 | Seul l'auteur peut modifier, supprimer, rendre public / privé ou partager un fichier. |
| RG-03 | Une ressource à laquelle l'utilisateur n'a pas droit répond « introuvable » (404), pour ne pas révéler qu'elle existe. |
| RG-04 | On ne partage qu'avec un **ami accepté**, jamais avec soi-même. |
| RG-05 | Il existe au plus **une** relation (demande ou amitié) entre deux musiciens. Une demande croisée est acceptée automatiquement. |
| RG-06 | Seul le **destinataire** d'une demande d'ami peut l'accepter. |
| RG-07 | Une réponse à un morceau est un fichier **audio**. Répondre à une réponse rattache au morceau **d'origine** (un seul niveau). |
| RG-08 | On n'écrit qu'à un **ami** ; un message fait de 1 à 1000 caractères. |
| RG-09 | L'email d'un musicien n'est **jamais** montré aux autres musiciens. |
| RG-10 | La suppression d'un fichier supprime ses activités. Ses réponses restent les fichiers de leurs auteurs. |

En résumé, pour la visibilité d'un fichier (RG-01 et RG-02) :

| Fichier | Auteur | Ami avec partage | Ami sans partage | Autre utilisateur |
|---|---|---|---|---|
| 🔒 Privé | voit, modifie, supprime, partage | voit, écoute, répond | ❌ | ❌ |
| 🌍 Public | voit, modifie, supprime, partage | voit, écoute, répond | voit, écoute | voit, écoute |

### 1.7 Exigences non fonctionnelles

| Réf. | Exigence |
|---|---|
| ENF-01 | **Sécurité** : JWT sur toutes les routes sauf l'inscription, la connexion et la photo de profil. Mots de passe hachés (bcrypt). Secrets uniquement dans `backend/.env`. |
| ENF-02 | **Validation côté serveur** de toutes les données (listes blanches, types MIME, tailles) ; la validation côté navigateur ne sert qu'au confort de l'utilisateur. |
| ENF-03 | **Robustesse** : un upload refusé ne laisse aucun fichier orphelin sur le disque ; une recherche contenant des caractères spéciaux ne peut pas bloquer le serveur. |
| ENF-04 | **Protection XSS** : les textes des utilisateurs (messages, titres, bios) sont affichés comme du texte, jamais interprétés comme du HTML. |
| ENF-05 | **Performance** : pagination côté serveur ; les auteurs, relations et fichiers sont chargés en une requête groupée (`$in`) plutôt qu'une requête par élément. |
| ENF-06 | **Ergonomie** : interface en français, messages d'erreur clairs, boutons bloqués pendant une action (pas de double envoi), interface utilisable sur mobile (375 px de large sans défilement horizontal). |
| ENF-07 | **Accessibilité** : libellés et `aria-label` sur les contrôles, focus visible au clavier, animations désactivées si le système le demande. |
| ENF-08 | **Qualité** : tests unitaires pour chaque fonctionnalité (`node --test` sans MongoDB côté backend, Vitest côté Angular) ; le build doit réussir. |
| ENF-09 | **Maintenabilité** : la logique métier est écrite en fonctions pures testables ; le code est commenté pour des étudiants de M1. |

### 1.8 Contraintes et choix techniques

- **Frontend** : Angular 22, avec :
  - composants standalone, `inject()`, Signals ;
  - Reactive Forms et contrôle de flux `@if` / `@for` / `@switch` ;
  - Angular Material (SnackBar) ;
  - règles de `frontend-starter/AGENTS.md` et `best-practices.md`.
- **Backend** : Node.js 22, Express 5, Mongoose 9, MongoDB Atlas, Multer
  (fichiers stockés sur le disque), JWT ; règles de `backend/AGENTS.md`.
- **Contrat HTTP** : toute route ajoutée ou modifiée est documentée dans
  [API_CONTRACT.md](API_CONTRACT.md).
- **Compatibilité** : les fichiers et routes des TP1-3 restent fonctionnels.
  Par exemple, l'ancien champ d'upload `audio` et la route `/audio`
  fonctionnent toujours.

Les choix d'architecture, décidés au cadrage puis confirmés pendant le
projet, sont expliqués au [Bilan](#choix-techniques).

### 1.9 Écrans

| Écran | Route | Contenu principal |
|---|---|---|
| Connexion / Inscription | `/login`, `/register` | formulaire et « affiche » illustrée |
| Explorer (accueil) | `/explore` | recherche et filtres, Nouveautés, résultats paginés avec lecture rapide |
| Activité | `/feed` | ligne du temps de l'activité des amis |
| Mes pistes | `/tracks` | import, bibliothèque filtrable, onglet « Partagés avec moi » |
| Page d'un fichier | `/tracks/:id` | lecteur ou partition, informations, panneau Partage, panneau Jam (réponses + jouer ensemble) |
| Amis | `/friends` | onglets Mes amis / Demandes / Trouver des musiciens |
| Messages | `/messages`, `/messages/:id` | liste des discussions et discussion en bulles |
| Profil | `/profile` | photo, nom, instrument, bio |
| Profil d'un musicien | `/musiciens/:id` | photo, bio, chiffres, bouton d'amitié, ses fichiers |

Le design « encre et partition » est décrit dans la partie
[Identité visuelle](#identite-visuelle).

### 1.10 Données

| Collection | Champs principaux |
|---|---|
| `users` | nom, email, mot de passe haché, bio, instrument, photo |
| `tracks` | auteur, titre, fichier (nom stocké, type, taille), type audio/pdf, style, instrument, description, visibilité, `sharedWith`, `replyTo` |
| `friendships` | demandeur, destinataire, statut (en attente / acceptée), `pairKey` unique |
| `activities` | auteur, type, fichier, cible |
| `conversations` | 2 participants, `pairKey` unique, date du dernier message, date de dernière lecture par participant |
| `messages` | discussion, expéditeur, texte |

### 1.11 Découpage en missions

| Mission | Contenu | Exigences | Statut |
|---|---|---|---|
| 1 | Profil du musicien | EF-01 à EF-04 | ✅ |
| 2 | Fichiers enrichis (PDF, style, instrument, page détail) | EF-10 à EF-14 | ✅ |
| 3 | Public / privé, recherche, nouveautés | EF-20 à EF-24 | ✅ |
| 4 | Amis | EF-30 à EF-34 | ✅ |
| 5 | Partage et arrêt du partage | EF-40 à EF-43 | ✅ |
| 6 | Fil d'activité | EF-50 à EF-52 | ✅ |
| 7 | Réponses à un morceau + finitions | EF-60 à EF-63 | ✅ |
| 8 | Messagerie (bonus) | EF-70 à EF-73 | ✅ |

L'ordre suit les dépendances : pas de partage sans amis, pas de fil
d'activité sans actions. Chaque mission se termine par :
- des tests automatiques ;
- une vérification dans le navigateur, avec plusieurs comptes ;
- la mise à jour du rapport.

### 1.12 Critères d'acceptation

| # | Critère | Vérification |
|---|---|---|
| CA-01 | Un fichier privé d'Emili n'apparaît ni dans la recherche, ni dans les nouveautés, ni par son adresse directe pour Karim (non partagé) : réponse 404. | test à deux comptes + `visibility.test.js` |
| CA-02 | Après « Retirer l'accès », l'ami reçoit **404** sur le fichier, tout de suite. | test navigateur (Mission 5) + `shares.test.js` |
| CA-03 | Seul le destinataire peut accepter une demande d'ami. | test multi-comptes (Mission 4) + `friends.test.js` |
| CA-04 | Le fil d'activité ne montre que les amis, et jamais un fichier privé non partagé. | test multi-comptes (Mission 6) + `activity.test.js` |
| CA-05 | « Jouer ensemble » démarre les pistes choisies au même instant. | mesure dans le navigateur (écart 0,000 s) + `jam-panel.spec.ts` |
| CA-06 | Un message n'est envoyé qu'à un ami ; un message contenant du HTML s'affiche comme du texte. | test à deux comptes (Mission 8) + `messages.test.js` |
| CA-07 | Toutes les suites de tests passent et le build Angular réussit. | `npm test` (backend et frontend), `ng build` |

### 1.13 Risques

| Risque | Mesure prise |
|---|---|
| Fuite d'un fichier privé par une route oubliée | une seule règle d'accès (`access.js`) utilisée par toutes les routes de lecture |
| Manque de temps pour les exigences obligatoires | missions obligatoires d'abord, bonus (messagerie) en dernier |
| Données de démonstration incohérentes | script rejouable `npm run seed:demo`, vérifié par des tests |
| Dépendance à l'assistant IA | chaque modification est relue, testée et expliquée (voir [RAPPORT_IA.md](RAPPORT_IA.md)) |

## 2. Réalisation, mission par mission

Chaque mission est présentée en un seul bloc : ce que fait l'application,
les choix importants, puis les tests (automatiques et dans le navigateur).
Le détail des routes est dans [API_CONTRACT.md](API_CONTRACT.md).

<a id="mission-1"></a>

### Mission 1 — Profil du musicien

**Objectif :** chaque musicien a un profil avec une photo, une bio et son
instrument principal (EF-01 à EF-04).

**Ce que fait l'application.** La page **Profil** montre une carte
d'identité (photo, ou initiales s'il n'y en a pas) et un formulaire : nom,
instrument (liste déroulante) et bio avec un compteur 0/300. La photo
(JPG, PNG, WEBP, GIF, 5 Mo max) remplace l'ancienne, qui est supprimée du
disque. L'en-tête se met à jour tout de suite (Signal `currentUser`).

**Choix importants**
- **Liste blanche** (`profileChanges`) : seuls `name`, `bio` et
  `instrument` sont recopiés. Un client qui enverrait `email` ou
  `passwordHash` ne peut rien changer d'autre.
- La photo est servie par une route **publique**
  (`GET /api/users/:id/avatar`), car une balise `<img>` ne peut pas envoyer
  de JWT.
- Le type et la taille de l'image sont vérifiés **dans le navigateur**
  (message immédiat) **et** par le serveur (sécurité).

**Tests**
- Automatiques : `profile.test.js` (schéma, liste blanche, `401` / `400` /
  `404`), `auth.service.spec.ts`, `profile-page.spec.ts` (formulaire, bio
  trop longue bloquée sans requête, PDF refusé comme photo).
- Dans le navigateur :

| Action | Observé |
|---|---|
| Choisir 🥁 Batterie + une bio, Enregistrer | ✅ « Profil mis à jour. », `PUT /api/users/me` → 200 |
| Choisir une image PNG | ✅ photo affichée, `POST /api/users/me/avatar` → 200 |
| Recharger la page (F5) | ✅ instrument, bio et photo conservés |
| Choisir un PDF comme photo / bio de 301 caractères | ✅ message clair, aucune requête envoyée |

<a id="mission-2"></a>

### Mission 2 — Fichiers musicaux enrichis

**Objectif :** importer aussi des **partitions PDF**, décrire chaque fichier
(style, instrument, description) et lui donner sa propre page (EF-10 à
EF-14).

**Ce que fait l'application.**
- **Mes pistes** : formulaire d'import (titre, style, instrument,
  description, barre de progression), filtres **Tout / Audio /
  Partitions**, cartes avec les étiquettes de style et d'instrument.
- **Page d'un fichier** (`/tracks/:id`) : lecteur audio ou **partition
  affichée dans la page**, bouton Télécharger, modification des
  informations et suppression.

**Choix importants**
- Le type du fichier (`kind` : audio ou pdf) est **calculé par le serveur**
  à partir du type MIME, jamais fourni par le client. Les anciens fichiers
  des TP1-3 restent donc compatibles, sans migration.
- Liste blanche des informations modifiables (`trackMetadata`) : `ownerId`,
  `storedName` ou `kind` ne peuvent jamais être changés.
- Si les informations d'un upload sont invalides, le fichier **déjà écrit
  sur le disque est supprimé** : aucun fichier orphelin.
- L'ancien champ d'upload `audio` et la route `/audio` fonctionnent
  toujours, pour ne pas casser le contrat des TP1-3.
- Le fichier est récupéré en `Blob` avec le JWT. Pour l'`<iframe>` du PDF,
  seule l'URL `blob:` que l'on vient de créer est autorisée
  (`bypassSecurityTrustResourceUrl`).

**Tests**
- Automatiques : `tracks.test.js` (dont « upload refusé → aucun fichier
  orphelin »), `track.service.spec.ts`, `tracks-page.spec.ts`,
  `track-detail-page.spec.ts`.
- Dans le navigateur :

| Action | Observé |
|---|---|
| Importer un PDF « Tablature Blues en La » | ✅ `POST /api/tracks` → 201, étiquettes Blues et Guitare |
| Filtre « Partitions » | ✅ `GET /api/tracks?…&kind=pdf` → 200, seule la partition s'affiche |
| Ouvrir la partition | ✅ PDF affiché dans la page |
| Ouvrir un ancien fichier du TP3 | ✅ lecteur et téléchargement sous le nom d'origine |
| Ouvrir `/tracks/abc` | ✅ « Piste inconnue » et lien de retour |

<a id="mission-3"></a>

### Mission 3 — Public / privé, recherche, nouveautés

**Objectif :** un fichier est **privé par défaut**. Rendu **public**, il
peut être trouvé par tout le monde et apparaît dans les **Nouveautés**
(EF-20 à EF-24).

**Ce que fait l'application.**
- À l'import : choix **🔒 Privé / 🌍 Public** (privé par défaut).
- **Explorer** devient la page d'accueil : barre de recherche (texte, type,
  style, instrument), les 6 **Nouveautés**, et les résultats paginés avec
  l'auteur et un bouton ▶.
- Le fichier public d'un autre musicien s'ouvre **en lecture seule** :
  « par Karim », sans formulaire ni bouton Supprimer.

**Choix importants**
- **Une seule règle d'accès**, dans `access.js` : `canView`, `canManage` et
  `visibleFilter` (la même règle écrite pour MongoDB). Toutes les routes de
  lecture l'utilisent : un fichier privé ne peut pas fuiter par une route
  oubliée. Un fichier interdit répond **404**, pour ne pas révéler qu'il
  existe.
- La recherche ne tient compte **ni des majuscules ni des accents**
  (« theme » trouve « thème ») et cherche aussi dans le nom du style et de
  l'instrument : « blues » trouve un fichier de style Blues même sans le mot
  dans son titre.
- `escapeRegex` neutralise les caractères spéciaux : un texte piégé comme
  `(a+)+$` ne peut pas bloquer le serveur (attaque ReDoS).
- Les auteurs sont chargés en **une seule requête** (`$in`), jamais leur
  email.

**Tests**
- Automatiques : `visibility.test.js` (règle d'accès, recherche, accents,
  ReDoS, pagination), `track.service.spec.ts`, `explore-page.spec.ts`,
  `track-detail-page.spec.ts`.
- À deux comptes (Emili et Karim) :

| Action | Observé |
|---|---|
| Emili rend « Morceau test 2 » public, « Morceau test » reste privé | ✅ badge « 🌍 Public » |
| Karim ouvre Explorer et cherche « MORCEAU » | ✅ seulement le fichier public |
| Karim ouvre l'adresse du fichier privé d'Emili | ✅ « Piste inconnue » (404) |
| Karim essaie `PUT` et `DELETE` sur le fichier d'Emili | ✅ 404 et 404 : rien n'est modifié |
| Les réponses de recherche contiennent-elles l'email d'Emili ? | ✅ non |

<a id="mission-4"></a>

### Mission 4 — Les amis

**Objectif :** chercher des musiciens, les inviter, accepter ou refuser une
demande, annuler une demande envoyée, retirer un ami (EF-30 à EF-34).

**Ce que fait l'application.** La page **Amis** a trois onglets : **Mes
amis**, **Demandes** (reçues et envoyées) et **Trouver des musiciens**, avec
le bon bouton selon la relation (✓ Amis, Annuler, Accepter, + Ajouter). Une
**pastille rouge** dans l'en-tête montre les demandes reçues.

**Choix importants**
- Une seule relation possible entre deux musiciens : la clé `pairKey` (les
  deux identifiants triés) a un **index unique**, même si deux demandes
  partent au même moment.
- Une **demande croisée** est acceptée automatiquement.
- **Seul le destinataire** peut accepter (le filtre MongoDB contient
  `recipientId: moi`). Une demande que je ne peux pas traiter répond 404.
- Après chaque action, la page recharge la liste depuis le serveur, qui
  fait foi, et le bouton en cours est bloqué (pas de double clic).

**Tests**
- Automatiques : `friends.test.js`, `seed.test.js`, `friend.service.spec.ts`,
  `friends-page.spec.ts`.
- À plusieurs comptes (Karim, Sarah, Léa) :

| Vérification | Observé |
|---|---|
| Karim invite Sarah ; Sarah voit la demande et l'accepte | ✅ 201 puis 200, ils sont amis |
| Karim essaie d'accepter **sa propre** demande | ✅ 404 |
| Léa (étrangère) essaie d'accepter la demande | ✅ 404 |
| Karim renvoie la même demande | ✅ 409 « Demande déjà envoyée » |
| Demande croisée Karim → Léa, puis Léa → Karim | ✅ acceptée automatiquement |
| Affichage mobile (375 px) | ✅ pas de défilement horizontal |

<a id="mission-5"></a>

### Mission 5 — Partager un fichier privé, et arrêter le partage

**Objectif :** partager un fichier privé avec certains **amis**, et pouvoir
**arrêter le partage** à tout moment (EF-40 à EF-43).

**Ce que fait l'application.**
- Sur la page de son fichier, l'auteur a un panneau **« Partager avec mes
  amis »** : pour chaque ami, **Partager** ou **Retirer l'accès**, et le
  badge « 👥 Partagé avec N amis ».
- L'ami voit le fichier avec le badge **« 🔗 Partagé avec vous »**, en
  lecture seule.
- **Mes pistes** a un onglet **« Partagés avec moi »**.

**Choix importants**
- La règle d'accès devient : l'auteur, **OU un ami de `sharedWith`**, OU
  tout le monde si public. Comme toutes les routes passaient déjà par
  `access.js`, le détail, le téléchargement et la recherche ont pris en
  compte le partage **sans modifier leur code**.
- On ne partage qu'avec un **ami accepté**, jamais avec soi-même.
- Les autres ne voient que le **nombre** de partages, jamais **qui** a
  accès.
- **Retirer un ami retire les partages dans les deux sens** : on ne garde
  jamais l'accès aux fichiers privés d'un ex-ami.

**Tests**
- Automatiques : `shares.test.js` (dont « arrêter le partage coupe
  l'accès »), `seed.test.js`, `track.service.spec.ts`,
  `track-detail-page.spec.ts`, `tracks-page.spec.ts`.
- Dans le navigateur et à plusieurs comptes :

| Action | Observé |
|---|---|
| Karim partage « Ma reprise » avec Tom | ✅ Tom ouvre le fichier (200) |
| Karim clique « Retirer l'accès » | ✅ Tom reçoit **404 immédiatement** |
| Karim partage avec Léa (pas son amie) | ✅ 400 « Vous ne pouvez partager qu'avec vos amis » |
| Karim essaie de partager un fichier **d'Emili** | ✅ 404 |
| Emili retire Karim de ses amis | ✅ chacun perd l'accès aux fichiers de l'autre (404 et 404) |

<a id="mission-6"></a>

### Mission 6 — Le fil d'activité des amis

**Objectif :** voir l'activité de ses amis : fichiers publiés, fichiers
qu'on me partage, nouvelles amitiés (EF-50 à EF-52).

**Ce que fait l'application.** La page **Activité** est une ligne du temps :
« Karim a publié le morceau … », « Karim vous a partagé … 🔒 privé »,
« Tom et Karim sont maintenant amis ». Chaque titre mène au fichier, et la
date est relative (« il y a 5 min »). Une **pastille** dans l'en-tête
compte les activités arrivées depuis ma dernière visite.

**Choix importants**
- On enregistre un simple **fait** (qui, quoi, quel fichier). **Qui voit
  quoi** est décidé **au moment de la lecture**, avec la même règle
  `canView` : si un fichier redevient privé, est supprimé ou n'est plus
  partagé, l'activité disparaît du fil sans rien modifier en base.
- Un partage n'est visible **que par son destinataire**.
- Une erreur en enregistrant une activité **ne fait jamais échouer**
  l'action principale (l'upload a bien eu lieu).
- La pastille est faite **côté Angular seulement** : elle relit le même fil,
  donc aucune nouvelle route. La date de dernière visite est gardée dans le
  `localStorage`, une par musicien.

**Tests**
- Automatiques : `activity.test.js`, `format.spec.ts`, `feed-page.spec.ts`,
  `activity.service.spec.ts`.
- Scénarios en direct (Emili, Karim, Tom, Sarah) :

| Action | Fil observé |
|---|---|
| Karim importe un fichier **public** | ✅ en tête du fil d'Emili |
| Karim le repasse en **privé** | ✅ il disparaît du fil |
| Karim le **partage avec Emili** | ✅ visible chez Emili, **absent** chez Tom (pourtant ami de Karim) |
| Karim **arrête le partage**, puis le republie et le **supprime** | ✅ il disparaît, réapparaît, puis disparaît |
| Tom (pas ami d'Emili) publie | ✅ absent chez Emili |
| Emili ouvre la page Activité | ✅ la pastille disparaît et ne revient pas |

<a id="mission-7"></a>

### Mission 7 — « Réponds à mon riff » (fonctionnalité originale)

**Objectif :** un musicien écoute le morceau d'un ami, s'enregistre
**par-dessus** et poste sa partie **en réponse**. On peut ensuite **jouer
toutes les parties ensemble**, comme un groupe (EF-60 à EF-63).

**Ce que fait l'application.** Sous un morceau audio, le panneau **Jam**
(composant `JamPanel`) :
- liste les réponses que j'ai le droit d'écouter ;
- **« Jouer ensemble »** : on coche les parties, elles repartent toutes de
  **0** et démarrent au même instant ;
- **répondre avec mon enregistrement** (privé ou public).

**Choix importants**
- Une réponse est un **fichier normal** avec un champ `replyTo` : elle suit
  les mêmes règles d'accès que les autres.
- On ne répond qu'à un morceau **qu'on peut voir**, et **en audio**.
- L'auteur du morceau d'origine reçoit **automatiquement l'accès**, même à
  une réponse privée : répondre, c'est lui envoyer sa partie.
- Répondre à une réponse rattache au morceau **d'origine** (un seul niveau).
- Si le morceau d'origine est supprimé, ses réponses restent : elles
  appartiennent à leurs auteurs.

**Tests**
- Automatiques : `replies.test.js`, `seed.test.js`, `jam-panel.spec.ts`
  (« Jouer ensemble » remet à 0 et lance seulement les pistes cochées),
  `feed-page.spec.ts`.
- Dans le navigateur et à plusieurs comptes :

| Action | Observé |
|---|---|
| Emili coche les 3 parties de son « Groove funk », « Jouer ensemble » | ✅ les 3 lecteurs sont à 2,45 s au même instant : **écart 0,000 s** |
| Tom répond au brouillon **privé** d'Emili (non partagé) | ✅ 404 |
| Karim répond au brouillon **partagé avec lui** | ✅ 201, « En réponse à Mon solo (brouillon) » |
| Réponse en PDF | ✅ 400 « Une réponse doit être un enregistrement audio » |
| Léa voit-elle la basse **privée** de Karim sous le groove ? | ✅ non |

<a id="mission-8"></a>

### Mission 8 (bonus) — Messagerie privée entre deux amis

**Objectif (mon idée, en plus des consignes) :** discuter en privé avec un
ami, par exemple pour organiser une répétition (EF-70 à EF-73).

**Ce que fait l'application.** La page **Messages** montre à gauche les
discussions (dernier message, non-lus) et à droite les **bulles**. **Entrée**
envoie, **Maj+Entrée** va à la ligne. Une pastille dans l'en-tête compte les
messages non lus, et un bouton « 💬 Écrire » est ajouté sur chaque ami.

**Choix importants**
- On n'écrit **qu'à un ami**. Après la fin d'une amitié, on peut **relire**
  la discussion mais plus y écrire (403).
- **Interroger le serveur régulièrement (« polling ») plutôt qu'un
  WebSocket** : la discussion demande toutes les 5 s les nouveaux messages
  (`?after=`), l'en-tête toutes les 30 s. C'est simple, sans nouvelle
  bibliothèque, et suffisant pour un mini-projet.
- **Sécurité XSS** : les messages sont affichés avec `{{ }}`, qui échappe le
  HTML.

**Tests**
- Automatiques : `messages.test.js`, `seed.test.js`, `message.service.spec.ts`,
  `messages-page.spec.ts` (dont « le HTML est affiché comme du texte »), et
  `auth.interceptor.spec.ts` (un `401` déconnecte et renvoie vers la
  connexion, sauf pour un mauvais mot de passe).
- À deux comptes (Emili dans le navigateur, Karim par l'API) :

| Action | Observé |
|---|---|
| Emili ouvre la discussion avec Karim | ✅ bulles bien placées, pastille remise à 0 |
| Karim répond | ✅ sa réponse apparaît chez Emili **sans recharger, 5,2 s plus tard** |
| Tom (pas ami) écrit à Emili | ✅ 403 « Vous ne pouvez écrire qu'à vos amis » |
| Karim envoie `<img src=x onerror=…><b>gras</b>` | ✅ affiché **comme du texte**, aucun code exécuté |
| Emili retire Karim de ses amis | ✅ relecture possible, plus d'écriture (403) |

<a id="profil-musicien"></a>

### Bonus — La page profil de chaque musicien

**Objectif (mon idée) :** comme sur Instagram, chaque musicien a une page
(`/musiciens/:id`) avec sa photo, son instrument, sa bio, **ses chiffres** et
**ses fichiers** (EF-05). On y arrive en cliquant sur un nom ou une photo
dans Explorer, Activité, Amis, Messages ou la page d'un fichier.

**Ce que fait l'application.**
- Les chiffres : **amis, morceaux, partitions, jams** (ses réponses + les
  réponses reçues).
- Le bon bouton selon la relation : **+ Ajouter**, **Annuler**,
  **Accepter**, **✓ Amis + 💬 Écrire**, ou **Modifier mon profil**.
- Sur « Mon profil », un lien **« Voir mon profil public »**.

**Choix importants**
- Les fichiers passent par **la même règle `visibleFilter`** : sur le profil
  d'un autre, je vois ses fichiers publics et ceux partagés avec moi. Ces
  derniers sont marqués **« 🔒 Privé · partagé avec vous »**.
- **Mon propre profil est ma vitrine** : il montre seulement mes fichiers
  **publics**, exactement comme me voit un musicien à qui je n'ai rien
  partagé. Un bandeau l'explique, et mes fichiers privés restent dans
  « Mes pistes ».
- Les chiffres ne comptent **que les fichiers montrés** : ils sont toujours
  cohérents avec la liste et ne révèlent jamais un fichier privé.

**Tests**
- Automatiques : `profiles.test.js`, `friend.service.spec.ts`,
  `musician-page.spec.ts`.
- Avec la vraie base, en appelant la route avec plusieurs comptes :

| Qui regarde | Profil de | Observé |
|---|---|---|
| Emili (amie) | Karim | ✅ 6 fichiers, dont sa reprise **privée partagée avec elle** |
| Tom (ami, sans partage) | Karim | ✅ 4 fichiers : les fichiers privés et leurs chiffres restent cachés |
| Emili | Emili | ✅ 4 morceaux, 1 partition, 2 jams : **exactement comme Tom la voit** |
| Karim (Emili lui a partagé « Mon solo ») | Emili | ✅ 5 morceaux : ses fichiers publics **+ « Mon solo »** |
| Toutes les réponses | | ✅ aucun email |

## 3. Données de démonstration et design

<a id="jeu-de-test"></a>

### Jeu de données de test (`npm run seed:demo`)

Pour tester la recherche, les filtres, les amis et la règle « qui voit
quoi » avec des données réalistes, un script relançable crée une petite
communauté :
- **7 musiciens** : le compte démo (Emili), Karim (basse), Léa (piano),
  Sarah (chant), Tom (batterie), Inès (violon) et Yanis (guitare), chacun
  avec une bio ;
- **32 fichiers** (21 publics, 11 privés), audio et PDF, 12 styles et 7
  instruments ;
- des amitiés (dont une demande reçue par Emili, à accepter en démo), des
  partages, 4 réponses, 30 activités et 9 messages (dont un non lu).

Le script supprime les données de test d'un lancement précédent, en base et
sur le disque, et ne touche jamais aux autres comptes. Pour le compte démo,
seul le nom est remis : sa photo, sa bio et son instrument ne changent pas.
Les données sont vérifiées par `seed.test.js` (partages seulement entre
amis, réponses valides, etc.).

<a id="sons"></a>

### Un vrai son pour chaque morceau

Chaque morceau de démo a un son qui correspond à son instrument, pour que
« Jouer ensemble » sonne comme un groupe :
- **20 sons générés** par `synth.js`, sans bibliothèque : guitare et basse
  (algorithme de Karplus-Strong), piano, voix, batterie. Les morceaux qui
  vont ensemble ont **le même tempo, la même tonalité et la même durée**
  (par exemple le funk en Mi mineur à 95 BPM : batterie d'Emili, basse de
  Karim, guitare de Yanis). Ils sont fabriqués par `npm run seed:demo` et ne
  pèsent rien dans le dépôt.
- **4 vrais enregistrements** libres de droits (Wikimedia Commons, licence
  vérifiée) : deux pianos (Chopin, Beethoven) et deux violons (Sarasate),
  cités dans `fichiers-audio-de-test/CREDITS.md`. Aucune chanson protégée.

**Vérification :** `synth.test.js` exige que chaque réponse dure
**exactement** autant que son morceau d'origine. Dans le navigateur, les 3
parties du funk durent 42,42 s et démarrent avec **0,002 s d'écart**.

<a id="partitions"></a>

### De vraies partitions dans les PDF

Les PDF de démo sont de vraies partitions. `score-pdf.js` est un petit moteur de gravure musicale,
écrit **sans bibliothèque**, qui dessine directement en instructions PDF :
portées, clés de sol, de fa et de percussion, armures, notes et silences,
croches ligaturées, altérations calculées selon l'armure, accords, paroles,
reprises, grande portée de piano et tablature de guitare. Les 8 partitions
(blues en La avec tablature, walking bass en clé de fa, air irlandais avec
reprises, rythme de batterie…) sont écrites pour le projet ; pour *Autumn
Leaves*, seule la grille d'accords est reprise, pas la mélodie.

**Vérification :** `score.test.js` (lecture des notes, chaque partition
tient sur une page, PDF bien formé), et chaque partition a été relue en
image.

<a id="identite-visuelle"></a>

### Identité visuelle « encre et partition »

Le design s'inspire des **illustrations à l'encre noire sur papier** (notes,
portées, silhouettes de musiciens). Tous les dessins sont **originaux**, en
SVG ou en CSS.
- **Couleurs** : encre noire, papier crème, accent sépia, petite touche de
  rouge brique, toutes en **variables CSS** dans `styles.css`.
- **Polices** : *Playfair Display* pour les titres (rappel des partitions
  anciennes) et *Figtree* pour le texte, installées par npm (aucune requête
  vers un site externe).
- **Éléments musicaux** : logo en deux croches liées, barre du haut soulignée
  par une portée, bandeaux en feuille de partition, et **cinq dessins à
  l'encre** (générés par `draw-illustrations.mjs`, avec un filtre SVG pour
  un trait fait à la main).
- **Accessibilité et mobile** : focus visible au clavier, animations coupées
  si le système le demande (`prefers-reduced-motion`), dessins décoratifs
  avec `alt=""`, mise en page vérifiée à 375 px sans défilement horizontal.

## 4. Bilan

La correspondance entre chaque consigne du TP4 et sa réalisation est dans
le [README](README.md#fonctionnalites).

<a id="tests"></a>

### Résultats des tests

| Commande | Résultat |
|---|---|
| `npm test` dans `backend` (`node --test`, sans base de données) | **162 tests réussis**, 13 fichiers |
| `npm test` dans `frontend-starter` (Vitest) | **126 tests réussis**, 17 fichiers |
| `npx ng build` | réussi |

Comme aux TP précédents, les tests backend ne dépendent pas de MongoDB : ils
vérifient les schémas avec `validateSync()`, et les routes testées répondent
avant d'interroger la base. Les tests frontend simulent l'API avec
`HttpTestingController`. Chaque mission a en plus été vérifiée dans le
navigateur, avec plusieurs comptes (voir les tableaux de la partie 2).

<a id="choix-techniques"></a>

### Choix techniques transversaux

- **Une seule règle d'accès** (`canView` / `visibleFilter` dans `access.js`),
  utilisée par le détail, le téléchargement, la recherche, les partages, le
  fil, les réponses et les profils. Quand le partage puis les réponses sont
  arrivés, il a suffi d'ajouter un cas à cette règle.
- **La logique dans des fonctions pures**, testables **sans MongoDB**.
- **Liste blanche** des champs modifiables.
- **404 plutôt que 403** pour une ressource interdite : on ne révèle pas
  qu'elle existe.
- **Pas de fichier orphelin** : un upload refusé supprime le fichier du
  disque.
- **Peu de requêtes MongoDB** : auteurs, relations et fichiers chargés en
  une requête `$in`.
- **Angular 22** : composants standalone, Signals, Reactive Forms, `@if` /
  `@for` / `@switch`, un service par domaine, succès **et** erreur traités
  pour chaque requête.

<a id="defauts-corriges"></a>

### Défauts trouvés grâce aux tests, et corrigés

| Défaut | Trouvé par | Mission |
|---|---|---|
| page blanche en ouvrant directement `/tracks/:id` (`<base href>` manquant) | test manuel | 2 |
| texte du filtre actif invisible au survol | test manuel | 2 |
| « par vous » disparaissait après une modification | test à deux comptes | 3 |
| la 6ᵉ nouveauté seule sur une ligne | test visuel | 3 |
| « Chercher » rechargeait toute la page (formulaire sans `[formGroup]`) | test manuel, puis test automatique ajouté | 4 |
| « Ma reprise🔒 privé » collé (espaces supprimés par Angular) | test automatique | 6 |
| « Privée : Moi et vous » sur son propre morceau | test manuel | 7 |
| « Mes pistes » allumé sur le fichier d'un autre musicien | test manuel | 7 |
| un titre long des Nouveautés passait sous l'étiquette « MP3 » | test visuel | finitions |
| « blues » ne trouvait pas un fichier de style Blues sans le mot dans son titre | test manuel, puis tests automatiques | finitions |
| sur téléphone, la petite portée de la barre du haut s'affichait en bas de l'écran | captures du README | finitions |
| « Ines » sans accent ne trouvait pas « Inès » | test manuel, puis tests automatiques | finitions |
