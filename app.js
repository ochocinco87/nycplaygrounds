/**
 * Salat Times & Masjid Finder Application
 * Features:
 * - Prayer times based on geolocation
 * - Nearby masjid finder with map
 * - Qibla direction compass
 * - Countdown to next prayer
 */

// Application State
const state = {
    latitude: null,
    longitude: null,
    prayerTimes: null,
    map: null,
    userMarker: null,
    masjidMarkers: [],
    countdownInterval: null
};

// Kaaba coordinates for Qibla calculation
const KAABA = {
    latitude: 21.4225,
    longitude: 39.8262
};

// DOM Elements
const elements = {
    locationName: document.getElementById('location-name'),
    locationDate: document.getElementById('location-date'),
    hijriDate: document.getElementById('hijri-date'),
    locateBtn: document.getElementById('locate-btn'),
    currentPrayerName: document.getElementById('current-prayer-name'),
    countdown: document.getElementById('countdown'),
    fajrTime: document.getElementById('fajr-time'),
    sunriseTime: document.getElementById('sunrise-time'),
    dhuhrTime: document.getElementById('dhuhr-time'),
    asrTime: document.getElementById('asr-time'),
    maghribTime: document.getElementById('maghrib-time'),
    ishaTime: document.getElementById('isha-time'),
    findMasjidsBtn: document.getElementById('find-masjids-btn'),
    searchRadius: document.getElementById('search-radius'),
    masjidList: document.getElementById('masjid-list'),
    qiblaCompass: document.getElementById('qibla-compass'),
    compassArrow: document.getElementById('compass-arrow'),
    qiblaDegrees: document.getElementById('qibla-degrees'),
    qiblaDistance: document.getElementById('qibla-distance'),
    loadingOverlay: document.getElementById('loading-overlay'),
    prayerTimesGrid: document.getElementById('prayer-times-grid')
};

// Prayer names mapping
const PRAYER_NAMES = ['Fajr', 'Sunrise', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];

// Initialize the application
document.addEventListener('DOMContentLoaded', init);

async function init() {
    setupEventListeners();
    initMap();
    await getLocation();
}

// Setup event listeners
function setupEventListeners() {
    elements.locateBtn.addEventListener('click', getLocation);
    elements.findMasjidsBtn.addEventListener('click', findNearbyMasjids);
}

// Initialize Leaflet map
function initMap() {
    state.map = L.map('map').setView([40.7128, -74.0060], 13); // Default to NYC

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        maxZoom: 19
    }).addTo(state.map);
}

// Show/hide loading overlay
function showLoading(show = true) {
    if (show) {
        elements.loadingOverlay.classList.add('active');
    } else {
        elements.loadingOverlay.classList.remove('active');
    }
}

// Get user's location
async function getLocation() {
    showLoading(true);

    if (!navigator.geolocation) {
        showLoading(false);
        alert('Geolocation is not supported by your browser');
        return;
    }

    try {
        const position = await new Promise((resolve, reject) => {
            navigator.geolocation.getCurrentPosition(resolve, reject, {
                enableHighAccuracy: true,
                timeout: 10000,
                maximumAge: 300000 // 5 minutes cache
            });
        });

        state.latitude = position.coords.latitude;
        state.longitude = position.coords.longitude;

        // Update map view
        state.map.setView([state.latitude, state.longitude], 14);

        // Add/update user marker
        if (state.userMarker) {
            state.userMarker.setLatLng([state.latitude, state.longitude]);
        } else {
            const userIcon = L.divIcon({
                className: 'user-marker',
                iconSize: [20, 20],
                iconAnchor: [10, 10]
            });
            state.userMarker = L.marker([state.latitude, state.longitude], { icon: userIcon })
                .addTo(state.map)
                .bindPopup('<strong>Your Location</strong>');
        }

        // Fetch all data
        await Promise.all([
            fetchPrayerTimes(),
            reverseGeocode()
        ]);

        calculateQibla();

    } catch (error) {
        console.error('Geolocation error:', error);
        let message = 'Unable to get your location. ';

        switch (error.code) {
            case error.PERMISSION_DENIED:
                message += 'Please enable location access in your browser settings.';
                break;
            case error.POSITION_UNAVAILABLE:
                message += 'Location information is unavailable.';
                break;
            case error.TIMEOUT:
                message += 'Location request timed out. Please try again.';
                break;
            default:
                message += 'An unknown error occurred.';
        }

        alert(message);

        // Use default location (NYC) for demo purposes
        state.latitude = 40.7128;
        state.longitude = -74.0060;
        elements.locationName.textContent = 'New York City (Default)';

        await fetchPrayerTimes();
        calculateQibla();
    }

    showLoading(false);
}

// Reverse geocode to get location name
async function reverseGeocode() {
    try {
        const response = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${state.latitude}&lon=${state.longitude}&zoom=10`
        );
        const data = await response.json();

        const city = data.address.city || data.address.town || data.address.village || data.address.county || '';
        const country = data.address.country || '';

        elements.locationName.textContent = city ? `${city}, ${country}` : country || 'Unknown Location';
    } catch (error) {
        console.error('Reverse geocoding error:', error);
        elements.locationName.textContent = `${state.latitude.toFixed(4)}, ${state.longitude.toFixed(4)}`;
    }
}

// Fetch prayer times from Aladhan API
async function fetchPrayerTimes() {
    try {
        const today = new Date();
        const dateStr = `${today.getDate()}-${today.getMonth() + 1}-${today.getFullYear()}`;

        const response = await fetch(
            `https://api.aladhan.com/v1/timings/${dateStr}?latitude=${state.latitude}&longitude=${state.longitude}&method=2`
        );
        const data = await response.json();

        if (data.code === 200) {
            state.prayerTimes = data.data;
            updatePrayerTimesUI();
            updateDateUI();
            startCountdown();
        }
    } catch (error) {
        console.error('Prayer times API error:', error);
        alert('Unable to fetch prayer times. Please try again later.');
    }
}

// Update prayer times UI
function updatePrayerTimesUI() {
    const timings = state.prayerTimes.timings;

    elements.fajrTime.textContent = formatTime(timings.Fajr);
    elements.sunriseTime.textContent = formatTime(timings.Sunrise);
    elements.dhuhrTime.textContent = formatTime(timings.Dhuhr);
    elements.asrTime.textContent = formatTime(timings.Asr);
    elements.maghribTime.textContent = formatTime(timings.Maghrib);
    elements.ishaTime.textContent = formatTime(timings.Isha);

    highlightCurrentPrayer();
}

// Update date UI
function updateDateUI() {
    const date = state.prayerTimes.date;

    // Gregorian date
    const gregorianDate = new Date();
    const options = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
    elements.locationDate.textContent = gregorianDate.toLocaleDateString('en-US', options);

    // Hijri date
    if (date.hijri) {
        const hijri = date.hijri;
        elements.hijriDate.textContent = `${hijri.day} ${hijri.month.en} ${hijri.year} AH`;
    }
}

// Format time (remove timezone offset if present)
function formatTime(time) {
    if (!time) return '--:--';
    return time.split(' ')[0]; // Remove any timezone info
}

// Parse time string to Date object
function parseTime(timeStr) {
    const [hours, minutes] = timeStr.split(':').map(Number);
    const date = new Date();
    date.setHours(hours, minutes, 0, 0);
    return date;
}

// Get current and next prayer
function getCurrentAndNextPrayer() {
    if (!state.prayerTimes) return { current: null, next: null };

    const timings = state.prayerTimes.timings;
    const now = new Date();

    const prayers = [
        { name: 'Fajr', time: parseTime(timings.Fajr) },
        { name: 'Sunrise', time: parseTime(timings.Sunrise) },
        { name: 'Dhuhr', time: parseTime(timings.Dhuhr) },
        { name: 'Asr', time: parseTime(timings.Asr) },
        { name: 'Maghrib', time: parseTime(timings.Maghrib) },
        { name: 'Isha', time: parseTime(timings.Isha) }
    ];

    let current = null;
    let next = null;

    for (let i = 0; i < prayers.length; i++) {
        if (now < prayers[i].time) {
            next = prayers[i];
            current = i > 0 ? prayers[i - 1] : prayers[prayers.length - 1];
            break;
        }
    }

    // If we're past Isha, current is Isha and next is tomorrow's Fajr
    if (!next) {
        current = prayers[prayers.length - 1]; // Isha
        next = {
            name: 'Fajr',
            time: new Date(parseTime(timings.Fajr).getTime() + 24 * 60 * 60 * 1000) // Tomorrow's Fajr
        };
    }

    return { current, next };
}

// Highlight current prayer
function highlightCurrentPrayer() {
    const { current, next } = getCurrentAndNextPrayer();

    // Remove all highlights
    document.querySelectorAll('.prayer-card').forEach(card => {
        card.classList.remove('active', 'next');
    });

    // Add highlights
    if (current) {
        const currentCard = document.querySelector(`[data-prayer="${current.name.toLowerCase()}"]`);
        if (currentCard) currentCard.classList.add('active');
        elements.currentPrayerName.textContent = current.name;
    }

    if (next) {
        const nextCard = document.querySelector(`[data-prayer="${next.name.toLowerCase()}"]`);
        if (nextCard) nextCard.classList.add('next');
    }
}

// Start countdown timer
function startCountdown() {
    if (state.countdownInterval) {
        clearInterval(state.countdownInterval);
    }

    function updateCountdown() {
        const { next } = getCurrentAndNextPrayer();

        if (!next) {
            elements.countdown.textContent = '--:--:--';
            return;
        }

        const now = new Date();
        let diff = next.time - now;

        if (diff < 0) {
            // Time has passed, refresh prayer times
            fetchPrayerTimes();
            return;
        }

        const hours = Math.floor(diff / (1000 * 60 * 60));
        const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
        const seconds = Math.floor((diff % (1000 * 60)) / 1000);

        elements.countdown.textContent =
            `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;

        highlightCurrentPrayer();
    }

    updateCountdown();
    state.countdownInterval = setInterval(updateCountdown, 1000);
}

// Calculate Qibla direction
function calculateQibla() {
    if (!state.latitude || !state.longitude) return;

    // Convert to radians
    const lat1 = state.latitude * Math.PI / 180;
    const lon1 = state.longitude * Math.PI / 180;
    const lat2 = KAABA.latitude * Math.PI / 180;
    const lon2 = KAABA.longitude * Math.PI / 180;

    // Calculate bearing to Kaaba
    const dLon = lon2 - lon1;
    const y = Math.sin(dLon) * Math.cos(lat2);
    const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
    let bearing = Math.atan2(y, x) * 180 / Math.PI;

    // Normalize to 0-360
    bearing = (bearing + 360) % 360;

    // Update UI
    elements.compassArrow.style.transform = `rotate(${bearing}deg)`;
    elements.qiblaDegrees.textContent = `${Math.round(bearing)}°`;

    // Calculate distance to Kaaba
    const R = 6371; // Earth's radius in km
    const dLat = lat2 - lat1;
    const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
              Math.cos(lat1) * Math.cos(lat2) *
              Math.sin(dLon/2) * Math.sin(dLon/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    const distance = R * c;

    elements.qiblaDistance.textContent = `${Math.round(distance).toLocaleString()} km to Makkah`;
}

// Find nearby masjids using Overpass API
async function findNearbyMasjids() {
    if (!state.latitude || !state.longitude) {
        alert('Please enable location first');
        return;
    }

    showLoading(true);
    elements.findMasjidsBtn.disabled = true;
    elements.findMasjidsBtn.innerHTML = '<span>🔄</span> Searching...';

    const radius = elements.searchRadius.value;

    // Clear existing markers
    state.masjidMarkers.forEach(marker => state.map.removeLayer(marker));
    state.masjidMarkers = [];

    try {
        // Overpass API query for mosques
        const query = `
            [out:json][timeout:25];
            (
                node["amenity"="place_of_worship"]["religion"="muslim"](around:${radius},${state.latitude},${state.longitude});
                way["amenity"="place_of_worship"]["religion"="muslim"](around:${radius},${state.latitude},${state.longitude});
                node["building"="mosque"](around:${radius},${state.latitude},${state.longitude});
                way["building"="mosque"](around:${radius},${state.latitude},${state.longitude});
            );
            out center;
        `;

        const response = await fetch('https://overpass-api.de/api/interpreter', {
            method: 'POST',
            body: `data=${encodeURIComponent(query)}`
        });

        const data = await response.json();

        if (data.elements && data.elements.length > 0) {
            displayMasjids(data.elements);
        } else {
            elements.masjidList.innerHTML = `
                <p class="masjid-placeholder">No masjids found within ${radius/1000} km. Try increasing the search radius.</p>
            `;
        }

    } catch (error) {
        console.error('Overpass API error:', error);
        elements.masjidList.innerHTML = `
            <p class="masjid-placeholder">Error searching for masjids. Please try again later.</p>
        `;
    }

    showLoading(false);
    elements.findMasjidsBtn.disabled = false;
    elements.findMasjidsBtn.innerHTML = '<span>🕌</span> Find Nearby Masjids';
}

// Display masjids on map and list
function displayMasjids(masjids) {
    // Create custom icon
    const masjidIcon = L.divIcon({
        className: 'masjid-marker',
        html: '🕌',
        iconSize: [30, 30],
        iconAnchor: [15, 15],
        popupAnchor: [0, -15]
    });

    // Process and sort masjids by distance
    const processedMasjids = masjids.map(masjid => {
        const lat = masjid.lat || masjid.center?.lat;
        const lon = masjid.lon || masjid.center?.lon;

        if (!lat || !lon) return null;

        const distance = calculateDistance(state.latitude, state.longitude, lat, lon);

        return {
            id: masjid.id,
            name: masjid.tags?.name || 'Unnamed Mosque',
            address: masjid.tags?.['addr:street'] || masjid.tags?.['addr:full'] || '',
            lat,
            lon,
            distance
        };
    }).filter(m => m !== null).sort((a, b) => a.distance - b.distance);

    // Clear list
    elements.masjidList.innerHTML = '';

    // Add markers and list items
    processedMasjids.forEach((masjid, index) => {
        // Add marker to map
        const marker = L.marker([masjid.lat, masjid.lon], { icon: masjidIcon })
            .addTo(state.map)
            .bindPopup(`
                <div class="popup-content">
                    <h4>${masjid.name}</h4>
                    <p>${masjid.address || 'Address not available'}</p>
                    <p><strong>${masjid.distance.toFixed(2)} km away</strong></p>
                    <a href="https://www.google.com/maps/dir/?api=1&destination=${masjid.lat},${masjid.lon}" target="_blank">
                        Get Directions →
                    </a>
                </div>
            `);

        state.masjidMarkers.push(marker);

        // Add to list
        const listItem = document.createElement('div');
        listItem.className = 'masjid-item';
        listItem.innerHTML = `
            <span class="masjid-icon">🕌</span>
            <div class="masjid-info">
                <div class="masjid-name">${masjid.name}</div>
                <div class="masjid-address">${masjid.address || 'Address not available'}</div>
                <div class="masjid-distance">${masjid.distance.toFixed(2)} km away</div>
            </div>
            <a class="masjid-directions" href="https://www.google.com/maps/dir/?api=1&destination=${masjid.lat},${masjid.lon}" target="_blank">
                <span>📍</span> Directions
            </a>
        `;

        listItem.addEventListener('click', (e) => {
            if (!e.target.closest('.masjid-directions')) {
                state.map.setView([masjid.lat, masjid.lon], 16);
                marker.openPopup();
            }
        });

        elements.masjidList.appendChild(listItem);
    });

    // Fit map to show all markers
    if (processedMasjids.length > 0) {
        const group = new L.featureGroup([state.userMarker, ...state.masjidMarkers]);
        state.map.fitBounds(group.getBounds().pad(0.1));
    }
}

// Calculate distance between two points (Haversine formula)
function calculateDistance(lat1, lon1, lat2, lon2) {
    const R = 6371; // Earth's radius in km
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
              Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
              Math.sin(dLon/2) * Math.sin(dLon/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return R * c;
}

// Handle visibility change to pause/resume countdown
document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && state.prayerTimes) {
        startCountdown();
    }
});
