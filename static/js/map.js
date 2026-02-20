const speedcams = JSON.parse(document.getElementById('map-speedcams').textContent);
const iconUrls = JSON.parse(document.getElementById('map-icons').textContent);

const map = L.map('map').setView([46.6033, 1.8883], 6);
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '© OpenStreetMap'
}).addTo(map);

const iconSize = [24, 24];
const clusterGroups = {};

const typeNames = {
    0: 'Générique', 1: 'Fixe', 2: 'Feu Rouge', 3: 'Section début',
    4: 'Section fin', 5: 'Mobile', 6: 'Passage à niveau', 7: 'Tunnel',
    8: 'Feu Rouge + Vitesse', 9: 'Contrôle de distance', 10: 'Poids lourds',
    11: 'Zone de danger', 12: 'Stop', 13: 'Hôpital', 14: 'École',
    15: 'Entrée de ville', 16: 'Information'
};

const typeToIconKey = {
    0: 'UE37A', 1: 'UE37B', 2: 'UE37E', 3: 'UE37B',
    4: 'UE37C', 5: 'UE37B', 6: 'UE37E', 7: 'UE37E',
    8: 'UE37C', 9: 'UE37D', 10: 'UE37A', 11: 'UE37A',
    12: 'UE37F', 13: 'UE37A', 14: 'UE37A', 15: 'UE030', 16: 'UE02E'
};

speedcams.forEach((point) => {
    const type = point[3];
    const lat = point[0] / 100000;
    const lon = point[1] / 100000;
    const speed = point[2];

    if (!clusterGroups[type]) {
        clusterGroups[type] = L.markerClusterGroup({
            showCoverageOnHover: false,
            maxClusterRadius: 40
        });
    }

    const iconKey = typeToIconKey[type] || 'UE37A';
    const customIcon = L.icon({
        iconUrl: iconUrls[iconKey],
        iconSize,
        iconAnchor: [12, 12],
        className: 'black-icon'
    });

    const marker = L.marker([lat, lon], { icon: customIcon })
        .bindPopup(`<b>Radar ${typeNames[type] || 'Inconnu'}</b><br>Vitesse : ${speed} km/h`);

    clusterGroups[type].addLayer(marker);
});

const filterDiv = document.getElementById('filters');
const sortedTypes = Object.keys(clusterGroups).sort((a, b) => a - b);

sortedTypes.forEach((type) => {
    const label = document.createElement('label');
    label.className = 'filter-item';

    const iconKey = typeToIconKey[type] || 'UE37A';
    const name = typeNames[type] || `Type ${type}`;

    label.innerHTML = `
        <input type="checkbox" data-type="${type}">
        <img src="${iconUrls[iconKey]}" class="black-icon">
        <span>${name}</span>
    `;

    label.querySelector('input').addEventListener('change', function () {
        if (this.checked) {
            clusterGroups[this.dataset.type].addTo(map);
        } else {
            map.removeLayer(clusterGroups[this.dataset.type]);
        }
    });

    filterDiv.appendChild(label);
});

const allMarkers = [];
Object.values(clusterGroups).forEach((group) => {
    group.eachLayer((layer) => allMarkers.push(layer.getLatLng()));
});

if (allMarkers.length > 0) {
    map.fitBounds(L.latLngBounds(allMarkers));
}
