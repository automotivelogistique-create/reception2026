# Projet Logistique - Application de Pointage & Réconciliation

## Vue d'ensemble
Application full-stack de gestion logistique pour le pointage de produits finis, la réconciliation en temps réel et le pilotage par indicateurs. Conçue pour les entrepôts et les lignes de production, elle remplace les feuilles de calcul papier et les tableaux Excel par un outil temps réel, multi-utilisateur, déployé sur Docker.

## Stack Technique
| Couche | Technologie |
|--------|-------------|
| Frontend | React 19, TypeScript 5.8, Vite 6 |
| UI | Tailwind CSS (compilation locale), Lucide Icons, Recharts |
| Backend | Python 3.12, FastAPI, Uvicorn |
| Base de données | PostgreSQL 16 (asyncpg + SQLAlchemy 2.0 async) |
| Authentification | JWT (python-jose) + bcrypt (passlib) |
| Temps réel | Server-Sent Events (SSE) |
| Reverse proxy | Nginx (alpine) |
| Conteneurisation | Docker + Docker Compose |
| Migrations | Alembic |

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

## Fonctionnalités principales

### 1. Réception Quantitative
- **Scan de codes-barres** — saisie rapide avec quantité, palette, opérateur
- **Réconciliation automatique** — rapprochement entre quantités attendues et scannées
- **Correction de quantité** — ajustement manuel avec source `CORRECTION` tracée
- **Gestion de palettes** — filtration et suivi par palette (mode Livraison)

### 2. Réception Qualitative (Contrôle Qualité - QC)
- **Déclenchement du QC manuel** via bouton dédié
- **Saisie du résultat QC** : accepté / refusé, type de non-conformité, décision de disposition
- **Gestion des quantités détaillées du QC** :
  - `conforming_quantity` : quantité validée conforme
  - `non_conforming_quantity` : quantité détaillée rejetée
  - `rejected_quantity` : champ hérité pour compatibilité
- **Liste rouge qualité** — suivi des articles à risque avec compteur de succès consécutifs
- **Tableau de bord qualité** — taux de conformité, répartition des non-conformités, évolution temporelle

### 3. Fonctionnalités transversales
- **Tableau de bord KPI** — progression, anomalies, palettes, statistiques en temps réel
- **Widgets personnalisables** — graphiques par fournisseur, date, statut (barres, lignes, camembert, scorecard)
- **Formules KPI sur mesure** — constructeur de formules avec variables système
- **Rapports d'écart** — génération locale de rapports texte ou export Excel
- **Contrôle d'accès (RBAC)** — 4 rôles : Administrateur, Superviseur, Magasinier, Portail
- **Droits fins** — 18 fonctionnalités configurables par rôle avec guards frontend + backend
- **Sécurité API** — tous les endpoints protégés par authentification JWT + vérification dynamique des droits en base de données
- **Synchronisation temps réel (SSE)** — modifications visibles instantanément entre tous les utilisateurs connectés (sessions, droits, configuration)
- **File de mutation avec rollback** — optimiste UI + retry + rollback en cas d'échec API, avec gestion spéciale des erreurs d'authentification (pas de retry, message clair)
- **Notifications toast** — retours utilisateur non-bloquants (succès, erreur, avertissement)
- **Session automatique** — interception 401 globale : effacement du token et redirection vers l'écran de connexion en cas d'expiration
- **Export Excel** — rapport d'écart au format `.xlsx`
- **Gestion de la base articles / clients / fournisseurs** — CRUD complet
- **Sauvegarde automatisée** — backup quotidien de la base PostgreSQL avec rétention 7 jours

## Workflow de réception (quantitatif + qualitatif)

```mermaid
flowchart TD
    A[Début - Création session] --> B[Phase Quantitative - Scan & Réconciliation]
    B --> C{Écart détecté ?}
    C -->|Oui| D[Gestion des écarts & corrections manuelles]
    C -->|Non| E[QC requis ?]
    E -->|Oui| F[Phase Qualitative - Contrôle QC]
    E -->|Non| G[Clôture session]
    F --> H[Saisie résultat QC : Accepté/Refusé]
    H --> I[Enregistrement quantités conformes / non-conformes]
    I --> B
    D --> B
    B --> E
    E -->|Non| G
    G --> J[Fin - Mise à jour stocks + notification]
```

### Détail des étapes

1. **Création de session** : opérateur crée une session avec référence BL, tiers, articles attendus.
2. **Phase Quantitative** : scan des articles reçus, réconciliation temps réel, détection d'écarts (manquant/surplus/partiel).
3. **Détection d'écarts** : si écart => correction manuelle (source CORRECTION) puis retour à la phase quantitative.
4. **QC requis ?** : si contrôle qualité nécessaire => déclenchement QC manuel.
5. **Phase Qualitative** : saisie résultat QC (accepté/refusé), type de non-conformité, décision de disposition, enregistrement quantités conformes/non-conformes.
6. **Clôture session** : validation finale, génération rapport d'écart, mise à jour des stocks.
7. **Fin** : notification aux parties prenantes.

## Modèle de données (backend)

### Table `scanned_items`
| Champ | Type | Description |
|-------|------|-------------|
| id | UUID | Identifiant unique |
| session_id | UUID | FK vers sessions |
| code | String | Code article / code-barres |
| quantity | Float | Quantité totale scannée |
| designation | String | Désignation article |
| location | String | Emplacement / numéro de palette |
| palette_id | String | Identifiant palette (ex: 'QC_MANUAL' pour contrôles) |
| source | ScanSourceEnum | SCAN, MANUAL, CORRECTION, QC_MANUAL |
| qc_required | Boolean | Indique si contrôle qualité nécessaire |
| qc_status | String | pending / approved / rejected |
| non_conformity_type | String | Type de défaut constaté (ex: emballage, produit endommagé) |
| decision_type | String | Disposition : retour fournisseur, tri, rebut, dérogation |
| conforming_quantity | Float | Quantité validée conforme lors du QC |
| non_conforming_quantity | Float | Quantité détaillée rejetée lors du QC |
| rejected_quantity | Float | Champ hérité (quantité non-conforme) |
| created_at | DateTime | Timestamp création |
| updated_at | DateTime | Timestamp mise à jour |
| operator_id | UUID | FK vers utilisateur ayant effectué l'action |

### Énumérations clés
- `ScanSourceEnum`: SCAN, MANUAL, CORRECTION, QC_MANUAL
- `SessionStatusEnum`: DRAFT, VERIFIED, COMPLETED, BLOCKED
- `AppModeEnum`: RECEPTION, LIVRAISON
- `RoleEnum`: Administrateur, Superviseur, Magasinier, Portail

## API Principaux endpoints (JWT requis sauf auth)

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
| GET | `/api/articles/` | JWT | Liste articles |
| POST | `/api/articles/` | Admin | Créer article |
| GET | `/api/articles/{id}` | JWT | Détail article |
| PUT | `/api/articles/{id}` | Admin | Modifier article |
| DELETE | `/api/articles/{id}` | Admin | Supprimer article |
| (idem pour clients, fournisseurs) |

## Déploiement
### Prérequis
- Docker & Docker Compose (recommandé)
- Node.js 18+ et Python 3.12+ (développement sans Docker)

### Déploiement rapide (Docker Compose)
```bash
git clone <url-du-depot>
cd reception2026-main
docker compose up -d --build
curl http://localhost:8080/api/ready   # → {"status":"ok","database":"connected"}
# Ouvrir http://localhost:8080
```

### Utilisateurs par défaut
| Utilisateur | Mot de passe | Rôle |
|-------------|--------------|------|
| Admin | admin | Administrateur |
| Superviseur | 1234 | Superviseur |
| Magasinier | 1234 | Magasinier |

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
- [x] Ajout de 15 nouveaux guards frontend RBAC
- [x] Sécurisation des 6 endpoints backend sans authentification
- [x] Guards par onglet dans l'écran de configuration (users, system, kpis)
- [ ] Import de packing list par drag & drop PDF
- [ ] Mode hors-ligne (PWA + cache local)
- [ ] Impression d'étiquettes palette

## Licence
Projet interne — Usage confidentiel.