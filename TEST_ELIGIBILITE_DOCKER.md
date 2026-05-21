#  Checklist de Validation : Éligibilité du Projet Web pour Docker

Ce document sert de guide et de carnet de test pour vérifier si votre application web est prête à être déployée sur **Docker** de manière optimale, sécurisée et pérenne (objectif : 10 ans de stabilité pour 50 utilisateurs).

---

## 🛑 RÈGLE D'OR : Le Principe des 3 "I"
Avant de commencer, votre application doit tendre vers ces trois principes :
1. **Isolée :** L'application ne doit pas dépendre de configurations globales du serveur hôte.
2. **Immuable :** Le code du conteneur ne doit pas changer pendant son exécution. Si on détruit le conteneur et qu'on le recrée, l'application doit fonctionner à l'identique.
3. **Indépendante (Stateless) :** Le conteneur peut être supprimé à tout moment sans perte de données (les données vivent en dehors du conteneur).

---

## 🛠️ Partie 1 : Tests de Structure du Projet

Passez en revue les éléments suivants et cochez-les (`[x]`) si votre projet respecte le critère.

### 1. Gestion des Variables d'Environnement (Configuration)
L'application ne doit pas contenir de mots de passe, d'identifiants de base de données ou d'URLs codés en dur (*hardcoded*) dans les fichiers sources.
- [ ] **Test :** Est-ce que mon application utilise un fichier `.env` ou des variables système (ex: `process.env` en Node, `os.environ` en Python) pour se configurer ?
- *Pourquoi c'est vital pour Docker :* Permet de changer la configuration (ex: mot de passe de production) sans modifier l'image Docker.

### 2. Gestion des Fichiers et Données Persistantes
Les conteneurs Docker effacent tout leur contenu interne lors d'une mise à jour.
- [ ] **Test :** Est-ce que j'ai identifié **tous** les dossiers où l'application écrit des données (Uploads d'utilisateurs, base de données SQLite, avatars, fichiers Excel générés) ?
- [ ] **Test :** Ces dossiers peuvent-ils être déportés à l'extérieur via un volume (ex: dossier `./data` ou `./uploads`) ?
- *Pourquoi c'est vital pour Docker :* C'est la seule façon de garantir que vos données survivront pendant 10 ans.

### 3. Gestion des Fichiers de Logs
- [ ] **Test :** Est-ce que mon application écrit ses erreurs et logs sur la sortie standard (`stdout` / `stderr` ou `console.log`) plutôt que dans un fichier texte interne caché ?
- *Pourquoi c'est vital pour Docker :* Permet à Docker de centraliser les logs (`docker logs <container>`) et d'appliquer la limite de taille pour éviter de saturer le disque dur.

---

## 📦 Partie 2 : Simulation de l'Architecture (Docker Compose)

Pour valider l'implémentation sur le serveur, complétez ce tableau d'architecture cible. Chaque brique de votre application web doit devenir un conteneur indépendant.

| Composant | Technologie (Ex: Python, PostgreSQL, Nginx) | Version Fixe (Ex: 3.11, 15.3, 1.25) | Volume Persistant Requis ? (Oui/Non) |
| :--- | :--- | :--- | :--- |
| **Frontend** | | | |
| **Backend / API** | | | |
| **Base de données** | | | |
| **Tâches / Workers**| | | |

---

## 🚀 Partie 3 : Scénarios de Crash-Test (À valider mentalement ou sur banc d'essai)

Si vous répondez **OUI** à ces trois tests, votre projet est **idéal** pour Docker.

### 🔀 Test 1 : Le test du "Serveur Neuf"
> *Scénario : Le serveur physique tombe en panne au bout de 5 ans. Vous achetez un nouveau serveur vierge.*
- **Question :** Est-ce qu'il me suffit d'installer Docker, de copier mon dossier de projet (contenant le code et le fichier `docker-compose.yml`), de restaurer ma sauvegarde de base de données et de taper `docker-compose up -d` pour que tout reparte en 10 minutes ?
- [ ] **OUI** / [ ] **NON**

### 🔄 Test 2 : Le test de la Mise à Jour
> *Scénario : Vous devez corriger un bug dans le code du backend alors que 50 utilisateurs sont connectés.*
- **Question :** Puis-je recréer uniquement le conteneur du backend mis à jour sans couper ni toucher au conteneur de la base de données ?
- [ ] **OUI** / [ ] **NON**

### 🛡️ Test 3 : Le test de la Fuite de Mémoire
> *Scénario : Un script de l'application web a une fuite de mémoire et consomme de plus en plus de RAM.*
- **Question :** Est-ce que j'ai configuré Docker pour limiter ce conteneur à 2 Go de RAM maximum afin d'éviter qu'il ne fasse planter tout le système d'exploitation du serveur ?
- [ ] **OUI** / [ ] **NON**

---

## 📝 Résultat du Diagnostic

* **Entre 0 et 3 cases cochées :** ⚠️ **Risque élevé.** Le projet est conçu comme un logiciel de bureau "classique". Il faut modifier la gestion des fichiers et des configurations avant de le mettre sur Docker.
* **Entre 4 et 6 cases cochées :** ️ **En bonne voie.** Quelques ajustements sur les volumes et le fichier d'environnement sont nécessaires pour garantir une stabilité décennale.
* **7 cases et plus cochez :** 🚀 **Parfaitement Éligible !** Votre projet possède une architecture moderne adaptée à Docker. Le déploiement sur le serveur sera propre, rapide et hautement maintenable.
