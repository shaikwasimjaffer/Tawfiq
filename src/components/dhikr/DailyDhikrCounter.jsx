import React, { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import {
  Plus,
  Minus,
  RotateCcw,
  Check,
  Volume2,
  VolumeX,
  Maximize2,
  X,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { DAILY_DHIKR_ITEMS } from "@/data/dhikrData";
import {
  getTasbihSoundEnabled,
  setTasbihSoundEnabled,
  playBeadTick,
  playCompletionChime,
  triggerTasbihHaptic,
} from "@/lib/tasbihFeedback";
import {
  getDhikrStorageKey,
  parseStoredDhikr,
  applyDhikrTap,
  applyDhikrStepBack,
  computeTotalDhikrToday,
  sanitizeCount,
} from "@/lib/dailyDhikrEngine";

/**
 * Innovative Daily Dhikr Counter
 * - Independent per-dhikr daily counts & multi-round tracking
 * - Circular SVG Tasbih Ring with clean expanding tap ripple
 * - Soft acoustic wooden-bead tick + haptic feedback (toggleable)
 * - Rapid-tap safe state ref, -1 undo, and 2-tap safe Reset
 * - Auto-advance to next incomplete dhikr on target completion
 * - Distraction-free Eyes-Free Tasbih Focus Mode
 */
export default function DailyDhikrCounter({ todayDateStr, userScope = "" }) {
  const dhikrStorageKey = getDhikrStorageKey(todayDateStr, userScope);
  const [dhikrState, setDhikrState] = useState(() => parseStoredDhikr(dhikrStorageKey));
  const stateRef = useRef(dhikrState);
  stateRef.current = dhikrState;

  const [soundEnabled, setSoundEnabled] = useState(getTasbihSoundEnabled);
  const [isResetConfirming, setIsResetConfirming] = useState(false);
  const [isFocusOpen, setIsFocusOpen] = useState(false);
  const [rippleKey, setRippleKey] = useState(0);
  const [showRipple, setShowRipple] = useState(false);
  const [justCompletedId, setJustCompletedId] = useState(null);

  const resetTimerRef = useRef(null);
  const advanceTimerRef = useRef(null);

  const clearPendingAdvance = () => {
    if (advanceTimerRef.current) {
      clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
  };

  const clearResetConfirm = () => {
    if (resetTimerRef.current) {
      clearTimeout(resetTimerRef.current);
      resetTimerRef.current = null;
    }
    setIsResetConfirming(false);
  };

  // Re-sync on day boundary or user switch
  useEffect(() => {
    clearPendingAdvance();
    clearResetConfirm();
    const fresh = parseStoredDhikr(dhikrStorageKey);
    stateRef.current = fresh;
    setDhikrState(fresh);
    setJustCompletedId(null);
  }, [dhikrStorageKey]);

  // Cross-tab storage synchronization
  useEffect(() => {
    const handleStorage = (e) => {
      if (e.key === dhikrStorageKey) {
        const synced = parseStoredDhikr(dhikrStorageKey);
        stateRef.current = synced;
        setDhikrState(synced);
      }
    };
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, [dhikrStorageKey]);

  // Persist only when state matches active storage key
  useEffect(() => {
    if (dhikrState.key !== dhikrStorageKey) return;
    try {
      const currentItem = DAILY_DHIKR_ITEMS[dhikrState.index] || DAILY_DHIKR_ITEMS[0];
      localStorage.setItem(
        dhikrStorageKey,
        JSON.stringify({
          index: dhikrState.index,
          counts: dhikrState.counts,
          rounds: dhikrState.rounds,
          count: sanitizeCount(dhikrState.counts?.[currentItem.id]),
        })
      );
    } catch {}
  }, [dhikrState, dhikrStorageKey]);

  useEffect(() => {
    return () => {
      clearPendingAdvance();
      if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
    };
  }, []);

  // Lock background scrolling and handle Escape when Focus Mode is open
  useEffect(() => {
    if (!isFocusOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e) => {
      if (e.key === "Escape") setIsFocusOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [isFocusOpen]);

  const currentDhikr = DAILY_DHIKR_ITEMS[dhikrState.index] || DAILY_DHIKR_ITEMS[0];
  const currentCount = sanitizeCount(dhikrState.counts?.[currentDhikr.id]);
  const target = currentDhikr.target || 33;
  const isCompleted = currentCount >= target;
  const progressRatio = Math.min(1, Math.max(0, currentCount / target));

  const completedCountItems = DAILY_DHIKR_ITEMS.filter(
    (item) => sanitizeCount(dhikrState.counts?.[item.id]) >= item.target
  ).length;
  const allCompleted = completedCountItems === DAILY_DHIKR_ITEMS.length;
  const totalTasbihToday = computeTotalDhikrToday(dhikrState);

  const triggerRipple = () => {
    setRippleKey((k) => k + 1);
    setShowRipple(true);
  };

  const handleToggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    setTasbihSoundEnabled(next);
    if (next) playBeadTick(true);
  };

  const handleSwitchDhikr = (idx) => {
    clearPendingAdvance();
    clearResetConfirm();
    setJustCompletedId(null);
    const nextState = { ...stateRef.current, index: idx };
    stateRef.current = nextState;
    setDhikrState(nextState);
  };

  const handleCountDhikr = (e) => {
    if (e) e.stopPropagation();

    clearResetConfirm();
    clearPendingAdvance();
    triggerRipple();

    const prev = stateRef.current;
    const { nextState, event, nextIncompleteIdx, completedItem } = applyDhikrTap(prev);
    stateRef.current = nextState;
    setDhikrState(nextState);

    if (event === "switched") {
      playBeadTick(soundEnabled);
      triggerTasbihHaptic("tap");
      setJustCompletedId(null);
      return;
    }

    if (event === "new_round") {
      playBeadTick(soundEnabled);
      triggerTasbihHaptic("tap");
      setJustCompletedId(null);
      toast.info("Started a fresh Tasbih round", {
        description: `Total recited today: ${computeTotalDhikrToday(nextState)}`,
      });
      return;
    }

    if (event === "completed_item" && completedItem) {
      playCompletionChime(soundEnabled);
      triggerTasbihHaptic("complete");
      setJustCompletedId(completedItem.id);
      toast.success(`${completedItem.transliteration} (${completedItem.target}/${completedItem.target}) completed!`, {
        description: `Moving to ${DAILY_DHIKR_ITEMS[nextIncompleteIdx].transliteration}`,
      });
      advanceTimerRef.current = setTimeout(() => {
        advanceTimerRef.current = null;
        setJustCompletedId(null);
        const latest = stateRef.current;
        const switched = { ...latest, index: nextIncompleteIdx };
        stateRef.current = switched;
        setDhikrState(switched);
      }, 700);
      return;
    }

    if (event === "completed_all") {
      playCompletionChime(soundEnabled);
      triggerTasbihHaptic("complete");
      setJustCompletedId(completedItem?.id || currentDhikr.id);
      toast.success("All Daily Adhkar Targets Completed!", {
        description: "MashaAllah — May Allah accept your remembrance.",
      });
      advanceTimerRef.current = setTimeout(() => {
        advanceTimerRef.current = null;
        setJustCompletedId(null);
      }, 900);
      return;
    }

    // Standard increment
    playBeadTick(soundEnabled);
    triggerTasbihHaptic("tap");
  };

  const handleStepBack = (e) => {
    if (e) e.stopPropagation();
    clearPendingAdvance();
    clearResetConfirm();
    setJustCompletedId(null);

    const nextState = applyDhikrStepBack(stateRef.current);
    if (nextState === stateRef.current) return;
    stateRef.current = nextState;
    setDhikrState(nextState);
    triggerTasbihHaptic("tap");
  };

  const handleResetClick = (e) => {
    if (e) e.stopPropagation();
    if (currentCount === 0) return;

    if (isResetConfirming) {
      clearResetConfirm();
      clearPendingAdvance();
      setJustCompletedId(null);
      const prev = stateRef.current;
      const item = DAILY_DHIKR_ITEMS[prev.index] || DAILY_DHIKR_ITEMS[0];
      const nextState = {
        ...prev,
        counts: {
          ...prev.counts,
          [item.id]: 0,
        },
      };
      stateRef.current = nextState;
      setDhikrState(nextState);
    } else {
      setIsResetConfirming(true);
      if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
      resetTimerRef.current = setTimeout(() => {
        setIsResetConfirming(false);
      }, 3500);
    }
  };

  // SVG Ring geometry
  const ringSize = 148;
  const strokeWidth = 6;
  const radius = (ringSize - strokeWidth * 2) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progressRatio);

  const primaryActionLabel = allCompleted
    ? "Start New Round"
    : isCompleted
    ? "Next Dhikr"
    : "Count Dhikr";

  const tapHintText = allCompleted
    ? "All targets complete · Tap to start new round"
    : isCompleted
    ? "Tap to continue to next dhikr"
    : "Tap anywhere here to count";

  return (
    <section className="pt-4 border-t border-[#E8E2D7]">
      {/* Section Header */}
      <div className="flex items-center justify-between gap-2 px-1">
        <div>
          <h3 className="text-[20px] sm:text-[21px] font-bold text-stone-900 leading-none tracking-tight">
            Daily Dhikr
          </h3>
          <p className="text-[11.5px] text-[#6E685F] mt-1 tabular-nums">
            {totalTasbihToday} recited today · {completedCountItems}/{DAILY_DHIKR_ITEMS.length} targets
          </p>
        </div>

        {/* Utility Icons: Sound Toggle + Eyes-Free Focus Mode */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleToggleSound}
            className="w-8 h-8 rounded-full bg-white hover:bg-stone-100 text-black border border-stone-200 flex items-center justify-center transition-colors cursor-pointer"
            title={soundEnabled ? "Mute tasbih bead click" : "Enable tasbih bead click"}
            aria-label={soundEnabled ? "Mute tasbih sound" : "Enable tasbih sound"}
          >
            {soundEnabled ? <Volume2 size={15} /> : <VolumeX size={15} />}
          </button>
          <button
            type="button"
            onClick={() => setIsFocusOpen(true)}
            className="h-8 px-2.5 rounded-full bg-white hover:bg-stone-100 text-black border border-stone-300 text-[11.5px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
            title="Open eyes-free Tasbih Focus Mode"
          >
            <Maximize2 size={12.5} />
            <span>Focus</span>
          </button>
        </div>
      </div>

      {/* Independent Sequence Pills with Completion Indicators */}
      <div className="mt-3 flex items-center gap-1.5 px-1 overflow-x-auto pb-0.5">
        {DAILY_DHIKR_ITEMS.map((item, idx) => {
          const itemCount = sanitizeCount(dhikrState.counts?.[item.id]);
          const itemDone = itemCount >= item.target;
          const isActive = dhikrState.index === idx;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSwitchDhikr(idx)}
              className={`flex-1 min-w-0 py-1.5 px-2 rounded-full text-[11.5px] font-semibold transition-all cursor-pointer inline-flex items-center justify-center gap-1 ${
                isActive
                  ? "bg-white text-black border border-black shadow-2xs"
                  : itemDone
                  ? "bg-white text-black border border-stone-400"
                  : "bg-white/70 text-stone-600 hover:text-black hover:bg-white border border-stone-200"
              }`}
              title={`${item.transliteration}: ${itemCount}/${item.target}`}
            >
              {itemDone && <Check size={11} strokeWidth={3} className="shrink-0" />}
              <span className="truncate">{item.shortCode}</span>
            </button>
          );
        })}
      </div>

      {/* Tactile Circular Tasbih Ring & Arabic Tap Zone */}
      <div className="mt-3">
        <button
          type="button"
          onClick={handleCountDhikr}
          className="relative w-full py-5 px-3 rounded-3xl bg-white hover:bg-stone-50 border border-stone-200 active:scale-[0.99] flex flex-col items-center justify-center transition-all cursor-pointer select-none group focus:outline-none focus-visible:ring-2 focus-visible:ring-black/20 overflow-hidden"
          aria-label={`Count ${currentDhikr.transliteration}. Currently ${currentCount} of ${target}. Tap to increment.`}
        >
          {/* Expanding tap ripple that cleans up after finishing */}
          {showRipple && (
            <span
              key={rippleKey}
              aria-hidden="true"
              onAnimationEnd={() => setShowRipple(false)}
              className="pointer-events-none absolute w-36 h-36 rounded-full bg-black/10 animate-ping"
              style={{
                animationDuration: "450ms",
                animationIterationCount: 1,
                animationFillMode: "forwards",
              }}
            />
          )}

          {/* Circular Progress Ring + Numeric Readout */}
          <div className="relative flex items-center justify-center" style={{ width: ringSize, height: ringSize }}>
            <svg
              width={ringSize}
              height={ringSize}
              viewBox={`0 0 ${ringSize} ${ringSize}`}
              className="-rotate-90"
            >
              <circle
                cx={ringSize / 2}
                cy={ringSize / 2}
                r={radius}
                fill="none"
                stroke="#E6E0D5"
                strokeWidth={strokeWidth}
              />
              <circle
                cx={ringSize / 2}
                cy={ringSize / 2}
                r={radius}
                fill="none"
                stroke="#111827"
                strokeWidth={strokeWidth}
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                className="transition-[stroke-dashoffset] duration-200 ease-out"
              />
            </svg>

            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span
                className={`text-[32px] font-bold leading-none tabular-nums transition-transform duration-150 ${
                  justCompletedId === currentDhikr.id ? "scale-110 text-black" : "text-black"
                }`}
              >
                {currentCount}
              </span>
              <span className="text-[11.5px] font-semibold text-[#6E685F] mt-1 tabular-nums">
                of {target}
              </span>
              {isCompleted && (
                <span className="mt-1 text-[10px] font-bold uppercase tracking-wider text-black bg-white border border-stone-300 px-2 py-0.5 rounded-full">
                  Done
                </span>
              )}
            </div>
          </div>

          {/* Arabic + Transliteration + Translation */}
          <span
            dir="rtl"
            lang="ar"
            className="mt-3 text-[28px] sm:text-[30px] font-bold text-black leading-relaxed tracking-normal"
            style={{ fontFamily: "'Amiri', 'Traditional Arabic', 'Scheherazade New', serif" }}
          >
            {currentDhikr.arabic}
          </span>
          <span className="text-[13px] sm:text-[13.5px] text-[#5C574F] font-medium mt-0.5 text-center">
            {currentDhikr.transliteration} · {currentDhikr.translation}
          </span>
          <span className="text-[11px] text-[#8A8275] mt-1">
            {tapHintText}
          </span>
        </button>
      </div>

      {/* Controls: -1 Undo, Primary Tap Button, and Safe Reset */}
      <div className="mt-3 flex items-center gap-2 px-1">
        <button
          type="button"
          onClick={handleStepBack}
          disabled={currentCount === 0}
          className="w-11 h-11 rounded-xl border border-stone-300 bg-white hover:bg-stone-100 disabled:opacity-40 disabled:cursor-not-allowed text-black flex items-center justify-center transition-colors cursor-pointer shrink-0"
          title="Subtract 1 (undo last tap)"
          aria-label="Subtract 1"
        >
          <Minus size={16} />
        </button>

        <button
          type="button"
          onClick={handleCountDhikr}
          className="flex-1 h-11 bg-white hover:bg-stone-100 active:scale-[0.98] text-black border border-stone-900 font-semibold text-[13.5px] rounded-xl flex items-center justify-center gap-2 shadow-xs transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-black/25 cursor-pointer select-none"
        >
          <span>{primaryActionLabel}</span>
          <Plus size={16} className="text-black" />
        </button>

        <button
          type="button"
          onClick={handleResetClick}
          disabled={currentCount === 0 && !isResetConfirming}
          className={`h-11 px-3.5 font-semibold text-[13px] rounded-xl flex items-center justify-center gap-1.5 transition-all select-none shrink-0 ${
            isResetConfirming
              ? "bg-white text-amber-800 border-2 border-amber-600 shadow-xs animate-pulse cursor-pointer"
              : currentCount === 0
              ? "bg-white/60 text-stone-400 cursor-not-allowed border border-stone-200"
              : "bg-white hover:bg-stone-100 text-black border border-stone-300 cursor-pointer"
          }`}
          title={
            currentCount === 0
              ? "Counter is at 0"
              : isResetConfirming
              ? "Tap again to confirm reset"
              : "Reset counter to 0"
          }
        >
          <RotateCcw size={14} className={isResetConfirming ? "animate-spin" : ""} />
          <span>{isResetConfirming ? "Confirm?" : "Reset"}</span>
        </button>
      </div>

      {/* Eyes-Free Full-Screen Tasbih Focus Mode */}
      {isFocusOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Tasbih Focus Mode"
            data-no-page-swipe="true"
            className="fixed inset-0 z-[110] bg-[#102E22] text-white flex flex-col justify-between p-5 select-none animate-in fade-in duration-200"
            style={{
              paddingTop: "max(1.25rem, env(safe-area-inset-top, 1.25rem))",
              paddingBottom: "max(1.5rem, env(safe-area-inset-bottom, 1.5rem))",
            }}
          >
            {/* Top Bar */}
            <div className="flex items-center justify-between max-w-md w-full mx-auto">
              <div className="flex items-center gap-2">
                <Sparkles size={15} className="text-emerald-300" />
                <span className="text-[13.5px] font-semibold text-emerald-100">
                  Tasbih Focus Mode
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleToggleSound}
                  className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                  aria-label="Toggle bead sound"
                >
                  {soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
                </button>
                <button
                  type="button"
                  onClick={() => setIsFocusOpen(false)}
                  className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                  aria-label="Close focus mode"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Sequence Selector */}
            <div className="flex items-center justify-center gap-1.5 max-w-md w-full mx-auto mt-3">
              {DAILY_DHIKR_ITEMS.map((item, idx) => {
                const done = sanitizeCount(dhikrState.counts?.[item.id]) >= item.target;
                const active = dhikrState.index === idx;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSwitchDhikr(idx)}
                    className={`px-3 py-1.5 rounded-full text-[12px] font-semibold transition-colors inline-flex items-center gap-1 cursor-pointer ${
                      active
                        ? "bg-white text-[#102E22]"
                        : done
                        ? "bg-emerald-500/25 text-emerald-200 border border-emerald-400/30"
                        : "bg-white/10 text-white/75 hover:bg-white/15"
                    }`}
                  >
                    {done && <Check size={11} strokeWidth={3} />}
                    <span>{item.shortCode}</span>
                  </button>
                );
              })}
            </div>

            {/* Giant Eyes-Free Tap Surface */}
            <button
              type="button"
              onClick={handleCountDhikr}
              className="relative flex-1 my-4 max-w-md w-full mx-auto rounded-[32px] bg-white/[0.06] hover:bg-white/[0.09] active:scale-[0.99] border border-white/10 flex flex-col items-center justify-center p-6 transition-all cursor-pointer focus:outline-none overflow-hidden"
            >
              {showRipple && (
                <span
                  key={`focus-${rippleKey}`}
                  aria-hidden="true"
                  onAnimationEnd={() => setShowRipple(false)}
                  className="pointer-events-none absolute w-44 h-44 rounded-full bg-emerald-300/15 animate-ping"
                  style={{
                    animationDuration: "450ms",
                    animationIterationCount: 1,
                    animationFillMode: "forwards",
                  }}
                />
              )}

              <div className="relative flex items-center justify-center w-44 h-44">
                <svg width="176" height="176" viewBox="0 0 176 176" className="-rotate-90">
                  <circle
                    cx="88"
                    cy="88"
                    r="78"
                    fill="none"
                    stroke="rgba(255,255,255,0.14)"
                    strokeWidth="7"
                  />
                  <circle
                    cx="88"
                    cy="88"
                    r="78"
                    fill="none"
                    stroke="#6EE7B7"
                    strokeWidth="7"
                    strokeLinecap="round"
                    strokeDasharray={2 * Math.PI * 78}
                    strokeDashoffset={2 * Math.PI * 78 * (1 - progressRatio)}
                    className="transition-[stroke-dashoffset] duration-200 ease-out"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-[46px] font-bold tabular-nums leading-none text-white">
                    {currentCount}
                  </span>
                  <span className="text-[13px] font-medium text-emerald-200/80 mt-1.5 tabular-nums">
                    / {target}
                  </span>
                </div>
              </div>

              <p
                dir="rtl"
                lang="ar"
                className="mt-6 text-[34px] font-bold text-[#FFFDF8] leading-relaxed text-center"
                style={{ fontFamily: "'Amiri', 'Traditional Arabic', 'Scheherazade New', serif" }}
              >
                {currentDhikr.arabic}
              </p>
              <p className="mt-1.5 text-[15px] font-medium text-emerald-100 text-center">
                {currentDhikr.transliteration}
              </p>
              <p className="mt-1 text-[12.5px] text-emerald-200/70 text-center">
                {currentDhikr.translation}
              </p>
              <p className="mt-6 text-[12px] text-emerald-200/60 uppercase tracking-widest font-semibold">
                {allCompleted
                  ? "Tap to start new round"
                  : isCompleted
                  ? "Tap for next dhikr"
                  : "Tap anywhere to count"}
              </p>
            </button>

            {/* Bottom Controls */}
            <div className="flex items-center justify-between max-w-md w-full mx-auto gap-3">
              <button
                type="button"
                onClick={handleStepBack}
                disabled={currentCount === 0}
                className="px-4 py-2.5 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-35 text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Minus size={15} />
                <span>Undo 1</span>
              </button>

              <button
                type="button"
                onClick={handleResetClick}
                disabled={currentCount === 0 && !isResetConfirming}
                className={`px-4 py-2.5 rounded-full text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                  isResetConfirming
                    ? "bg-amber-600 text-white"
                    : "bg-white/10 hover:bg-white/20 disabled:opacity-35"
                }`}
              >
                <RotateCcw size={14} />
                <span>{isResetConfirming ? "Confirm Reset?" : "Reset"}</span>
              </button>
            </div>
          </div>,
          document.body
        )}
    </section>
  );
}
