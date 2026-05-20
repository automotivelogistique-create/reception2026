# ReceptionPro - Pointage & Controle Qualite

Application de gestion de receptions et livraisons avec base de donnees PostgreSQL.

## Architecture

- **Frontend**: React 19 + Vite 6 + Tailwind CSS
- **Backend**: Python FastAPI + SQLAlchemy (async)
- **Base de donnees**: PostgreSQL 16 (via Docker)
- **Authentification**: JWT tokens

## Pre-requis

- Node.js 18+
- Python 3.11+
- Docker + Docker Compose

## Installation

### 1. Base de donnees (Docker)

```bash
docker compose up -d
```

### 2. Backend Python

```bash
cd backend
python -m venv venv
source venv/bin/activate  # Windows: venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

### 3. Frontend

```bash
npm install
npm run dev
```

L'application est accessible sur http://localhost:3000

## Comptes par defaut

| Utilisateur | Mot de passe | Role |
|-------------|-------------|------|
| Magasinier | 1234 | Magasinier |
| Superviseur | 1234 | Superviseur |
| Admin | admin | Administrateur |

## API

Documentation Swagger: http://localhost:8000/docs

Endpoints principaux:
- `POST /api/auth/login` - Authentification
- `GET/POST /api/sessions` - Sessions
- `GET/POST /api/articles` - Articles
- `GET/POST /api/clients` - Clients
- `GET/POST /api/suppliers` - Fournisseurs
- `GET/PUT /api/config` - Configuration
- `GET /api/dashboard/stats` - Statistiques
- `GET /api/reports/{id}` - Generation de rapports

## Variables d'environnement

### .env (racine)
```
VITE_API_URL=http://localhost:8000
```

### backend/.env
```
DATABASE_URL=postgresql+asyncpg://logistique:logistique_pass@localhost:5432/logistique_db
SECRET_KEY=change_this_to_a_random_secret_key_in_production
ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=480
```

## Changements majeurs

- **Suppression de GEMINI**: Generation de rapports locale via template (zero dependance IA)
- **PostgreSQL**: Persistance complete des sessions, scans, articles, clients, fournisseurs
- **JWT Auth**: Authentification securisee via backend
- **API REST**: Communication frontend/backend via API
