import React, { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import {
  Sun,
  Moon,
  CheckCircle2,
  ChevronRight,
  ChevronDown,
  ChevronLeft,
  RotateCcw,
  Plus,
  Minus,
  BookOpen,
  Play,
  X,
  Check,
} from "lucide-react";
import { toast } from "sonner";
import { MORNING_EVENING_ADHKAR } from "@/data/dhikrData";
import {
  playBeadTick,
  playCompletionChime,
  triggerTasbihHaptic,
} from "@/lib/tasbihFeedback";

function MiniCountRing({ count, target, isCompleted, onClick, title }) {
  const size = 34;
  const stroke = 3;
  const r = (size - stroke * 2) / 2;
  const circ = 2 * Math.PI * r;
  const ratio = Math.min(1, Math.max(0, count / (target || 1)));
  const offset = circ * (1 - ratio);

  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-label={title}
      className={`relative flex items-center justify-center rounded-full transition-transform active:scale-90 cursor-pointer shrink-0 ${
        isCompleted ? "bg-white border border-black" : "bg-white hover:bg-stone-50"
      }`}
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="#E6E0D5"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="#111827"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={offset}
          className="transition-[stroke-dashoffset] duration-200 ease-out"
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-[10px] font-bold tabular-nums text-black">
        {isCompleted ? <Check size={13} strokeWidth={2.8} /> : `${count}/${target}`}
      </span>
    </button>
  );
}

/**
 * Morning and Evening Adhkar Recommendation Section
 * - Inline tap-to-count mini circular rings directly on each row
 * - Smooth auto-advance to next incomplete Adhkar upon completion
 * - Guided Adhkar Mode for distraction-free sequential recitation
 * - Independent user-scoped session persistence per date and period
 */
export default function AdhkarRecommendationSection({
  todayDateStr,
  currentHour = new Date().getHours(),
  userScope = "",
}) {
  const isMorningTime = currentHour >= 4 && currentHour < 12;
  const isEveningTime = currentHour >= 15 && currentHour <= 23;

  const defaultPeriod = isMorningTime
    ? "morning"
    : isEveningTime
    ? "evening"
    : currentHour < 4
    ? "evening"
    : "morning";

  const [activeSession, setActiveSession] = useState(defaultPeriod);
  const [selectedItemId, setSelectedItemId] = useState(null);
  const [isGuidedOpen, setIsGuidedOpen] = useState(false);
  const [guidedIndex, setGuidedIndex] = useState(0);

  const autoAdvanceTimerRef = useRef(null);

  const sessionKey = `tawfiq_adhkar_sessions_${userScope}${todayDateStr}`;

  const [sessionData, setSessionData] = useState(() => {
    try {
      const stored = localStorage.getItem(sessionKey);
      if (stored) {
        return { key: sessionKey, ...JSON.parse(stored) };
      }
    } catch {}
    return {
      key: sessionKey,
      morning: {},
      evening: {},
    };
  });

  useEffect(() => {
    try {
      const stored = localStorage.getItem(sessionKey);
      if (stored) {
        setSessionData({ key: sessionKey, ...JSON.parse(stored) });
      } else {
        setSessionData({ key: sessionKey, morning: {}, evening: {} });
      }
    } catch {
      setSessionData({ key: sessionKey, morning: {}, evening: {} });
    }
  }, [sessionKey]);

  useEffect(() => {
    if (sessionData.key !== sessionKey) return;
    try {
      localStorage.setItem(
        sessionKey,
        JSON.stringify({
          morning: sessionData.morning || {},
          evening: sessionData.evening || {},
        })
      );
    } catch {}
  }, [sessionData, sessionKey]);

  useEffect(() => {
    return () => {
      if (autoAdvanceTimerRef.current) clearTimeout(autoAdvanceTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!isGuidedOpen) return;
    const onKey = (e) => {
      if (e.key === "Escape") setIsGuidedOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isGuidedOpen]);

  const sessionItems = MORNING_EVENING_ADHKAR.filter((item) =>
    item.sessions.includes(activeSession)
  );
  const currentCounts = sessionData[activeSession] || {};

  const completedItemsCount = sessionItems.filter(
    (item) => (currentCounts[item.id] || 0) >= item.target
  ).length;
  const totalSessionItems = sessionItems.length;
  const isSessionFullyCompleted =
    totalSessionItems > 0 && completedItemsCount === totalSessionItems;

  const findNextIncompleteIndex = (countsMap, fromIdx = 0) => {
    for (let offset = 1; offset <= sessionItems.length; offset++) {
      const idx = (fromIdx + offset) % sessionItems.length;
      const item = sessionItems[idx];
      if ((countsMap[item.id] || 0) < item.target) {
        return idx;
      }
    }
    return -1;
  };

  const handleCountItem = (itemId, target, e, { advanceInGuided = false, advanceAccordion = false } = {}) => {
    if (e) e.stopPropagation();

    const currentVal = currentCounts[itemId] || 0;
    const itemIdx = sessionItems.findIndex((i) => i.id === itemId);

    // If already complete, tapping moves smoothly to next incomplete item
    if (currentVal >= target) {
      playBeadTick();
      triggerTasbihHaptic("tap");
      const nextIdx = findNextIncompleteIndex(currentCounts, itemIdx);
      if (advanceInGuided && nextIdx !== -1) {
        setGuidedIndex(nextIdx);
      } else if (advanceAccordion && nextIdx !== -1) {
        setSelectedItemId(sessionItems[nextIdx].id);
      }
      return;
    }

    const nextVal = currentVal + 1;
    const justFinished = nextVal >= target;
    const updatedMap = { ...currentCounts, [itemId]: nextVal };

    setSessionData((prev) => ({
      ...prev,
      [activeSession]: {
        ...(prev[activeSession] || {}),
        [itemId]: nextVal,
      },
    }));

    if (justFinished) {
      playCompletionChime();
      triggerTasbihHaptic("complete");

      const nextIdx = findNextIncompleteIndex(updatedMap, itemIdx);
      if (nextIdx === -1) {
        toast.success(
          `${activeSession === "morning" ? "Morning" : "Evening"} Adhkar Completed!`,
          { description: "May Allah protect and bless you today." }
        );
      } else if (advanceInGuided || advanceAccordion) {
        if (autoAdvanceTimerRef.current) clearTimeout(autoAdvanceTimerRef.current);
        autoAdvanceTimerRef.current = setTimeout(() => {
          if (advanceInGuided) setGuidedIndex(nextIdx);
          if (advanceAccordion) setSelectedItemId(sessionItems[nextIdx].id);
        }, 550);
      }
    } else {
      playBeadTick();
      triggerTasbihHaptic("tap");
    }
  };

  const handleDecrementItem = (itemId, e) => {
    if (e) e.stopPropagation();
    const cur = currentCounts[itemId] || 0;
    if (cur <= 0) return;
    triggerTasbihHaptic("tap");
    setSessionData((prev) => {
      const activeMap = { ...(prev[activeSession] || {}) };
      if (cur - 1 <= 0) {
        delete activeMap[itemId];
      } else {
        activeMap[itemId] = cur - 1;
      }
      return {
        ...prev,
        [activeSession]: activeMap,
      };
    });
  };

  const handleResetItem = (itemId, e) => {
    if (e) e.stopPropagation();
    setSessionData((prev) => {
      const activeMap = { ...(prev[activeSession] || {}) };
      delete activeMap[itemId];
      return {
        ...prev,
        [activeSession]: activeMap,
      };
    });
  };

  const handleOpenGuided = () => {
    const firstIncomplete = sessionItems.findIndex(
      (item) => (currentCounts[item.id] || 0) < item.target
    );
    setGuidedIndex(firstIncomplete !== -1 ? firstIncomplete : 0);
    setIsGuidedOpen(true);
  };

  const guidedItem = sessionItems[guidedIndex] || sessionItems[0];
  const guidedCount = guidedItem ? currentCounts[guidedItem.id] || 0 : 0;
  const guidedDone = guidedItem ? guidedCount >= guidedItem.target : false;

  return (
    <section className="pt-4 border-t border-[#E8E2D7] space-y-4">
      {/* Header with Title and Session Switcher */}
      <div className="flex items-center justify-between gap-2 px-1">
        <div>
          <h3 className="text-[20px] sm:text-[21px] font-bold text-stone-900 leading-tight tracking-tight">
            {activeSession === "morning" ? "Morning Adhkar" : "Evening Adhkar"}
          </h3>
          {(isMorningTime && activeSession === "morning") ||
          (isEveningTime && activeSession === "evening") ? (
            <p className="text-[12px] text-black font-medium mt-0.5">
              {activeSession === "morning" ? "After Fajr · Recommended now" : "After 'Asr · Recommended now"}
            </p>
          ) : (
            <p className="text-[12px] text-[#726B60] mt-0.5">
              {activeSession === "morning" ? "After Fajr until midday" : "After 'Asr until nightfall"}
            </p>
          )}
        </div>

        {/* Tab switch between Morning & Evening */}
        <div className="inline-flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              setActiveSession("morning");
              setSelectedItemId(null);
            }}
            className={`flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-full transition-colors cursor-pointer ${
              activeSession === "morning"
                ? "bg-white text-black border border-stone-900 shadow-2xs"
                : "text-stone-600 hover:text-black hover:bg-white/70 border border-transparent"
            }`}
          >
            <Sun size={12.5} />
            <span>Morning</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveSession("evening");
              setSelectedItemId(null);
            }}
            className={`flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-full transition-colors cursor-pointer ${
              activeSession === "evening"
                ? "bg-white text-black border border-stone-900 shadow-2xs"
                : "text-stone-600 hover:text-black hover:bg-white/70 border border-transparent"
            }`}
          >
            <Moon size={12.5} />
            <span>Evening</span>
          </button>
        </div>
      </div>

      {/* Session Progress Overview Bar + One-Tap Guided Mode Launch */}
      <div className="px-1 space-y-2">
        <div className="flex items-center justify-between text-xs gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-[#6E685F] font-medium truncate">
              {completedItemsCount} of {totalSessionItems} completed
            </span>
            {isSessionFullyCompleted && (
              <span className="text-[11px] font-semibold text-black flex items-center gap-1 shrink-0">
                <CheckCircle2 size={12} />
                Done
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={handleOpenGuided}
            className="shrink-0 px-2.5 py-1 rounded-full bg-white hover:bg-stone-100 text-black border border-stone-300 text-[11.5px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
          >
            <Play size={11} className="fill-current" />
            <span>
              {completedItemsCount > 0 && !isSessionFullyCompleted ? "Continue Guided" : "Start Guided"}
            </span>
          </button>
        </div>

        <div className="h-1.5 w-full bg-[#E6E0D5] rounded-full overflow-hidden">
          <div
            className="h-full bg-black rounded-full transition-all duration-300 ease-out"
            style={{
              width: `${Math.round((completedItemsCount / (totalSessionItems || 1)) * 100)}%`,
            }}
          />
        </div>
      </div>

      {/* Adhkar Items List with Direct Inline Tap-to-Count Rings */}
      <div className="divide-y divide-[#E8E2D7] border-y border-[#E8E2D7]">
        {sessionItems.map((item) => {
          const count = currentCounts[item.id] || 0;
          const isItemCompleted = count >= item.target;
          const isExpanded = selectedItemId === item.id;

          return (
            <div
              key={item.id}
              className={`transition-colors duration-200 ${
                isItemCompleted
                  ? "bg-white/70"
                  : isExpanded
                  ? "bg-[#EFECE4]/50"
                  : "hover:bg-[#EFECE4]/40"
              }`}
            >
              {/* Card Summary Header */}
              <div
                onClick={() => setSelectedItemId(isExpanded ? null : item.id)}
                className="p-3.5 flex items-center justify-between cursor-pointer select-none gap-2.5"
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setSelectedItemId(isExpanded ? null : item.id);
                  }
                }}
                aria-expanded={isExpanded}
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <div className="min-w-0">
                    <h4 className="text-[14.5px] font-semibold text-stone-900 truncate">
                      {item.title}
                    </h4>
                    <p className="text-[11.5px] text-[#726B60] truncate">{item.reference}</p>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  {/* Direct Inline Tap-to-Count Circular Ring */}
                  <MiniCountRing
                    count={count}
                    target={item.target}
                    isCompleted={isItemCompleted}
                    onClick={(e) =>
                      handleCountItem(item.id, item.target, e, { advanceAccordion: false })
                    }
                    title={
                      isItemCompleted
                        ? `${item.title} completed (${count}/${item.target})`
                        : `Tap to count ${item.title} (${count}/${item.target})`
                    }
                  />

                  {isExpanded ? (
                    <ChevronDown size={17} className="text-[#726B60]" />
                  ) : (
                    <ChevronRight size={17} className="text-[#726B60]" />
                  )}
                </div>
              </div>

              {/* Expanded Recitation View */}
              {isExpanded && (
                <div className="px-3.5 pb-4 pt-2 border-t border-[#E8E2D7] space-y-3">
                  {item.note && (
                    <p className="text-[12px] text-[#635D53] leading-relaxed">
                      <span className="font-semibold text-stone-800">Virtue & Context: </span>
                      {item.note}
                    </p>
                  )}

                  <div className="py-2 text-center">
                    <p
                      dir="rtl"
                      lang="ar"
                      className="text-[24px] sm:text-[26px] font-bold text-black leading-[1.8] tracking-normal"
                      style={{
                        fontFamily: "'Amiri', 'Traditional Arabic', 'Scheherazade New', serif",
                      }}
                    >
                      {item.arabic}
                    </p>
                  </div>

                  {item.transliteration && (
                    <div className="text-[13px] text-[#5C574F] italic leading-relaxed">
                      <span className="font-semibold not-italic text-stone-700">
                        Transliteration:{" "}
                      </span>
                      {item.transliteration}
                    </div>
                  )}

                  <div className="text-[13px] text-stone-800 leading-relaxed">
                    <span className="font-semibold text-black">Translation: </span>
                    {item.translation}
                  </div>

                  {/* Counter Actions Bar */}
                  <div className="pt-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1 text-xs text-[#726B60] min-w-0 truncate">
                      <BookOpen size={14} className="text-black shrink-0" />
                      <span className="truncate">{item.reference}</span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {count > 0 && (
                        <>
                          <button
                            type="button"
                            onClick={(e) => handleDecrementItem(item.id, e)}
                            className="h-9 w-9 text-xs font-semibold text-black bg-white hover:bg-stone-100 border border-stone-300 rounded-lg transition-colors flex items-center justify-center cursor-pointer"
                            title="Subtract 1"
                            aria-label="Subtract 1"
                          >
                            <Minus size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => handleResetItem(item.id, e)}
                            className="h-9 px-2.5 text-xs font-semibold text-black bg-white hover:bg-stone-100 border border-stone-300 rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                            title="Reset count"
                          >
                            <RotateCcw size={13} />
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={(e) =>
                          handleCountItem(item.id, item.target, e, { advanceAccordion: true })
                        }
                        className="h-9 px-4 text-xs font-bold rounded-lg flex items-center gap-1.5 transition-all cursor-pointer shadow-xs active:scale-[0.98] bg-white text-black border border-stone-900 hover:bg-stone-100"
                        aria-label={`Count ${item.title}`}
                      >
                        <Plus size={14} />
                        <span>
                          {isItemCompleted
                            ? `Done (${count}/${item.target})`
                            : `Count (${count}/${item.target})`}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Guided Adhkar Mode Sheet */}
      {isGuidedOpen &&
        guidedItem &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Guided Adhkar Session"
            data-no-page-swipe="true"
            className="fixed inset-0 z-[110] bg-[#F7F5EF] text-stone-900 flex flex-col justify-between animate-in fade-in duration-200"
            style={{
              paddingTop: "max(1rem, env(safe-area-inset-top, 1rem))",
              paddingBottom: "max(1.25rem, env(safe-area-inset-bottom, 1.25rem))",
            }}
          >
            {/* Guided Header */}
            <div className="max-w-md w-full mx-auto px-5 pb-3 border-b border-[#E8E2D7] flex items-center justify-between gap-2 shrink-0">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-black">
                  {activeSession === "morning" ? "Morning Adhkar" : "Evening Adhkar"} ·{" "}
                  {guidedIndex + 1} of {sessionItems.length}
                </p>
                <h3 className="text-[17px] font-bold text-stone-900 leading-tight mt-0.5">
                  {guidedItem.title}
                </h3>
              </div>

              <button
                type="button"
                onClick={() => setIsGuidedOpen(false)}
                className="w-8 h-8 rounded-full bg-white hover:bg-stone-100 text-black border border-stone-300 flex items-center justify-center cursor-pointer"
                aria-label="Close guided session"
              >
                <X size={16} />
              </button>
            </div>

            {/* Step Dots */}
            <div className="max-w-md w-full mx-auto px-5 pt-3 flex items-center gap-1.5 shrink-0">
              {sessionItems.map((it, idx) => {
                const done = (currentCounts[it.id] || 0) >= it.target;
                const active = idx === guidedIndex;
                return (
                  <button
                    key={it.id}
                    type="button"
                    onClick={() => setGuidedIndex(idx)}
                    className={`h-1.5 flex-1 rounded-full transition-all cursor-pointer ${
                      active
                        ? "bg-black"
                        : done
                        ? "bg-stone-500"
                        : "bg-stone-300"
                    }`}
                    aria-label={`Jump to ${it.title}`}
                  />
                );
              })}
            </div>

            {/* Scrollable Recitation Card */}
            <div className="max-w-md w-full mx-auto px-5 py-4 overflow-y-auto flex-1 space-y-4">
              <p
                dir="rtl"
                lang="ar"
                className="text-[26px] sm:text-[28px] font-bold text-black leading-[1.85] text-center py-2"
                style={{ fontFamily: "'Amiri', 'Traditional Arabic', 'Scheherazade New', serif" }}
              >
                {guidedItem.arabic}
              </p>

              {guidedItem.transliteration && (
                <p className="text-[13.5px] text-[#5C574F] italic leading-relaxed">
                  {guidedItem.transliteration}
                </p>
              )}

              <p className="text-[13.5px] text-stone-800 leading-relaxed">
                {guidedItem.translation}
              </p>

              <p className="text-[11.5px] text-[#726B60] flex items-center gap-1.5">
                <BookOpen size={13} className="text-black" />
                <span>{guidedItem.reference}</span>
              </p>
            </div>

            {/* Bottom Guided Tap Bar */}
            <div className="max-w-md w-full mx-auto px-5 pt-3 border-t border-[#E8E2D7] flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                disabled={guidedIndex === 0}
                onClick={() => setGuidedIndex((i) => Math.max(0, i - 1))}
                className="w-11 h-11 rounded-xl border border-stone-300 bg-white hover:bg-stone-100 disabled:opacity-40 flex items-center justify-center text-black cursor-pointer shrink-0"
                aria-label="Previous adhkar"
              >
                <ChevronLeft size={18} />
              </button>

              <button
                type="button"
                onClick={(e) =>
                  handleCountItem(guidedItem.id, guidedItem.target, e, { advanceInGuided: true })
                }
                className="flex-1 h-12 rounded-2xl bg-white hover:bg-stone-100 active:scale-[0.98] text-black border border-stone-900 font-semibold text-[14px] flex items-center justify-center gap-2.5 shadow-sm transition-all cursor-pointer"
              >
                <span>
                  {guidedDone
                    ? "Completed · Tap for Next"
                    : `Tap to Recite (${guidedCount} / ${guidedItem.target})`}
                </span>
              </button>

              <button
                type="button"
                disabled={guidedIndex >= sessionItems.length - 1}
                onClick={() =>
                  setGuidedIndex((i) => Math.min(sessionItems.length - 1, i + 1))
                }
                className="w-11 h-11 rounded-xl border border-stone-300 bg-white hover:bg-stone-100 disabled:opacity-40 flex items-center justify-center text-black cursor-pointer shrink-0"
                aria-label="Next adhkar"
              >
                <ChevronRight size={18} />
              </button>
            </div>
          </div>,
          document.body
        )}
    </section>
  );
}
