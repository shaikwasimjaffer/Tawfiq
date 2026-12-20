import React, { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import {
  X,
  Volume2,
  Play,
  Square,
  Bell,
  Music,
  MapPin,
  Compass,
  Sliders,
  RefreshCw,
  User,
  LogOut,
  Shield,
  Search,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/lib/AuthContext";
import { getUserMiddleName } from "@/lib/userStorage";
import {
  AZAN_VOICES,
  azanAudioService,
} from "@/lib/azanAudioService";
import {
  azanScheduler,
  NOTIFICATION_MODES,
} from "@/lib/azanScheduler";
import {
  CITY_PRESETS,
  CALCULATION_METHODS,
  MADHHABS,
  getSavedLocation,
  saveLocation,
  requestDeviceLocation,
  getCalculationPreferences,
  saveCalculationPreferences,
  calculateQiblaBearing,
  syncCalculationPreferencesForLocation,
  resolveTimezoneForCoordinates,
  resolveRegionalConvention,
  searchCities,
} from "@/lib/locationService";
import {
  clearSelectedMosque,
} from "@/lib/mosqueService";
import { PRAYER_NAMES, PRAYERS } from "@/lib/prayerUtils";

function useAuthSafe() {
  try {
    return useAuth();
  } catch {
    return { user: null, isAuthenticated: false, logout: () => {} };
  }
}

export default function AzanSettingsModal({
  isOpen,
  onClose,
  onLocationOrPrefsChanged,
  initialTab = "location",
}) {
  const navigate = useNavigate();
  const auth = useAuthSafe();
  const user = auth?.user;
  const isAuthenticated = auth?.isAuthenticated;
  const logout = auth?.logout || (() => {});

  const dialogRef = useRef(null);

  // Active Tab: "location" | "audio" | "notifications" | "account"
  const [activeTab, setActiveTab] = useState(initialTab);

  // Location & Calculation State
  const [location, setLocation] = useState(getSavedLocation);
  const [calcPrefs, setCalcPrefs] = useState(getCalculationPreferences);
  const [isLocating, setIsLocating] = useState(false);
  const [cityQuery, setCityQuery] = useState("");
  const [cityResults, setCityResults] = useState([]);
  const [isSearchingCities, setIsSearchingCities] = useState(false);
  const [showMinuteAdjustments, setShowMinuteAdjustments] = useState(false);

  // Audio State
  const [audioState, setAudioState] = useState(() => {
    return (
      (typeof azanAudioService?.getState === "function"
        ? azanAudioService.getState()
        : azanAudioService?.state) || { isPlaying: false, isPaused: false }
    );
  });
  const [activeVoiceId, setActiveVoiceId] = useState(() => {
    return azanAudioService?.getActiveVoice?.()?.id || "makkah";
  });
  const [volume, setVolume] = useState(() => {
    return typeof azanAudioService?.getVolume === "function"
      ? azanAudioService.getVolume()
      : 0.85;
  });

  // Sync all state from storage/services when modal opens
  useEffect(() => {
    if (!isOpen) return;
    setActiveTab(initialTab);
    setLocation(getSavedLocation());
    setCalcPrefs(getCalculationPreferences());
    setActiveVoiceId(azanAudioService?.getActiveVoice?.()?.id || "makkah");
    if (typeof azanAudioService?.getVolume === "function") {
      setVolume(azanAudioService.getVolume());
    }
    setSchedSettings(azanScheduler?.getSettings?.() || {});
    setPermissionState(azanScheduler?.getPermissionState?.() || "default");
  }, [isOpen, initialTab]);

  // Scheduler & Permissions State
  const [schedSettings, setSchedSettings] = useState(() => azanScheduler?.getSettings?.() || {});
  const [permissionState, setPermissionState] = useState(() => azanScheduler?.getPermissionState?.() || "default");

  // Subscribe to audio changes
  useEffect(() => {
    const unsubAudio = typeof azanAudioService?.subscribe === "function"
      ? azanAudioService.subscribe((state) => {
          if (state) setAudioState(state);
        })
      : () => {};

    const unsubSched = typeof azanScheduler?.subscribe === "function"
      ? azanScheduler.subscribe((data) => {
          if (data) {
            setSchedSettings(data.settings);
            setPermissionState(data.permission);
          }
        })
      : () => {};

    return () => {
      unsubAudio();
      unsubSched();
    };
  }, []);

  const handleVoiceChange = (voiceId) => {
    setActiveVoiceId(voiceId);
    azanAudioService.setActiveVoice(voiceId);
    toast.success("Azan reciter updated");
  };

  const handlePreviewVoice = async (voiceId) => {
    if (audioState.isPlaying && audioState.currentVoice?.id === voiceId) {
      azanAudioService.stop();
    } else {
      const ok = await azanAudioService.playAzan(voiceId);
      if (!ok) {
        toast.error("Could not play Azan preview", {
          description: "Browser blocked autoplay or audio failed to load.",
        });
      }
    }
  };

  const handleTestChime = () => {
    azanAudioService.playGentleChime();
    toast.info("Playing gentle Islamic chime");
  };

  const handleVolumeChange = (newVol) => {
    setVolume(newVol);
    azanAudioService.setVolume(newVol);
  };

  const handleRequestPermission = async () => {
    const res = await azanScheduler.requestPermission();
    if (res === "granted") {
      toast.success("Notification permissions enabled!", {
        description: "You will receive timely prayer reminders and Azan notifications.",
      });
    } else if (res === "denied") {
      toast.error("Notification permission denied", {
        description: "Please enable notifications in your browser settings to receive alerts.",
      });
    }
    return res;
  };

  const handlePrayerModeChange = (prayerKey, mode) => {
    azanScheduler.setPrayerAtTimeMode(prayerKey, mode);
  };

  const handleAdvanceChange = (prayerKey, minutes) => {
    azanScheduler.setPrayerAdvanceReminder(prayerKey, minutes);
  };

  const handleSetAllAdvance = (minutes) => {
    if (typeof azanScheduler.setAllAdvanceReminders === "function") {
      azanScheduler.setAllAdvanceReminders(minutes);
    } else {
      for (const key of PRAYERS) {
        azanScheduler.setPrayerAdvanceReminder(key, minutes);
      }
    }
    toast.success(
      minutes > 0
        ? `All prayers set to remind ${minutes} min before`
        : "All advance reminders turned off"
    );
  };

  const handleTestNotification = async () => {
    if (permissionState !== "granted") {
      const res = await handleRequestPermission();
      if (res !== "granted") return;
    }
    azanScheduler.dispatchWebNotification(
      "Tawfiq Prayer Alert",
      "This is a test notification. Reminders will arrive reliably as scheduled.",
      "tawfiq_test"
    );
    toast.success("Test notification sent! Check your system notification banner.");
  };

  const handleSelectCityPreset = async (preset) => {
    let tz = preset.timezone;
    if (!tz && Number.isFinite(preset.latitude) && Number.isFinite(preset.longitude)) {
      tz = await resolveTimezoneForCoordinates(preset.latitude, preset.longitude);
    }
    const regional = resolveRegionalConvention({
      countryCode: preset.countryCode,
      country: preset.country,
      timezone: tz,
      latitude: preset.latitude,
      longitude: preset.longitude,
    });
    const updated = {
      city: preset.city,
      country: preset.country,
      countryCode: preset.countryCode,
      latitude: preset.latitude,
      longitude: preset.longitude,
      timezone: tz,
      isAuto: false,
      isInferred: false,
      method: preset.method || regional.methodId,
      madhab: preset.madhab || regional.madhabId,
    };
    clearSelectedMosque();
    saveLocation(updated);
    const nextPrefs = syncCalculationPreferencesForLocation(updated, false);
    setLocation(updated);
    setCalcPrefs(nextPrefs);
    setCityQuery("");
    setCityResults([]);
    if (onLocationOrPrefsChanged) onLocationOrPrefsChanged(updated, nextPrefs);
    toast.success(`Location updated to ${preset.city}${preset.country ? `, ${preset.country}` : ""}`, {
      description: `Using ${nextPrefs.methodId} (${nextPrefs.madhabId === "hanafi" ? "Hanafi" : "Standard"})`,
    });
  };

  const handleAutoDetectGPS = async () => {
    setIsLocating(true);
    try {
      const autoLoc = await requestDeviceLocation({ forceAutoPrefs: true });
      const nextPrefs = getCalculationPreferences();
      clearSelectedMosque();
      setLocation(autoLoc);
      setCalcPrefs(nextPrefs);
      if (onLocationOrPrefsChanged) onLocationOrPrefsChanged(autoLoc, nextPrefs);
      toast.success(`Auto-detected: ${autoLoc.city}, ${autoLoc.country}`, {
        description: `Local method: ${nextPrefs.methodId} · ${nextPrefs.madhabId === "hanafi" ? "Hanafi" : "Standard"}`,
      });
      return autoLoc;
    } catch (err) {
      toast.error(err.message || "Failed to detect location");
      return null;
    } finally {
      setIsLocating(false);
    }
  };

  const handleMethodChange = (methodId) => {
    const updated = saveCalculationPreferences({
      ...calcPrefs,
      methodId,
      isCustomMethod: true,
    });
    setCalcPrefs(updated);
    if (onLocationOrPrefsChanged) onLocationOrPrefsChanged(location, updated);
    toast.success("Calculation method updated");
  };

  const handleMadhhabChange = (madhabId) => {
    const updated = saveCalculationPreferences({
      ...calcPrefs,
      madhabId,
      isCustomMadhab: true,
    });
    setCalcPrefs(updated);
    if (onLocationOrPrefsChanged) onLocationOrPrefsChanged(location, updated);
    toast.success("Madhhab updated");
  };

  const handleResetToRegionalDefault = () => {
    const nextPrefs = syncCalculationPreferencesForLocation(location, true);
    setCalcPrefs(nextPrefs);
    if (onLocationOrPrefsChanged) onLocationOrPrefsChanged(location, nextPrefs);
    toast.success(`Applied local convention: ${nextPrefs.methodId}`);
  };

  const handlePrayerAdjustmentChange = (prayerKey, deltaMinutes) => {
    const currentAdj = Number(calcPrefs.adjustments?.[prayerKey] || 0);
    const nextVal = Math.max(-30, Math.min(45, currentAdj + deltaMinutes));
    const updated = saveCalculationPreferences({
      ...calcPrefs,
      adjustments: {
        ...(calcPrefs.adjustments || {}),
        [prayerKey]: nextVal,
      },
    });
    setCalcPrefs(updated);
    if (onLocationOrPrefsChanged) onLocationOrPrefsChanged(location, updated);
  };

  // Debounced global city search
  useEffect(() => {
    const q = cityQuery.trim();
    if (!q) {
      setCityResults([]);
      setIsSearchingCities(false);
      return;
    }
    let cancelled = false;
    setIsSearchingCities(true);
    const timer = setTimeout(async () => {
      try {
        const res = await searchCities(q);
        if (!cancelled) setCityResults(res);
      } catch {
        if (!cancelled) setCityResults([]);
      } finally {
        if (!cancelled) setIsSearchingCities(false);
      }
    }, 320);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [cityQuery]);

  const qiblaBearing = calculateQiblaBearing(location.latitude, location.longitude);

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialogRef.current?.focus();

    const handleKeyDown = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === "undefined") return null;

  const selectedCityKey = CITY_PRESETS.some(
    (p) => p.city === location.city && p.country === location.country
  )
    ? `${location.city}|${location.country}`
    : "";

  return createPortal(
    <div
      onClick={onClose}
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-stone-900/55 backdrop-blur-xs animate-in fade-in duration-200"
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-[#F7F5EF] rounded-t-[26px] sm:rounded-[26px] border border-[#E5DFD5] shadow-2xl overflow-hidden h-[84vh] sm:h-[600px] max-h-[90dvh] flex flex-col animate-in slide-in-from-bottom-6 duration-300 outline-none"
        role="dialog"
        aria-modal="true"
        aria-labelledby="azan-settings-title"
      >
        {/* Header */}
        <div className="px-5 pt-4 pb-3 flex items-center justify-between shrink-0">
          <h2 id="azan-settings-title" className="text-[19px] font-bold text-stone-900 tracking-tight">
            Settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full hover:bg-[#EAE5DD] flex items-center justify-center text-stone-500 hover:text-stone-900 transition-colors cursor-pointer"
            aria-label="Close settings"
          >
            <X size={18} />
          </button>
        </div>

        {/* Single-Row Tab Bar (Fits all 4 tabs cleanly without scrolling) */}
        <div className="grid grid-cols-4 border-b border-[#E5DFD5] px-3 text-[12.5px] font-medium shrink-0">
          {[
            { id: "location", label: "Location", Icon: MapPin },
            { id: "audio", label: "Audio", Icon: Music },
            { id: "notifications", label: "Alerts", Icon: Bell },
            { id: "account", label: "Account", Icon: User },
          ].map(({ id, label, Icon }) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`py-2.5 border-b-2 flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  isActive
                    ? "border-[#134D37] text-[#134D37] font-semibold"
                    : "border-transparent text-stone-500 hover:text-stone-900"
                }`}
              >
                <Icon size={14} className="shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {/* Scrollable Tab Body */}
        <div
          className="flex-1 overflow-y-auto px-5 pt-4 space-y-5 text-stone-800"
          style={{
            paddingBottom: "max(1.5rem, calc(env(safe-area-inset-bottom, 0px) + 1.25rem))",
          }}
        >
          {/* TAB 1: LOCATION & CALCULATION */}
          {activeTab === "location" && (
            <div className="space-y-5">
              {/* Current Location Row */}
              <div className="flex items-center justify-between gap-3 pb-4 border-b border-[#E5DFD5]">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <p className="text-[15px] font-semibold text-stone-900 truncate">
                      {location.area ? `${location.area}, ` : ""}
                      {location.city}, {location.country}
                    </p>
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-[#E6F0EA] text-[#134D37] shrink-0">
                      {location.isMosquePinned
                        ? "Mosque"
                        : location.isAuto
                        ? "Auto"
                        : "Manual"}
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-center gap-2.5 flex-wrap text-[11.5px] text-stone-500">
                    {location.timezone && <span className="truncate">{location.timezone}</span>}
                    <button
                      type="button"
                      onClick={() => {
                        if (onClose) onClose();
                        navigate("/qibla");
                      }}
                      className="inline-flex items-center gap-1 text-[12px] font-medium text-[#134D37] hover:underline cursor-pointer"
                    >
                      <Compass size={12} />
                      <span>Qibla {qiblaBearing}°</span>
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={isLocating}
                  onClick={handleAutoDetectGPS}
                  className="shrink-0 px-3.5 py-2 rounded-full text-[12px] font-semibold text-[#134D37] bg-[#E6F0EA] hover:bg-[#DCECE1] border border-[#BFD9C7] inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw size={13} className={isLocating ? "animate-spin" : ""} />
                  <span>{isLocating ? "Locating..." : "Use GPS"}</span>
                </button>
              </div>

              {/* Global City Search */}
              <div className="space-y-1.5">
                <label htmlFor="settings-city-search" className="text-[13px] font-semibold text-stone-900 block">
                  Search Any City or Local Area
                </label>
                <div className="relative">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
                  <input
                    id="settings-city-search"
                    type="text"
                    value={cityQuery}
                    onChange={(e) => setCityQuery(e.target.value)}
                    placeholder="Type city, town, or district..."
                    className="w-full pl-9 pr-8 py-2 bg-white/80 border border-[#DDD7CD] rounded-xl text-[13px] text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-[#134D37]/30"
                  />
                  {cityQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setCityQuery("");
                        setCityResults([]);
                      }}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 cursor-pointer"
                      aria-label="Clear search"
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>

                {cityQuery.trim() && (
                  <div className="divide-y divide-[#E5DFD5] border border-[#DDD7CD] rounded-xl bg-white max-h-40 overflow-y-auto">
                    {isSearchingCities ? (
                      <div className="py-2.5 px-3 text-[12px] text-stone-500">Searching locations...</div>
                    ) : cityResults.length === 0 ? (
                      <div className="py-2.5 px-3 text-[12px] text-stone-500">No matching cities found.</div>
                    ) : (
                      cityResults.map((c, idx) => (
                        <button
                          key={`${c.city}-${c.latitude}-${idx}`}
                          type="button"
                          onClick={() => handleSelectCityPreset(c)}
                          className="w-full py-2 px-3 text-left text-[12.5px] hover:bg-[#E7EFEA]/60 flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <span className="font-semibold text-stone-900 block truncate">{c.city}</span>
                            <span className="text-[11px] text-stone-500 block truncate">
                              {[c.region, c.country].filter(Boolean).join(", ")}
                            </span>
                          </div>
                          <span className="text-[10.5px] font-medium text-[#134D37] shrink-0">
                            {c.method}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>

              {/* Major City Selector */}
              <div className="space-y-1.5">
                <label htmlFor="settings-city-select" className="text-[13px] font-semibold text-stone-900 block">
                  Quick City Presets
                </label>
                <select
                  id="settings-city-select"
                  value={selectedCityKey}
                  onChange={(e) => {
                    const [c, co] = e.target.value.split("|");
                    const preset = CITY_PRESETS.find((p) => p.city === c && p.country === co);
                    if (preset) handleSelectCityPreset(preset);
                  }}
                  className="w-full px-3 py-2.5 bg-white/70 border border-[#DDD7CD] rounded-xl text-[13.5px] text-stone-900 font-medium focus:outline-none focus:ring-2 focus:ring-[#134D37]/30 cursor-pointer"
                >
                  {!selectedCityKey && (
                    <option value="">
                      {location.city}, {location.country} (Detected / Custom)
                    </option>
                  )}
                  {CITY_PRESETS.map((preset) => (
                    <option
                      key={`${preset.city}-${preset.country}`}
                      value={`${preset.city}|${preset.country}`}
                    >
                      {preset.city}, {preset.country}
                    </option>
                  ))}
                </select>
              </div>

              {/* Calculation Method */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="settings-method-select" className="text-[13px] font-semibold text-stone-900 block">
                    Calculation Method
                  </label>
                  {(calcPrefs.isCustomMethod || calcPrefs.isCustomMadhab) && (
                    <button
                      type="button"
                      onClick={handleResetToRegionalDefault}
                      className="text-[11px] font-semibold text-[#134D37] hover:underline cursor-pointer"
                    >
                      Use Local Default
                    </button>
                  )}
                </div>
                <select
                  id="settings-method-select"
                  value={calcPrefs.methodId}
                  onChange={(e) => handleMethodChange(e.target.value)}
                  className="w-full px-3 py-2.5 bg-white/70 border border-[#DDD7CD] rounded-xl text-[13.5px] text-stone-900 font-medium focus:outline-none focus:ring-2 focus:ring-[#134D37]/30 cursor-pointer"
                >
                  {CALCULATION_METHODS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Madhhab Radio List */}
              <div className="space-y-1.5">
                <span className="text-[13px] font-semibold text-stone-900 block">
                  Asr Juristic Method (Madhhab)
                </span>
                <div className="divide-y divide-[#E5DFD5] border-y border-[#E5DFD5]">
                  {MADHHABS.map((madh) => {
                    const isSelected = calcPrefs.madhabId === madh.id;
                    return (
                      <button
                        key={madh.id}
                        type="button"
                        onClick={() => handleMadhhabChange(madh.id)}
                        className={`w-full py-2.5 px-1.5 text-left transition-colors flex items-center gap-2.5 cursor-pointer ${
                          isSelected
                            ? "bg-[#E7EFEA]/70 text-[#134D37]"
                            : "text-stone-800 hover:bg-[#EFECE4]/60"
                        }`}
                      >
                        <span
                          className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                            isSelected
                              ? "border-[#134D37] bg-[#134D37]"
                              : "border-stone-400"
                          }`}
                        >
                          {isSelected && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                        </span>
                        <div className="min-w-0">
                          <span className="block text-[13.5px] font-semibold">{madh.name}</span>
                          <span className="block text-[11.5px] text-stone-500 leading-tight">
                            {madh.desc}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Fine-Tune Prayer Offsets (for Local Mosque Timetable Alignment) */}
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setShowMinuteAdjustments((v) => !v)}
                  className="text-[12px] font-semibold text-[#134D37] flex items-center gap-1.5 hover:underline cursor-pointer"
                >
                  <Sliders size={13} />
                  <span>
                    {showMinuteAdjustments
                      ? "Hide Manual Minute Adjustments"
                      : "Fine-Tune Prayer Times (Minutes)"}
                  </span>
                </button>

                {showMinuteAdjustments && (
                  <div className="mt-2.5 divide-y divide-[#E5DFD5] border border-[#DDD7CD] rounded-xl bg-white/80 px-3">
                    {PRAYERS.map((pKey) => {
                      const val = Number(calcPrefs.adjustments?.[pKey] || 0);
                      return (
                        <div key={pKey} className="py-2 flex items-center justify-between text-[12.5px]">
                          <span className="font-medium text-stone-800">{PRAYER_NAMES[pKey]}</span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handlePrayerAdjustmentChange(pKey, -1)}
                              className="w-6 h-6 rounded-full border border-[#DDD7CD] hover:bg-[#EFECE4] flex items-center justify-center font-bold text-stone-700 cursor-pointer"
                            >
                              -
                            </button>
                            <span className="w-12 text-center tabular-nums font-semibold text-[#134D37]">
                              {val > 0 ? `+${val}m` : `${val}m`}
                            </span>
                            <button
                              type="button"
                              onClick={() => handlePrayerAdjustmentChange(pKey, 1)}
                              className="w-6 h-6 rounded-full border border-[#DDD7CD] hover:bg-[#EFECE4] flex items-center justify-center font-bold text-stone-700 cursor-pointer"
                            >
                              +
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: AZAN AUDIO */}
          {activeTab === "audio" && (
            <div className="space-y-5">
              <div>
                <span className="text-[13px] font-semibold text-stone-900 block mb-2">
                  Muadhin (Reciter)
                </span>
                <div className="divide-y divide-[#E5DFD5] border-y border-[#E5DFD5]">
                  {AZAN_VOICES.map((v) => {
                    const isSelected = activeVoiceId === v.id;
                    const isPreviewing =
                      audioState.isPlaying && audioState.currentVoice?.id === v.id;

                    return (
                      <div
                        key={v.id}
                        className={`py-2.5 px-1.5 transition-colors flex items-center justify-between gap-2 ${
                          isSelected ? "bg-[#E7EFEA]/70" : "hover:bg-[#EFECE4]/60"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleVoiceChange(v.id)}
                          className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <span
                            className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                              isSelected
                                ? "border-[#134D37] bg-[#134D37]"
                                : "border-stone-400"
                            }`}
                          >
                            {isSelected && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                          </span>
                          <div className="min-w-0">
                            <p className="font-semibold text-[14px] text-stone-900 truncate">
                              {v.name}
                            </p>
                            <p className="text-[12px] text-stone-500 truncate">
                              {v.reciter}
                            </p>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => handlePreviewVoice(v.id)}
                          className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 border transition-transform active:scale-90 cursor-pointer ${
                            isPreviewing
                              ? "bg-[#134D37] text-white border-[#134D37]"
                              : "text-[#134D37] border-[#BFD9C7] hover:bg-[#E6F0EA]"
                          }`}
                          aria-label={isPreviewing ? "Stop audio preview" : "Listen to audio preview"}
                        >
                          {isPreviewing ? (
                            <Square size={12} className="fill-current" />
                          ) : (
                            <Play size={12} className="fill-current ml-0.5" />
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Volume */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[13px] font-medium text-stone-800">
                  <span className="flex items-center gap-1.5">
                    <Volume2 size={15} className="text-[#134D37]" />
                    Volume
                  </span>
                  <span className="tabular-nums font-semibold text-[#134D37]">
                    {Math.round(volume * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={volume}
                  onChange={(e) => handleVolumeChange(parseFloat(e.target.value))}
                  className="w-full accent-[#134D37] cursor-pointer h-1.5 bg-[#E0D9CD] rounded-lg"
                />
              </div>

              {/* Gentle Sunnah Chime */}
              <div className="pt-3 border-t border-[#E5DFD5] flex items-center justify-between">
                <div>
                  <span className="text-[13.5px] font-medium text-stone-900 block">
                    Gentle Sunnah Chime
                  </span>
                  <span className="text-[11.5px] text-stone-500">
                    Offline melodic tone
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleTestChime}
                  className="text-[12px] font-semibold text-[#134D37] hover:bg-[#E6F0EA] px-3.5 py-1.5 rounded-full border border-[#BFD9C7] transition-colors cursor-pointer"
                >
                  Test Chime
                </button>
              </div>
            </div>
          )}

          {/* TAB 3: NOTIFICATIONS (ALERTS) */}
          {activeTab === "notifications" && (
            <div className="space-y-5">
              {/* Permission Row */}
              <div className="pb-4 border-b border-[#E5DFD5] flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[14px] font-semibold text-stone-900">
                    System Notifications
                  </p>
                  <p className="text-[12px] text-stone-500 mt-0.5">
                    {permissionState === "granted"
                      ? "Enabled for prayer reminders"
                      : permissionState === "denied"
                      ? "Blocked in browser settings"
                      : "Permission not yet granted"}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {permissionState !== "granted" && permissionState !== "denied" && (
                    <button
                      type="button"
                      onClick={handleRequestPermission}
                      className="text-[12px] font-semibold text-white bg-[#134D37] hover:bg-[#0E3B2A] px-3 py-1.5 rounded-full transition-colors cursor-pointer"
                    >
                      Enable
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleTestNotification}
                    className="text-[12px] font-medium text-[#134D37] hover:bg-[#E6F0EA] px-3 py-1.5 rounded-full border border-[#BFD9C7] transition-colors cursor-pointer"
                  >
                    Test
                  </button>
                </div>
              </div>

              {/* Prayer Rules Table */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <span className="text-[13px] font-semibold text-stone-900">
                    Prayer Alerts
                  </span>
                  <div className="flex items-center gap-1 text-[11px]">
                    <span className="text-stone-400 mr-0.5">Remind all:</span>
                    {[
                      { label: "Off", val: 0 },
                      { label: "5m", val: 5 },
                      { label: "10m", val: 10 },
                    ].map((preset) => (
                      <button
                        key={preset.val}
                        type="button"
                        onClick={() => handleSetAllAdvance(preset.val)}
                        className="px-2 py-0.5 rounded-full font-medium text-[#134D37] hover:bg-[#E6F0EA] border border-[#CFDFD5] transition-colors cursor-pointer"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="divide-y divide-[#E5DFD5] border-y border-[#E5DFD5]">
                  {PRAYERS.map((key) => {
                    const cfg = azanScheduler.getPrayerConfig(key);
                    const currentMode = cfg.atPrayerMode;
                    const advanceMin = cfg.advanceMinutes;

                    return (
                      <div key={key} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-[14px] text-stone-900 min-w-[68px]">
                          {PRAYER_NAMES[key]}
                        </span>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <select
                            aria-label={`${PRAYER_NAMES[key]} at prayer time`}
                            value={currentMode}
                            onChange={(e) => handlePrayerModeChange(key, e.target.value)}
                            className="px-2 py-1.5 bg-white/80 border border-[#DDD7CD] rounded-lg text-[12px] font-medium text-stone-800 focus:outline-none focus:ring-2 focus:ring-[#134D37]/30 cursor-pointer"
                          >
                            <option value={NOTIFICATION_MODES.AZAN}>Azan</option>
                            <option value={NOTIFICATION_MODES.CHIME}>Chime</option>
                            <option value={NOTIFICATION_MODES.SILENT}>Silent</option>
                            <option value={NOTIFICATION_MODES.OFF}>Off</option>
                          </select>

                          <select
                            aria-label={`${PRAYER_NAMES[key]} advance reminder`}
                            value={advanceMin}
                            onChange={(e) => handleAdvanceChange(key, Number(e.target.value))}
                            className="px-2.5 py-1.5 bg-white/80 border border-[#DDD7CD] rounded-lg text-[12px] font-medium text-stone-800 focus:outline-none focus:ring-2 focus:ring-[#134D37]/30 cursor-pointer"
                          >
                            <option value={0}>No reminder</option>
                            <option value={5}>5m before</option>
                            <option value={10}>10m before</option>
                          </select>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: ACCOUNT & PROFILE */}
          {activeTab === "account" && (
            <div className="space-y-5">
              {isAuthenticated && user ? (
                <>
                  <div className="pb-4 border-b border-[#E5DFD5] flex items-center gap-3.5">
                    <div className="w-12 h-12 rounded-full bg-[#134D37] text-white flex items-center justify-center font-bold text-lg overflow-hidden shrink-0">
                      {user.picture ? (
                        <img
                          src={user.picture}
                          alt={user.name || "User profile"}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span>
                          {(getUserMiddleName(user) || user.name || user.email || "T")[0].toUpperCase()}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <h4 className="text-[15px] font-bold text-stone-900 truncate">
                        {user.name || "Tawfiq Believer"}
                      </h4>
                      <p className="text-[12.5px] text-stone-500 truncate mt-0.5">
                        {user.email}
                      </p>
                      {getUserMiddleName(user) && (
                        <p className="text-[11.5px] text-[#134D37] font-medium mt-0.5">
                          Middle Name: {getUserMiddleName(user)}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="divide-y divide-[#E5DFD5] border-b border-[#E5DFD5]">
                    <div className="py-3 flex items-center justify-between text-[13px]">
                      <span className="text-stone-500">Sign-in Method</span>
                      <span className="font-medium text-stone-800 capitalize">
                        {user.authProvider || "Email & Password"}
                      </span>
                    </div>
                    <div className="py-3 flex items-center justify-between text-[13px]">
                      <span className="text-stone-500">Account Security</span>
                      <span className="font-medium text-[#134D37] flex items-center gap-1">
                        <Shield size={13} />
                        <span>Protected</span>
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      if (onClose) onClose();
                      logout();
                      navigate("/login");
                    }}
                    className="w-full py-2.5 px-4 text-[13px] text-rose-700 hover:bg-rose-50 border border-rose-200 font-semibold rounded-full transition-colors flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <LogOut size={14} />
                    <span>Sign out</span>
                  </button>
                </>
              ) : (
                <div className="py-10 text-center space-y-4">
                  <User size={28} className="text-[#134D37] mx-auto" />
                  <div>
                    <h4 className="text-[15.5px] font-bold text-stone-900">
                      Sign in to Tawfiq
                    </h4>
                    <p className="text-[12.5px] text-stone-500 mt-1 max-w-xs mx-auto">
                      Sync your prayer tracking, daily Dhikr, and Qaza ledger across devices.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (onClose) onClose();
                      navigate("/login");
                    }}
                    className="w-full py-2.5 px-4 text-[13px] font-semibold text-white bg-[#134D37] hover:bg-[#0E3B2A] rounded-full transition-colors cursor-pointer"
                  >
                    Sign In or Create Account
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
