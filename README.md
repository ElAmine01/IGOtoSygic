# 🚀 IGO → Sygic · Radar Converter

Convertisseur de radars IGO (`SpeedCamText.txt`) vers le format Sygic `offlinespeedcams.dat`.

🌐 **En ligne : https://elamine01.github.io/IGOtoSygic/**

> Logique de conversion basée sur [SygicOfflineSpeedcams](https://github.com/miszellek/SygicOfflineSpeedcams) par Miszel (MIT License).

## ⚡ Stack

- **100 % côté navigateur** : aucun serveur, le fichier ne quitte pas ton appareil
- **Conversion** : Web Worker + [sql.js](https://github.com/sql-js/sql.js) (SQLite en WebAssembly) pour générer le `.dat`
- **Frontend** : HTML/CSS/JS avec design cyber-minimaliste
- **Carte** : Leaflet + MarkerCluster + CartoDB Dark Matter
- **Hébergement** : GitHub Pages (branche `main`, racine)

## 🔧 Lancer en local

Le Web Worker ne marche pas en ouvrant `index.html` directement (`file://`). Il faut un petit serveur statique :

```bash
python -m http.server 8000
```

Puis ouvre **http://localhost:8000**

## 📁 Structure

```
├── index.html      # Page unique (convertisseur + carte)
├── .nojekyll       # Sert les fichiers tels quels sur GitHub Pages
├── static/
│   ├── css/
│   │   ├── index.css      # Styles principaux
│   │   └── map.css        # Styles de la carte
│   └── js/
│       ├── index.js       # Interface, upload, téléchargement
│       ├── converter-worker.js   # Conversion IGO → Sygic (Web Worker + sql.js)
│       └── map.js  # Affichage des radars sur la carte
└── assets/  # Icônes Sygic & logos
```

## 🚢 Déploiement

Chaque `git push` sur `main` met automatiquement à jour le site GitHub Pages.

## 📜 Crédits

- Logique de conversion : [Miszel](https://github.com/miszellek/SygicOfflineSpeedcams) (MIT License)
