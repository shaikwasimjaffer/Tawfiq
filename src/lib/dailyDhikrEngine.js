/**
 * Pure Daily Dhikr State & Persistence Engine
 *
 * Manages per-dhikr daily counts, multi-round tracking, legacy format migration,
 * input sanitization, and next-incomplete-dhikr resolution.
 */
import { DAILY_DHIKR_ITEMS } from "../data/dhikrData.js";

export function getDhikrStorageKey(todayDateStr, userScope = "") {
  return `tawfiq_daily_dhikr_${userScope}${todayDateStr}`;
}

export function sanitizeCount(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.floor(n);
}

/**
 * Parses and sanitizes stored Daily Dhikr state, supporting both the current
 * per-dhikr schema ({ index, counts, rounds }) and legacy ({ index, count }).
 */
export function parseStoredDhikr(storageKey, items = DAILY_DHIKR_ITEMS) {
  const counts = {};
  const rounds = {};
  for (const item of items) {
    counts[item.id] = 0;
    rounds[item.id] = 0;
  }

  try {
    const raw = localStorage.getItem(storageKey);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        const validIndex =
          Number.isInteger(parsed.index) &&
          parsed.index >= 0 &&
          parsed.index < items.length
            ? parsed.index
            : 0;

        if (parsed.counts && typeof parsed.counts === "object") {
          for (const item of items) {
            counts[item.id] = sanitizeCount(parsed.counts[item.id]);
          }
        } else if (parsed.count !== undefined) {
          const legacyItem = items[validIndex];
          if (legacyItem) {
            counts[legacyItem.id] = sanitizeCount(parsed.count);
          }
        }

        if (parsed.rounds && typeof parsed.rounds === "object") {
          for (const item of items) {
            rounds[item.id] = sanitizeCount(parsed.rounds[item.id]);
          }
        }

        return { key: storageKey, index: validIndex, counts, rounds };
      }
    }
  } catch {}

  return { key: storageKey, index: 0, counts, rounds };
}

/**
 * Finds the next incomplete dhikr index starting after currentIndex (wrapping around),
 * or -1 if all dhikr items have reached their target.
 */
export function findNextIncompleteDhikrIndex(counts, currentIndex, items = DAILY_DHIKR_ITEMS) {
  for (let offset = 1; offset < items.length; offset++) {
    const idx = (currentIndex + offset) % items.length;
    const item = items[idx];
    if (sanitizeCount(counts?.[item.id]) < (item.target || 33)) {
      return idx;
    }
  }
  return -1;
}

/**
 * Applies a single tap increment to the current dhikr state.
 * Returns { nextState, event: "incremented" | "completed_item" | "completed_all" | "switched" | "new_round", nextIncompleteIdx }.
 */
export function applyDhikrTap(prevState, items = DAILY_DHIKR_ITEMS) {
  const currentIdx =
    Number.isInteger(prevState.index) && prevState.index >= 0 && prevState.index < items.length
      ? prevState.index
      : 0;
  const currentItem = items[currentIdx];
  const target = currentItem.target || 33;
  const currentCount = sanitizeCount(prevState.counts?.[currentItem.id]);

  // If current item is already at/above target:
  if (currentCount >= target) {
    const nextIncompleteIdx = findNextIncompleteDhikrIndex(prevState.counts, currentIdx, items);
    if (nextIncompleteIdx !== -1) {
      return {
        nextState: { ...prevState, index: nextIncompleteIdx },
        event: "switched",
        nextIncompleteIdx,
        completedItem: null,
      };
    }

    // All targets completed: start a fresh round cleanly while preserving completed rounds
    const nextCounts = {};
    const nextRounds = { ...(prevState.rounds || {}) };
    for (const item of items) {
      if (sanitizeCount(prevState.counts?.[item.id]) >= (item.target || 33)) {
        nextRounds[item.id] = sanitizeCount(nextRounds[item.id]) + 1;
      }
      nextCounts[item.id] = 0;
    }
    return {
      nextState: { ...prevState, index: 0, counts: nextCounts, rounds: nextRounds },
      event: "new_round",
      nextIncompleteIdx: 0,
      completedItem: null,
    };
  }

  const nextCount = currentCount + 1;
  const nextCounts = {
    ...(prevState.counts || {}),
    [currentItem.id]: nextCount,
  };

  const nextState = {
    ...prevState,
    counts: nextCounts,
  };

  if (nextCount >= target) {
    const nextIncompleteIdx = findNextIncompleteDhikrIndex(nextCounts, currentIdx, items);
    return {
      nextState,
      event: nextIncompleteIdx !== -1 ? "completed_item" : "completed_all",
      nextIncompleteIdx,
      completedItem: currentItem,
    };
  }

  return {
    nextState,
    event: "incremented",
    nextIncompleteIdx: -1,
    completedItem: null,
  };
}

/**
 * Applies a -1 undo step on the current dhikr (clamped at 0).
 */
export function applyDhikrStepBack(prevState, items = DAILY_DHIKR_ITEMS) {
  const currentItem = items[prevState.index] || items[0];
  const cur = sanitizeCount(prevState.counts?.[currentItem.id]);
  if (cur <= 0) return prevState;
  return {
    ...prevState,
    counts: {
      ...(prevState.counts || {}),
      [currentItem.id]: cur - 1,
    },
  };
}

/**
 * Computes total dhikr recited today across all completed rounds + active round.
 */
export function computeTotalDhikrToday(state, items = DAILY_DHIKR_ITEMS) {
  let total = 0;
  for (const item of items) {
    const completedRounds = sanitizeCount(state?.rounds?.[item.id]);
    const activeCount = sanitizeCount(state?.counts?.[item.id]);
    total += completedRounds * (item.target || 33) + activeCount;
  }
  return total;
}
