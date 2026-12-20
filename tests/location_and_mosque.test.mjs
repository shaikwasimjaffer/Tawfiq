import { test, describe, beforeEach } from "node:test";
import assert from "node:assert/strict";

// Mock localStorage
const mockStorage = new Map();
globalThis.localStorage = {
  getItem: (key) => (mockStorage.has(key) ? mockStorage.get(key) : null),
  setItem: (key, val) => mockStorage.set(key, String(val)),
  removeItem: (key) => mockStorage.delete(key),
  clear: () => mockStorage.clear(),
  get length() {
    return mockStorage.size;
  },
  key: (i) => Array.from(mockStorage.keys())[i] || null,
};

const {
  CITY_PRESETS,
  getSavedLocation,
  saveLocation,
  getCalculationPreferences,
  saveCalculationPreferences,
  resolveRegionalConvention,
  syncCalculationPreferencesForLocation,
  inferLocationFromDeviceTimezone,
} = await import("../src/lib/locationService.js");

const { getPrayerTimes } = await import("../src/lib/prayerUtils.js");

const {
  calculateDistanceKm,
  formatDistance,
  fetchNearbyMosques,
  findNearestMosques,
  searchMosquesAndCities,
  getSelectedMosque,
  saveSelectedMosque,
  clearSelectedMosque,
  unpinMosque,
  applyMosqueAsPrayerLocation,
} = await import("../src/lib/mosqueService.js");

describe("Local Zone Prayer Timings & Nearest Mosque Service", () => {
  beforeEach(() => {
    mockStorage.clear();
  });

  test("1. Resolves authentic regional calculation conventions by country/timezone", () => {
    assert.deepEqual(resolveRegionalConvention({ countryCode: "IN" }), {
      methodId: "Karachi",
      madhabId: "hanafi",
    });
    assert.deepEqual(resolveRegionalConvention({ countryCode: "PK" }), {
      methodId: "Karachi",
      madhabId: "hanafi",
    });
    assert.deepEqual(resolveRegionalConvention({ countryCode: "SA" }), {
      methodId: "Makkah",
      madhabId: "shafi",
    });
    assert.deepEqual(resolveRegionalConvention({ countryCode: "US" }), {
      methodId: "ISNA",
      madhabId: "shafi",
    });
    assert.deepEqual(resolveRegionalConvention({ countryCode: "GB" }), {
      methodId: "Moonsighting",
      madhabId: "shafi",
    });
    assert.deepEqual(resolveRegionalConvention({ countryCode: "MY" }), {
      methodId: "Singapore",
      madhabId: "shafi",
    });
    assert.deepEqual(resolveRegionalConvention({ countryCode: "TR" }), {
      methodId: "Turkey",
      madhabId: "hanafi",
    });
  });

  test("2. Infers local zone from device timezone instead of hardcoding Makkah when no location saved", () => {
    const inferred = inferLocationFromDeviceTimezone();
    assert.ok(inferred.city, "Inferred location should have a city");
    assert.ok(Number.isFinite(inferred.latitude));
    assert.ok(Number.isFinite(inferred.longitude));
    assert.ok(inferred.timezone);

    const loc = getSavedLocation();
    assert.equal(loc.city, inferred.city);
  });

  test("3. Auto-syncs regional calculation method & madhhab when location changes unless custom locked", () => {
    const hyderabad = CITY_PRESETS.find((c) => c.city === "Hyderabad");
    saveLocation(hyderabad);
    const hydPrefs = syncCalculationPreferencesForLocation(hyderabad, false);
    assert.equal(hydPrefs.methodId, "Karachi");
    assert.equal(hydPrefs.madhabId, "hanafi");

    // Switch to New York -> auto-updates to ISNA + shafi
    const ny = CITY_PRESETS.find((c) => c.city === "New York");
    saveLocation(ny);
    const nyPrefs = syncCalculationPreferencesForLocation(ny, false);
    assert.equal(nyPrefs.methodId, "ISNA");
    assert.equal(nyPrefs.madhabId, "shafi");

    // Lock custom madhhab -> switching back to Hyderabad preserves custom madhhab
    saveCalculationPreferences({ ...nyPrefs, madhabId: "shafi", isCustomMadhab: true });
    saveLocation(hyderabad);
    const customPreserved = syncCalculationPreferencesForLocation(hyderabad, false);
    assert.equal(customPreserved.methodId, "Karachi");
    assert.equal(customPreserved.madhabId, "shafi");
  });

  test("4. Hanafi vs Shafi Asr and per-prayer minute adjustments accurately affect prayer times", () => {
    const hyderabad = CITY_PRESETS.find((c) => c.city === "Hyderabad");
    const date = new Date("2026-12-20T06:00:00Z");

    const shafiTimes = getPrayerTimes(date, hyderabad, { methodId: "Karachi", madhabId: "shafi" });
    const hanafiTimes = getPrayerTimes(date, hyderabad, { methodId: "Karachi", madhabId: "hanafi" });
    assert.ok(
      hanafiTimes.asr.getTime() > shafiTimes.asr.getTime() + 20 * 60000,
      "Hanafi Asr must be later than Shafi Asr"
    );

    const adjustedTimes = getPrayerTimes(date, hyderabad, {
      methodId: "Karachi",
      madhabId: "hanafi",
      adjustments: { fajr: 5, maghrib: 2 },
    });
    assert.equal(
      adjustedTimes.fajr.getTime() - hanafiTimes.fajr.getTime(),
      5 * 60000,
      "Fajr adjustment of +5m applied"
    );
    assert.equal(
      adjustedTimes.maghrib.getTime() - hanafiTimes.maghrib.getTime(),
      2 * 60000,
      "Maghrib adjustment of +2m applied"
    );
  });

  test("5. Haversine distance & formatting compute accurate mosque proximity", () => {
    // ~1.11 km per 0.01 deg latitude
    const km = calculateDistanceKm(17.385, 78.4867, 17.395, 78.4867);
    assert.ok(Math.abs(km - 1.11) < 0.05, `Expected ~1.11 km, got ${km}`);
    assert.equal(formatDistance(0.34), "340 m");
    assert.equal(formatDistance(1.46), "1.5 km");
  });

  test("6. fetchNearbyMosques parses Overpass elements, deduplicates, and sorts nearest-first", async () => {
    const origFetch = globalThis.fetch;
    globalThis.fetch = async () => ({
      ok: true,
      json: async () => ({
        elements: [
          {
            type: "node",
            id: 1,
            lat: 17.405,
            lon: 78.4867,
            tags: { name: "Farther Masjid", "addr:street": "Road 2" },
          },
          {
            type: "way",
            id: 2,
            center: { lat: 17.387, lon: 78.4867 },
            tags: { "name:en": "Masjid-e-Noor", "addr:suburb": "Abids" },
          },
          {
            type: "node",
            id: 3,
            lat: 17.387,
            lon: 78.4867,
            tags: { name: "Masjid-e-Noor" }, // duplicate node/way
          },
        ],
      }),
    });

    try {
      const mosques = await fetchNearbyMosques(17.385, 78.4867, { forceRefresh: true });
      assert.equal(mosques.length, 2, "Should deduplicate matching node/way");
      assert.equal(mosques[0].name, "Masjid-e-Noor", "Nearest mosque must be first");
      assert.ok(mosques[0].distanceKm < mosques[1].distanceKm);
      assert.ok(mosques[0].distanceText, "Should include formatted distanceText");
      assert.ok(Number.isFinite(mosques[0].walkMinutes), "Should include estimated walkMinutes");
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  test("8. findNearestMosques falls back to Nominatim if Overpass fails & unpinMosque resets cleanly", async () => {
    const origFetch = globalThis.fetch;
    globalThis.fetch = async (url) => {
      if (String(url).includes("overpass")) {
        throw new Error("Overpass timeout");
      }
      return {
        ok: true,
        json: async () => [
          {
            place_id: 501,
            name: "Jama Masjid",
            display_name: "Jama Masjid, Old City, Hyderabad",
            lat: "17.3616",
            lon: "78.4747",
            address: { road: "Charminar Rd", city: "Hyderabad" },
          },
        ],
      };
    };

    try {
      const list = await findNearestMosques(17.36, 78.47, { forceRefresh: true });
      assert.equal(list.length, 1);
      assert.equal(list[0].name, "Jama Masjid");

      const hyderabad = CITY_PRESETS.find((c) => c.city === "Hyderabad");
      saveLocation(hyderabad);
      await applyMosqueAsPrayerLocation(list[0]);
      assert.equal(getSelectedMosque().name, "Jama Masjid");
      assert.equal(getSavedLocation().isMosquePinned, true);

      const cleaned = unpinMosque();
      assert.equal(getSelectedMosque(), null);
      assert.equal(cleaned.isMosquePinned, false);
      assert.equal(cleaned.mosqueName, undefined);

      const search = await searchMosquesAndCities("Hyderabad", 17.36, 78.47);
      assert.ok(search.cities.length >= 1, "Unified search returns cities");
      assert.ok(search.mosques.length >= 1, "Unified search returns mosques");
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  test("7. Pinning & clearing a nearest mosque updates active location and preferences", async () => {
    const origFetch = globalThis.fetch;
    globalThis.fetch = async (url) => {
      if (String(url).includes("nominatim")) {
        return {
          ok: true,
          json: async () => ({
            address: {
              city: "Hyderabad",
              suburb: "Banjara Hills",
              country: "India",
              country_code: "in",
            },
          }),
        };
      }
      return {
        ok: true,
        json: async () => ({ timezone: "Asia/Kolkata" }),
      };
    };

    try {
      const result = await applyMosqueAsPrayerLocation({
        id: "osm_node_99",
        name: "Masjid-e-Alamgir",
        address: "Banjara Hills, Hyderabad",
        latitude: 17.4156,
        longitude: 78.4347,
        distanceKm: 0.42,
      });

      assert.equal(result.mosque.name, "Masjid-e-Alamgir");
      assert.equal(getSelectedMosque().name, "Masjid-e-Alamgir");
      assert.equal(getSavedLocation().mosqueName, "Masjid-e-Alamgir");
      assert.equal(getSavedLocation().timezone, "Asia/Kolkata");
      assert.equal(getCalculationPreferences().methodId, "Karachi");
      assert.equal(getCalculationPreferences().madhabId, "hanafi");

      clearSelectedMosque();
      assert.equal(getSelectedMosque(), null);
    } finally {
      globalThis.fetch = origFetch;
    }
  });
});
