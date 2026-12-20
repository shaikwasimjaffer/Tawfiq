import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import {
  X,
  MapPin,
  Building2,
  Search,
  RefreshCw,
  Navigation,
  ExternalLink,
  Check,
  Sliders,
  Plus,
} from "lucide-react";
import { toast } from "sonner";
import {
  CALCULATION_METHODS,
  MADHHABS,
  requestDeviceLocation,
  saveLocation,
  saveCalculationPreferences,
  syncCalculationPreferencesForLocation,
  resolveTimezoneForCoordinates,
  resolveRegionalConvention,
} from "@/lib/locationService";
import {
  findNearestMosques,
  searchMosquesAndCities,
  applyMosqueAsPrayerLocation,
  unpinMosque,
} from "@/lib/mosqueService";
import { PRAYERS, PRAYER_NAMES } from "@/lib/prayerUtils";

/**
 * Simple, user-friendly slide-up sheet for choosing a local mosque or city
 * and automatically keeping prayer timings accurate for the user's local zone.
 */
export default function NearestMosqueSheet({
  isOpen,
  onClose,
  location,
  calcPrefs,
  selectedMosque,
  onUpdated,
}) {
  const [query, setQuery] = useState("");
  const [isLocating, setIsLocating] = useState(false);
  const [isLoadingNearby, setIsLoadingNearby] = useState(false);
  const [nearbyMosques, setNearbyMosques] = useState([]);
  const [searchResults, setSearchResults] = useState(null); // { mosques, cities }
  const [isSearching, setIsSearching] = useState(false);
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customName, setCustomName] = useState("");
  const [showAdjust, setShowAdjust] = useState(false);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  // Load nearest mosques automatically whenever the sheet opens or coordinates change
  useEffect(() => {
    if (!isOpen || !location) return;
    let cancelled = false;
    setIsLoadingNearby(true);
    findNearestMosques(location.latitude, location.longitude)
      .then((list) => {
        if (!cancelled) setNearbyMosques(list);
      })
      .catch(() => {
        if (!cancelled) setNearbyMosques([]);
      })
      .finally(() => {
        if (!cancelled) setIsLoadingNearby(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, location?.latitude, location?.longitude]);

  // Unified debounced search (searches both mosques and cities)
  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setSearchResults(null);
      setIsSearching(false);
      return;
    }
    let cancelled = false;
    setIsSearching(true);
    const timer = setTimeout(async () => {
      try {
        const res = await searchMosquesAndCities(
          q,
          location?.latitude,
          location?.longitude
        );
        if (!cancelled) setSearchResults(res);
      } catch {
        if (!cancelled) setSearchResults({ mosques: [], cities: [] });
      } finally {
        if (!cancelled) setIsSearching(false);
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, location?.latitude, location?.longitude]);

  if (!isOpen || typeof document === "undefined") return null;

  const handleUseCurrentLocation = async () => {
    setIsLocating(true);
    try {
      unpinMosque();
      const autoLoc = await requestDeviceLocation({ forceAutoPrefs: true });
      const list = await findNearestMosques(autoLoc.latitude, autoLoc.longitude, {
        forceRefresh: true,
      }).catch(() => []);
      setNearbyMosques(list);
      setQuery("");
      setSearchResults(null);
      onUpdated?.();
      toast.success(`Updated to ${autoLoc.city}${autoLoc.country ? `, ${autoLoc.country}` : ""}`, {
        description: list.length > 0 ? `Found ${list.length} nearby mosques` : "Local prayer times updated",
      });
    } catch (err) {
      toast.error(err.message || "Could not access GPS location");
    } finally {
      setIsLocating(false);
    }
  };

  const handleSelectMosque = async (mosque) => {
    try {
      const res = await applyMosqueAsPrayerLocation(mosque);
      onUpdated?.();
      toast.success(`Using ${res.mosque.name}`, {
        description: `Prayer times aligned to ${res.location.city}`,
      });
      onClose?.();
    } catch (err) {
      toast.error(err.message || "Could not select mosque");
    }
  };

  const handleSelectCity = async (cityItem) => {
    try {
      unpinMosque();
      let tz = cityItem.timezone;
      if (!tz && Number.isFinite(cityItem.latitude) && Number.isFinite(cityItem.longitude)) {
        tz = await resolveTimezoneForCoordinates(cityItem.latitude, cityItem.longitude);
      }
      const regional = resolveRegionalConvention({
        countryCode: cityItem.countryCode,
        country: cityItem.country,
        timezone: tz,
        latitude: cityItem.latitude,
        longitude: cityItem.longitude,
      });
      const nextLoc = {
        city: cityItem.city,
        country: cityItem.country,
        countryCode: cityItem.countryCode,
        latitude: cityItem.latitude,
        longitude: cityItem.longitude,
        timezone: tz,
        isAuto: false,
        isInferred: false,
        method: cityItem.method || regional.methodId,
        madhab: cityItem.madhab || regional.madhabId,
      };
      saveLocation(nextLoc);
      const nextPrefs = syncCalculationPreferencesForLocation(nextLoc, false);
      onUpdated?.();
      toast.success(`Location set to ${nextLoc.city}`, {
        description: `Using ${nextPrefs.methodId} · ${nextPrefs.madhabId === "hanafi" ? "Hanafi" : "Standard"}`,
      });
      onClose?.();
    } catch {
      toast.error("Could not switch city");
    }
  };

  const handleUnpinMosque = () => {
    const cleaned = unpinMosque();
    onUpdated?.();
    toast.info(`Switched back to ${cleaned.city} times`);
  };

  const handleSaveCustomMosque = async (e) => {
    e.preventDefault();
    const name = customName.trim();
    if (!name) return;
    await handleSelectMosque({
      id: `custom_${Date.now()}`,
      name,
      address: `${location?.city || ""}${location?.country ? `, ${location.country}` : ""}`,
      city: location?.city || "",
      latitude: location?.latitude,
      longitude: location?.longitude,
      distanceKm: 0,
      source: "custom",
    });
    setCustomName("");
    setShowCustomForm(false);
  };

  const handleMethodChange = (methodId) => {
    saveCalculationPreferences({ ...calcPrefs, methodId, isCustomMethod: true });
    onUpdated?.();
  };

  const handleMadhabChange = (madhabId) => {
    saveCalculationPreferences({ ...calcPrefs, madhabId, isCustomMadhab: true });
    onUpdated?.();
  };

  const handleAdjustment = (prayerKey, delta) => {
    const cur = Number(calcPrefs?.adjustments?.[prayerKey] || 0);
    const next = Math.max(-30, Math.min(45, cur + delta));
    saveCalculationPreferences({
      ...calcPrefs,
      adjustments: { ...(calcPrefs?.adjustments || {}), [prayerKey]: next },
    });
    onUpdated?.();
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Choose local mosque or area"
      className="fixed inset-0 z-[100] flex flex-col justify-end"
    >
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="fixed inset-0 bg-stone-900/50 backdrop-blur-[2px] animate-in fade-in duration-200"
      />

      {/* Slide-up Bottom Sheet */}
      <div
        className="relative w-full max-w-md mx-auto bg-[#FAF8F5] rounded-t-[28px] shadow-[0_-10px_40px_rgba(0,0,0,0.22)] border-t border-[#E5DFD5] px-5 pt-3 z-10 animate-in slide-in-from-bottom duration-300 flex flex-col max-h-[86dvh] overflow-hidden"
        style={{
          paddingBottom: "max(1.25rem, calc(env(safe-area-inset-bottom, 0px) + 1rem))",
        }}
      >
        {/* Grab handle */}
        <div className="w-10 h-1.5 bg-[#D3CDC4] rounded-full mx-auto mb-2.5 shrink-0" />

        {/* Sheet Header */}
        <div className="flex items-center justify-between pb-3 border-b border-[#EAE4D9] shrink-0">
          <div className="min-w-0 pr-2">
            <h3 className="text-[17.5px] font-bold text-stone-900 leading-tight">
              Nearest Mosque & Area
            </h3>
            <p className="text-[12px] text-[#6E685F] truncate mt-0.5">
              {selectedMosque
                ? `Active: ${selectedMosque.name}`
                : `Area: ${location?.city || "Local Zone"}${location?.country ? `, ${location.country}` : ""}`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-[#EFE9DF] text-[#6E685F] hover:bg-[#E4DDCF] flex items-center justify-center transition-colors shrink-0 cursor-pointer"
            aria-label="Close"
          >
            <X size={16} />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="mt-3.5 space-y-3.5 overflow-y-auto min-h-0 flex-1 pr-0.5">
          {/* 1. One-Tap GPS Button */}
          <button
            type="button"
            disabled={isLocating}
            onClick={handleUseCurrentLocation}
            className="w-full py-2.5 px-4 rounded-xl bg-[#134D37] hover:bg-[#0E3B2A] active:scale-[0.99] text-white text-[13.5px] font-semibold flex items-center justify-center gap-2 transition-all shadow-xs disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw size={15} className={isLocating ? "animate-spin" : ""} />
            <span>
              {isLocating ? "Finding your location & mosques..." : "Use My Current Location"}
            </span>
          </button>

          {/* 2. Active Selected Mosque Banner (if one is chosen) */}
          {selectedMosque && (
            <div className="p-3 rounded-2xl bg-[#E7EFEA] border border-[#BFD9C7] flex items-center justify-between gap-2.5">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <Building2 size={13.5} className="text-[#134D37] shrink-0" />
                  <span className="text-[13.5px] font-bold text-stone-900 truncate">
                    {selectedMosque.name}
                  </span>
                </div>
                <p className="text-[11.5px] text-stone-600 truncate mt-0.5">
                  {selectedMosque.distanceText ? `${selectedMosque.distanceText} away` : selectedMosque.address || location?.city}
                  {selectedMosque.walkMinutes ? ` · ~${selectedMosque.walkMinutes} min walk` : ""}
                </p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${selectedMosque.latitude},${selectedMosque.longitude}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-1.5 rounded-full bg-white text-[#134D37] border border-[#BFD9C7] text-[11px] font-semibold inline-flex items-center gap-1 hover:bg-[#FAF8F5]"
                >
                  <Navigation size={11} />
                  <span>Go</span>
                  <ExternalLink size={10} />
                </a>
                <button
                  type="button"
                  onClick={handleUnpinMosque}
                  className="px-2.5 py-1.5 rounded-full bg-white/80 text-stone-600 hover:text-rose-700 border border-[#DDD7CD] text-[11px] font-medium cursor-pointer"
                >
                  Reset
                </button>
              </div>
            </div>
          )}

          {/* 3. Single Unified Search Input */}
          <div className="relative">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search mosque or city..."
              className="w-full pl-10 pr-8 py-2.5 bg-white border border-[#DDD7CD] rounded-xl text-[13.5px] text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-[#134D37]/30"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setSearchResults(null);
                }}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 cursor-pointer"
                aria-label="Clear search"
              >
                <X size={15} />
              </button>
            )}
          </div>

          {/* 4. Results List: Either Search Matches OR Nearest Mosques */}
          {query.trim() ? (
            <div className="space-y-3">
              {isSearching ? (
                <div className="py-5 text-center text-[12.5px] text-stone-500">
                  Searching mosques & cities...
                </div>
              ) : (
                <>
                  {searchResults?.mosques?.length > 0 && (
                    <div>
                      <p className="text-[11.5px] font-semibold uppercase tracking-wider text-[#6E685F] mb-1.5 px-0.5">
                        Mosques
                      </p>
                      <div className="divide-y divide-[#EAE4D9] border border-[#E5DFD5] rounded-2xl bg-white">
                        {searchResults.mosques.map((m) => {
                          const isSelected = selectedMosque?.id === m.id;
                          return (
                            <div key={m.id} className="p-3 flex items-center justify-between gap-2.5">
                              <div className="min-w-0 flex-1">
                                <p className="text-[13.5px] font-semibold text-stone-900 truncate">
                                  {m.name}
                                </p>
                                <p className="text-[11.5px] text-stone-500 truncate mt-0.5">
                                  {m.distanceText ? `${m.distanceText} · ` : ""}
                                  {m.address || m.city || "Mosque"}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleSelectMosque(m)}
                                className={`px-3 py-1.5 rounded-full text-[12px] font-semibold shrink-0 cursor-pointer ${
                                  isSelected
                                    ? "bg-[#134D37] text-white"
                                    : "bg-[#E7EFEA] text-[#134D37] hover:bg-[#D8E7DE]"
                                }`}
                              >
                                {isSelected ? "Active" : "Choose"}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {searchResults?.cities?.length > 0 && (
                    <div>
                      <p className="text-[11.5px] font-semibold uppercase tracking-wider text-[#6E685F] mb-1.5 px-0.5">
                        Cities & Areas
                      </p>
                      <div className="divide-y divide-[#EAE4D9] border border-[#E5DFD5] rounded-2xl bg-white">
                        {searchResults.cities.map((c, idx) => (
                          <div
                            key={`${c.city}-${c.latitude}-${idx}`}
                            className="p-3 flex items-center justify-between gap-2.5"
                          >
                            <div className="min-w-0 flex-1 flex items-center gap-2">
                              <MapPin size={14} className="text-[#134D37] shrink-0" />
                              <div className="min-w-0">
                                <p className="text-[13.5px] font-semibold text-stone-900 truncate">
                                  {c.city}
                                </p>
                                <p className="text-[11.5px] text-stone-500 truncate">
                                  {[c.region, c.country].filter(Boolean).join(", ")}
                                </p>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleSelectCity(c)}
                              className="px-3 py-1.5 rounded-full text-[12px] font-semibold bg-[#F2ECE1] hover:bg-[#E7DFD1] text-stone-800 shrink-0 cursor-pointer"
                            >
                              Set Area
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {!searchResults?.mosques?.length && !searchResults?.cities?.length && (
                    <div className="py-5 text-center text-[12.5px] text-stone-500 border border-[#E5DFD5] rounded-2xl bg-white">
                      No mosques or cities matched "{query}".
                    </div>
                  )}
                </>
              )}
            </div>
          ) : (
            <div>
              <div className="flex items-center justify-between mb-1.5 px-0.5">
                <p className="text-[12px] font-semibold uppercase tracking-wider text-[#6E685F]">
                  Nearest Mosques in {location?.city || "Your Area"}
                </p>
              </div>

              {isLoadingNearby ? (
                <div className="py-6 text-center text-[12.5px] text-stone-500 border border-[#E5DFD5] rounded-2xl bg-white">
                  Finding nearby mosques...
                </div>
              ) : nearbyMosques.length === 0 ? (
                <div className="py-5 px-4 text-center text-[12.5px] text-stone-500 border border-[#E5DFD5] rounded-2xl bg-white">
                  Tap "Use My Current Location" above or search your mosque name.
                </div>
              ) : (
                <div className="divide-y divide-[#EAE4D9] border border-[#E5DFD5] rounded-2xl bg-white">
                  {nearbyMosques.slice(0, 12).map((m) => {
                    const isSelected = selectedMosque?.id === m.id;
                    return (
                      <div
                        key={m.id}
                        className={`p-3 flex items-center justify-between gap-2.5 ${
                          isSelected ? "bg-[#E7EFEA]/60" : ""
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[13.5px] font-semibold text-stone-900 truncate">
                              {m.name}
                            </span>
                          </div>
                          <p className="text-[11.5px] text-stone-500 truncate mt-0.5">
                            {m.distanceText ? `${m.distanceText}` : ""}
                            {m.walkMinutes ? ` · ~${m.walkMinutes} min walk` : ""}
                            {m.address ? ` · ${m.address}` : ""}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleSelectMosque(m)}
                          className={`px-3 py-1.5 rounded-full text-[12px] font-semibold shrink-0 inline-flex items-center gap-1 transition-colors cursor-pointer ${
                            isSelected
                              ? "bg-[#134D37] text-white"
                              : "bg-[#E7EFEA] text-[#134D37] hover:bg-[#D8E7DE]"
                          }`}
                        >
                          {isSelected && <Check size={12} />}
                          <span>{isSelected ? "Active" : "Choose"}</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Simple Manual Mosque Fallback */}
              <div className="mt-2.5">
                {!showCustomForm ? (
                  <button
                    type="button"
                    onClick={() => setShowCustomForm(true)}
                    className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#134D37] hover:underline px-0.5 cursor-pointer"
                  >
                    <Plus size={13} />
                    <span>Don't see your masjid? Add it manually</span>
                  </button>
                ) : (
                  <form
                    onSubmit={handleSaveCustomMosque}
                    className="p-3 rounded-2xl border border-[#E5DFD5] bg-white flex items-center gap-2"
                  >
                    <input
                      type="text"
                      required
                      value={customName}
                      onChange={(e) => setCustomName(e.target.value)}
                      placeholder="Enter mosque name..."
                      className="flex-1 px-3 py-1.5 border border-[#DDD7CD] rounded-xl text-[12.5px] focus:outline-none focus:ring-2 focus:ring-[#134D37]/30"
                    />
                    <button
                      type="submit"
                      className="px-3.5 py-1.5 rounded-xl bg-[#134D37] text-white text-[12px] font-semibold cursor-pointer"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowCustomForm(false)}
                      className="p-1.5 text-stone-400 hover:text-stone-700 cursor-pointer"
                    >
                      <X size={14} />
                    </button>
                  </form>
                )}
              </div>
            </div>
          )}

          {/* 5. Simple Local Prayer Convention Summary + Optional Fine-Tune */}
          <div className="pt-2 border-t border-[#EAE4D9]">
            <div className="flex items-center justify-between text-[12px]">
              <span className="text-[#6E685F]">
                Timings:{" "}
                <strong className="text-stone-800">
                  {calcPrefs?.methodId || "MWL"} ·{" "}
                  {calcPrefs?.madhabId === "hanafi" ? "Hanafi" : "Standard"}
                </strong>
              </span>
              <button
                type="button"
                onClick={() => setShowAdjust((v) => !v)}
                className="inline-flex items-center gap-1 font-semibold text-[#134D37] hover:underline cursor-pointer"
              >
                <Sliders size={12} />
                <span>{showAdjust ? "Hide" : "Adjust"}</span>
              </button>
            </div>

            {showAdjust && (
              <div className="mt-2.5 p-3 rounded-2xl border border-[#E5DFD5] bg-white space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  {MADHHABS.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => handleMadhabChange(m.id)}
                      className={`py-1.5 px-2.5 rounded-xl text-[12px] font-semibold border cursor-pointer ${
                        calcPrefs?.madhabId === m.id
                          ? "bg-[#E7EFEA] border-[#134D37] text-[#134D37]"
                          : "bg-white border-[#DDD7CD] text-stone-700"
                      }`}
                    >
                      {m.id === "hanafi" ? "Hanafi Asr" : "Standard Asr"}
                    </button>
                  ))}
                </div>

                <select
                  value={calcPrefs?.methodId || "MWL"}
                  onChange={(e) => handleMethodChange(e.target.value)}
                  className="w-full px-2.5 py-2 border border-[#DDD7CD] rounded-xl text-[12.5px] bg-white text-stone-800 font-medium"
                >
                  {CALCULATION_METHODS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>

                <div className="divide-y divide-[#EAE4D9]">
                  {PRAYERS.map((pKey) => {
                    const val = Number(calcPrefs?.adjustments?.[pKey] || 0);
                    return (
                      <div key={pKey} className="py-1.5 flex items-center justify-between text-[12px]">
                        <span className="font-medium text-stone-700">{PRAYER_NAMES[pKey]}</span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleAdjustment(pKey, -1)}
                            className="w-6 h-6 rounded-full border border-[#DDD7CD] hover:bg-[#EFECE4] font-bold cursor-pointer"
                          >
                            -
                          </button>
                          <span className="w-10 text-center tabular-nums font-semibold text-[#134D37]">
                            {val > 0 ? `+${val}m` : `${val}m`}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleAdjustment(pKey, 1)}
                            className="w-6 h-6 rounded-full border border-[#DDD7CD] hover:bg-[#EFECE4] font-bold cursor-pointer"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
