/* ═══════════════════════════════════════════════════
   IGO → SYGIC  ·  Leaflet Map Logic (SPA Mode)
   ═══════════════════════════════════════════════════ */

let mapInstance = null;
let markerClusterGroups = {};

const iconSize = [24, 24];

const typeNames = {
    0: 'Générique', 1: 'Fixe', 2: 'Feu Rouge', 3: 'Section début',
    4: 'Section fin', 5: 'Mobile', 6: 'Passage à niveau', 7: 'Tunnel',
    8: 'Feu Rouge + Vitesse', 9: 'Contrôle de distance', 10: 'Poids lourds',
    11: 'Zone de danger', 12: 'Stop', 13: 'Hôpital', 14: 'École',
    15: 'Entrée de ville', 16: 'Information'
};

const iconUrls = {
    0: "assets/Sygic-Icons/0-RADAR_SYMBOL.png",
    1: "assets/Sygic-Icons/1-RADAR_STATIC_SPEED.png",
    2: "assets/Sygic-Icons/2-RADAR_STATIC_RED_LIGHT.png",
    3: "assets/Sygic-Icons/3-RADAR_SEMIMOBILE_SPEED.png",
    4: "assets/Sygic-Icons/4-RADAR_STATIC_AVERAGE_SPEED.png",
    5: "assets/Sygic-Icons/5-RADAR_MOBILE_SPEED.png",
    6: "assets/Sygic-Icons/6-RADAR_STATIC_RED_LIGHT_SPEED.png",
    7: "assets/Sygic-Icons/7-RADAR_MOBILE_RED_LIGHT.png",
    8: "assets/Sygic-Icons/8-RADAR_MOBILE_AVERAGE_SPEED.png",
    9: "assets/Sygic-Icons/9-RADAR_FAV_COPS_PLACE.png",
    10: "assets/Sygic-Icons/10-RADAR_INFO_CAMERA.png",
    11: "assets/Sygic-Icons/11-RADAR_DANGEROUS_PLACE.png",
    12: "assets/Sygic-Icons/12-RADAR_CONGESTION.png",
    13: "assets/Sygic-Icons/13-RADAR_WEIGHT_CHECK.png",
    14: "assets/Sygic-Icons/14-RADAR_DISTANCE_CHECK.png",
    15: "assets/Sygic-Icons/15-RADAR_CLOSURE.png",
    16: "assets/Sygic-Icons/16-RADAR_SCHOOLZONE.png"
};

function initLeafletMap(points) {
    if (mapInstance) return;

    mapInstance = L.map('map').setView([46.6033, 1.8883], 6);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap'
    }).addTo(mapInstance);

    window.leafletMapInstance = mapInstance;

    loadPointsOnMap(points);
}

function loadPointsOnMap(points) {
    if (!mapInstance) return;

    // Clear previous layers
    Object.values(markerClusterGroups).forEach(group => {
        mapInstance.removeLayer(group);
    });
    markerClusterGroups = {};

    const filterDiv = document.getElementById('filters');
    if (filterDiv) {
        filterDiv.innerHTML = '<h3 class="filter-title">Filtres Radars</h3>';
    }

    if (!points || points.length === 0) return;

    points.forEach((point) => {
        const type = point[3];
        const lat = point[0] / 100000;
        const lon = point[1] / 100000;
        const speed = point[2];

        if (!markerClusterGroups[type]) {
            markerClusterGroups[type] = L.markerClusterGroup({
                showCoverageOnHover: false,
                maxClusterRadius: 40
            });
        }

        const customIcon = L.icon({
            iconUrl: iconUrls[type] || iconUrls[0],
            iconSize,
            iconAnchor: [12, 12]
        });

        const marker = L.marker([lat, lon], { icon: customIcon })
            .bindPopup(`<b>Radar ${typeNames[type] || 'Inconnu'}</b><br>Vitesse : ${speed} km/h`);

        markerClusterGroups[type].addLayer(marker);
    });

    // Populate filter panel
    const sortedTypes = Object.keys(markerClusterGroups).sort((a, b) => a - b);
    sortedTypes.forEach((type) => {
        const label = document.createElement('label');
        label.className = 'filter-item';

        const name = typeNames[type] || `Type ${type}`;

        label.innerHTML = `
            <input type="checkbox" data-type="${type}">
            <img src="${iconUrls[type] || iconUrls[0]}">
            <span>${name}</span>
        `;

        label.querySelector('input').addEventListener('change', function () {
            if (this.checked) {
                markerClusterGroups[this.dataset.type].addTo(mapInstance);
            } else {
                mapInstance.removeLayer(markerClusterGroups[this.dataset.type]);
            }
        });

        if (filterDiv) {
            filterDiv.appendChild(label);
        }
    });

    const allMarkers = [];
    Object.values(markerClusterGroups).forEach((group) => {
        group.eachLayer((layer) => {
            allMarkers.push(layer.getLatLng());
        });
    });

    if (allMarkers.length > 0) {
        mapInstance.fitBounds(L.latLngBounds(allMarkers));
    }
}
