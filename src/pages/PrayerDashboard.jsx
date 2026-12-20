import React, { useState, useEffect, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import { Link, useNavigate } from "react-router-dom";
import {
  CheckCircle2,
  Calendar,
  Compass,
  Users,
  XCircle,
  Clock,
  ChevronRight,
  X,
  PlusCircle,
  Check,
  MapPin,
  Building2,
} from "lucide-react";
import TawfiqHeader from "@/components/TawfiqHeader";
import DailyVerseCarousel from "@/components/DailyVerseCarousel";
import DailyDhikrCounter from "@/components/dhikr/DailyDhikrCounter";
import AdhkarRecommendationSection from "@/components/dhikr/AdhkarRecommendationSection";
import AzanSettingsModal from "@/components/prayer/AzanSettingsModal";
import NearestMosqueSheet from "@/components/prayer/NearestMosqueSheet";
import FloatingAzanPlayer from "@/components/prayer/FloatingAzanPlayer";
import {
  PRAYERS,
  PRAYER_NAMES,
  getNextPrayerInfo,
  getHijriDate,
  getLocalDateString,
  hasQualifyingPrayer,
  VOLUNTARY_PRAYERS,
  VOLUNTARY_PRAYER_NAMES,
  getVoluntaryPrayerInfo,
  SUNNAH_RAWATIB,
  TOTAL_SUNNAH_RAKAHS,
  calculateCompletedSunnahRakahs,
} from "@/lib/prayerUtils";
import { azanScheduler } from "@/lib/azanScheduler";
import {
  getSavedLocation,
  getCalculationPreferences,
  detectLocationAutomatically,
  LOCATION_UPDATED_EVENT,
} from "@/lib/locationService";
import {
  getSelectedMosque,
  MOSQUE_UPDATED_EVENT,
} from "@/lib/mosqueService";
import { useQaza } from "@/lib/useQaza";
import { usePrayerStreak } from "@/lib/usePrayerStreak";
import { toast } from "sonner";

/**
 * Status button styling and logging options configuration:
 * Uses soft sage surfaces and deep forest greens rather than loud neon buttons.
 */
const STATUS_CONFIG = {
  unprayed: {
    label: "Log Salah",
    sublabel: "Tap to record Salah",
    badge: "border border-[#DDD7CD] text-[#6E685F] bg-[#FAF8F5]/80 hover:bg-[#F2ECE1] focus-visible:ring-2 focus-visible:ring-stone-400/40",
    icon: null,
  },
  jamaah: {
    label: "With Jama'ah",
    sublabel: "Prayed in congregation with extra reward",
    badge: "bg-[#DFEDE4] text-[#163B2C] border border-[#B5D3C0] font-medium hover:bg-[#D5E6DC] focus-visible:ring-2 focus-visible:ring-[#163B2C]/30",
    icon: Users,
    accent: "text-[#163B2C] bg-[#DFEDE4]",
  },
  on_time: {
    label: "Without Jama'ah",
    sublabel: "Prayed individually on time",
    badge: "bg-[#E3EEE6] text-[#1B4332] border border-[#BFD9C7] font-medium hover:bg-[#D9E8DD] focus-visible:ring-2 focus-visible:ring-[#1B4332]/30",
    icon: CheckCircle2,
    accent: "text-[#1B4332] bg-[#E3EEE6]",
  },
  late: {
    label: "Prayed late",
    sublabel: "Prayed after its appointed time",
    badge: "bg-[#F5EEDF] text-[#745517] border border-[#E3D6BC] font-medium hover:bg-[#EDE3CE] focus-visible:ring-2 focus-visible:ring-[#745517]/30",
    icon: Clock,
    accent: "text-[#745517] bg-[#F5EEDF]",
  },
  missed: {
    label: "Missed",
    sublabel: "Missed this prayer • Automatically added to Qaza debt",
    badge: "bg-[#FDE8E8] text-[#9B1C1C] border border-[#F8B4B4] font-medium hover:bg-[#FBD5D5] focus-visible:ring-2 focus-visible:ring-[#9B1C1C]/30",
    icon: XCircle,
    accent: "text-[#9B1C1C] bg-[#FDE8E8]",
  },
};

const LOG_OPTIONS = [
  {
    key: "jamaah",
    title: "Prayed with Jama'ah",
    description: "In congregation at the Masjid or at home",
    icon: Users,
    badgeBg: "bg-white border border-stone-200",
    badgeText: "text-black",
    border: "border-stone-300",
  },
  {
    key: "on_time",
    title: "Prayed without Jama'ah",
    description: "Performed individually within appointed time",
    icon: CheckCircle2,
    badgeBg: "bg-white border border-stone-200",
    badgeText: "text-black",
    border: "border-stone-300",
  },
  {
    key: "late",
    title: "Prayed late",
    description: "Completed after the appointed time has passed",
    icon: Clock,
    badgeBg: "bg-white border border-stone-200",
    badgeText: "text-black",
    border: "border-stone-300",
  },
  {
    key: "missed",
    title: "Missed",
    description: "Unable to pray • Automatically adds +1 to your Qaza debt",
    icon: XCircle,
    badgeBg: "bg-white border border-stone-200",
    badgeText: "text-black",
    border: "border-stone-300",
    isMissed: true,
  },
];

export default function PrayerDashboard() {
  const navigate = useNavigate();
  const [now, setNow] = useState(new Date());
  const { qaza, total, history, recordDebtAdjustment } = useQaza();

  // Location, Mosque, Calculation preferences, and Azan Settings modal state
  const [location, setLocation] = useState(getSavedLocation);
  const [calcPrefs, setCalcPrefs] = useState(getCalculationPreferences);
  const [selectedMosque, setSelectedMosque] = useState(getSelectedMosque);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isMosqueSheetOpen, setIsMosqueSheetOpen] = useState(false);
  const [settingsInitialTab, setSettingsInitialTab] = useState("location");
  const [schedSettings, setSchedSettings] = useState(azanScheduler.getSettings());

  // Auto-detect local zone on mount (non-blocking) & subscribe to location/mosque updates
  useEffect(() => {
    let active = true;
    detectLocationAutomatically({ tryGpsIfGranted: true })
      .then((detected) => {
        if (!active || !detected) return;
        setLocation(getSavedLocation());
        setCalcPrefs(getCalculationPreferences());
      })
      .catch(() => {});

    const handleSync = () => {
      setLocation(getSavedLocation());
      setCalcPrefs(getCalculationPreferences());
      setSelectedMosque(getSelectedMosque());
    };

    window.addEventListener(LOCATION_UPDATED_EVENT, handleSync);
    window.addEventListener(MOSQUE_UPDATED_EVENT, handleSync);
    return () => {
      active = false;
      window.removeEventListener(LOCATION_UPDATED_EVENT, handleSync);
      window.removeEventListener(MOSQUE_UPDATED_EVENT, handleSync);
    };
  }, []);

  // Subscribe to Azan scheduler settings changes
  useEffect(() => {
    return azanScheduler.subscribe((data) => {
      setSchedSettings(data.settings);
    });
  }, []);

  // Update clock every second for precise live countdown & automatic prayer transitions.
  // Also recalculate immediately when tab visibility changes or window gains focus (e.g. mobile/tab wake-up after midnight).
  useEffect(() => {
    const syncTime = () => setNow(new Date());
    const timer = setInterval(syncTime, 1000);

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        syncTime();
      }
    };
    const handleFocus = () => syncTime();

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("focus", handleFocus);

    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("focus", handleFocus);
    };
  }, []);

  const prayerInfo = useMemo(
    () => getNextPrayerInfo(now, location, calcPrefs),
    [now, location, calcPrefs]
  );

  // Compute live numeric countdown: HH:MM:SS (compact, tabular-nums, sans-serif)
  const countdownData = useMemo(() => {
    if (!prayerInfo?.nextDate) return null;
    const diffMs = Math.max(0, prayerInfo.nextDate.getTime() - now.getTime());
    const totalSeconds = Math.floor(diffMs / 1000);
    const hrs = Math.floor(totalSeconds / 3600);
    const mins = Math.floor((totalSeconds % 3600) / 60);
    const secs = totalSeconds % 60;
    const pad = (n) => String(n).padStart(2, "0");
    const hStr = pad(hrs);
    const mStr = pad(mins);
    const sStr = pad(secs);
    return {
      hrs: hStr,
      mins: mStr,
      secs: sStr,
      formatted: `${hStr}:${mStr}:${sStr}`,
    };
  }, [now, prayerInfo?.nextDate]);

  const voluntaryInfo = useMemo(
    () => getVoluntaryPrayerInfo(now, location, calcPrefs),
    [now, location, calcPrefs]
  );

  const todayDateStr = useMemo(
    () => getLocalDateString(now, location?.timezone),
    [now, location?.timezone]
  );
  const { recordDayStatuses, userScope } = usePrayerStreak(
    now,
    location?.timezone
  );

  // Today's 12 Daily Sunnah Prayers (Sunan al-Rawatib) state stored in localStorage:
  // Key format: tawfiq_sunnah_rawatib_${userScope}${todayDateStr}
  // Shape: { fajr: { before: true }, dhuhr: { before: true, after: false }, maghrib: { after: true }, isha: { after: false } }
  const sunnahTodayKey = `tawfiq_sunnah_rawatib_${userScope}${todayDateStr}`;
  const [sunnahStatuses, setSunnahStatuses] = useState(() => {
    try {
      const stored = localStorage.getItem(sunnahTodayKey);
      if (stored) return JSON.parse(stored);
    } catch {}
    return {};
  });

  // Re-sync 12 Sunnah prayers whenever calendar date or user account changes (automatic midnight rollover / app resume)
  useEffect(() => {
    try {
      const stored = localStorage.getItem(sunnahTodayKey);
      setSunnahStatuses(stored ? JSON.parse(stored) : {});
    } catch {
      setSunnahStatuses({});
    }
  }, [sunnahTodayKey]);

  // Selected Sunnah prayer for bottom sheet logging modal
  const [selectedSunnahForLog, setSelectedSunnahForLog] = useState(null);

  /**
   * Toggles completion status of a specific Sunnah set (e.g. prayerKey: "dhuhr", setId: "before")
   */
  const handleToggleSunnahSet = (prayerKey, setId) => {
    if (!prayerKey || !setId) return;
    const prevPrayerObj = sunnahStatuses[prayerKey] || {};
    const isCurrentlyCompleted = !!prevPrayerObj[setId];
    const updated = {
      ...sunnahStatuses,
      [prayerKey]: {
        ...prevPrayerObj,
        [setId]: !isCurrentlyCompleted,
      },
    };

    setSunnahStatuses(updated);
    try {
      localStorage.setItem(sunnahTodayKey, JSON.stringify(updated));
    } catch {}

    const prayerConfig = SUNNAH_RAWATIB.find((p) => p.prayerKey === prayerKey);
    const setConfig = prayerConfig?.sets.find((s) => s.id === setId);

    if (!isCurrentlyCompleted) {
      toast.success(
        `Marked ${prayerConfig?.name || prayerKey} ${setConfig?.label || ""} (${setConfig?.rakahs || 2} Rak'ahs) as completed.`,
        { description: "May Allah build for you a home in Jannah." }
      );
    } else {
      toast.info(`Unmarked ${prayerConfig?.name || prayerKey} ${setConfig?.label || ""}.`);
    }
  };

  const completedSunnahRakahs = useMemo(
    () => calculateCompletedSunnahRakahs(sunnahStatuses),
    [sunnahStatuses]
  );

  // Today's voluntary prayer statuses stored in localStorage (preserved for compatibility)
  const voluntaryTodayKey = `tawfiq_voluntary_prayers_${userScope}${todayDateStr}`;
  const [voluntaryPrayerStatuses, setVoluntaryPrayerStatuses] = useState(() => {
    try {
      const stored = localStorage.getItem(voluntaryTodayKey);
      if (stored) return JSON.parse(stored);
    } catch {}
    return {};
  });

  // Re-sync voluntary prayers whenever calendar date or user account changes (e.g. midnight rollover)
  useEffect(() => {
    try {
      const stored = localStorage.getItem(voluntaryTodayKey);
      setVoluntaryPrayerStatuses(stored ? JSON.parse(stored) : {});
    } catch {
      setVoluntaryPrayerStatuses({});
    }
  }, [voluntaryTodayKey]);

  const handleToggleVoluntaryPrayer = (key) => {
    if (!key) return;
    setVoluntaryPrayerStatuses((prev) => {
      const isCurrentlyCompleted = !!prev[key];
      const updated = { ...prev, [key]: !isCurrentlyCompleted };
      try {
        localStorage.setItem(voluntaryTodayKey, JSON.stringify(updated));
      } catch {}
      if (!isCurrentlyCompleted) {
        toast.success(`Marked ${VOLUNTARY_PRAYER_NAMES[key] || key} prayer as completed.`);
      } else {
        toast.info(`Unmarked ${VOLUNTARY_PRAYER_NAMES[key] || key} prayer.`);
      }
      return updated;
    });
  };

  // Today's prayer statuses stored in localStorage (defaults to unrecorded / unprayed for a clean day)
  const todayKey = `tawfiq_prayers_${userScope}${todayDateStr}`;
  const todayKeyRef = useRef(todayKey);
  todayKeyRef.current = todayKey;

  const [prayerStatuses, setPrayerStatuses] = useState(() => {
    try {
      const stored = localStorage.getItem(todayKey);
      if (stored) return JSON.parse(stored);
      // Safe fallback for legacy key using UTC date format (guest mode only)
      if (!userScope) {
        const legacyKey = `tawfiq_prayers_${now.toISOString().split("T")[0]}`;
        if (legacyKey !== todayKey) {
          const legacyStored = localStorage.getItem(legacyKey);
          if (legacyStored) return JSON.parse(legacyStored);
        }
      }
    } catch {}
    return {};
  });

  // Re-sync daily prayers & streak index whenever calendar date or user changes (automatic midnight rollover / app resume)
  useEffect(() => {
    let loaded = {};
    try {
      const stored = localStorage.getItem(todayKey);
      if (stored) {
        loaded = JSON.parse(stored);
      } else if (!userScope) {
        // Safe check for legacy key (guest mode only)
        const legacyKey = `tawfiq_prayers_${now.toISOString().split("T")[0]}`;
        const legacyStored = legacyKey !== todayKey ? localStorage.getItem(legacyKey) : null;
        if (legacyStored) loaded = JSON.parse(legacyStored);
      }
    } catch {
      loaded = {};
    }
    setPrayerStatuses(loaded);
    if (hasQualifyingPrayer(loaded)) {
      recordDayStatuses(todayDateStr, loaded);
    }
  }, [todayKey, todayDateStr, userScope, recordDayStatuses]);

  // Selected prayer for bottom drawer sheet and staged status selection
  const [selectedPrayerForLog, setSelectedPrayerForLog] = useState(null);
  const [selectedStatusForModal, setSelectedStatusForModal] = useState(null);

  // Sync modal selection with current prayer status when opening (pre-selects existing status for editing)
  useEffect(() => {
    if (selectedPrayerForLog) {
      const current = prayerStatuses[selectedPrayerForLog];
      setSelectedStatusForModal(
        current && current !== "unprayed" ? current : null
      );
    } else {
      setSelectedStatusForModal(null);
    }
  }, [selectedPrayerForLog, prayerStatuses]);

  // Keyboard accessibility: dismiss modal on Escape key
  useEffect(() => {
    if (!selectedPrayerForLog && !selectedSunnahForLog) return;
    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        setSelectedPrayerForLog(null);
        setSelectedSunnahForLog(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedPrayerForLog, selectedSunnahForLog]);

  /**
   * Sets prayer status with smart Qaza synchronization:
   * - If transitioning to "missed" from a non-missed state: automatically calls adjust(prayerKey, +1)
   * - If transitioning away from "missed" (e.g. user corrected mistake): automatically calls adjust(prayerKey, -1)
   */
  const handleSetPrayerStatus = (
    prayerKey,
    newStatus,
    targetKeyOverride = null,
    targetDateOverride = null,
  ) => {
    if (!prayerKey || !newStatus) return;

    const activeKey = targetKeyOverride || todayKeyRef.current;
    const activeDateStr = targetDateOverride || todayDateStr;

    let baseStatuses = {};
    try {
      const stored = localStorage.getItem(activeKey);
      if (stored) {
        baseStatuses = JSON.parse(stored);
      } else if (activeKey === todayKeyRef.current) {
        baseStatuses = prayerStatuses;
      }
    } catch (err) {
      console.warn("Failed to read target day statuses:", err);
      baseStatuses = activeKey === todayKeyRef.current ? prayerStatuses : {};
    }

    const current = baseStatuses[prayerKey] || "unprayed";
    if (current === newStatus) {
      setSelectedPrayerForLog(null);
      return;
    }

    const updated = { ...baseStatuses, [prayerKey]: newStatus };
    if (activeKey === todayKeyRef.current) {
      setPrayerStatuses(updated);
    }

    try {
      localStorage.setItem(activeKey, JSON.stringify(updated));
    } catch (err) {
      console.warn("Failed to persist prayer statuses:", err);
      toast.error("Could not save prayer status to storage.");
    }

    // Synchronize prayer streak
    recordDayStatuses(activeDateStr, updated);

    // Automatic Qaza integration:
    if (newStatus === "missed" && current !== "missed") {
      recordDebtAdjustment(prayerKey, 1, {
        category: "today_salah_missed",
        reason: `Logged missed in today's daily Salah dashboard`,
      });
      toast.info(`Added 1 missed ${PRAYER_NAMES[prayerKey]} to your Qaza debt.`, {
        description: "May Allah make it easy for you to make it up soon.",
      });
    } else if (current === "missed" && newStatus !== "missed") {
      // Revert 1 from Qaza if user mistakenly logged it as missed earlier without falsifying completion count
      try {
        recordDebtAdjustment(prayerKey, -1, {
          category: "revert_today_missed",
          reason: `Reverted missed status for today's Salah`,
        });
        toast.success(`Removed 1 ${PRAYER_NAMES[prayerKey]} from Qaza debt.`);
      } catch (err) {
        console.warn("Qaza revert skipped:", err);
      }
    } else if (newStatus === "unprayed") {
      toast.info(`Reset ${PRAYER_NAMES[prayerKey]} to unlogged.`);
    } else {
      const readableStatus =
        newStatus === "jamaah"
          ? "with Jama'ah"
          : newStatus === "late"
          ? "as prayed late"
          : "without Jama'ah";
      toast.success(`Logged ${PRAYER_NAMES[prayerKey]} (${readableStatus}).`, {
        description: "May Allah accept your Salah.",
        action: {
          label: "Undo",
          onClick: () =>
            handleSetPrayerStatus(prayerKey, current, activeKey, activeDateStr),
        },
      });
    }

    setSelectedPrayerForLog(null);
  };

  const completedCount = useMemo(() => {
    return PRAYERS.filter((p) => {
      const st = prayerStatuses[p];
      return st && st !== "unprayed" && st !== "missed";
    }).length;
  }, [prayerStatuses]);

  return (
    <div className="w-full min-h-screen bg-white text-stone-900 pb-28 font-sans select-none">
      {/* Full-Bleed Edge-to-Edge Kaaba Hero Section (No borders or rounded edges) */}
      <section
        className="relative w-full overflow-hidden text-[#0F2F21] isolate flex flex-col justify-between min-h-[268px] sm:min-h-[300px]"
        style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}
        aria-label={`Next prayer: ${prayerInfo.nextPrayer} at ${prayerInfo.nextTime}`}
      >
        {/* Full-Bleed Crisp Kaaba Photograph */}
        <img
          src="/kaaba-hero.jpg"
          alt="Masjid al-Haram and the Holy Kaaba"
          className="absolute inset-0 w-full h-full object-cover object-[center_58%] sm:object-[center_55%] pointer-events-none select-none z-0 brightness-[1.06] contrast-[1.05] saturate-[1.08]"
          loading="eager"
        />

        {/* Bright Translucent Footer: Hijri Date + Tawfiq AI Link */}
        <Link
          to="/mentor"
          state={{ animatedEntry: true }}
          className="group relative z-10 mt-auto w-full bg-white/80 backdrop-blur-md hover:bg-white/90 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#134D37] focus-visible:ring-inset"
          aria-label="Open Tawfiq AI"
        >
          <div className="max-w-md w-full mx-auto px-4 py-2.5 sm:px-5 flex items-center justify-between text-[#0F2F21]">
            <span className="text-[11.5px] font-semibold text-stone-700 truncate">
              {getHijriDate(now)}
            </span>

            <span className="text-[12.5px] font-bold text-stone-700 shrink-0">
              Tawfiq AI
            </span>
          </div>
        </Link>
      </section>

      <main className="max-w-md mx-auto px-4 pt-4 space-y-3.5">

        {/* 5 Obligatory Prayers Section: Open editorial list on the warm canvas */}
        <section className="pt-2">
          {/* Section Header: Obligatory Prayers */}
          <div className="mb-2.5 px-1">
            <h2 className="text-[20px] sm:text-[22px] font-bold text-stone-900 tracking-tight leading-tight">
              Obligatory Prayers
            </h2>
          </div>

          {/* Consistent 5-Row List with Clean Hairline Dividers */}
          <div className="divide-y divide-[#E8E2D7] border-y border-[#E8E2D7]">
            {PRAYERS.map((key) => {
              const name = PRAYER_NAMES[key];
              const time = prayerInfo.times[key];
              const isNext = prayerInfo.nextPrayerKey === key;
              const status = prayerStatuses[key] || "unprayed";
              const isCompleted = status === "on_time" || status === "jamaah" || status === "late";

              return (
                <div
                  key={key}
                  className={`py-3.5 px-2 sm:px-2.5 flex items-center justify-between gap-2.5 sm:gap-3 transition-colors ${
                    isNext ? "bg-white/80 rounded-xl" : "hover:bg-[#EFECE4]/60"
                  }`}
                >
                  {/* Left Column: Prayer Name + NEXT badge */}
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-semibold text-[17px] sm:text-[18px] text-stone-900 leading-tight">
                      {name}
                    </span>
                    {isNext && (
                      <span
                        className="text-[9.5px] sm:text-[10px] font-semibold bg-white text-black border border-stone-300 px-1.5 py-0.5 rounded-[4px] leading-none uppercase tracking-wider shrink-0"
                        aria-label="Next upcoming prayer"
                      >
                        NEXT
                      </span>
                    )}
                  </div>

                  {/* Right Column: Appointed Prayer Time + Action */}
                  <div className="shrink-0 flex items-center gap-2.5 sm:gap-3.5">
                    <span
                      className="text-[14.5px] sm:text-[15.5px] font-sans font-medium text-stone-700 tabular-nums whitespace-nowrap leading-none inline-block text-right"
                      style={{ whiteSpace: "nowrap" }}
                    >
                      {time}
                    </span>

                    <div className="w-[114px] sm:w-[124px] text-right flex items-center justify-end">
                      {isCompleted ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedPrayerForLog(key);
                          }}
                          className={`w-full h-[35px] px-2 rounded-full text-[12px] sm:text-[12.5px] font-medium inline-flex items-center justify-center gap-1.5 transition-all duration-150 active:scale-95 bg-white hover:bg-stone-100 text-black border shadow-2xs cursor-pointer group ${
                            status === "late" ? "border-stone-400" : "border-stone-900"
                          }`}
                          title={`${name}: ${status === "jamaah" ? "Prayed with Jama'ah" : status === "late" ? "Prayed late" : "Prayed without Jama'ah"} • Tap to edit`}
                          aria-label={`${name} logged. Tap to edit.`}
                        >
                          {status === "jamaah" ? (
                            <Users size={13.5} className="text-black shrink-0" />
                          ) : status === "late" ? (
                            <Clock size={13.5} className="text-black shrink-0" />
                          ) : (
                            <CheckCircle2 size={13.5} className="text-black stroke-[2.2] shrink-0" />
                          )}
                          <span className="truncate">
                            {status === "jamaah" ? "With Jama'ah" : status === "late" ? "Prayed late" : "Without Jama'ah"}
                          </span>
                        </button>
                      ) : status === "missed" ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedPrayerForLog(key);
                          }}
                          className="w-full h-[35px] px-2 rounded-full text-[12px] sm:text-[12.5px] font-medium inline-flex items-center justify-center gap-1 transition-all duration-150 active:scale-95 bg-white hover:bg-stone-100 text-black border border-stone-300 shadow-2xs cursor-pointer"
                          title="Missed • Tap to edit"
                          aria-label={`${name} marked as missed. Tap to edit.`}
                        >
                          <XCircle size={13.5} className="text-black stroke-[2.2] shrink-0" />
                          <span className="truncate">Missed</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedPrayerForLog(key);
                          }}
                          className="w-full h-[35px] px-2 rounded-full text-[12.5px] sm:text-[13px] font-medium inline-flex items-center justify-center transition-all duration-150 active:scale-95 bg-white hover:bg-stone-100 text-black border border-stone-300 shadow-2xs cursor-pointer hover:shadow-sm"
                          title={`Log ${name} Salah`}
                          aria-label={`Log ${name} Salah`}
                        >
                          Log Salah
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* 12 Daily Sunnah Prayers (Sunan al-Rawatib) Section */}
        <section className="pt-3">
          {/* Section Header: Title + Accurate Rak'ahs Progress */}
          <div className="mb-3 px-1">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-[20px] sm:text-[22px] font-bold text-stone-900 tracking-tight leading-tight">
                  12 Daily Sunnah Prayers
                </h2>
                <p className="text-[12px] sm:text-[12.5px] text-[#6E685F] mt-0.5">
                  Sunan al-Rawatib attached to obligatory prayers
                </p>
              </div>

              {/* Progress Count Badge */}
              <div className="text-right shrink-0">
                <span className="text-[13.5px] sm:text-[14.5px] font-bold text-black tabular-nums">
                  {completedSunnahRakahs} / {TOTAL_SUNNAH_RAKAHS}
                </span>
                <span className="text-[11px] text-[#6E685F] block leading-none mt-0.5">
                  Rak'ahs
                </span>
              </div>
            </div>

            {/* Restrained Progress Bar */}
            <div className="mt-3 h-1.5 w-full bg-[#E6E0D5] rounded-full overflow-hidden">
              <div
                className="h-full bg-black rounded-full transition-all duration-300 ease-out motion-reduce:transition-none"
                style={{
                  width: `${Math.min(
                    100,
                    Math.max(0, Math.round((completedSunnahRakahs / TOTAL_SUNNAH_RAKAHS) * 100))
                  )}%`,
                }}
              />
            </div>
          </div>

          {/* 4 Obligatory Prayer Rows for Sunnah Tracking: Fajr, Dhuhr, Maghrib, Isha */}
          <div className="divide-y divide-[#E8E2D7] border-y border-[#E8E2D7]">
            {SUNNAH_RAWATIB.map((item) => {
              const prayerKey = item.prayerKey;
              const prayerSunnahState = sunnahStatuses[prayerKey] || {};
              const completedSetsCount = item.sets.filter((s) => !!prayerSunnahState[s.id]).length;
              const isFullyCompleted = completedSetsCount === item.sets.length;
              const isPartiallyCompleted = completedSetsCount > 0 && !isFullyCompleted;

              // Calculate rakahs completed for this prayer
              const prayerCompletedRakahs = item.sets.reduce(
                (sum, s) => sum + (prayerSunnahState[s.id] ? s.rakahs : 0),
                0
              );

              return (
                <div
                  key={prayerKey}
                  className="py-3.5 px-2 sm:px-2.5 flex items-center justify-between gap-2.5 sm:gap-3 transition-colors hover:bg-[#EFECE4]/60"
                >
                  {/* Left Column: Prayer Name + Sunnah Information & Indicators */}
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-[17px] sm:text-[18px] text-stone-900 leading-tight">
                        {item.name}
                      </span>
                      {isFullyCompleted ? (
                        <span className="text-[10px] font-semibold bg-white text-black border border-stone-300 px-1.5 py-0.5 rounded-full leading-none shrink-0 inline-flex items-center gap-1">
                          <CheckCircle2 size={10} className="shrink-0" />
                          <span>All Done</span>
                        </span>
                      ) : isPartiallyCompleted ? (
                        <span className="text-[10px] font-semibold bg-white text-black border border-stone-300 px-1.5 py-0.5 rounded-full leading-none shrink-0">
                          {prayerCompletedRakahs} / {item.totalRakahs}
                        </span>
                      ) : null}
                    </div>

                    {/* Sunnah Information & Dhuhr Independent Indicators */}
                    <div className="mt-1 flex items-center gap-2 flex-wrap">
                      <span className="text-[12.5px] sm:text-[13px] text-[#6E685F] font-medium leading-none">
                        {item.subtitle}
                      </span>

                      {/* Explicit visual set indicators for multi-set prayers like Dhuhr */}
                      {item.sets.length > 1 && (
                        <div className="flex items-center gap-2 text-[11.5px] select-none">
                          {item.sets.map((set) => {
                            const isDone = !!prayerSunnahState[set.id];
                            return (
                              <span
                                key={set.id}
                                className={`font-medium transition-colors ${
                                  isDone
                                    ? "text-black underline decoration-black/40 underline-offset-2"
                                    : "text-stone-500"
                                }`}
                              >
                                {set.id === "before" ? "4 Pre" : "2 Post"}
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Right Column: Log Sunnah Action Button */}
                  <div className="shrink-0 w-[102px] sm:w-[110px] text-right flex items-center justify-end">
                    {isFullyCompleted ? (
                      <button
                        type="button"
                        onClick={() => setSelectedSunnahForLog(item)}
                        className="w-full h-[35px] px-2 rounded-full text-[12.5px] sm:text-[13px] font-medium inline-flex items-center justify-center gap-1.5 transition-all duration-150 active:scale-95 bg-white hover:bg-stone-100 text-black border border-stone-900 shadow-2xs cursor-pointer group"
                        title="Completed • Tap to edit or view"
                        aria-label={`${item.name} Sunnah completed. Tap to edit.`}
                      >
                        <CheckCircle2 size={14} className="text-black stroke-[2.2] shrink-0" />
                        <span className="truncate">Done</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setSelectedSunnahForLog(item)}
                        className="w-full h-[35px] px-2 rounded-full text-[12.5px] sm:text-[13px] font-medium inline-flex items-center justify-center transition-all duration-150 active:scale-95 bg-white hover:bg-stone-100 text-black border border-stone-300 shadow-2xs cursor-pointer hover:shadow-sm"
                        title={`Log ${item.name} Sunnah prayers`}
                        aria-label={`Log ${item.name} Sunnah prayers`}
                      >
                        Log Sunnah
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Innovative Daily Dhikr Counter (Tasbih Ring, Independent Counts & Focus Mode) */}
        <DailyDhikrCounter todayDateStr={todayDateStr} userScope={userScope} />

        {/* Morning & Evening Adhkar Recommendations (Time-aware, independent session tracking) */}
        <AdhkarRecommendationSection
          todayDateStr={todayDateStr}
          currentHour={now.getHours()}
          userScope={userScope}
        />

        {/* Multi-Verse Islamic Inspiration Carousel with Smooth Horizontal Sliding Transitions */}
        <DailyVerseCarousel />
      </main>

      {/* Slide-up Bottom Sheet (Pulls up from the bottom of the screen) */}
      {selectedPrayerForLog &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Log status for ${PRAYER_NAMES[selectedPrayerForLog]}`}
            className="fixed inset-0 z-[100] flex flex-col justify-end"
          >
            {/* Backdrop with soft blur */}
            <div
              onClick={() => setSelectedPrayerForLog(null)}
              className="fixed inset-0 bg-stone-900/50 backdrop-blur-[2px] transition-opacity duration-300 animate-in fade-in"
            />

            {/* Bottom Sheet Drawer content - max-h-[88dvh], rounded-t-[28px], smooth slide-up, safe bottom padding */}
            <div
              className="relative w-full max-w-md mx-auto bg-[#FAF8F5] rounded-t-[28px] shadow-[0_-10px_40px_rgba(0,0,0,0.22)] border-t border-[#E5DFD5] px-5 pt-3 z-10 animate-in slide-in-from-bottom duration-300 flex flex-col max-h-[88dvh] overflow-hidden"
              style={{
                paddingBottom: "max(1.5rem, calc(env(safe-area-inset-bottom, 0px) + 1.25rem))",
              }}
            >
            {/* Grab handle indicator */}
            <div className="w-10 h-1.5 bg-[#D3CDC4] rounded-full mx-auto mb-2.5 shrink-0" />

            {/* Header: Prayer name, appointed time, and close button */}
            <div className="flex items-center justify-between pb-3 border-b border-[#EAE4D9] shrink-0">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-[17px] sm:text-[18px] font-semibold text-stone-900 leading-none">
                    Log {PRAYER_NAMES[selectedPrayerForLog]} Salah
                  </h3>
                  <span className="text-xs font-medium text-black bg-white border border-stone-300 px-2 py-0.5 rounded-full">
                    {prayerInfo.times[selectedPrayerForLog]}
                  </span>
                </div>
                <p className="text-[12px] text-[#6E685F] mt-0.5">
                  Select how you performed {PRAYER_NAMES[selectedPrayerForLog]} Salah
                </p>
              </div>

              <button
                type="button"
                onClick={() => setSelectedPrayerForLog(null)}
                className="w-7 h-7 rounded-full bg-white text-black border border-stone-300 hover:bg-stone-100 flex items-center justify-center transition-colors focus:outline-none cursor-pointer"
                aria-label="Close sheet"
              >
                <X size={15} />
              </button>
            </div>

            {/* The 4 Prayer Status Options in authentic order - Scrollable area with min-h-0 */}
            <div className="mt-3.5 space-y-2 overflow-y-auto min-h-0 flex-1 pr-0.5">
              {LOG_OPTIONS.map((opt) => {
                const IconComponent = opt.icon;
                const isSelected = selectedStatusForModal === opt.key;

                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setSelectedStatusForModal(opt.key)}
                    className={`w-full text-left p-3 rounded-xl border transition-all duration-150 active:scale-[0.99] flex items-center justify-between cursor-pointer ${
                      isSelected
                        ? "bg-white border-black ring-1 ring-black shadow-xs"
                        : "bg-white hover:bg-stone-50 border-[#E8E2D7] text-black"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                          isSelected
                            ? "bg-white text-black border border-black"
                            : `${opt.badgeBg} ${opt.badgeText}`
                        }`}
                      >
                        <IconComponent size={16} />
                      </div>
                      <div className="min-w-0">
                        <h4 className="text-[13.5px] sm:text-[14px] font-semibold text-black leading-tight">
                          {opt.title}
                        </h4>
                        <p className="text-[11px] sm:text-[11.5px] text-[#6E685F] truncate mt-0.5">
                          {opt.description}
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0 ml-2">
                      <div
                        className={`w-5 h-5 rounded-full border flex items-center justify-center transition-colors ${
                          isSelected
                            ? "border-black bg-white text-black"
                            : "border-[#C5BEB3] bg-transparent"
                        }`}
                      >
                        {isSelected && <Check size={12} strokeWidth={3} className="text-black" />}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Primary Action Button: Save Prayer Log (Fixed footer within sheet) */}
            <div className="mt-3.5 pt-3 border-t border-[#EAE4D9] space-y-2 shrink-0">
              <button
                type="button"
                disabled={!selectedStatusForModal}
                onClick={() => {
                  if (selectedPrayerForLog && selectedStatusForModal) {
                    handleSetPrayerStatus(selectedPrayerForLog, selectedStatusForModal);
                  }
                }}
                className={`w-full h-11 font-semibold text-[13.5px] sm:text-sm rounded-xl flex items-center justify-center gap-2 transition-all shadow-xs ${
                  selectedStatusForModal
                    ? "bg-white hover:bg-stone-100 text-black border border-stone-900 active:scale-[0.98] cursor-pointer"
                    : "bg-white/60 text-stone-400 cursor-not-allowed border border-stone-200"
                }`}
              >
                <span>Save Prayer Log</span>
              </button>

              {/* Clear / Unprayed option reset if existing log exists */}
              {prayerStatuses[selectedPrayerForLog] &&
                prayerStatuses[selectedPrayerForLog] !== "unprayed" && (
                  <div className="flex items-center justify-center pt-0.5">
                    <button
                      type="button"
                      onClick={() => handleSetPrayerStatus(selectedPrayerForLog, "unprayed")}
                      className="text-[12px] font-medium text-stone-500 hover:text-rose-700 transition-colors py-1 px-2 cursor-pointer"
                    >
                      Reset to Unlogged
                    </button>
                  </div>
                )}
            </div>
          </div>
        </div>,
          document.body,
        )}

      {/* Slide-up Bottom Sheet for 12 Daily Sunnah Prayers (Sunan al-Rawatib) */}
      {selectedSunnahForLog &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Log ${selectedSunnahForLog.name} Sunnah prayers`}
            className="fixed inset-0 z-[100] flex flex-col justify-end"
          >
            {/* Backdrop with soft blur */}
            <div
              onClick={() => setSelectedSunnahForLog(null)}
              className="fixed inset-0 bg-stone-900/50 backdrop-blur-[2px] transition-opacity duration-300 animate-in fade-in"
            />

            {/* Bottom Sheet Drawer content - Constrained to ~40% max height with safe area */}
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-md mx-auto bg-[#FAF8F5] rounded-t-[28px] shadow-[0_-10px_40px_rgba(0,0,0,0.22)] border-t border-[#E5DFD5] px-5 pt-3 z-10 animate-in slide-in-from-bottom duration-300 flex flex-col max-h-[85dvh] overflow-hidden"
              style={{
                paddingBottom: "max(1.5rem, calc(env(safe-area-inset-bottom, 0px) + 1.25rem))",
              }}
            >
            {/* Grab handle indicator */}
            <div className="w-10 h-1.5 bg-[#D3CDC4] rounded-full mx-auto mb-2.5 shrink-0" />

            {/* Header: Prayer name, appointed time, and close button */}
            <div className="flex items-center justify-between pb-3 border-b border-[#EAE4D9]">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-[17px] font-semibold text-stone-900 leading-none">
                    Log {selectedSunnahForLog.name} Sunnah
                  </h3>
                  <span className="text-xs font-medium text-black bg-white border border-stone-300 px-2 py-0.5 rounded-full">
                    {selectedSunnahForLog.totalRakahs} Rak'ahs Total
                  </span>
                </div>
                <p className="text-[12px] text-[#6E685F] mt-0.5">
                  Select Sunnah Rawatib set to toggle completion
                </p>
              </div>

              <button
                type="button"
                onClick={() => setSelectedSunnahForLog(null)}
                className="w-7 h-7 rounded-full bg-white text-black border border-stone-300 hover:bg-stone-100 flex items-center justify-center transition-colors focus:outline-none cursor-pointer"
                aria-label="Close sheet"
              >
                <X size={15} />
              </button>
            </div>

            {/* Sunnah Sets Grid: Before Fard / After Fard cards */}
            <div className={`mt-3 grid gap-2 sm:gap-2.5 ${selectedSunnahForLog.sets.length > 1 ? "grid-cols-2" : "grid-cols-1"}`}>
              {selectedSunnahForLog.sets.map((set) => {
                const prayerSunnahState = sunnahStatuses[selectedSunnahForLog.prayerKey] || {};
                const isCompleted = !!prayerSunnahState[set.id];

                return (
                  <button
                    key={set.id}
                    type="button"
                    onClick={() => handleToggleSunnahSet(selectedSunnahForLog.prayerKey, set.id)}
                    className={`text-left p-3.5 rounded-2xl border transition-all duration-200 active:scale-[0.98] flex flex-col justify-between cursor-pointer ${
                      isCompleted
                        ? "bg-white text-black border-2 border-black shadow-sm"
                        : "bg-white hover:bg-stone-50 border-[#E8E2D7] text-black"
                    }`}
                  >
                    <div className="flex items-center justify-between w-full mb-1.5">
                      <div
                        className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                          isCompleted
                            ? "bg-white text-black border border-black"
                            : "bg-white text-black border border-stone-200"
                        }`}
                      >
                        <CheckCircle2 size={15} />
                      </div>
                      {isCompleted ? (
                        <span className="text-[10px] font-semibold bg-white text-black border border-black px-2 py-0.5 rounded-full inline-flex items-center gap-1">
                          Completed
                        </span>
                      ) : (
                        <span className="text-[10px] font-semibold bg-white text-stone-600 border border-stone-300 px-1.5 py-0.5 rounded-full">
                          Pending
                        </span>
                      )}
                    </div>

                    <div>
                      <h4 className="text-[14px] font-semibold leading-tight text-black">
                        {set.label} · {set.rakahs} Rak'ahs
                      </h4>
                      <p className="text-[11.5px] mt-0.5 leading-tight text-[#6E685F]">
                        {set.desc}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Modal Done/Dismiss Action */}
            <div className="mt-3.5 pt-3 border-t border-[#EAE4D9] flex items-center justify-between">
              <span className="text-[12px] text-stone-500">
                Tip: Praying all 12 rak'ahs earns a house in Jannah
              </span>
              <button
                type="button"
                onClick={() => setSelectedSunnahForLog(null)}
                className="text-[12.5px] font-semibold text-black hover:bg-stone-100 bg-white border border-stone-300 rounded-lg transition-colors py-1.5 px-3.5 cursor-pointer shadow-2xs"
              >
                Done
              </button>
            </div>
          </div>
        </div>,
          document.body,
        )}

      {/* Floating Active Azan Player */}
      <FloatingAzanPlayer />

      {/* Simple Nearest Mosque & Area Sheet */}
      <NearestMosqueSheet
        isOpen={isMosqueSheetOpen}
        onClose={() => setIsMosqueSheetOpen(false)}
        location={location}
        calcPrefs={calcPrefs}
        selectedMosque={selectedMosque}
        onUpdated={() => {
          setLocation(getSavedLocation());
          setCalcPrefs(getCalculationPreferences());
          setSelectedMosque(getSelectedMosque());
        }}
      />

      {/* Centralized Settings & Preferences Modal (Location, Azan Audio, Notifications & Account) */}
      {isSettingsOpen && (
        <AzanSettingsModal
          isOpen={isSettingsOpen}
          onClose={() => setIsSettingsOpen(false)}
          initialTab={settingsInitialTab}
          onLocationOrPrefsChanged={(newLoc, newPrefs) => {
            if (newLoc) setLocation(newLoc);
            if (newPrefs) setCalcPrefs(newPrefs);
          }}
        />
      )}
    </div>
  );
}
