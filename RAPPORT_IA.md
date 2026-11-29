# Rapport d’usage de l’IA — Jam Club (mini-projet TP 4 à 6)

Étudiante : Emili MERAHI

Ce rapport raconte comment j'ai mené le projet Jam Club **avec un assistant
IA** : ce que je lui ai demandé, les choix que j'ai faits, ce que j'ai refusé,
et comment j'ai vérifié son travail. Le détail technique (cahier des charges,
réalisation, tests) est dans [REPORT.md](REPORT.md), et chaque route de l'API
dans [API_CONTRACT.md](API_CONTRACT.md).

---

## Ma façon de travailler avec l'IA

- **Outil :** Claude Code (application de bureau Claude), modèle Claude
  Opus 5.5. Il peut lire et modifier le projet, lancer les tests et ouvrir
  l'application dans un navigateur.
- **Une mission à la fois.** Je découpais le travail en missions courtes.
  Pour chacune, je donnais un objectif précis, les contraintes et ce qu'il
  fallait prouver.
- **Le plan d'abord.** L'assistant me proposait un plan ; je le validais ou
  je le corrigeais **avant** toute modification.
- **Je vérifie tout.** Après chaque mission, les mêmes commandes :
  `npm test` dans `backend` (`node --test`), `npm test` puis `npx ng build`
  dans `frontend-starter` (Vitest et build Angular). Puis des essais dans le
  navigateur avec **plusieurs comptes** (un fichier privé
  doit vraiment être invisible pour un autre musicien).
- **Je garde la main.** Les commits git, c'est moi. L'assistant suit les
  consignes du projet (`CLAUDE.md`, `AGENTS.md`, `best-practices.md`).
- **Sécurité :** aucun secret transmis. Le fichier `backend/.env` n'a jamais
  été affiché ; seuls des comptes **de test** ont été utilisés.

---

## Étape 0 — Choix du thème et cadrage

- **Objectif :** discuter avec l'IA des fonctionnalités, des interfaces, de
  l'implémentation et du découpage **avant** de coder, comme le demande le
  TP4.
- **Prompt :**
  > Tu es mon assistant pour le mini-projet du TP4 (Angular 22 + Express /
  > MongoDB). Lis les slides du TP4 jointes, le README, le sujet du TP1
  > (vision du cours) et `CONSEILS_POUR_UTIISER_ASSISTANT_AI.md`, puis analyse
  > le code existant **sans le modifier**. Propose-moi 3 ou 4 thèmes. Pour
  > chacun, indique comment il couvre **chaque** exigence de la slide
  > « Fichiers publics / privés », ce qu'il réutilise du prototype et sa
  > difficulté. Recommande un thème, puis détaille pour celui-ci les
  > fonctionnalités, les écrans, les choix techniques et un découpage en
  > missions testables. Attends ma validation avant de coder.
- **Mes choix :** j'ai comparé plusieurs thèmes (carnets de voyage, capsule
  temporelle, carte sonore, blind test, réseau de musiciens). J'ai d'abord
  commencé un thème de voyage, puis j'ai choisi **Jam Club**, le réseau de
  musiciens. Les raisons sont dans le
  [cahier des charges](REPORT.md#cahier-des-charges) (partie 1.2).
- **Écartés :** un jeu (éloigné du partage de fichiers, et copier un jeu
  existant pose un problème de droits) ; la réservation de séjours (hors
  sujet).
- **Résultat :** le cahier des charges, en partie 1 du [REPORT](REPORT.md).

---

## Mission 1 — Profil du musicien

- **Objectif :** photo, bio et instrument (EF-01 à EF-04).
- **Prompt :**
  > Mission 1 de Jam Club : le profil du musicien. Lis `CLAUDE.md`,
  > `AGENTS.md`, `best-practices.md` et `API_CONTRACT.md` dans `backend/` et
  > `frontend-starter/`. Le backend gère déjà la photo et la bio : remplace les
  > rôles de l'ancien thème par un **instrument** (liste fermée), valide
  > `PUT /api/users/me` côté serveur avec une **liste blanche** (name, bio,
  > instrument) **avant** d'interroger MongoDB, puis fais la page profil
  > Angular (photo, bio avec compteur, instrument). Ajoute des tests
  > `node --test` sans MongoDB et des tests Vitest, mets à jour
  > `API_CONTRACT.md`, lance tests et build, et ne cache aucune erreur.
- **Mes choix :** j'ai validé un plan en 7 étapes (modèle, validation,
  routes, page, tests, contrat d'API, navigateur) et la **liste blanche** :
  personne ne peut changer son email par cette route.
- **Vérifié (onglet Network) :** `PUT /api/users/me` → 200 ; envoi de la photo → 200 ; photo
  affichée → 200. 18 tests backend, 21 tests frontend, build.
- **Fichiers consultés et modifiés :** `models/User.js`, `profile-changes.js`, `app.js`,
  `profile-page`, `auth.service.ts`, `profile.test.js`.

---

## Design — identité visuelle

- **Prompt :**
  > Propose une identité visuelle cohérente avec le thème musical
  > (couleurs, typographie, éléments décoratifs) et applique-la à toutes les
  > pages existantes, sans changer leur logique. Utilise des variables CSS,
  > uniquement des polices installées par npm (aucune requête externe),
  > respecte l'accessibilité (focus visible, `prefers-reduced-motion`) et
  > vérifie l'affichage sur mobile (375 px). Montre-moi le résultat page par
  > page dans le navigateur.
- **Puis, avec mes images d'inspiration :**
  > Voici des images d'inspiration (encre noire sur papier, notes et
  > portées). Refais l'identité visuelle de Jam Club dans cet esprit, sans
  > copier ces images : dessins originaux en SVG ou CSS. Change seulement le
  > CSS et les décors, pas la logique ni les tests. Vérifie chaque page en
  > grand écran et à 375 px.
- **Ce que j'ai dû corriger :** la première version ne reprenait que les
  couleurs. J'ai redemandé **de vrais dessins à l'encre** (femme de profil,
  chef d'orchestre, trio de jazz, clé de sol, cœur et guitare), je les ai
  regardés un par un, et j'ai fait refaire les deux qui étaient ratés.
- **Vérifié :** chaque page en grand écran et sur téléphone ; un débordement
  sur mobile a été trouvé en mesurant la page. Détail :
  [Identité visuelle](REPORT.md#identite-visuelle).

---

## Mission 2 — Fichiers enrichis

- **Objectif :** partitions PDF, style, instrument, description, page d'un
  fichier (EF-10 à EF-14).
- **Prompt :**
  > Mission 2 : accepte les partitions **PDF** en plus de l'audio, ajoute
  > style, instrument et description à un fichier, et crée une **page
  > détail** (`/tracks/:id`) avec lecteur ou partition, téléchargement,
  > modification et suppression. Le type (audio/pdf) doit être **calculé par
  > le serveur**. Si les informations sont invalides, supprime le fichier
  > déjà écrit sur le disque. Garde la compatibilité avec le champ `audio` et
  > la route `/audio` des TP1-3. Tests, contrat d'API, et vérification dans le
  > navigateur avec un vrai PDF.
- **Mes choix :** j'ai accepté que le serveur décide du type (on ne fait pas
  confiance au navigateur), et que l'ancienne route reste compatible.
- **Erreurs trouvées en testant :** une **page blanche** en ouvrant
  directement l'adresse d'un fichier (il manquait `<base href="/">`) ; un
  texte invisible au survol. Corrigés.
- **Vérifié (onglet Network) :** `POST /api/tracks` → 201 ; `GET /api/tracks/:id/file` → 200 ;
  `PUT` → 200 ; `DELETE` → 204. 35 tests backend, 37 frontend, build.
- **Fichiers consultés et modifiés :** `models/Track.js`, `track-metadata.js`, `app.js`,
  `index.html`, `track.service.ts`, `tracks-page`, `track-detail-page`,
  `tracks.test.js`.

---

## Mission 3 — Public / privé, recherche, nouveautés

- **Objectif :** EF-20 à EF-24.
- **Prompt :**
  > Mission 3 : un fichier est privé par défaut, et l'auteur peut le rendre
  > public. Centralise la règle « qui voit quoi » dans **un seul module de
  > fonctions pures** (`canView`, `canManage`, et la même règle en filtre
  > MongoDB pour la recherche), et utilise-le dans **toutes** les routes de
  > lecture. Ajoute une recherche paginée et les « Nouveautés ». Teste **avec
  > deux comptes** que le fichier privé de l'un est invisible pour l'autre,
  > même par son adresse directe.
- **Mes choix :** une **seule règle d'accès** pour tout le projet. Refusé :
  répondre **403** sur un fichier privé ; retenu **404**, pour ne même pas
  révéler qu'il existe.
- **Erreur trouvée avec deux comptes :** la mention « par vous »
  disparaissait après une modification. Corrigée.
- **Vérifié (onglet Network) :** `GET /api/search` et `GET /api/recent`
  → 200 ; avec un deuxième compte (Karim), `GET /api/tracks/:id` sur le
  fichier privé d'Emili → **404**, même en tapant son adresse. 53 tests backend, 51 frontend.
- **Fichiers consultés et modifiés :** `access.js`, `search.js`, `app.js`, `explore-page`,
  `routes.ts`, `visibility.test.js`.

### Données de démonstration

- **Prompt :**
  > Écris un script **rejouable** (`npm run seed:demo`) qui crée des comptes
  > de test et des fichiers variés (public / privé, audio / PDF, styles et
  > instruments). Il doit remplacer **uniquement** ses propres données.
  > Sépare les données dans un module testé, et vérifie la recherche et la
  > règle d'accès avec plusieurs comptes.
- **Résultat :** 7 musiciens et 32 fichiers, enrichis au fil des missions
  (amis, partages, réponses, activité, messages).

---

## Mission 4 — Les amis

- **Objectif :** EF-30 à EF-34.
- **Prompt :**
  > Mission 4 : amis. Une seule relation possible entre deux musiciens, seul
  > le **destinataire** accepte, une demande croisée crée l'amitié
  > automatiquement, et l'email n'est jamais renvoyé. Page Amis avec trois
  > onglets et une pastille des demandes reçues. Teste les cas d'abus avec
  > plusieurs comptes : accepter sa propre demande, accepter la demande d'un
  > autre, doublon.
- **Erreur trouvée en testant :** cliquer sur « Chercher » **rechargeait
  toute la page** (formulaire mal relié à Angular). Les tests automatiques
  ne le voyaient pas : j'ai fait ajouter un test qui soumet vraiment le
  formulaire, puis vérifier tous les autres formulaires.
- **Vérifié (onglet Network) :** `POST /api/friends/requests` → 201 ; acceptation → 200 ;
  retrait d'un ami → 204. 80 tests backend, 67 frontend.
- **Fichiers consultés et modifiés :** `models/Friendship.js`, `friends.js`, `app.js`,
  `friends-page`, `friend.service.ts`, `friends.test.js`.

---

## Mission 5 — Partage et arrêt du partage

- **Objectif :** EF-40 à EF-43, une demande explicite du prof.
- **Prompt :**
  > Mission 5 : un fichier privé peut être partagé avec des **amis**, et
  > l'auteur peut **arrêter le partage** à tout moment. Ajoute ce cas à la
  > règle `canView` existante, sans modifier les autres routes, et explique
  > pourquoi c'est possible. Seul l'auteur gère les partages. Supprimer un ami
  > retire les partages dans les deux sens. Onglet « Partagés avec moi ».
  > **Prouve** dans le navigateur que l'ami a accès (200), puis ne l'a plus
  > juste après le retrait (404).
- **Mes choix (en fin de projet) :** j'ai refusé de prévenir l'ami quand son
  accès est retiré, et de montrer les fichiers privés des amis avec un
  cadenas : un fichier non partagé reste **invisible**, comme sur Google
  Drive.
- **Vérifié (onglet Network) :** partage `PUT …/shares/:userId` → 200 ; l'ami ouvre le
  fichier → **200**, puis **404 juste après** « Retirer l'accès ».
  93 tests backend, 76 frontend.
- **Fichiers consultés et modifiés :** `access.js`, `models/Track.js`, `app.js`,
  `track-detail-page`, `tracks-page`, `track.service.ts`, `shares.test.js`.

---

## Mission 6 — Fil d'activité

- **Objectif :** EF-50 à EF-52.
- **Prompt :**
  > Mission 6 : fil d'activité des amis (fichiers publiés, fichiers partagés
  > avec moi, nouvelles amitiés). Enregistre de simples « faits », et décide
  > **au moment de la lecture** qui peut les voir, en réutilisant `canView` :
  > un fichier redevenu privé, supprimé ou dont le partage est arrêté doit
  > disparaître du fil. Teste en direct avec plusieurs comptes.
- **Erreur trouvée par un test :** un texte collé (« Ma reprise🔒 privé »).
  Corrigé.
- **Vérifié (onglet Network) :** `GET /api/feed` → 200 ; un fichier repassé en privé
  disparaît bien du fil des amis. 105 tests backend, 85 frontend.
- **Fichiers consultés et modifiés :** `models/Activity.js`, `activity.js`, `app.js`,
  `feed-page`, `activity.service.ts`, `activity.test.js`.

---

## Mission 7 — Répondre à un morceau et jouer ensemble

- **Objectif :** EF-60 à EF-63, la fonctionnalité originale de Jam Club.
- **Prompt :**
  > Mission 7 : un musicien répond à un morceau qu'il peut voir avec son
  > enregistrement **audio**. Un seul niveau de réponse, et l'auteur
  > d'origine peut toujours écouter la réponse. Crée un **composant séparé**
  > pour la liste des réponses et la lecture **synchronisée** (« Jouer
  > ensemble »). Mesure dans le navigateur l'écart entre les pistes.
- **Erreurs trouvées en testant :** deux libellés incorrects (« Moi et
  vous » sur son propre morceau, « Mes pistes » allumé sur le fichier d'un
  autre). Corrigés.
- **Vérifié (onglet Network) :** `POST /api/tracks` avec `replyTo` → 201 ;
  `GET /api/tracks/:id/replies` → 200 ; les 3 pistes démarrent au même
  instant (**0,000 s** d'écart). 118 tests backend, 93 frontend.
- **Fichiers consultés et modifiés :** `replies.js`, `models/Track.js`, `app.js`, `jam-panel`,
  `track-detail-page`, `replies.test.js`.

---

## Mission 8 (bonus) — Messagerie

- **Objectif :** EF-70 à EF-73.
- **Prompt :**
  > Mission 8 (bonus) : messagerie privée **entre deux amis seulement**.
  > Messages non lus par discussion et en total (pastille), relecture
  > possible après la fin d'une amitié mais plus d'envoi. Pas de WebSocket :
  > interroge le serveur toutes les 5 s, et justifie ce choix. Vérifie qu'un
  > message contenant du HTML s'affiche comme du texte. Teste à deux comptes
  > que le message de l'un apparaît chez l'autre **sans recharger**.
- **Mes choix :** la faire **après** les missions obligatoires, **à deux
  seulement** (pas de groupes) ; écarter le **WebSocket** au profit d'une
  interrogation régulière (polling), plus simple et suffisante ici.
- **Vérifié (onglet Network) :** `POST /api/messages/:userId` → 201 ;
  `GET /api/messages/:userId?after=…` repart toutes les 5 s, et le message
  de Karim apparaît chez Emili en **5,2 s** sans recharger ; un musicien qui
  n'est pas ami → **403** ; un message contenant du HTML s'affiche comme du texte. Un cas
  sans test (session expirée) a été repéré : j'ai fait ajouter deux tests.
  132 tests backend, 108 frontend.
- **Fichiers consultés et modifiés :** `models/Conversation.js`, `models/Message.js`,
  `messages.js`, `app.js`, `messages-page`, `message.service.ts`,
  `messages.test.js`.

---

## Améliorations après les missions

### Vraies partitions

- **Ce que j'ai remarqué :** les PDF de démonstration n'étaient que du
  texte, pas de vraies partitions.
- **Prompt :**
  > Remplace les PDF de démonstration par de vraies partitions : portées,
  > clés, armure, notes, accords, paroles, tablature pour la guitare, grande
  > portée pour le piano. Sans nouvelle dépendance, sans mélodie protégée.
  > Montre-moi chaque partition en image avant de l'intégrer, et ajoute des
  > tests.
- **Mes choix :** pour *Autumn Leaves*, seulement la grille d'accords (la
  mélodie est protégée). Détail : [De vraies partitions](REPORT.md#partitions).

### Recherche « blues »

- **Ce que j'ai remarqué en testant :** des fichiers qui n'étaient pas du
  blues apparaissaient.
- **Prompt :**
  > En cherchant « blues » dans Explorer, je n'obtiens pas seulement des
  > fichiers de style Blues. Reproduis la recherche, regarde la requête et la
  > réponse de l'API, et explique pourquoi chaque résultat apparaît. Si c'est
  > un vrai défaut, corrige-le côté serveur, avec des tests.
- **Résultat :** un vrai défaut (un fichier de style Blues sans le mot dans
  son titre était introuvable), corrigé avec 3 tests.
- **Accents :** « Ines » ne trouvait pas « Inès » ; les deux recherches sont
  devenues insensibles aux accents (2 tests, vérifié dans la vraie base).

### README et pastille « Activité »

- **README** refait (bannière, captures, « où trouver quoi ») ; les captures
  ont révélé un défaut sur téléphone, corrigé.
- **Notifications :** j'ai écarté un système complet (trop risqué avant le
  rendu) et choisi une simple **pastille « Activité »** côté Angular.

### Un vrai son pour chaque morceau

- **Ce que j'ai remarqué :** tous les morceaux de démo avaient le même son.
- **Prompt :**
  > Donne à chaque morceau de démo un son qui correspond à son instrument.
  > Cherche des enregistrements libres de droits pour les solos, en vérifiant
  > la licence de chacun, et montre-moi la liste avant de télécharger. Pour
  > les morceaux qui jouent ensemble, même tempo et même tonalité. Aucune
  > chanson protégée.
- **Mes choix :** pas de chanson protégée ; j'ai validé la liste des **4 vrais
  enregistrements** avant le téléchargement, et **validé les sons à
  l'oreille** (l'assistant ne peut pas écouter).
- **Vérifié :** « Jouer ensemble » lance les parties avec 0,002 s d'écart.
  Détail : [Un vrai son pour chaque morceau](REPORT.md#sons).

### Page profil de chaque musicien

- **Mon idée :** des profils avec des chiffres, comme sur Instagram. Parmi
  les idées proposées (annonce « Je cherche… », badges, morceau épinglé), j'ai
  choisi **une page profil par musicien**, plus simple à montrer et à tester.
- **Prompt :**
  > Ajoute une page profil pour chaque musicien, comme sur Instagram : photo,
  > instrument, bio, le nombre d'amis, de morceaux, de partitions et de jams,
  > puis ses fichiers. On y arrive en cliquant sur un nom. Il ne doit voir que
  > les fichiers qu'il a le droit de voir, et jamais l'email. Enrichis aussi
  > les bios des musiciens de démo.
- **Mes choix :**
  - « amis » plutôt qu'« abonnés », et des chiffres qui ne comptent que les
    fichiers visibles ;
  - **refusé** : montrer les fichiers privés non partagés avec un cadenas
    (ce serait révéler leur titre) ;
  - **mon** profil public est une vitrine : seulement mes fichiers publics,
    pour que je voie les mêmes chiffres que les autres.
- **Vérifié (onglet Network) :** `GET /api/users/:id/profile` → 200 ;
  identifiant mal formé → 404. Avec la vraie base : Tom voit moins de
  fichiers de Karim qu'Emili, à qui il en a partagé un.
- **Fichiers consultés et modifiés :** `profiles.js` (nouveau), `app.js`, `musician-page`
  (nouveau), `friend.service.ts`, `routes.ts`, `seed-data.js`,
  `profiles.test.js` et `musician-page.spec.ts` (nouveaux).

---

## Bilan

### Ce qui a bien marché

- **Cadrer avant de coder :** le plan en 8 missions, validé au départ, a été
  suivi jusqu'au bout.
- **Tester avec plusieurs comptes, dans le navigateur :** c'est ainsi que
  la plupart des défauts ont été trouvés, alors que les tests unitaires ne
  les voyaient pas ([défauts corrigés](REPORT.md#defauts-corriges)).
- **Des demandes précises :** objectif, contraintes et preuve attendue. Plus
  le prompt est précis, moins il faut corriger ensuite.

### Ce que j'ai dû surveiller

- **L'IA peut se tromper.** Elle a cru à un bug sur les erreurs 401, puis a
  reconnu son erreur après vérification ; sa première version du design ne
  correspondait pas à ce que je voulais. Je relis donc les explications, pas
  seulement le résultat.
- **Les actions sur les données.** Une fois, l'assistant a relancé le script
  de démonstration sans me prévenir, ce qui a effacé mes essais (une
  demande d'ami acceptée, des messages). Depuis, il doit me demander avant.
- **Le droit d'auteur :** pas de chanson, de mélodie ni d'image protégée.
  J'ai refusé de copier des œuvres connues.

### Ce que je sais expliquer

- Pourquoi la règle « qui voit quoi » est dans **un seul fichier**
  (`access.js`), et comment la même règle vérifie un fichier (`canView`) et
  filtre une recherche MongoDB (`visibleFilter`).
- Pourquoi répondre **404** et pas 403 sur une ressource interdite.
- Pourquoi **toujours valider côté serveur**, même si Angular valide déjà.
- Le trajet d'un upload : `FormData` → Multer → disque → validation →
  MongoDB, et pourquoi supprimer le fichier si la validation échoue.
- Pourquoi les fichiers privés sont chargés en `Blob` avec le JWT.
- La différence entre le **polling** et un **WebSocket**.
- Pourquoi `{{ }}` protège contre l'injection de HTML (XSS).
- Le rôle des Signals (`signal`, `computed`, `effect`) dans les composants.
- Pourquoi les tests backend n'ont pas besoin de MongoDB (fonctions pures).
