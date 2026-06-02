/* ═══════════════════════════════════════════════════
   IGO → SYGIC  ·  FX Engine + Conversion Logic (SPA)
   ═══════════════════════════════════════════════════ */

/* ─── DOM refs ─── */
const fileInput        = document.getElementById('file-upload');
const uploadForm       = document.getElementById('upload-form');
const fileNameLabel    = document.getElementById('filename');
const uploadBar        = document.getElementById('upload-bar');
const uploadPct        = document.getElementById('upload-pct');
const convertBar       = document.getElementById('convert-bar');
const progressContainer = document.getElementById('progress-container');
const finalStatus      = document.getElementById('final-status');
const resultContainer  = document.getElementById('result-container');
const resultStats      = document.getElementById('result-stats');
const uploadFields     = document.getElementById('upload-fields');
const resetBtn         = document.getElementById('reset-btn');
const dropZone         = document.getElementById('drop-zone');
const card             = document.getElementById('main-card');
const cursorDot        = document.getElementById('cursor-dot');
const cursorRing       = document.getElementById('cursor-ring');
const canvas           = document.getElementById('particle-canvas');
const ctx              = canvas.getContext('2d');

// SPA view elements
const generatorView    = document.getElementById('generator-view');
const mapView          = document.getElementById('map-view');
const viewMapBtn       = document.getElementById('view-map-btn');
const mapBackBtn       = document.getElementById('map-back-btn');

// In-memory radar data cache
let currentMapPoints   = [];

const IGO_TYPES = {
    "1": "1",
    "2": "6",
    "3": "2",
    "4": "4",
    "5": "5",
    "6": "2",
    "7": "2",
    "8": "11",
    "9": "16",
    "10": "10",
    "11": "6",
    "12": "2",
    "13": "10",
    "15": "12",
    "17": "9",
    "31": "11",
};

/* ══════════════════════════════════════════
   1. CURSOR FX
   ══════════════════════════════════════════ */
let mouseX = -200, mouseY = -200;
let ringX  = -200, ringY  = -200;

document.addEventListener('mousemove', e => {
    mouseX = e.clientX;
    mouseY = e.clientY;
});

function animateCursor() {
    cursorDot.style.left  = mouseX + 'px';
    cursorDot.style.top   = mouseY + 'px';

    // Ring follows with lerp (soft lag)
    ringX += (mouseX - ringX) * 0.14;
    ringY += (mouseY - ringY) * 0.14;
    cursorRing.style.left = ringX + 'px';
    cursorRing.style.top  = ringY + 'px';

    requestAnimationFrame(animateCursor);
}
animateCursor();

/* ══════════════════════════════════════════
   2. PARTICLE TRAIL
   ══════════════════════════════════════════ */
function resizeCanvas() {
    canvas.width  = window.innerWidth;
    canvas.height = window.innerHeight;
}
resizeCanvas();
window.addEventListener('resize', resizeCanvas);

const NEON_CYAN   = 'rgba(0,245,255,';
const NEON_PURPLE = 'rgba(123,47,255,';
const particles   = [];

class Particle {
    constructor(x, y) {
        this.x    = x + (Math.random() - 0.5) * 8;
        this.y    = y + (Math.random() - 0.5) * 8;
        this.vx   = (Math.random() - 0.5) * 0.8;
        this.vy   = (Math.random() - 0.5) * 0.8 - 0.4;
        this.life = 1;
        this.decay = 0.028 + Math.random() * 0.022;
        this.r    = 1.5 + Math.random() * 2;
        this.color = Math.random() > 0.5 ? NEON_CYAN : NEON_PURPLE;
    }
    update() {
        this.x    += this.vx;
        this.y    += this.vy;
        this.life -= this.decay;
        this.r    *= 0.97;
    }
    draw() {
        ctx.beginPath();
        ctx.arc(this.x, this.y, Math.max(0, this.r), 0, Math.PI * 2);
        ctx.fillStyle = this.color + this.life.toFixed(2) + ')';
        ctx.shadowColor = this.color + '0.8)';
        ctx.shadowBlur  = 8;
        ctx.fill();
    }
}

let lastParticleTime = 0;
document.addEventListener('mousemove', e => {
    const now = Date.now();
    if (now - lastParticleTime > 22) {   // throttle ~45fps
        lastParticleTime = now;
        for (let i = 0; i < 3; i++) particles.push(new Particle(e.clientX, e.clientY));
    }
});

function renderParticles() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (let i = particles.length - 1; i >= 0; i--) {
        particles[i].update();
        particles[i].draw();
        if (particles[i].life <= 0) particles.splice(i, 1);
    }
    requestAnimationFrame(renderParticles);
}
renderParticles();

/* ══════════════════════════════════════════
   3. CARD PARALLAX (mouse tilt)
   ══════════════════════════════════════════ */
document.addEventListener('mousemove', e => {
    if (!card) return;
    const rect = card.getBoundingClientRect();
    const cx   = rect.left + rect.width  / 2;
    const cy   = rect.top  + rect.height / 2;
    const dx   = (e.clientX - cx) / (window.innerWidth  / 2);
    const dy   = (e.clientY - cy) / (window.innerHeight / 2);
    const rotX = -dy * 4;
    const rotY =  dx * 4;
    card.style.transform = `perspective(900px) rotateX(${rotX}deg) rotateY(${rotY}deg)`;
});

document.addEventListener('mouseleave', () => {
    if (card) card.style.transform = 'perspective(900px) rotateX(0deg) rotateY(0deg)';
});

/* ══════════════════════════════════════════
   4. DRAG-AND-DROP
   ══════════════════════════════════════════ */
['dragenter','dragover'].forEach(evt => {
    dropZone.addEventListener(evt, e => {
        e.preventDefault();
        dropZone.classList.add('drag-over');
    });
});

['dragleave','drop'].forEach(evt => {
    dropZone.addEventListener(evt, e => {
        e.preventDefault();
        dropZone.classList.remove('drag-over');
    });
});

dropZone.addEventListener('drop', e => {
    const file = e.dataTransfer.files[0];
    if (file) {
        const dt = new DataTransfer();
        dt.items.add(file);
        fileInput.files = dt.files;
        fileNameLabel.textContent = file.name;
        resultContainer.style.display = 'none';
    }
});

/* ══════════════════════════════════════════
   5. FORM UI HELPERS
   ══════════════════════════════════════════ */
function resetUiState() {
    uploadBar.style.width = '0%';
    if (uploadPct) uploadPct.textContent = '0%';
    convertBar.classList.remove('working');
    progressContainer.style.display = 'none';
    resultContainer.style.display   = 'none';
    if (resultStats) {
        resultStats.innerHTML = '';
        resultStats.style.display = 'none';
    }
    if (uploadFields) {
        uploadFields.style.display = 'block';
    }
    finalStatus.textContent = '';
    fileInput.value = '';
    fileNameLabel.textContent = '';
    currentMapPoints = [];
}

fileInput.addEventListener('change', function () {
    fileNameLabel.textContent      = this.files[0] ? this.files[0].name : '';
    resultContainer.style.display  = 'none';
});

/* ══════════════════════════════════════════
   6. CLIENT-SIDE CONVERSION WITH WEB WORKER
   ══════════════════════════════════════════ */
uploadForm.addEventListener('submit', function (event) {
    event.preventDefault();

    if (!fileInput.files[0]) {
        alert('Veuillez sélectionner un fichier .txt');
        return;
    }

    const file = fileInput.files[0];
    const reader = new FileReader();

    progressContainer.style.display = 'block';
    uploadBar.style.width = '0%';
    if (uploadPct) uploadPct.textContent = '0%';
    convertBar.classList.remove('working');
    finalStatus.textContent = 'Lecture du fichier...';

    reader.onload = function (e) {
        const text = e.target.result;
        
        // Instantiate the background worker
        const worker = new Worker('static/js/converter-worker.js');

        worker.postMessage({
            fileText: text,
            igoTypes: IGO_TYPES
        });

        worker.onmessage = function (event) {
            const data = event.data;

            if (data.status === 'progress') {
                uploadBar.style.width = `${data.percent}%`;
                if (uploadPct) uploadPct.textContent = `${data.percent}%`;
                if (data.percent >= 60) {
                    convertBar.classList.add('working');
                }
                finalStatus.textContent = data.text;
            } else if (data.status === 'success') {
                convertBar.classList.remove('working');
                progressContainer.style.display = 'none';
                if (uploadFields) uploadFields.style.display = 'none';
                resultContainer.style.display   = 'block';
                finalStatus.textContent = 'Conversion terminée !';

                // Save map points in memory
                currentMapPoints = data.mapPoints;

                // Render stats
                const stats = data.stats;
                if (stats && resultStats) {
                    const formatNumber = num => num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");

                    let statsHtml = `
                        <div class="stats-cards-grid">
                            <div class="stats-card">
                                <div class="stats-card-number grad-text">${formatNumber(stats.total)}</div>
                                <div class="stats-card-label">RADARS CONVERTIS</div>
                            </div>
                            <div class="stats-card">
                                <div class="stats-card-number text-blue">${formatNumber(stats.breakdown.length)}</div>
                                <div class="stats-card-label">TYPES DÉTECTÉS</div>
                            </div>
                        </div>
                        <div class="stats-list">
                    `;
                    stats.breakdown.forEach(item => {
                        statsHtml += `
                            <div class="stats-row">
                                <span class="stats-row-left">
                                    <img src="${item.icon_url}" class="stats-row-icon" alt="${item.name}">
                                    ${item.name}
                                </span>
                                <span class="stats-row-right">${formatNumber(item.count)}</span>
                            </div>
                        `;
                    });
                    statsHtml += `</div>`;
                    resultStats.innerHTML = statsHtml;
                    resultStats.style.display = 'block';
                }

                // Trigger automatic download of the compiled SQLite database
                const blob = new Blob([data.database], { type: 'application/octet-stream' });
                const downloadUrl = URL.createObjectURL(blob);

                const a = document.createElement('a');
                a.href     = downloadUrl;
                a.download = 'offlinespeedcams.dat';
                document.body.appendChild(a);
                a.click();
                
                setTimeout(() => {
                    document.body.removeChild(a);
                    URL.revokeObjectURL(downloadUrl);
                }, 100);

                worker.terminate();

            } else if (data.error) {
                convertBar.classList.remove('working');
                resetUiState();
                alert(data.error);
                worker.terminate();
            }
        };

        worker.onerror = function (err) {
            convertBar.classList.remove('working');
            resetUiState();
            alert('Erreur du Worker : ' + err.message);
            worker.terminate();
        };
    };

    reader.onerror = function () {
        alert('Erreur lors de la lecture du fichier.');
    };

    reader.readAsText(file);
});

// Reset Button click handler
if (resetBtn) {
    resetBtn.addEventListener('click', resetUiState);
}

// Map toggle click handler
if (viewMapBtn) {
    viewMapBtn.addEventListener('click', () => {
        if (generatorView) generatorView.style.display = 'none';
        if (mapView) {
            mapView.style.display = 'block';
            
            // Force Leaflet to update layout sizes
            if (window.leafletMapInstance) {
                window.leafletMapInstance.invalidateSize();
                loadPointsOnMap(currentMapPoints);
            } else {
                initLeafletMap(currentMapPoints);
            }
        }
    });
}

if (mapBackBtn) {
    mapBackBtn.addEventListener('click', () => {
        if (mapView) mapView.style.display = 'none';
        if (generatorView) generatorView.style.display = 'flex';
    });
}
