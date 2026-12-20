import { test, describe, beforeEach } from "node:test";
import assert from "node:assert/strict";

const mockStorage = new Map();
globalThis.localStorage = {
  getItem: (key) => (mockStorage.has(key) ? mockStorage.get(key) : null),
  setItem: (key, val) => mockStorage.set(key, String(val)),
  removeItem: (key) => mockStorage.delete(key),
  clear: () => mockStorage.clear(),
};

const { DAILY_DHIKR_ITEMS } = await import("../src/data/dhikrData.js");
const {
  getDhikrStorageKey,
  sanitizeCount,
  parseStoredDhikr,
  findNextIncompleteDhikrIndex,
  applyDhikrTap,
  applyDhikrStepBack,
  computeTotalDhikrToday,
} = await import("../src/lib/dailyDhikrEngine.js");

describe("Daily Dhikr Engine & Bug Regression Tests", () => {
  beforeEach(() => {
    mockStorage.clear();
  });

  test("1. Sanitizes negative, NaN, and non-numeric values safely", () => {
    assert.equal(sanitizeCount(-5), 0);
    assert.equal(sanitizeCount(NaN), 0);
    assert.equal(sanitizeCount("bad"), 0);
    assert.equal(sanitizeCount(12.9), 12);

    const key = getDhikrStorageKey("2026-12-20", "u_1_");
    localStorage.setItem(
      key,
      JSON.stringify({
        index: 99,
        counts: { subhanallah: -10, alhamdulillah: "bad", allahuakbar: 15 },
        rounds: { subhanallah: "oops", alhamdulillah: 1 },
      })
    );

    const parsed = parseStoredDhikr(key);
    assert.equal(parsed.index, 0, "Invalid index resets to 0");
    assert.equal(parsed.counts.subhanallah, 0);
    assert.equal(parsed.counts.alhamdulillah, 0);
    assert.equal(parsed.counts.allahuakbar, 15);
    assert.equal(parsed.rounds.alhamdulillah, 1);
  });

  test("2. Migrates legacy single-counter format { index, count } cleanly", () => {
    const key = getDhikrStorageKey("2026-12-20");
    localStorage.setItem(key, JSON.stringify({ index: 1, count: 21 }));

    const parsed = parseStoredDhikr(key);
    assert.equal(parsed.index, 1);
    assert.equal(parsed.counts.alhamdulillah, 21);
    assert.equal(parsed.counts.subhanallah, 0);
  });

  test("3. Preserves independent per-dhikr counts across switches & handles rapid taps", () => {
    const key = getDhikrStorageKey("2026-12-20", "u_1_");
    let state = parseStoredDhikr(key);

    // 5 rapid taps on SubhanAllah
    for (let i = 0; i < 5; i++) {
      state = applyDhikrTap(state).nextState;
    }
    assert.equal(state.counts.subhanallah, 5);

    // Switch to Alhamdulillah and tap 3 times -> SubhanAllah stays 5
    state = { ...state, index: 1 };
    for (let i = 0; i < 3; i++) {
      state = applyDhikrTap(state).nextState;
    }
    assert.equal(state.counts.subhanallah, 5);
    assert.equal(state.counts.alhamdulillah, 3);
    assert.equal(computeTotalDhikrToday(state), 8);
  });

  test("4. Step back (-1) decrements accurately and clamps at 0", () => {
    const key = getDhikrStorageKey("2026-12-20");
    let state = parseStoredDhikr(key);
    state = applyDhikrTap(state).nextState;
    state = applyDhikrTap(state).nextState;
    assert.equal(state.counts.subhanallah, 2);

    state = applyDhikrStepBack(state);
    assert.equal(state.counts.subhanallah, 1);
    state = applyDhikrStepBack(state);
    assert.equal(state.counts.subhanallah, 0);
    state = applyDhikrStepBack(state);
    assert.equal(state.counts.subhanallah, 0, "Cannot go below 0");
  });

  test("5. Completes items, finds next incomplete, and starts new round without losing daily total", () => {
    const key = getDhikrStorageKey("2026-12-20");
    let state = parseStoredDhikr(key);

    // Bring all 4 items to 1 away from target
    state.counts.subhanallah = 32;
    state.counts.alhamdulillah = 33;
    state.counts.allahuakbar = 33;
    state.counts.lailahaillallah = 99;

    // Complete SubhanAllah (index 0) -> next incomplete should be Tahlil (index 3)
    const res1 = applyDhikrTap(state);
    assert.equal(res1.event, "completed_item");
    assert.equal(res1.nextIncompleteIdx, 3);

    // Tapping completed SubhanAllah switches directly to Tahlil
    const resSwitch = applyDhikrTap(res1.nextState);
    assert.equal(resSwitch.event, "switched");
    assert.equal(resSwitch.nextState.index, 3);

    // Complete Tahlil (100/100) -> all completed!
    const resAll = applyDhikrTap(resSwitch.nextState);
    assert.equal(resAll.event, "completed_all");
    assert.equal(computeTotalDhikrToday(resAll.nextState), 199);

    // Tapping after all completed starts a fresh round while preserving 199 total!
    const resNewRound = applyDhikrTap(resAll.nextState);
    assert.equal(resNewRound.event, "new_round");
    assert.equal(resNewRound.nextState.counts.subhanallah, 0);
    assert.equal(resNewRound.nextState.rounds.subhanallah, 1);
    assert.equal(computeTotalDhikrToday(resNewRound.nextState), 199);

    // Next tap in round 2 brings total to 200
    const resRound2Tap = applyDhikrTap(resNewRound.nextState);
    assert.equal(resRound2Tap.nextState.counts.subhanallah, 1);
    assert.equal(computeTotalDhikrToday(resRound2Tap.nextState), 200);
  });

  test("6. User and calendar date isolation via storage keys", () => {
    const k1 = getDhikrStorageKey("2026-12-20", "u_alice_");
    const k2 = getDhikrStorageKey("2026-12-20", "u_bob_");
    const k3 = getDhikrStorageKey("2026-12-21", "u_alice_");
    assert.notEqual(k1, k2);
    assert.notEqual(k1, k3);
  });
});
