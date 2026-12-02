# Logistique — Application de Pointage & Réconciliation

Application full-stack de gestion logistique pour le pointage de produits finis, la réconciliation en temps réel et le pilotage par indicateurs. Conçue pour les entrepôts et les lignes de production, elle remplace les feuilles de calcul papier et les tableaux Excel par un outil temps réel, multi-utilisateur, déployé sur Docker.

---

## 🚀 Quick Start — Déploiement en 5 minutes

### Prérequis

- [Docker](https://docs.docker.com/get-docker/) ≥ 24.x
- [Docker Compose V2](https://docs.docker.com/compose/install/) intégré (`docker compose` — pas `docker-compose`)
- ~1 Go d'espace disque

### Lancement complet (première installation)

```bash
# 1. Cloner le projet
git clone <repo-url>
cd reception2026-main

# 2. Copier la configuration par défaut
cp .env.example .env

# 3. Construire et démarrer tous les services
docker compose up -d --build

# 4. Seed la base avec les données de démonstration
docker compose exec -T postgres psql \
  -U logistique -d logistique_db \
  -f seed_data.sql

docker compose exec -T postgres psql \
  -U logistique -d logistique_db \
  -f seed_preparation.sql
```

### Vérifier que tout tourne

```bash
# Statut des containers
docker compose ps

# Health du backend (doit retourner {"status":"ok"})
curl http://localhost:8080/api/health

# Documentation Swagger / Redoc
open http://localhost:8080/docs
open http://localhost:8080/redoc
```

### Identifiants par défaut

| Rôle | Username | Mot de passe |
|------|----------|-------------|
| Administrateur | `admin` | `admin` |
| Magasinier | `magasinier` | `1234` |
| Superviseur | `superviseur` | `1234` |

> Le compte admin est créé automatiquement au premier démarrage si la table Users est vide (via `seedAdminUser()` dans prep-backend). Pour le module Réception, utiliser `POST /api/auth/seed` avec un body JSON : `{"username":"admin","password":"admin","role":"admin"}`.

### Ports exposés

| Service | Port hôte | URL |
|---------|-----------|-----|
| Frontend (Nginx) | **8080** | http://localhost:8080 |
| Backend API (développement) | 8000 | http://localhost:8000 |
| Prep Backend (Préparation OF) | 3025 | http://localhost:3025 |

Changer le port frontend : éditer `.env` → `FRONTEND_PORT=8080` puis `docker compose up -d`.

### Commandes usuelles

```bash
# Redémarrer tout
docker compose restart

# Voir les logs combinés
docker compose logs -f

# Logs d'un service spécifique
docker compose logs -f backend
docker compose logs -f prep-backend

# Arrêter sans supprimer les données (les volumes persistent)
docker compose down

# Arrêter et tout effacer (réinitialisation complète — supprime pgdata)
docker compose down -v

# Reconstruire après modification des sources
docker compose build
docker compose up -d --no-deps backend
```

### Stack Docker

| Service | Image | Rôle |
|---------|-------|------|
| `postgres` | postgres:16-alpine | Base PostgreSQL partagée (Réception + Préparation) |
| `backend` | logistique/backend:latest | API FastAPI — module Réception/Livraison |
| `prep-backend` | logistique/prep:latest | API Node/Express — module Préparation OF |
| `nginx` | logistique/nginx:latest | Reverse proxy — sert le frontend statique + proxye les APIs |
| `backup` | postgres:16-alpine | Backup quotidien automatique (rétention 7 jours) |

### Structure des données

La base shared (`logistique_db`) contient les tables des deux modules :

- **Réception** : `users`, `role_rights`, `clients`, `suppliers`, `articles`, `sessions`, `scanned_items`, `invoice_items`, `system_config`, `custom_kpis`, `quality_red_list`
- **Préparation** : `"Users"`, `"ManufacturingOrders"`, `"Materials"`, `"Messages"`, `"AppConfig"`

Les seeds créent des données de démonstration réalistes (5 clients, 5 fournisseurs, 10 articles, 3 users préparation, 5 commandes OF avec leurs matériaux).

---

## Introduction

Cette application permet aux opérateurs de **scanner des articles** (via un lecteur de codes-barres ou une saisie manuelle), de les **réconcilier automatiquement** avec une liste de colisage (packing list), et de **visualiser en direct** les écarts, les anomalies et la progression. Elle supporte deux modes métier : **Réception** (marchandises entrantes fournisseur) et **Livraison** (expéditions client avec gestion de palettes).

### Fonctionnalités principales

- **Scan de codes-barres** — saisie rapide avec quantité, palette, opérateur
- **Réconciliation automatique** — rapprochement entre quantités attendues et scannées
- **Correction de quantité** — ajustement manuel avec source `CORRECTION` tracée
- **Gestion de palettes** — filtration et suivi par palette (mode Livraison)
- **Tableau de bord KPI** — progression, anomalies, palettes, statistiques en temps réel
- **Widgets personnalisables** — graphiques par fournisseur, date, statut (barres, lignes, camembert, scorecard)
- **Formules KPI sur mesure** — constructeur de formules avec variables système
- **Rapports d'écart** — génération locale de rapports texte ou export Excel
- **Contrôle d'accès (RBAC)** — 4 rôles : Administrateur, Superviseur, Magasinier, Portail
- **Droits fins** — 18 fonctionnalités configurables par rôle avec guards frontend + backend (créer, modifier, bloquer, exporter, importer, gérer utilisateurs, configurer, etc.)
- **Sécurité API** — tous les endpoints protégés par authentification JWT + vérification dynamique des droits en base de données
- **Synchronisation temps réel (SSE)** — modifications visibles instantanément entre tous les utilisateurs connectés (sessions, droits, configuration)
- **File de mutation avec rollback** — optimiste UI + retry + rollback en cas d'échec API, avec gestion spéciale des erreurs d'authentification (pas de retry, message clair)
- **Notifications toast** — retours utilisateur non-bloquants (succès, erreur, avertissement)
- **Session automatique** — interception 401 globale : effacement du token et redirection vers l'écran de connexion en cas d'expiration
- **Sécurité renforcée** — 8 feature_ids invalides corrigés, 15 nouveaux guards frontend, 6 endpoints backend sans auth sécurisés
- **Export Excel** — rapport d'écart au format `.xlsx`
- **Gestion de la base articles / clients / fournisseurs** — CRUD complet
- **Sauvegarde automatisée** — backup quotidien de la base PostgreSQL avec rétention 7 jours
- **Déploiement Docker** — stack complète (Nginx + API + PostgreSQL) orchestrée

---

## Stack technique

| Couche | Technologie |
|--------|-------------|
| **Frontend** | React 19, TypeScript 5.8, Vite 6 |
| **UI** | Tailwind CSS (compilation locale), Lucide Icons, Recharts |
| **Backend** | Python 3.12, FastAPI, Uvicorn |
| **Base de données** | PostgreSQL 16 (asyncpg + SQLAlchemy 2.0 async) |
| **Authentification** | JWT (python-jose) + bcrypt (passlib) |
| **Temps réel** | Server-Sent Events (SSE) |
| **Reverse proxy** | Nginx (alpine) |
| **Conteneurisation** | Docker + Docker Compose |
| **Migrations** | Alembic |

---

## Structure du projet

```
├── App.tsx                     # Composant React principal (orchestrateur)
├── AuthContext.tsx              # Contexte d'authentification (login, rôles, droits)
├── index.tsx                   # Point d'entrée React
├── types.ts                    # Types TypeScript partagés
├── vite.config.ts              # Configuration Vite
├── nginx.conf                  # Configuration Nginx (proxy inverse, SSE)
├── Dockerfile                  # Build multi-stage (Node → Nginx)
├── docker-compose.yml          # Orchestration (postgres + backend + nginx + backup)
├── deploy.sh                   # Script de déploiement one-command
├── backup.sh                   # Script de sauvegarde PostgreSQL
│
├── backend/                    # API Python FastAPI
│   ├── main.py                 # Point d'entrée FastAPI (middleware, routes, lifespan)
│   ├── auth.py                 # Logique JWT (hash, token, dépendances)
│   ├── models.py               # Modèles SQLAlchemy (8 tables)
│   ├── schemas.py              # Schémas Pydantic (requête / réponse)
│   ├── database.py             # Moteur asynchrone SQLAlchemy
│   ├── config.py               # Paramètres d'environnement (Pydantic Settings)
│   ├── requirements.txt        # Dépendances Python
│   ├── alembic/                # Scripts de migration
│   └── routes/
│       ├── auth.py             # Login / token
│       ├── sessions.py         # CRUD sessions + scans
│       ├── config.py           # Configuration système + droits
│       ├── dashboard.py        # Statistiques agrégées
│       ├── events.py           # SSE temps réel
│       ├── reports.py          # Génération de rapports
│       ├── articles.py         # CRUD articles
│       ├── clients.py          # CRUD clients
│       ├── suppliers.py        # CRUD fournisseurs
│       └── users.py            # Gestion des utilisateurs
│
├── components/                 # Composants React UI
│   ├── LoginScreen.tsx         # Écran de connexion
│   ├── ModeSelectionScreen.tsx # Choix Réception / Livraison
│   ├── MainDashboard.tsx       # Tableau de bord principal avec widgets
│   ├── BarcodeScanner.tsx      # Interface de scan code-barres
│   ├── ReconciliationTable.tsx # Tableau de réconciliation
│   ├── Toast.tsx               # Système de notifications toast
│   ├── ConfigurationScreen.tsx # Écran de configuration
│   ├── FormulaBuilder.tsx      # Constructeur de formules KPI
│   ├── WidgetBuilder.tsx       # Constructeur de widgets
│   ├── WidgetRenderer.tsx      # Rendu de widgets
│   ├── StatsCards.tsx          # Cartes KPI
│   ├── CreateReceptionModal.tsx# Création de session
│   ├── EditQuantityModal.tsx   # Correction de quantité
│   ├── ArticleDatabaseModal.tsx# Gestion base articles
│   ├── ThirdPartyModal.tsx     # Gestion clients / fournisseurs
│   ├── PackingList.tsx         # Vue packing list
│   └── ...                     # Autres composants
│
├── utils/                      # Utilitaires partagés
│   └── debounce.ts             # Fonction debounce générique (partagée SSE + AuthContext)
│
├── hooks/                      # Hooks React personnalisés
│   ├── useMutationQueue.ts     # File de mutation avec rollback + gestion erreurs d'auth
│   └── useSSE.ts               # Connexion SSE temps réel avec debounce 500ms et sécurité 15s
│
├── services/                   # Services frontend
│   ├── api.ts                  # Client API typé (fetch + JWT + retry + intercepteur 401)
│   └── reportGenerator.ts      # Générateur de rapports d'écart
│
├── dist/                       # Build de production (généré)
│   ├── index.html              # HTML compilé (CDN tailwind retiré, CSS local intégré)
│   └── assets/                 # JS + CSS compilés (hashés)
│
├── index.css                   # Point d'entrée CSS Tailwind (PostCSS, compilation locale)
├── tailwind.config.js          # Configuration Tailwind (optionnel, v4 utilise le CSS)
├── postcss.config.js           # Configuration PostCSS (tailwindcss + autoprefixer)
```

---

## Flux de travail

```mermaid
graph TB
    subgraph "Développement"
        DEV[Code source<br/>React + FastAPI] -->|npm run dev| DEV_SERVER[Vite Dev Server<br/>localhost:3000]
        DEV -->|uvicorn| API_DEV[FastAPI Dev<br/>localhost:8000]
    end

    subgraph "Build"
        DEV -->|npm run build| VITE_BUILD[Vite build<br/>TypeScript → JS]
        DEV -->|PostCSS| CSS_BUILD[Tailwind compilation locale<br/>index.css → assets/*.css]
        VITE_BUILD --> DIST[dist/<br/>index.html + assets/]
        CSS_BUILD --> DIST
        DIST --> DOCKER_BUILD[Docker build<br/>nginx image]
        API_DEV --> DOCKER_BACKEND[Docker build<br/>backend image]
    end

    subgraph "Déploiement (Docker Compose)"
        DOCKER_BUILD --> NGINX[Nginx<br/>port 8080]
        DOCKER_BACKEND --> API[FastAPI<br/>port 8000]
        NGINX -->|proxy_pass /api/| API
        API -->|asyncpg| POSTGRES[PostgreSQL 16<br/>logistique_db]
        POSTGRES --> BACKUP[Backup quotidien<br/>pg_dump → .sql.gz]
    end

    subgraph "Utilisation"
        USER1[Utilisateur A] -->|Navigateur| NGINX
        USER2[Utilisateur B] -->|Navigateur| NGINX
        NGINX -->|SSE temps réel| USER1
        NGINX -->|SSE temps réel| USER2
    end

    subgraph "Synchronisation"
        USER1 -->|scan / correction| API
        API -->|publie event SSE| SSE[EventBus]
        SSE -->|sessions_changed| USER2
        SSE -->|session_scanned| USER1
        SSE -->|config_changed| USERS[Tous les clients]
        SSE -->|rights_changed| USERS
    end
```

### Cycle de vie d'une session

```mermaid
sequenceDiagram
    participant O as Opérateur
    participant UI as Frontend React
    participant API as FastAPI
    participant DB as PostgreSQL
    participant SSE as EventBus

    O->>UI: Crée une session
    UI->>API: POST /api/sessions/
    API->>DB: INSERT session + invoice_items
    API->>SSE: publish sessions_changed
    SSE-->>UI: event: sessions_changed
    UI->>UI: refetch sessions list

    O->>UI: Scanne un article
    UI->>UI: Optimistic update (immédiat)
    UI->>API: POST /api/sessions/{id}/scans
    API->>DB: INSERT scan
    API->>SSE: publish session_scanned
    SSE-->>UI: event: session_scanned
    UI->>UI: refetch session detail
    Note over UI,API: Si API échoue → rollback + toast erreur

    O->>UI: Clôture la session
    UI->>API: PUT /api/sessions/{id} (status=COMPLETED)
    API->>DB: UPDATE session
    API->>SSE: publish sessions_changed
    SSE-->>UI: event: sessions_changed
    UI->>UI: refetch sessions list
```

---

## Guide d'installation

### Prérequis

- Docker & Docker Compose (recommandé)
- Node.js 18+ et Python 3.12+ (développement sans Docker)

### Déploiement rapide (Docker Compose)

```bash
# 1. Cloner le dépôt
git clone <url-du-depot>
cd remix_-remix_-copy-of-copy-of-réception-v2

# 2. Lancer la stack complète
docker compose up -d --build

# 3. Vérifier que tout est opérationnel
curl http://localhost:8080/api/ready
# → {"status":"ok","database":"connected"}

# 4. Ouvrir l'application
# → http://localhost:8080
```

### Développement sans Docker

```bash
# 1. Base de données (Docker uniquement)
docker compose up -d postgres

# 2. Backend
cd backend
python -m venv venv
source venv/bin/activate  # ou venv\Scripts\activate sous Windows
pip install -r requirements.txt
uvicorn main:app --host 0.0.0.0 --port 8000 --reload

# 3. Frontend (nouveau terminal)
npm ci
npm run dev
# → http://localhost:3000 (Vite proxy → /api → localhost:8000)
```

### Utilisateurs par défaut

| Utilisateur  | Mot de passe | Rôle            |
|--------------|-------------|-----------------|
| `Admin`      | `admin`     | Administrateur  |
| `Superviseur`| `1234`      | Superviseur     |
| `Magasinier` | `1234`      | Magasinier      |

### Variables d'environnement

| Variable | Description | Valeur par défaut (Docker) |
|----------|-------------|---------------------------|
| `DATABASE_URL` | Connexion PostgreSQL | `postgresql+asyncpg://logistique:logistique_pass@postgres:5432/logistique_db` |
| `JWT_SECRET` | Clé de signature JWT | `super-secret-jwt-key-change-in-production` |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | Durée de validité JWT (min) | `480` (8h) |
| `VITE_API_URL` | URL de l'API (vide = proxy Nginx) | `""` |

### Accès mobile

L'application est accessible depuis n'importe quel appareil sur le même réseau WiFi :
```
http://<ip-pc>:8080
```

Trouver l'IP locale :
```powershell
ipconfig | Select-String "IPv4.*192\.|IPv4.*10\."
```

### Sauvegarde et restauration

```bash
# Sauvegarde manuelle de la base
docker compose run backup

# Sauvegarde complète (images + DB)
# Les images sont dans docker-images/ (logistique-nginx.tar, logistique-backend.tar)
# Les dumps DB sont dans backups/
```

Restauration complète sur une nouvelle machine :
```powershell
.\restore.ps1
```

### Commandes utiles

```bash
# Voir les logs
docker compose logs -f

# Redémarrer un service spécifique
docker compose restart backend

# Sauvegarde manuelle
docker compose run backup

# Reconstruction après modification
docker compose build backend
docker compose up -d --no-deps backend
```

---

## Documentation API

Une fois le backend démarré, la documentation Swagger est disponible à :

- **Swagger UI** : `http://localhost:8080/docs`
- **Redoc** : `http://localhost:8080/redoc`

### Principaux endpoints

| Méthode | Endpoint | Auth | Description |
|---------|----------|------|-------------|
| POST | `/api/auth/login` | — | Authentification |
| POST | `/api/auth/seed` | Admin | Créer les utilisateurs par défaut |
| GET | `/api/sessions/` | JWT | Liste des sessions |
| POST | `/api/sessions/` | `create_session` | Créer une session |
| GET | `/api/sessions/{id}` | JWT | Détail d'une session |
| PUT | `/api/sessions/{id}` | `change_status` | Mettre à jour une session |
| DELETE | `/api/sessions/{id}` | `delete_session` | Supprimer une session |
| POST | `/api/sessions/{id}/scans` | `scan_items` | Ajouter un scan |
| GET | `/api/sessions/{id}/stats` | JWT | Statistiques session |
| GET | `/api/dashboard/stats` | `view_dashboard` | Statistiques tableau de bord |
| GET | `/api/config` | JWT | Configuration système |
| PUT | `/api/config` | `system_config` | Modifier configuration système |
| GET | `/api/config/rights` | JWT | Droits d'accès (RBAC) |
| PUT | `/api/config/rights` | Admin | Modifier les droits |
| GET | `/api/events` | JWT (query) | SSE temps réel |
| GET | `/api/users/` | JWT | Liste des utilisateurs |
| POST | `/api/users/` | Admin | Créer un utilisateur |
| PUT | `/api/users/{id}` | Admin | Modifier un utilisateur |
| DELETE | `/api/users/{id}` | Admin | Supprimer un utilisateur |

---

## Contexte du projet

Cette application répond au besoin d'un entrepôt logistique de **digitaliser le processus de pointage et de réconciliation** des marchandises. Avant son déploiement, les opérateurs utilisaient des feuilles papier et des tableaux Excel manuels, sources d'erreurs, de lenteurs et de pertes de données.

### Problème résolu

- **Réconciliation manuelle** : rapprochement fastidieux entre colisage papier et réception physique
- **Absence de temps réel** : les informations de scan n'étaient visibles qu'après saisie Excel
- **Multi-utilisateur impossible** : un seul opérateur pouvait travailler sur une session à la fois
- **Pas de traçabilité** : aucune historisation des corrections et des écarts
- **Rapports manuels** : génération de rapports d'anomalies chronophage

### Solution

- **Scan instantané** avec feedback visuel immédiat (optimiste UI)
- **Réconciliation automatique** entre quantités attendues et scannées, avec détection des écarts (manquant, surplus, partiel)
- **Temps réel cross-comptes** via Server-Sent Events : deux utilisateurs voient les modifications en moins d'une seconde (sessions, droits, configuration)
- **Traçabilité complète** : chaque scan et chaque correction est horodaté et signé par opérateur
- **Rapports exportables** : génération Excel et texte des écarts
- **Contrôle d'accès** par rôle / droits fins pour sécuriser les opérations critiques (blocage, validation, export) — vérifié à la fois côté frontend (rendu conditionnel `hasRight()`) et backend (`require_right()` FastAPI dependency)
- **Sécurité renforcée** : correction de 8 feature_ids invalides dans les guards existants, ajout de 15 nouveaux guards frontend, sécurisation de 6 endpoints backend qui étaient accessibles sans authentification
- **Gestion robuste des sessions** : interception automatique des tokens expirés (401) → nettoyage du localStorage + redirection vers l'écran de connexion
- **File de mutation fiable** : opérations en file d'attente avec snapshot optimiste, retry (1×), rollback immédiat et toast d'erreur clair ; les erreurs d'authentification ne sont pas retentées
- **CSS local sans CDN** : Tailwind CSS compilé via PostCSS (v4), plus de dépendance externe, build de production autonome
- **Déploiement Docker** industrialisé pour la reproductibilité et la maintenance

---

## Roadmap

- [x] Pointage et réconciliation de base
- [x] Authentification JWT + RBAC
- [x] Persistance PostgreSQL
- [x] Tableau de bord KPI avec widgets
- [x] Export Excel des rapports
- [x] Synchronisation temps réel (SSE) — sessions, droits, configuration
- [x] File de mutation avec rollback + retry + gestion erreurs d'auth
- [x] Notifications toast (succès, erreur, avertissement, info)
- [x] Intercepteur 401 global — déconnexion automatique sur token expiré
- [x] Build CSS local — suppression CDN Tailwind, compilation PostCSS v4
- [x] Graphiques stables — minHeight sur tous les ResponsiveContainer
- [x] Correction des 8 feature_ids invalides dans les guards existants
- [x] Ajout de 15 nouveaux guards frontend RBAC (création session, scan, gestion articles/clients, changement statut, export, etc.)
- [x] Sécurisation des 6 endpoints backend sans authentification (sessions, config, seed)
- [x] Guards par onglet dans l'écran de configuration (users, system, kpis)
- [ ] Import de packing list par drag & drop PDF
- [ ] Mode hors-ligne (PWA + cache local)
- [ ] Impression d'étiquettes palette

---

## Licence

Projet interne — Usage confidentiel.
