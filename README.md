# ✦ SAVANÉ IA

**SAVANÉ IA** est un assistant intelligent créé par **MADO**. Cette première version propose une interface de discussion moderne, un assistant multilingue propulsé par Gemini, l'historique local des conversations et l'analyse d'images.

## Fonctionnalités

- Chat IA en français et dans plusieurs langues.
- Aide à l'apprentissage, à la rédaction, aux idées et à la programmation.
- Analyse d'images PNG, JPG et WEBP.
- Historique des conversations enregistré dans le navigateur.
- Interface responsive mobile/ordinateur.
- Thème sombre et clair.
- Clé API conservée côté serveur (jamais dans le navigateur).
- Limitation de débit sur l'API.

## Lancer dans Termux ou sur un ordinateur

Prérequis : Node.js 20 ou supérieur.

```bash
git clone https://github.com/madotresor587-pixel/savan-IA-.git
cd savan-IA-
npm install
cp .env.example .env
```

Ouvre le fichier `.env` et ajoute ta clé API Gemini dans `GEMINI_API_KEY`, puis lance :

```bash
npm start
```

Ouvre ensuite **http://localhost:3000** dans ton navigateur.

## Configuration

- `GEMINI_API_KEY` : clé API Gemini requise.
- `GEMINI_MODEL` : modèle Gemini (par défaut `gemini-2.5-flash`).
- `PORT` : port HTTP (par défaut `3000`).

Ne publie jamais ton fichier `.env` ou ta clé API. Le fichier `.env.example` ne contient aucun secret.

## Structure

```
savan-IA-/
├── public/
│   ├── index.html
│   ├── style.css
│   └── app.js
├── .env.example
├── .gitignore
├── package.json
├── server.js
└── README.md
```

## À propos

Nom : **SAVANÉ IA**  
Créateur : **MADO**  
Version : **1.0.0**

Cette version est une base fonctionnelle extensible. La génération d'images, la voix, les comptes utilisateurs et l'application Android APK nécessitent des intégrations et étapes supplémentaires.
