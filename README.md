# ✦ SAVANÉ IA

**SAVANÉ IA** est un assistant intelligent créé par **MADO**, avec une interface adaptée au téléphone et à l'ordinateur.

## Fonctionnalités disponibles

- Assistant conversationnel multilingue propulsé par Gemini.
- Analyse de photos et de documents PDF (jusqu'à 8 Mo).
- Recherche Web avec l'outil Google Search de Gemini (activation par le bouton « Recherche web »).
- Génération d'images via un modèle Gemini compatible.
- Dictée vocale via la reconnaissance vocale du navigateur.
- Lecture vocale des réponses via la synthèse vocale du navigateur.
- Historique local, thème sombre/clair et interface responsive.
- Clé API conservée côté serveur et limitation de débit.

## Installation (Termux / ordinateur)

Prérequis : Node.js 20 ou supérieur.

```bash
git clone https://github.com/madotresor587-pixel/savan-IA-.git
cd savan-IA-
npm install
cp .env.example .env
```

Ajoute ta clé API dans le fichier `.env`, puis démarre :

```bash
npm start
```

Ouvre **http://localhost:3000**.

## Configuration

- `GEMINI_API_KEY` : clé API Gemini obligatoire.
- `GEMINI_MODEL` : modèle conversationnel (défaut : `gemini-2.5-flash`).
- `GEMINI_IMAGE_MODEL` : modèle de génération d'images (défaut : `gemini-2.5-flash-image`).
- `PORT` : port du serveur (défaut : `3000`).

La disponibilité et la facturation des modèles dépendent du compte Google AI utilisé. La dictée vocale dépend du navigateur et de ses permissions. Aucun compte utilisateur ni synchronisation cloud n'est encore intégré ; l'historique reste dans le navigateur.

## Sécurité

Ne partage jamais ton fichier `.env` ni ta clé API. Le fichier `.env.example` ne contient aucun secret. Pour une mise en production publique, ajoute une authentification, une politique de confidentialité et des limites d'utilisation adaptées.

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

**Nom :** SAVANÉ IA  
**Créateur :** MADO  
**Version :** 1.1.0
