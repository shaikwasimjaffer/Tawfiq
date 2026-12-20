/**
 * Tawfiq Location, Timezone & Regional Prayer Convention Service
 *
 * Manages coordinates, automatic local-zone detection (GPS + IP + IANA timezone),
 * reverse geocoding, global city search, regional calculation method & madhhab resolution,
 * high-latitude astronomical rules, and Qibla angle determination.
 */
import {
  Coordinates,
  CalculationMethod,
  Madhab,
  Qibla,
  HighLatitudeRule,
  PolarCircleResolution,
} from "adhan";
import { syncSettingsToUserVault } from "./userStorage.js";

const LOCATION_STORAGE_KEY = "tawfiq_user_location";
const CALC_PREFS_KEY = "tawfiq_calc_preferences";
export const LOCATION_UPDATED_EVENT = "tawfiq_location_updated";

export const CITY_PRESETS = [
  { city: "Makkah", country: "Saudi Arabia", countryCode: "SA", latitude: 21.4225, longitude: 39.8262, method: "Makkah", madhab: "shafi", timezone: "Asia/Riyadh" },
  { city: "Madinah", country: "Saudi Arabia", countryCode: "SA", latitude: 24.4672, longitude: 39.6111, method: "Makkah", madhab: "shafi", timezone: "Asia/Riyadh" },
  { city: "Jerusalem", country: "Palestine", countryCode: "PS", latitude: 31.7767, longitude: 35.2345, method: "Egypt", madhab: "shafi", timezone: "Asia/Jerusalem" },
  { city: "Cairo", country: "Egypt", countryCode: "EG", latitude: 30.0444, longitude: 31.2357, method: "Egypt", madhab: "shafi", timezone: "Africa/Cairo" },
  { city: "Istanbul", country: "Turkey", countryCode: "TR", latitude: 41.0082, longitude: 28.9784, method: "Turkey", madhab: "hanafi", timezone: "Europe/Istanbul" },
  { city: "London", country: "United Kingdom", countryCode: "GB", latitude: 51.5074, longitude: -0.1278, method: "Moonsighting", madhab: "shafi", timezone: "Europe/London" },
  { city: "New York", country: "United States", countryCode: "US", latitude: 40.7128, longitude: -74.006, method: "ISNA", madhab: "shafi", timezone: "America/New_York" },
  { city: "Chicago", country: "United States", countryCode: "US", latitude: 41.8781, longitude: -87.6298, method: "ISNA", madhab: "shafi", timezone: "America/Chicago" },
  { city: "Los Angeles", country: "United States", countryCode: "US", latitude: 34.0522, longitude: -118.2437, method: "ISNA", madhab: "shafi", timezone: "America/Los_Angeles" },
  { city: "Toronto", country: "Canada", countryCode: "CA", latitude: 43.6532, longitude: -79.3832, method: "ISNA", madhab: "shafi", timezone: "America/Toronto" },
  { city: "Dubai", country: "United Arab Emirates", countryCode: "AE", latitude: 25.2048, longitude: 55.2708, method: "Dubai", madhab: "shafi", timezone: "Asia/Dubai" },
  { city: "Doha", country: "Qatar", countryCode: "QA", latitude: 25.2854, longitude: 51.531, method: "Qatar", madhab: "shafi", timezone: "Asia/Qatar" },
  { city: "Kuwait City", country: "Kuwait", countryCode: "KW", latitude: 29.3759, longitude: 47.9774, method: "Kuwait", madhab: "shafi", timezone: "Asia/Kuwait" },
  { city: "Karachi", country: "Pakistan", countryCode: "PK", latitude: 24.8607, longitude: 67.0011, method: "Karachi", madhab: "hanafi", timezone: "Asia/Karachi" },
  { city: "Lahore", country: "Pakistan", countryCode: "PK", latitude: 31.5204, longitude: 74.3587, method: "Karachi", madhab: "hanafi", timezone: "Asia/Karachi" },
  { city: "Dhaka", country: "Bangladesh", countryCode: "BD", latitude: 23.8103, longitude: 90.4125, method: "Karachi", madhab: "hanafi", timezone: "Asia/Dhaka" },
  { city: "Mumbai", country: "India", countryCode: "IN", latitude: 19.076, longitude: 72.8777, method: "Karachi", madhab: "hanafi", timezone: "Asia/Kolkata" },
  { city: "Hyderabad", country: "India", countryCode: "IN", latitude: 17.385, longitude: 78.4867, method: "Karachi", madhab: "hanafi", timezone: "Asia/Kolkata" },
  { city: "New Delhi", country: "India", countryCode: "IN", latitude: 28.6139, longitude: 77.209, method: "Karachi", madhab: "hanafi", timezone: "Asia/Kolkata" },
  { city: "Bengaluru", country: "India", countryCode: "IN", latitude: 12.9716, longitude: 77.5946, method: "Karachi", madhab: "hanafi", timezone: "Asia/Kolkata" },
  { city: "Kuala Lumpur", country: "Malaysia", countryCode: "MY", latitude: 3.139, longitude: 101.6869, method: "Singapore", madhab: "shafi", timezone: "Asia/Kuala_Lumpur" },
  { city: "Singapore", country: "Singapore", countryCode: "SG", latitude: 1.3521, longitude: 103.8198, method: "Singapore", madhab: "shafi", timezone: "Asia/Singapore" },
  { city: "Jakarta", country: "Indonesia", countryCode: "ID", latitude: -6.2088, longitude: 106.8456, method: "Singapore", madhab: "shafi", timezone: "Asia/Jakarta" },
  { city: "Paris", country: "France", countryCode: "FR", latitude: 48.8566, longitude: 2.3522, method: "MWL", madhab: "shafi", timezone: "Europe/Paris" },
  { city: "Berlin", country: "Germany", countryCode: "DE", latitude: 52.52, longitude: 13.405, method: "MWL", madhab: "hanafi", timezone: "Europe/Berlin" },
  { city: "Sydney", country: "Australia", countryCode: "AU", latitude: -33.8688, longitude: 151.2093, method: "MWL", madhab: "shafi", timezone: "Australia/Sydney" },
];

export const CALCULATION_METHODS = [
  { id: "MWL", name: "Muslim World League (MWL)", desc: "Standard for Europe, parts of Middle East & global" },
  { id: "Karachi", name: "University of Islamic Sciences, Karachi", desc: "Standard for India, Pakistan, Bangladesh & Afghanistan" },
  { id: "ISNA", name: "Islamic Society of North America (ISNA)", desc: "Standard for United States & Canada" },
  { id: "Makkah", name: "Umm Al-Qura University, Makkah", desc: "Official standard for Saudi Arabia, Oman & Yemen" },
  { id: "Egypt", name: "Egyptian General Authority of Survey", desc: "Egypt, Levant, Iraq, North & East Africa" },
  { id: "Dubai", name: "Dubai (UAE Awqaf)", desc: "Official standard for United Arab Emirates" },
  { id: "Qatar", name: "Qatar Calendar House", desc: "Official standard for Qatar" },
  { id: "Kuwait", name: "Kuwait Ministry of Awqaf", desc: "Official standard for Kuwait" },
  { id: "Singapore", name: "MUIS / JAKIM / KEMENAG (SE Asia)", desc: "Official standard for Singapore, Malaysia, Indonesia & Brunei" },
  { id: "Turkey", name: "Diyanet (Turkey)", desc: "Presidency of Religious Affairs, Turkey" },
  { id: "Moonsighting", name: "Moonsighting Committee Worldwide", desc: "Recommended for UK, Ireland & high latitudes" },
  { id: "Tehran", name: "University of Tehran", desc: "Institute of Geophysics, Iran" },
];

export const MADHHABS = [
  { id: "shafi", name: "Standard (Shafi'i, Maliki, Hanbali)", desc: "Asr shadow equals 1x object height" },
  { id: "hanafi", name: "Hanafi", desc: "Asr shadow equals 2x object height" },
];

// Country ISO-3166 alpha-2 -> { methodId, madhabId }
const COUNTRY_CONVENTION_MAP = {
  // South Asia (Karachi + Hanafi default; users may switch to Shafi'i for coastal areas)
  IN: { methodId: "Karachi", madhabId: "hanafi" },
  PK: { methodId: "Karachi", madhabId: "hanafi" },
  BD: { methodId: "Karachi", madhabId: "hanafi" },
  AF: { methodId: "Karachi", madhabId: "hanafi" },
  NP: { methodId: "Karachi", madhabId: "hanafi" },
  LK: { methodId: "Karachi", madhabId: "shafi" },
  // Arabian Peninsula
  SA: { methodId: "Makkah", madhabId: "shafi" },
  OM: { methodId: "Makkah", madhabId: "shafi" },
  YE: { methodId: "Makkah", madhabId: "shafi" },
  BH: { methodId: "Makkah", madhabId: "shafi" },
  AE: { methodId: "Dubai", madhabId: "shafi" },
  QA: { methodId: "Qatar", madhabId: "shafi" },
  KW: { methodId: "Kuwait", madhabId: "shafi" },
  // Egypt & Levant & Africa
  EG: { methodId: "Egypt", madhabId: "shafi" },
  SD: { methodId: "Egypt", madhabId: "shafi" },
  LY: { methodId: "Egypt", madhabId: "shafi" },
  IQ: { methodId: "Egypt", madhabId: "hanafi" },
  SY: { methodId: "Egypt", madhabId: "hanafi" },
  JO: { methodId: "Egypt", madhabId: "shafi" },
  PS: { methodId: "Egypt", madhabId: "shafi" },
  LB: { methodId: "Egypt", madhabId: "shafi" },
  // Southeast Asia
  SG: { methodId: "Singapore", madhabId: "shafi" },
  MY: { methodId: "Singapore", madhabId: "shafi" },
  ID: { methodId: "Singapore", madhabId: "shafi" },
  BN: { methodId: "Singapore", madhabId: "shafi" },
  // Turkey & Central Asia
  TR: { methodId: "Turkey", madhabId: "hanafi" },
  KZ: { methodId: "MWL", madhabId: "hanafi" },
  UZ: { methodId: "MWL", madhabId: "hanafi" },
  KG: { methodId: "MWL", madhabId: "hanafi" },
  TJ: { methodId: "MWL", madhabId: "hanafi" },
  TM: { methodId: "MWL", madhabId: "hanafi" },
  // Iran
  IR: { methodId: "Tehran", madhabId: "shafi" },
  // North America
  US: { methodId: "ISNA", madhabId: "shafi" },
  CA: { methodId: "ISNA", madhabId: "shafi" },
  // UK & Ireland
  GB: { methodId: "Moonsighting", madhabId: "shafi" },
  UK: { methodId: "Moonsighting", madhabId: "shafi" },
  IE: { methodId: "Moonsighting", madhabId: "shafi" },
};

// IANA Timezone -> fallback city preset for instant local-zone accuracy before GPS
const TIMEZONE_FALLBACK_MAP = {
  "Asia/Kolkata": { city: "Hyderabad", country: "India", countryCode: "IN", latitude: 17.385, longitude: 78.4867, method: "Karachi", madhab: "hanafi", timezone: "Asia/Kolkata" },
  "Asia/Calcutta": { city: "Hyderabad", country: "India", countryCode: "IN", latitude: 17.385, longitude: 78.4867, method: "Karachi", madhab: "hanafi", timezone: "Asia/Kolkata" },
  "Asia/Karachi": CITY_PRESETS.find((c) => c.city === "Karachi"),
  "Asia/Dhaka": CITY_PRESETS.find((c) => c.city === "Dhaka"),
  "Asia/Riyadh": CITY_PRESETS.find((c) => c.city === "Makkah"),
  "Asia/Dubai": CITY_PRESETS.find((c) => c.city === "Dubai"),
  "Asia/Qatar": CITY_PRESETS.find((c) => c.city === "Doha"),
  "Asia/Kuwait": CITY_PRESETS.find((c) => c.city === "Kuwait City"),
  "Asia/Kuala_Lumpur": CITY_PRESETS.find((c) => c.city === "Kuala Lumpur"),
  "Asia/Singapore": CITY_PRESETS.find((c) => c.city === "Singapore"),
  "Asia/Jakarta": CITY_PRESETS.find((c) => c.city === "Jakarta"),
  "Asia/Makassar": { city: "Makassar", country: "Indonesia", countryCode: "ID", latitude: -5.1477, longitude: 119.4327, method: "Singapore", madhab: "shafi", timezone: "Asia/Makassar" },
  "Asia/Jayapura": { city: "Jayapura", country: "Indonesia", countryCode: "ID", latitude: -2.5916, longitude: 140.669, method: "Singapore", madhab: "shafi", timezone: "Asia/Jayapura" },
  "Africa/Cairo": CITY_PRESETS.find((c) => c.city === "Cairo"),
  "Asia/Jerusalem": CITY_PRESETS.find((c) => c.city === "Jerusalem"),
  "Asia/Gaza": CITY_PRESETS.find((c) => c.city === "Jerusalem"),
  "Asia/Hebron": CITY_PRESETS.find((c) => c.city === "Jerusalem"),
  "Asia/Amman": { city: "Amman", country: "Jordan", countryCode: "JO", latitude: 31.9454, longitude: 35.9284, method: "Egypt", madhab: "shafi", timezone: "Asia/Amman" },
  "Asia/Baghdad": { city: "Baghdad", country: "Iraq", countryCode: "IQ", latitude: 33.3152, longitude: 44.3661, method: "Egypt", madhab: "hanafi", timezone: "Asia/Baghdad" },
  "Asia/Tehran": { city: "Tehran", country: "Iran", countryCode: "IR", latitude: 35.6892, longitude: 51.389, method: "Tehran", madhab: "shafi", timezone: "Asia/Tehran" },
  "Europe/Istanbul": CITY_PRESETS.find((c) => c.city === "Istanbul"),
  "Europe/London": CITY_PRESETS.find((c) => c.city === "London"),
  "Europe/Dublin": { city: "Dublin", country: "Ireland", countryCode: "IE", latitude: 53.3498, longitude: -6.2603, method: "Moonsighting", madhab: "shafi", timezone: "Europe/Dublin" },
  "Europe/Paris": CITY_PRESETS.find((c) => c.city === "Paris"),
  "Europe/Berlin": CITY_PRESETS.find((c) => c.city === "Berlin"),
  "America/New_York": CITY_PRESETS.find((c) => c.city === "New York"),
  "America/Detroit": CITY_PRESETS.find((c) => c.city === "New York"),
  "America/Chicago": CITY_PRESETS.find((c) => c.city === "Chicago"),
  "America/Denver": { city: "Denver", country: "United States", countryCode: "US", latitude: 39.7392, longitude: -104.9903, method: "ISNA", madhab: "shafi", timezone: "America/Denver" },
  "America/Los_Angeles": CITY_PRESETS.find((c) => c.city === "Los Angeles"),
  "America/Toronto": CITY_PRESETS.find((c) => c.city === "Toronto"),
  "America/Vancouver": { city: "Vancouver", country: "Canada", countryCode: "CA", latitude: 49.2827, longitude: -123.1207, method: "ISNA", madhab: "shafi", timezone: "America/Vancouver" },
  "Australia/Sydney": CITY_PRESETS.find((c) => c.city === "Sydney"),
  "Australia/Melbourne": { city: "Melbourne", country: "Australia", countryCode: "AU", latitude: -37.8136, longitude: 144.9631, method: "MWL", madhab: "shafi", timezone: "Australia/Melbourne" },
};

function notifyLocationUpdated(detail = {}) {
  if (typeof window !== "undefined") {
    try {
      window.dispatchEvent(new CustomEvent(LOCATION_UPDATED_EVENT, { detail }));
    } catch {}
  }
}

/**
 * Resolves the authentic regional calculation method & default madhhab for a location.
 */
export function resolveRegionalConvention({
  countryCode = "",
  country = "",
  timezone = "",
  latitude = null,
  longitude = null,
} = {}) {
  const code = String(countryCode || "").trim().toUpperCase();
  if (code && COUNTRY_CONVENTION_MAP[code]) {
    return { ...COUNTRY_CONVENTION_MAP[code] };
  }

  const cLower = String(country || "").toLowerCase();
  if (cLower.includes("india") || cLower.includes("pakistan") || cLower.includes("bangladesh") || cLower.includes("afghanistan")) {
    return { methodId: "Karachi", madhabId: "hanafi" };
  }
  if (cLower.includes("saudi") || cLower.includes("oman") || cLower.includes("yemen") || cLower.includes("bahrain")) {
    return { methodId: "Makkah", madhabId: "shafi" };
  }
  if (cLower.includes("united arab emirates") || cLower.includes("uae") || cLower.includes("dubai")) {
    return { methodId: "Dubai", madhabId: "shafi" };
  }
  if (cLower.includes("qatar")) return { methodId: "Qatar", madhabId: "shafi" };
  if (cLower.includes("kuwait")) return { methodId: "Kuwait", madhabId: "shafi" };
  if (cLower.includes("egypt") || cLower.includes("palestine") || cLower.includes("jordan")) {
    return { methodId: "Egypt", madhabId: "shafi" };
  }
  if (cLower.includes("turkey") || cLower.includes("türkiye")) {
    return { methodId: "Turkey", madhabId: "hanafi" };
  }
  if (cLower.includes("singapore") || cLower.includes("malaysia") || cLower.includes("indonesia") || cLower.includes("brunei")) {
    return { methodId: "Singapore", madhabId: "shafi" };
  }
  if (cLower.includes("united kingdom") || cLower.includes("uk") || cLower.includes("ireland")) {
    return { methodId: "Moonsighting", madhabId: "shafi" };
  }
  if (cLower.includes("united states") || cLower.includes("canada")) {
    return { methodId: "ISNA", madhabId: "shafi" };
  }
  if (cLower.includes("iran")) {
    return { methodId: "Tehran", madhabId: "shafi" };
  }

  const tz = String(timezone || "");
  if (tz && TIMEZONE_FALLBACK_MAP[tz]) {
    const preset = TIMEZONE_FALLBACK_MAP[tz];
    return { methodId: preset.method || "MWL", madhabId: preset.madhab || "shafi" };
  }
  if (tz.startsWith("America/")) return { methodId: "ISNA", madhabId: "shafi" };
  if (tz.startsWith("Asia/Kolkata") || tz.startsWith("Asia/Calcutta") || tz.startsWith("Asia/Karachi") || tz.startsWith("Asia/Dhaka")) {
    return { methodId: "Karachi", madhabId: "hanafi" };
  }
  if (tz.startsWith("Asia/Jakarta") || tz.startsWith("Asia/Kuala_Lumpur") || tz.startsWith("Asia/Singapore")) {
    return { methodId: "Singapore", madhabId: "shafi" };
  }
  if (tz.startsWith("Europe/London") || tz.startsWith("Europe/Belfast")) {
    return { methodId: "Moonsighting", madhabId: "shafi" };
  }

  // Coordinate fallback bounding boxes for major regions
  if (Number.isFinite(latitude) && Number.isFinite(longitude)) {
    // South Asia bounding box
    if (latitude >= 6 && latitude <= 37 && longitude >= 60 && longitude <= 97) {
      return { methodId: "Karachi", madhabId: "hanafi" };
    }
    // North America
    if (latitude >= 24 && latitude <= 72 && longitude >= -168 && longitude <= -52) {
      return { methodId: "ISNA", madhabId: "shafi" };
    }
  }

  return { methodId: "MWL", madhabId: "shafi" };
}

/**
 * Infers a best-guess local zone location from the browser/system IANA timezone.
 */
export function inferLocationFromDeviceTimezone() {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz && TIMEZONE_FALLBACK_MAP[tz]) {
      return { ...TIMEZONE_FALLBACK_MAP[tz], isInferred: true, isAuto: false };
    }
    if (tz) {
      const matchingPreset = CITY_PRESETS.find((p) => p.timezone === tz);
      if (matchingPreset) {
        return { ...matchingPreset, isInferred: true, isAuto: false };
      }
      // Broad prefix fallback
      if (tz.startsWith("America/")) {
        return { ...CITY_PRESETS.find((c) => c.city === "New York"), timezone: tz, isInferred: true, isAuto: false };
      }
      if (tz.startsWith("Europe/")) {
        return { ...CITY_PRESETS.find((c) => c.city === "London"), timezone: tz, isInferred: true, isAuto: false };
      }
      if (tz.startsWith("Australia/")) {
        return { ...CITY_PRESETS.find((c) => c.city === "Sydney"), timezone: tz, isInferred: true, isAuto: false };
      }
    }
  } catch {}
  return { ...CITY_PRESETS[0], isInferred: true, isAuto: false };
}

export function hasSavedLocation() {
  try {
    const raw = localStorage.getItem(LOCATION_STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    return Boolean(parsed && Number.isFinite(parsed.latitude) && Number.isFinite(parsed.longitude));
  } catch {
    return false;
  }
}

/**
 * Returns the currently active location from localStorage or inferred local timezone zone.
 */
export function getSavedLocation() {
  try {
    const raw = localStorage.getItem(LOCATION_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Number.isFinite(parsed.latitude) && Number.isFinite(parsed.longitude)) {
        return parsed;
      }
    }
  } catch {}
  return inferLocationFromDeviceTimezone();
}

/**
 * Saves selected location to localStorage and notifies listeners.
 */
export function saveLocation(locationObj) {
  try {
    localStorage.setItem(LOCATION_STORAGE_KEY, JSON.stringify(locationObj));
  } catch {}
  syncSettingsToUserVault({ location: locationObj });
  notifyLocationUpdated({ location: locationObj });
  return locationObj;
}

/**
 * Returns calculation preferences (method, madhhab, optional minute adjustments).
 * Automatically derives regional method/madhhab from active location if not manually customized.
 */
export function getCalculationPreferences() {
  let saved = null;
  try {
    const raw = localStorage.getItem(CALC_PREFS_KEY);
    if (raw) {
      saved = JSON.parse(raw);
    }
  } catch {}

  const loc = getSavedLocation();
  const regional = resolveRegionalConvention({
    countryCode: loc?.countryCode,
    country: loc?.country,
    timezone: loc?.timezone,
    latitude: loc?.latitude,
    longitude: loc?.longitude,
  });

  if (saved && typeof saved === "object") {
    return {
      methodId: saved.isCustomMethod && saved.methodId ? saved.methodId : (saved.methodId || loc?.method || regional.methodId),
      madhabId: saved.isCustomMadhab && saved.madhabId ? saved.madhabId : (saved.madhabId || loc?.madhab || regional.madhabId),
      isCustomMethod: Boolean(saved.isCustomMethod),
      isCustomMadhab: Boolean(saved.isCustomMadhab),
      adjustments: saved.adjustments && typeof saved.adjustments === "object" ? saved.adjustments : {},
    };
  }

  return {
    methodId: loc?.method || regional.methodId || "MWL",
    madhabId: loc?.madhab || regional.madhabId || "shafi",
    isCustomMethod: false,
    isCustomMadhab: false,
    adjustments: {},
  };
}

/**
 * Saves calculation preferences and notifies listeners.
 */
export function saveCalculationPreferences(prefs) {
  const normalized = {
    methodId: prefs?.methodId || "MWL",
    madhabId: prefs?.madhabId || "shafi",
    isCustomMethod: Boolean(prefs?.isCustomMethod),
    isCustomMadhab: Boolean(prefs?.isCustomMadhab),
    adjustments: prefs?.adjustments && typeof prefs.adjustments === "object" ? prefs.adjustments : {},
  };
  try {
    localStorage.setItem(CALC_PREFS_KEY, JSON.stringify(normalized));
  } catch {}
  syncSettingsToUserVault({ calcPrefs: normalized });
  notifyLocationUpdated({ calcPrefs: normalized });
  return normalized;
}

/**
 * Automatically aligns calculation method & madhhab to the given location's local convention
 * unless the user explicitly chose custom overrides (or forceAuto is true).
 */
export function syncCalculationPreferencesForLocation(locationObj, forceAuto = false) {
  const current = getCalculationPreferences();
  const regional = resolveRegionalConvention({
    countryCode: locationObj?.countryCode,
    country: locationObj?.country,
    timezone: locationObj?.timezone,
    latitude: locationObj?.latitude,
    longitude: locationObj?.longitude,
  });

  const nextMethodId =
    forceAuto || !current.isCustomMethod
      ? locationObj?.method || regional.methodId
      : current.methodId;
  const nextMadhabId =
    forceAuto || !current.isCustomMadhab
      ? locationObj?.madhab || regional.madhabId
      : current.madhabId;

  return saveCalculationPreferences({
    ...current,
    methodId: nextMethodId,
    madhabId: nextMadhabId,
    isCustomMethod: forceAuto ? false : current.isCustomMethod,
    isCustomMadhab: forceAuto ? false : current.isCustomMadhab,
  });
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 4500) {
  if (typeof fetch !== "function") {
    throw new Error("Fetch API unavailable");
  }
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await fetch(url, {
      ...options,
      signal: controller ? controller.signal : undefined,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.json();
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Resolves exact IANA timezone for arbitrary (lat, lng) using Open-Meteo's free timezone=auto API.
 */
export async function resolveTimezoneForCoordinates(lat, lng) {
  try {
    const data = await fetchWithTimeout(
      `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lng)}&timezone=auto&forecast_days=1`,
      {},
      3500
    );
    if (data?.timezone && typeof data.timezone === "string") {
      return data.timezone;
    }
  } catch {}
  return undefined;
}

/**
 * Reverse geocodes (lat, lng) to real city/locality, country, countryCode & timezone.
 */
export async function reverseGeocodeCoordinates(lat, lng) {
  const nearest = findNearestCity(lat, lng);
  let city = nearest ? nearest.city : "";
  let area = "";
  let country = nearest ? nearest.country : "";
  let countryCode = nearest?.countryCode || "";
  let timezone = nearest?.timezone;

  try {
    const [geoRes, tzRes] = await Promise.allSettled([
      fetchWithTimeout(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}&zoom=14&addressdetails=1`,
        { headers: { Accept: "application/json" } },
        4500
      ),
      resolveTimezoneForCoordinates(lat, lng),
    ]);

    if (geoRes.status === "fulfilled" && geoRes.value?.address) {
      const addr = geoRes.value.address;
      city =
        addr.city ||
        addr.town ||
        addr.municipality ||
        addr.village ||
        addr.state_district ||
        addr.county ||
        addr.state ||
        city ||
        "Local Area";
      area = addr.suburb || addr.neighbourhood || addr.quarter || "";
      country = addr.country || country || "";
      countryCode = (addr.country_code || countryCode || "").toUpperCase();
    }

    if (tzRes.status === "fulfilled" && tzRes.value) {
      timezone = tzRes.value;
    }
  } catch {}

  if (!timezone) {
    try {
      timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    } catch {}
  }

  const regional = resolveRegionalConvention({
    countryCode,
    country,
    timezone,
    latitude: lat,
    longitude: lng,
  });

  return {
    city: city || "Detected Location",
    area: area && area !== city ? area : undefined,
    country: country || "Local Zone",
    countryCode: countryCode || undefined,
    latitude: lat,
    longitude: lng,
    timezone,
    method: regional.methodId,
    madhab: regional.madhabId,
  };
}

/**
 * Searches cities worldwide using OpenStreetMap Nominatim + local presets.
 */
export async function searchCities(query) {
  const q = String(query || "").trim();
  if (!q) return [];

  const qLower = q.toLowerCase();
  const localMatches = CITY_PRESETS.filter(
    (c) =>
      c.city.toLowerCase().includes(qLower) ||
      c.country.toLowerCase().includes(qLower)
  ).map((c) => ({ ...c, source: "preset" }));

  if (q.length < 2) return localMatches;

  try {
    const results = await fetchWithTimeout(
      `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(q)}&addressdetails=1&limit=7`,
      { headers: { Accept: "application/json" } },
      4500
    );

    if (Array.isArray(results)) {
      const remoteMatches = results
        .map((item) => {
          const lat = parseFloat(item.lat);
          const lng = parseFloat(item.lon);
          if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
          const addr = item.address || {};
          const city =
            addr.city ||
            addr.town ||
            addr.village ||
            addr.municipality ||
            addr.state_district ||
            addr.county ||
            item.name ||
            item.display_name?.split(",")[0]?.trim();
          const country = addr.country || "";
          const countryCode = (addr.country_code || "").toUpperCase();
          if (!city) return null;
          const regional = resolveRegionalConvention({
            countryCode,
            country,
            latitude: lat,
            longitude: lng,
          });
          return {
            city,
            region: addr.state || addr.region || "",
            country,
            countryCode,
            latitude: lat,
            longitude: lng,
            method: regional.methodId,
            madhab: regional.madhabId,
            source: "osm",
          };
        })
        .filter(Boolean);

      // Deduplicate by city + country
      const seen = new Set();
      const combined = [];
      for (const item of [...localMatches, ...remoteMatches]) {
        const key = `${item.city.toLowerCase()}|${item.country.toLowerCase()}`;
        if (!seen.has(key)) {
          seen.add(key);
          combined.push(item);
        }
      }
      return combined.slice(0, 10);
    }
  } catch {}

  return localMatches;
}

/**
 * Requests GPS position from browser navigator.geolocation, reverse-geocodes
 * the exact city/country/timezone, and syncs regional prayer convention.
 */
export function requestDeviceLocation({ forceAutoPrefs = true } = {}) {
  return new Promise((resolve, reject) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      reject(new Error("Geolocation is not supported by your browser."));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        const resolved = await reverseGeocodeCoordinates(latitude, longitude);
        const autoLocation = {
          ...resolved,
          isAuto: true,
          isInferred: false,
          updatedAt: new Date().toISOString(),
        };
        saveLocation(autoLocation);
        syncCalculationPreferencesForLocation(autoLocation, forceAutoPrefs);
        resolve(autoLocation);
      },
      (err) => {
        let msg = "Could not detect location.";
        if (err.code === 1) msg = "Location permission was denied.";
        else if (err.code === 2) msg = "Position unavailable.";
        else if (err.code === 3) msg = "Location request timed out.";
        reject(new Error(msg));
      },
      { timeout: 10000, enableHighAccuracy: true }
    );
  });
}

/**
 * Automatically detects the user's local zone on app startup when no location
 * has been manually saved yet (or refreshes GPS silently if permission is already granted).
 */
export async function detectLocationAutomatically({ tryGpsIfGranted = true } = {}) {
  const alreadySaved = hasSavedLocation();
  const currentSaved = alreadySaved ? getSavedLocation() : null;

  // Don't override a user's manually chosen city or pinned location
  if (alreadySaved && currentSaved && !currentSaved.isInferred && !currentSaved.isAuto) {
    return currentSaved;
  }

  // 1. If geolocation permission is already granted, silently refresh accurate GPS
  if (
    tryGpsIfGranted &&
    typeof navigator !== "undefined" &&
    navigator.permissions?.query
  ) {
    try {
      const perm = await navigator.permissions.query({ name: "geolocation" });
      if (perm.state === "granted") {
        const gpsLoc = await requestDeviceLocation({ forceAutoPrefs: false });
        return gpsLoc;
      }
    } catch {}
  }

  // 2. If no location saved yet, try lightweight IP geolocation to get city/coords/method
  if (!alreadySaved) {
    try {
      const ipData = await fetchWithTimeout("https://get.geojs.io/v1/ip/geo.json", {}, 3500);
      const lat = parseFloat(ipData?.latitude);
      const lng = parseFloat(ipData?.longitude);
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        const tz = ipData.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone;
        const regional = resolveRegionalConvention({
          countryCode: ipData.country_code,
          country: ipData.country,
          timezone: tz,
          latitude: lat,
          longitude: lng,
        });
        const ipLocation = {
          city: ipData.city || inferLocationFromDeviceTimezone().city,
          country: ipData.country || "",
          countryCode: (ipData.country_code || "").toUpperCase(),
          latitude: lat,
          longitude: lng,
          timezone: tz,
          method: regional.methodId,
          madhab: regional.madhabId,
          isAuto: true,
          isInferred: true,
          detectionSource: "ip",
          updatedAt: new Date().toISOString(),
        };
        saveLocation(ipLocation);
        syncCalculationPreferencesForLocation(ipLocation, false);
        return ipLocation;
      }
    } catch {}

    // 3. Fallback: persist device-timezone inferred location & regional prefs
    const inferred = inferLocationFromDeviceTimezone();
    saveLocation(inferred);
    syncCalculationPreferencesForLocation(inferred, false);
    return inferred;
  }

  return currentSaved;
}

/**
 * Finds the closest city preset given coordinates
 */
function findNearestCity(lat, lng) {
  let minDistance = Infinity;
  let nearest = null;

  for (const preset of CITY_PRESETS) {
    const dLat = (preset.latitude - lat) * (Math.PI / 180);
    const dLng = (preset.longitude - lng) * (Math.PI / 180);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat * (Math.PI / 180)) *
        Math.cos(preset.latitude * (Math.PI / 180)) *
        Math.sin(dLng / 2) *
        Math.sin(dLng / 2);
    const distance = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    if (distance < minDistance) {
      minDistance = distance;
      nearest = preset;
    }
  }

  const EARTH_RADIUS_KM = 6371;
  if (minDistance * EARTH_RADIUS_KM > 150) {
    return null;
  }
  return nearest;
}

/**
 * Resolves adhan calculation parameters based on method ID, madhab, and optional coordinates
 * (applies recommended high-latitude rule automatically for northern/southern regions).
 */
export function resolveCalculationParameters(methodId, madhabId, coords = null) {
  let params = CalculationMethod.MuslimWorldLeague();

  switch (methodId) {
    case "ISNA":
      params = CalculationMethod.NorthAmerica();
      break;
    case "Makkah":
      params = CalculationMethod.UmmAlQura();
      break;
    case "Egypt":
      params = CalculationMethod.Egyptian();
      break;
    case "Karachi":
      params = CalculationMethod.Karachi();
      break;
    case "Dubai":
      params = CalculationMethod.Dubai();
      break;
    case "Qatar":
      params = CalculationMethod.Qatar();
      break;
    case "Kuwait":
      params = CalculationMethod.Kuwait();
      break;
    case "Singapore":
      params = CalculationMethod.Singapore();
      break;
    case "Turkey":
      params = CalculationMethod.Turkey();
      break;
    case "Moonsighting":
      params = CalculationMethod.MoonsightingCommittee();
      break;
    case "Tehran":
      params = CalculationMethod.Tehran();
      break;
    default:
      params = CalculationMethod.MuslimWorldLeague();
  }

  if (madhabId === "hanafi") {
    params.madhab = Madhab.Hanafi;
  } else {
    params.madhab = Madhab.Shafi;
  }

  if (coords && Number.isFinite(coords.latitude) && Number.isFinite(coords.longitude)) {
    try {
      params.highLatitudeRule = HighLatitudeRule.recommended(coords);
    } catch {}
  }
  try {
    params.polarCircleResolution = PolarCircleResolution.AqrabYaum;
  } catch {}

  return params;
}

export function getMethodDisplayName(methodId) {
  return CALCULATION_METHODS.find((m) => m.id === methodId)?.name || methodId || "MWL";
}

/**
 * Calculates exact Qibla compass bearing (in degrees, 0 to 360)
 */
export function calculateQiblaBearing(lat, lng) {
  try {
    const coords = new Coordinates(lat, lng);
    return Math.round(Qibla(coords));
  } catch {
    return 294;
  }
}
