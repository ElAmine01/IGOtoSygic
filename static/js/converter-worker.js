/* ═══════════════════════════════════════════════════
   IGO → SYGIC  ·  Background Conversion Worker
   ═══════════════════════════════════════════════════ */

self.onmessage = function (e) {
    const { fileText, igoTypes } = e.data;

    try {
        self.postMessage({ status: 'progress', percent: 10, text: 'Lecture du fichier...' });
        const speedcams = parseIGOFile(fileText, igoTypes);

        if (speedcams.length === 0) {
            self.postMessage({ error: 'Aucun radar valide trouvé dans le fichier.' });
            return;
        }

        self.postMessage({ status: 'progress', percent: 35, text: 'Élimination des doublons...' });
        const filteredCams = deduplicateCams(speedcams);

        self.postMessage({ status: 'progress', percent: 60, text: 'Chargement du compilateur SQLite WASM...' });
        
        // Load sql.js WASM from Cloudflare CDN
        importScripts('https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.8.0/sql-wasm.js');

        self.postMessage({ status: 'progress', percent: 75, text: 'Compilation de la base de données Sygic...' });

        // Initialize sql.js
        initSqlJs({
            locateFile: file => `https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.8.0/${file}`
        }).then(function (SQL) {
            const db = new SQL.Database();

            // Create schema
            db.run(`
                CREATE TABLE Info (Version REAL not null, CreatedAt text not null, Note nvarchar(255) null);
                CREATE TABLE OfflineSpeedcam (Id int not null, Latitude int not null, Longitude int not null, Type byte not null, Angle int null, BothWays bit, SpeedLimit int, Osm bit, PairId int null, SpeedLimitUnits byte null);
                CREATE TABLE OfflineZone (Id int not null, Type byte not null, SpeedLimit smallint not null, LatitudeMin int not null, LongitudeMin int not null, LatitudeMax int not null, LongitudeMax int not null);
                CREATE INDEX speedcamsLatLon ON OfflineSpeedcam (Latitude, Longitude);
            `);

            // Prepare insert statement
            const stmt = db.prepare(`
                INSERT INTO OfflineSpeedcam (Id, Latitude, Longitude, Type, Angle, BothWays, SpeedLimit, Osm, PairId, SpeedLimitUnits)
                VALUES (?, ?, ?, ?, ?, ?, ?, 0, NULL, 0)
            `);

            // Insert speedcams in transaction
            db.run("BEGIN TRANSACTION;");
            for (let i = 0; i < filteredCams.length; i++) {
                const sc = filteredCams[i];
                // sc: [latitude, longitude, speed, type, angle, both_ways]
                stmt.run([i + 1, sc[0], sc[1], sc[3], sc[4], sc[5], sc[2]]);
            }
            stmt.free();

            // Insert metadata info
            const nowStr = new Date().toISOString().replace('T', ' ').substring(0, 19);
            db.run(`INSERT INTO Info (Version, CreatedAt, Note) VALUES (2.0, '${nowStr}', NULL);`);
            
            db.run("COMMIT;");

            self.postMessage({ status: 'progress', percent: 95, text: 'Finalisation du fichier .dat...' });

            const binaryDb = db.export();
            db.close();

            // Compile stats
            const stats = compileStats(filteredCams);

            // Compile map points
            const mapPoints = filteredCams.map(s => [s[0], s[1], s[2], s[3]]);

            self.postMessage({
                status: 'success',
                database: binaryDb,
                stats: stats,
                mapPoints: mapPoints
            });
        }).catch(err => {
            self.postMessage({ error: 'Erreur lors du chargement de sql.js: ' + err.message });
        });

    } catch (err) {
        self.postMessage({ error: 'Erreur pendant la conversion : ' + err.message });
    }
};

/* ─── CSV / IGO File Parser ─── */
function parseIGOFile(text, igoTypes) {
    const lines = text.split(/\r?\n/);
    const speedcams = [];

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;

        const row = parseCSVLine(line);

        // Omit header row (e.g. X,Y,TYPE...)
        if (i === 0 && row[0] === 'X') continue;
        if (row.length < 6) continue;

        const longitude = parseFloat(row[0]);
        const latitude = parseFloat(row[1]);
        if (isNaN(longitude) || isNaN(latitude)) continue;

        let speed = row[3];
        let speedInt = parseInt(speed, 10);
        if (isNaN(speedInt)) {
            // Find first digits group
            const match = speed.match(/\d+/);
            speedInt = match ? parseInt(match[0], 10) : 0;
        }

        let kind = row[2];
        if (igoTypes) {
            if (!kind || isNaN(parseInt(kind, 10))) {
                kind = '1';
            }
            if (kind in igoTypes) {
                kind = igoTypes[kind];
            } else {
                continue; // Omit if not defined in igoTypes
            }
        } else {
            kind = '1';
        }

        const dirtype = parseInt(row[4], 10) || 0;
        const angle = parseInt(row[5], 10) || 0;
        const both_ways = (dirtype === 1) ? 0 : 1;

        speedcams.push([
            Math.round(latitude * 100000),
            Math.round(longitude * 100000),
            speedInt,
            parseInt(kind, 10),
            angle,
            both_ways
        ]);
    }

    return speedcams;
}

function parseCSVLine(line) {
    const result = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
        const char = line[i];
        if (char === '"') {
            inQuotes = !inQuotes;
        } else if (char === ',' && !inQuotes) {
            result.push(current.trim());
            current = '';
        } else {
            current += char;
        }
    }
    result.push(current.trim());
    return result;
}

/* ─── Deduplication Algorithm ─── */
function deduplicateCams(speedcams) {
    // Sort initially by latitude, longitude, speed
    speedcams.sort((a, b) => {
        if (a[0] !== b[0]) return a[0] - b[0];
        if (a[1] !== b[1]) return a[1] - b[1];
        return a[2] - b[2];
    });

    // Group by location coordinates key
    const groups = {};
    for (let i = 0; i < speedcams.length; i++) {
        const sc = speedcams[i];
        const key = sc[0] + ',' + sc[1];
        if (!groups[key]) {
            groups[key] = [];
        }
        groups[key].push({ sc: sc, markDelete: false });
    }

    // Process duplicate entries in each group
    for (const key in groups) {
        const group = groups[key];
        if (group.length <= 1) continue;

        // 1. If exactly the same speed: keep first, delete others
        for (let i = 0; i < group.length; i++) {
            for (let j = i + 1; j < group.length; j++) {
                if (!group[j].markDelete && group[i].sc[2] === group[j].sc[2]) {
                    group[j].markDelete = true;
                }
            }
        }

        const aliveCount = () => group.filter(r => !r.markDelete).length;

        // 2. Omit zero speed limits if there are multiple entries
        if (aliveCount() > 1) {
            for (const r of group) {
                if (!r.markDelete && r.sc[2] === 0) {
                    r.markDelete = true;
                }
            }
        }

        // 3. Keep lowest speed limit only
        if (aliveCount() > 1) {
            const minSpeed = Math.min(...group.filter(r => !r.markDelete).map(r => r.sc[2]));
            let keptOne = false;
            for (const r of group) {
                if (!r.markDelete) {
                    if (r.sc[2] === minSpeed && !keptOne) {
                        keptOne = true;
                    } else {
                        r.markDelete = true;
                    }
                }
            }
        }
    }

    // Build the final list
    const filtered = [];
    for (const key in groups) {
        for (const r of groups[key]) {
            if (!r.markDelete) {
                filtered.push(r.sc);
            }
        }
    }

    // Re-sort
    filtered.sort((a, b) => {
        if (a[0] !== b[0]) return a[0] - b[0];
        if (a[1] !== b[1]) return a[1] - b[1];
        return a[2] - b[2];
    });

    return filtered;
}

/* ─── Statistics Compiler ─── */
const SYGIC_TYPE_NAMES_FR = {
    0: "Radar générique",
    1: "Radar fixe",
    2: "Radar feu rouge",
    3: "Radar semi-mobile",
    4: "Radar tronçon",
    5: "Radar mobile",
    6: "Radar feu rouge + vitesse",
    7: "Radar feu rouge mobile",
    8: "Radar tronçon mobile",
    9: "Contrôle fréquent",
    10: "Caméra d'information",
    11: "Zone de danger",
    12: "Zone d'embouteillage",
    13: "Contrôle de poids",
    14: "Contrôle de distance",
    15: "Fermeture de route",
    16: "Zone scolaire",
};

const SYGIC_ICON_FILES = {
    0: "0-RADAR_SYMBOL.png",
    1: "1-RADAR_STATIC_SPEED.png",
    2: "2-RADAR_STATIC_RED_LIGHT.png",
    3: "3-RADAR_SEMIMOBILE_SPEED.png",
    4: "4-RADAR_STATIC_AVERAGE_SPEED.png",
    5: "5-RADAR_MOBILE_SPEED.png",
    6: "6-RADAR_STATIC_RED_LIGHT_SPEED.png",
    7: "7-RADAR_MOBILE_RED_LIGHT.png",
    8: "8-RADAR_MOBILE_AVERAGE_SPEED.png",
    9: "9-RADAR_FAV_COPS_PLACE.png",
    10: "10-RADAR_INFO_CAMERA.png",
    11: "11-RADAR_DANGEROUS_PLACE.png",
    12: "12-RADAR_CONGESTION.png",
    13: "13-RADAR_WEIGHT_CHECK.png",
    14: "14-RADAR_DISTANCE_CHECK.png",
    15: "15-RADAR_CLOSURE.png",
    16: "16-RADAR_SCHOOLZONE.png",
};

function compileStats(speedcams) {
    const counts = {};
    for (let i = 0; i < speedcams.length; i++) {
        const type = speedcams[i][3];
        counts[type] = (counts[type] || 0) + 1;
    }

    const breakdown = [];
    const sortedTypes = Object.keys(counts).map(Number).sort((a, b) => a - b);
    for (const typeId of sortedTypes) {
        const name = SYGIC_TYPE_NAMES_FR[typeId] || `Type ${typeId}`;
        const iconFile = SYGIC_ICON_FILES[typeId] || "0-RADAR_SYMBOL.png";
        breakdown.push({
            type_id: typeId,
            name: name,
            count: counts[typeId],
            icon_url: `assets/Sygic-Icons/${iconFile}`
        });
    }

    return {
        total: speedcams.length,
        breakdown: breakdown
    };
}
