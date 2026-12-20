/**
 * Tawfiq Nearest Mosque & Local Area Service
 *
 * Simple, resilient backend for finding nearby mosques, searching mosques/cities,
 * and pinning a local mosque with instant prayer-time alignment.
 */
import {
  getSavedLocation,
  reverseGeocodeCoordinates,
  saveLocation,
  searchCities,
  syncCalculationPreferencesForLocation,
} from "./locationService.js";

const SELECTED_MOSQUE_KEY = "tawfiq_selected_mosque";
const NEARBY_CACHE_KEY = "tawfiq_nearby_mosques_cache";
export const MOSQUE_UPDATED_EVENT = "tawfiq_mosque_updated";

const OVERPASS_ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
];

function notifyMosqueUpdated(mosque) {
  if (typeof window !== "undefined") {
    try {
      window.dispatchEvent(new CustomEvent(MOSQUE_UPDATED_EVENT, { detail: { mosque } }));
    } catch {}
  }
}

/**
 * Haversine distance in kilometers between two coordinates.
 */
export function calculateDistanceKm(lat1, lng1, lat2, lng2) {
  if (
    !Number.isFinite(lat1) ||
    !Number.isFinite(lng1) ||
    !Number.isFinite(lat2) ||
    !Number.isFinite(lng2)
  ) {
    return Infinity;
  }
  const R = 6371;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function formatDistance(km) {
  if (!Number.isFinite(km)) return "";
  if (km < 1) {
    return `${Math.max(10, Math.round(km * 1000))} m`;
  }
  return `${km.toFixed(km < 10 ? 1 : 0)} km`;
}

export function estimateWalkMinutes(km) {
  if (!Number.isFinite(km) || km > 5) return null;
  // ~4.8 km/h walking speed (~12.5 min/km)
  return Math.max(1, Math.round(km * 12.5));
}

function enrichMosqueDistance(mosque, userLat, userLng) {
  const distanceKm =
    Number.isFinite(userLat) && Number.isFinite(userLng)
      ? calculateDistanceKm(userLat, userLng, mosque.latitude, mosque.longitude)
      : mosque.distanceKm ?? Infinity;
  return {
    ...mosque,
    distanceKm,
    distanceText: formatDistance(distanceKm),
    walkMinutes: estimateWalkMinutes(distanceKm),
  };
}

function buildAddressFromTags(tags = {}) {
  const parts = [
    tags["addr:housenumber"] && tags["addr:street"]
      ? `${tags["addr:housenumber"]} ${tags["addr:street"]}`
      : tags["addr:street"],
    tags["addr:suburb"] || tags["addr:neighbourhood"] || tags["addr:quarter"],
    tags["addr:city"] || tags["addr:town"],
  ].filter(Boolean);
  return parts.join(", ");
}

function normalizeOverpassElement(el, userLat, userLng) {
  const lat = el.lat ?? el.center?.lat;
  const lng = el.lon ?? el.center?.lon;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

  const tags = el.tags || {};
  const name =
    tags["name:en"] ||
    tags.name ||
    tags["alt_name"] ||
    tags["official_name"] ||
    "Local Mosque";
  const address = buildAddressFromTags(tags) || tags["addr:full"] || "";

  return enrichMosqueDistance(
    {
      id: `osm_${el.type}_${el.id}`,
      name: name.trim(),
      address,
      city: tags["addr:city"] || tags["addr:town"] || "",
      latitude: lat,
      longitude: lng,
      source: "osm",
    },
    userLat,
    userLng
  );
}

function readCache(lat, lng, radiusMeters) {
  try {
    const raw = localStorage.getItem(NEARBY_CACHE_KEY);
    if (!raw) return null;
    const cached = JSON.parse(raw);
    if (!cached || !Array.isArray(cached.mosques)) return null;
    const ageMs = Date.now() - (cached.timestamp || 0);
    const distFromCache = calculateDistanceKm(lat, lng, cached.lat, cached.lng);
    if (ageMs < 30 * 60 * 1000 && distFromCache < 0.5 && cached.radiusMeters >= radiusMeters) {
      return cached.mosques.map((m) => enrichMosqueDistance(m, lat, lng));
    }
  } catch {}
  return null;
}

function writeCache(lat, lng, radiusMeters, mosques) {
  try {
    localStorage.setItem(
      NEARBY_CACHE_KEY,
      JSON.stringify({
        lat,
        lng,
        radiusMeters,
        timestamp: Date.now(),
        mosques: mosques.slice(0, 35),
      })
    );
  } catch {}
}

async function queryOverpass(lat, lng, radiusMeters) {
  const query = `
    [out:json][timeout:8];
    (
      node["amenity"="place_of_worship"]["religion"="muslim"](around:${radiusMeters},${lat},${lng});
      way["amenity"="place_of_worship"]["religion"="muslim"](around:${radiusMeters},${lat},${lng});
      relation["amenity"="place_of_worship"]["religion"="muslim"](around:${radiusMeters},${lat},${lng});
      node["building"="mosque"](around:${radiusMeters},${lat},${lng});
      way["building"="mosque"](around:${radiusMeters},${lat},${lng});
    );
    out center 35;
  `.trim();

  let lastErr = null;
  for (const endpoint of OVERPASS_ENDPOINTS) {
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 7000) : null;
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
        body: `data=${encodeURIComponent(query)}`,
        signal: controller ? controller.signal : undefined,
      });
      if (!res.ok) throw new Error(`Overpass HTTP ${res.status}`);
      const json = await res.json();
      if (Array.isArray(json?.elements)) {
        return json.elements;
      }
    } catch (err) {
      lastErr = err;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
  throw lastErr || new Error("Overpass unavailable");
}

function deduplicateAndSortMosques(list) {
  const seen = new Set();
  const deduped = [];
  for (const m of list) {
    if (!m || !m.name) continue;
    const key = `${m.name.toLowerCase()}|${m.latitude.toFixed(3)}|${m.longitude.toFixed(3)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(m);
  }
  deduped.sort((a, b) => a.distanceKm - b.distanceKm);
  return deduped;
}

/**
 * Fetches nearby mosques around (lat, lng), expanding radius if needed and
 * automatically falling back to Nominatim if Overpass fails or returns empty.
 */
export async function fetchNearbyMosques(
  lat,
  lng,
  { radiusMeters = 5000, forceRefresh = false } = {}
) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    throw new Error("Valid coordinates are required to find nearby mosques.");
  }

  if (!forceRefresh) {
    const cached = readCache(lat, lng, radiusMeters);
    if (cached && cached.length > 0) {
      return cached.sort((a, b) => a.distanceKm - b.distanceKm);
    }
  }

  let mosques = [];
  let effectiveRadius = radiusMeters;

  try {
    let elements = await queryOverpass(lat, lng, radiusMeters);
    if (elements.length === 0 && radiusMeters < 15000) {
      effectiveRadius = 15000;
      elements = await queryOverpass(lat, lng, effectiveRadius);
    }
    mosques = deduplicateAndSortMosques(
      elements.map((el) => normalizeOverpassElement(el, lat, lng)).filter(Boolean)
    );
  } catch {
    // Fallback below
  }

  // Reliable Nominatim fallback if Overpass returned empty or errored
  if (mosques.length === 0) {
    try {
      const nomResults = await searchMosquesByName("mosque", lat, lng);
      mosques = deduplicateAndSortMosques(
        nomResults.filter((m) => Number.isFinite(m.distanceKm) && m.distanceKm <= 30)
      );
    } catch {}
  }

  if (mosques.length > 0) {
    writeCache(lat, lng, effectiveRadius, mosques);
  }
  return mosques;
}

/**
 * Convenience alias for fetching nearest mosques.
 */
export async function findNearestMosques(lat, lng, options = {}) {
  return fetchNearbyMosques(lat, lng, options);
}

/**
 * Searches mosques by name or neighborhood using OpenStreetMap Nominatim.
 */
export async function searchMosquesByName(query, refLat = null, refLng = null) {
  const q = String(query || "").trim();
  if (!q) return [];

  const searchTerm = /mosque|masjid|jama|islamic/i.test(q) ? q : `${q} mosque`;
  let url = `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(searchTerm)}&addressdetails=1&limit=10`;
  if (Number.isFinite(refLat) && Number.isFinite(refLng)) {
    const delta = 0.45;
    url += `&viewbox=${refLng - delta},${refLat + delta},${refLng + delta},${refLat - delta}`;
  }

  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), 5000) : null;
  try {
    const res = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: controller ? controller.signal : undefined,
    });
    if (!res.ok) throw new Error(`Nominatim HTTP ${res.status}`);
    const data = await res.json();
    if (!Array.isArray(data)) return [];

    const results = data
      .map((item) => {
        const lat = parseFloat(item.lat);
        const lng = parseFloat(item.lon);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
        const addr = item.address || {};
        const name = item.name || item.display_name?.split(",")[0]?.trim() || "Mosque";
        const address = [
          addr.road,
          addr.suburb || addr.neighbourhood,
          addr.city || addr.town || addr.state,
        ]
          .filter(Boolean)
          .join(", ");

        return enrichMosqueDistance(
          {
            id: `nom_${item.place_id}`,
            name,
            address: address || item.display_name || "",
            city: addr.city || addr.town || "",
            latitude: lat,
            longitude: lng,
            source: "nominatim",
          },
          refLat,
          refLng
        );
      })
      .filter(Boolean);

    return deduplicateAndSortMosques(results);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Single unified search across both local mosques and global cities.
 */
export async function searchMosquesAndCities(query, refLat = null, refLng = null) {
  const q = String(query || "").trim();
  if (!q) return { mosques: [], cities: [] };

  const [mosquesRes, citiesRes] = await Promise.allSettled([
    searchMosquesByName(q, refLat, refLng),
    searchCities(q),
  ]);

  return {
    mosques: mosquesRes.status === "fulfilled" ? mosquesRes.value.slice(0, 6) : [],
    cities: citiesRes.status === "fulfilled" ? citiesRes.value.slice(0, 5) : [],
  };
}

export function getSelectedMosque() {
  try {
    const raw = localStorage.getItem(SELECTED_MOSQUE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.name && Number.isFinite(parsed.latitude) && Number.isFinite(parsed.longitude)) {
      return parsed;
    }
  } catch {}
  return null;
}

export function saveSelectedMosque(mosque) {
  if (!mosque) return null;
  try {
    localStorage.setItem(SELECTED_MOSQUE_KEY, JSON.stringify(mosque));
  } catch {}
  notifyMosqueUpdated(mosque);
  return mosque;
}

export function clearSelectedMosque() {
  try {
    localStorage.removeItem(SELECTED_MOSQUE_KEY);
  } catch {}
  notifyMosqueUpdated(null);
}

/**
 * Unpins any selected mosque and restores clean city/area location state.
 */
export function unpinMosque() {
  clearSelectedMosque();
  const current = getSavedLocation();
  const cleaned = { ...current };
  delete cleaned.mosqueName;
  delete cleaned.mosqueId;
  delete cleaned.mosqueAddress;
  cleaned.isMosquePinned = false;
  saveLocation(cleaned);
  return cleaned;
}

/**
 * Selects a mosque as the active local prayer reference.
 * Instant when the mosque is within 100 km of the user's current zone (avoids waiting on APIs);
 * reverse-geocodes only when the mosque is in another city/region or timezone is missing.
 */
export async function applyMosqueAsPrayerLocation(mosque, { forceAutoPrefs = false } = {}) {
  if (!mosque || !Number.isFinite(mosque.latitude) || !Number.isFinite(mosque.longitude)) {
    throw new Error("Invalid mosque coordinates.");
  }

  const currentLoc = getSavedLocation();
  const distFromCurrent = calculateDistanceKm(
    currentLoc?.latitude,
    currentLoc?.longitude,
    mosque.latitude,
    mosque.longitude
  );

  let resolved = null;
  if (
    Number.isFinite(distFromCurrent) &&
    distFromCurrent <= 100 &&
    currentLoc?.timezone &&
    currentLoc?.country
  ) {
    resolved = {
      city: mosque.city || currentLoc.city,
      country: currentLoc.country,
      countryCode: currentLoc.countryCode,
      latitude: mosque.latitude,
      longitude: mosque.longitude,
      timezone: currentLoc.timezone,
      method: currentLoc.method,
      madhab: currentLoc.madhab,
    };
  } else {
    resolved = await reverseGeocodeCoordinates(mosque.latitude, mosque.longitude);
  }

  const pinnedMosque = saveSelectedMosque({
    ...mosque,
    city: mosque.city || resolved.city,
    country: resolved.country,
    timezone: resolved.timezone,
    selectedAt: new Date().toISOString(),
  });

  const nextLocation = {
    ...resolved,
    city: mosque.city || resolved.city,
    mosqueName: pinnedMosque.name,
    mosqueId: pinnedMosque.id,
    mosqueAddress: pinnedMosque.address,
    isAuto: false,
    isInferred: false,
    isMosquePinned: true,
    updatedAt: new Date().toISOString(),
  };

  saveLocation(nextLocation);
  const nextPrefs = syncCalculationPreferencesForLocation(nextLocation, forceAutoPrefs);

  return {
    mosque: pinnedMosque,
    location: nextLocation,
    calcPrefs: nextPrefs,
  };
}
