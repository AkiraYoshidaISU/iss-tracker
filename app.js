// Constants and Configurations
const ISS_API_URL = 'https://api.wheretheiss.at/v1/satellites/25544';
// Use allorigins to bypass CORS/HTTP issues when deploying to GitHub Pages (HTTPS)
const CREW_API_URL = 'https://api.allorigins.win/get?url=http://api.open-notify.org/astros.json';

// Polling intervals
const LOCATION_POLL_RATE = 3000; // 3 seconds
const CLOCK_POLL_RATE = 1000; // 1 second

// Nationality mapping (since public API lacks this info)
// Based on typical/recent active rosters
const nationalityMap = {
    "Christopher Williams": "USA",
    "Sergey Kud-Sverchkov": "Russia",
    "Sergei Mikayev": "Russia",
    "Jessica Meir": "USA",
    "Jack Hathaway": "USA",
    "Sophie Adenot": "France/ESA",
    "Andrey Fedyaev": "Russia",
    "Oleg Kononenko": "Russia",
    "Nikolai Chub": "Russia",
    "Tracy Caldwell Dyson": "USA",
    "Matthew Dominick": "USA",
    "Michael Barratt": "USA",
    "Jeanette Epps": "USA",
    "Alexander Grebenkin": "Russia"
};

// Map configuration
let map, issMarker;

// Animation logic
let currentLat = null;
let currentLng = null;
let targetLat = null;
let targetLng = null;
let animationFrameId = null;
let lastUpdateTime = 0;

document.addEventListener("DOMContentLoaded", () => {
    initMap();
    startClock();
    fetchISSPosition(); // initial fetch
    fetchCrewManifest(); // initial fetch
    
    // Set intervals
    setInterval(fetchISSPosition, LOCATION_POLL_RATE);
});

// --- CLOCK ---
function startClock() {
    const clockElement = document.getElementById('utc-time');
    setInterval(() => {
        const now = new Date();
        const timeString = now.toISOString().substring(11, 19) + ' UTC';
        clockElement.textContent = timeString;
    }, CLOCK_POLL_RATE);
}

// --- MAP & TELEMETRY ---
function initMap() {
    // Initialize map with a dark tile theme (using standard OSM and CSS filters)
    map = L.map('iss-map', {
        zoomControl: false,
        attributionControl: false
    }).setView([0, 0], 3);

    // Custom dark mode filtered tiles in CSS
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
    }).addTo(map);

    // Add zoom control to top right
    L.control.zoom({
        position: 'topright'
    }).addTo(map);

    // Custom ISS Icon
    const issIconSvg = `
        <svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#38bdf8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <rect x="2" y="7" width="6" height="10" rx="1" />
            <rect x="16" y="7" width="6" height="10" rx="1" />
            <path d="M8 12h8" />
            <path d="M11 9h2v6h-2z" />
        </svg>`;
    
    const issIcon = L.divIcon({
        className: 'iss-icon',
        html: issIconSvg,
        iconSize: [48, 48],
        iconAnchor: [24, 24]
    });

    issMarker = L.marker([0, 0], { icon: issIcon }).addTo(map);
}

function animateMarker(timestamp) {
    if (currentLat !== null && targetLat !== null) {
        const elapsed = timestamp - lastUpdateTime;
        const progress = Math.min(elapsed / LOCATION_POLL_RATE, 1);

        const lat = currentLat + (targetLat - currentLat) * progress;
        const lng = currentLng + (targetLng - currentLng) * progress;

        issMarker.setLatLng([lat, lng]);
        map.panTo([lat, lng], { animate: false });

        if (progress < 1) {
            animationFrameId = requestAnimationFrame(animateMarker);
        }
    }
}

async function fetchISSPosition() {
    try {
        const response = await fetch(ISS_API_URL);
        const data = await response.json();
        
        const lat = data.latitude;
        const lng = data.longitude;
        const alt = data.altitude;
        const vel = data.velocity;
        const visibility = data.visibility;

        // Update Map Marker & Center smoothly
        if (currentLat === null) {
            currentLat = lat;
            currentLng = lng;
            issMarker.setLatLng([lat, lng]);
            map.setView([lat, lng], map.getZoom());
        } else {
            // Update current to the previous target (where it should be now)
            currentLat = targetLat !== null ? targetLat : currentLat;
            currentLng = targetLng !== null ? targetLng : currentLng;
            
            // Set new target
            targetLat = lat;
            targetLng = lng;
            
            lastUpdateTime = performance.now();
            if(animationFrameId) cancelAnimationFrame(animationFrameId);
            animationFrameId = requestAnimationFrame(animateMarker);
        }

        // Update UI
        document.getElementById('overlay-lat').textContent = lat.toFixed(4);
        document.getElementById('overlay-lng').textContent = lng.toFixed(4);
        
        document.getElementById('telemetry-alt').textContent = alt.toFixed(2);
        document.getElementById('telemetry-vel').textContent = vel.toFixed(0);
        document.getElementById('telemetry-visibility').textContent = visibility.toUpperCase();

        // Optional: Change marker color based on day/night
        const issIconEl = document.querySelector('.iss-icon svg');
        if (issIconEl) {
            issIconEl.style.stroke = visibility === 'eclipsed' ? '#94a3b8' : '#38bdf8';
        }

    } catch (error) {
        console.error("Error fetching ISS location:", error);
    }
}

// --- CREW MANIFEST ---
async function fetchCrewManifest() {
    const listContainer = document.getElementById('crew-list');
    
    try {
        const response = await fetch(CREW_API_URL);
        const corsData = await response.json();
        const data = JSON.parse(corsData.contents); // allorigins returns payload in contents

        if (data.message === "success") {
            // Filter strictly for ISS
            const issCrew = data.people.filter(p => p.craft === 'ISS');
            
            listContainer.innerHTML = ''; // clear loading

            if(issCrew.length === 0) {
                listContainer.innerHTML = '<div class="loading-text">No active crew data found.</div>';
                return;
            }

            issCrew.forEach(member => {
                const nat = nationalityMap[member.name] || 'Unknown';
                
                // Determine icon simple logic
                let emoji = '👨‍🚀';
                if(member.name.toLowerCase().includes('jessica') || 
                   member.name.toLowerCase().includes('sophie') || 
                   member.name.toLowerCase().includes('jeanette') || 
                   member.name.toLowerCase().includes('tracy')) {
                    emoji = '👩‍🚀';
                }

                const itemHTML = `
                    <div class="crew-member">
                        <div class="crew-avatar">${emoji}</div>
                        <div class="crew-info">
                            <span class="crew-name">${member.name}</span>
                            <span class="crew-nat">${nat}</span>
                        </div>
                    </div>
                `;
                listContainer.insertAdjacentHTML('beforeend', itemHTML);
            });
        }
    } catch (error) {
        console.error("Error fetching Crew Manifest:", error);
        listContainer.innerHTML = '<div class="loading-text" style="color:var(--alert)">Link failed. Retrying...</div>';
        setTimeout(fetchCrewManifest, 10000); // Retry in 10s on failure
    }
}
