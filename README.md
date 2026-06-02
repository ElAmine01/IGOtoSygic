# 🚀 IGO → Sygic · Radar Converter

Convertisseur de radars IGO vers le format Sygic `offlinespeedcams.dat`.

> Logique de conversion basée sur [SygicOfflineSpeedcams](https://github.com/miszellek/SygicOfflineSpeedcams) par Miszel (MIT License).

## ⚡ Stack

- **Backend** : Flask (Python 3)
- **Conversion** : `offlinespeedcams.py` (original Miszel — parsing CSV + SQLite `.dat`)
- **Frontend** : HTML/CSS/JS avec design cyber-minimaliste
- **Carte** : Leaflet + CartoDB Dark Matter

## 🔧 Installation

```bash
pip install -r requirements.txt
python flask_app.py
```

Le serveur tourne sur **http://localhost:5000**

## 📁 Structure

```
├── flask_app.py              # Point d'entrée Flask
├── offlinespeedcams.py       # Logique de conversion (Miszel, MIT)
├── app/
│   ├── __init__.py           # Factory Flask
│   ├── config.py             # Configuration
│   ├── constants.py          # Mapping IGO → Sygic
│   ├── routes.py             # Endpoints (/, /convert, /download, /view-map)
│   └── services/
│       └── conversion_service.py  # Service de conversion
├── templates/
│   ├── index.html            # Page principale
│   └── map.html              # Visualisation carte
├── static/
│   ├── css/                  # Styles
│   └── js/                   # Scripts client
└── assets/                   # Icônes Sygic & logos
```

## 📜 Crédits

- Logique de conversion : [Miszel](https://github.com/miszellek/SygicOfflineSpeedcams) (MIT License)
