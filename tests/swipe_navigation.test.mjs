import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  NAV_PAGES,
  getNavPageIndex,
  getAdjacentNavPage,
  getTransitionDirection,
  computeSwipeDragOffset,
  shouldTriggerPageSwipe,
  isSwipeBlockedTarget,
} from "../src/lib/swipeNavigation.js";

describe("Instagram-Style Swipe Navigation Engine", () => {
  test("1. Canonical tab order matches BottomNav (Salah -> Learn -> Qibla -> Qaza -> Quran)", () => {
    assert.deepEqual(
      NAV_PAGES.map((p) => p.path),
      ["/", "/learn", "/qibla", "/qaza", "/quran"]
    );
    assert.equal(getNavPageIndex("/"), 0);
    assert.equal(getNavPageIndex("/prayers"), 0);
    assert.equal(getNavPageIndex("/learn"), 1);
    assert.equal(getNavPageIndex("/qibla"), 2);
    assert.equal(getNavPageIndex("/qaza"), 3);
    assert.equal(getNavPageIndex("/quran"), 4);
    assert.equal(getNavPageIndex("/mentor"), -1);
    assert.equal(getNavPageIndex("/login"), -1);
  });

  test("2. Swiping left advances forward and swiping right goes backward", () => {
    // From Salah (0): swipe left -> Learn (1); swipe right -> null
    assert.equal(getAdjacentNavPage(0, -80)?.path, "/learn");
    assert.equal(getAdjacentNavPage(0, 80), null);

    // From Qibla (2): swipe left -> Qaza (3); swipe right -> Learn (1)
    assert.equal(getAdjacentNavPage(2, -80)?.path, "/qaza");
    assert.equal(getAdjacentNavPage(2, 80)?.path, "/learn");

    // From Quran (4): swipe left -> null; swipe right -> Qaza (3)
    assert.equal(getAdjacentNavPage(4, -80), null);
    assert.equal(getAdjacentNavPage(4, 80)?.path, "/qaza");

    // Non-tab routes cannot swipe
    assert.equal(getAdjacentNavPage(-1, -80), null);
  });

  test("3. Computes directional slide direction for both clicks and swipes", () => {
    assert.equal(getTransitionDirection(0, 1), 1);
    assert.equal(getTransitionDirection(0, 4), 1);
    assert.equal(getTransitionDirection(4, 2), -1);
    assert.equal(getTransitionDirection(2, 2), 0);
    assert.equal(getTransitionDirection(-1, 0), 0);
  });

  test("4. Applies rubber-band resistance at first/last tab edges", () => {
    const startEdge = computeSwipeDragOffset(100, 0);
    assert.ok(startEdge > 0 && startEdge < 30, `Expected damped start edge, got ${startEdge}`);

    const endEdge = computeSwipeDragOffset(-100, NAV_PAGES.length - 1);
    assert.ok(endEdge < 0 && endEdge > -30, `Expected damped end edge, got ${endEdge}`);

    const middleDrag = computeSwipeDragOffset(-90, 2);
    assert.equal(middleDrag, -90);
  });

  test("5. Rejects vertical scrolling and short jitters, accepts deliberate swipes and quick flicks", () => {
    // Vertical scroll must never trigger page swipe
    assert.equal(
      shouldTriggerPageSwipe({ deltaX: -65, deltaY: 120, durationMs: 200 }),
      false
    );
    // Tiny accidental horizontal jitter must not trigger
    assert.equal(
      shouldTriggerPageSwipe({ deltaX: -20, deltaY: 2, durationMs: 300 }),
      false
    );
    // Deliberate horizontal drag >= 56px triggers
    assert.equal(
      shouldTriggerPageSwipe({ deltaX: -72, deltaY: 10, durationMs: 400 }),
      true
    );
    // Fast horizontal flick >= 28px triggers
    assert.equal(
      shouldTriggerPageSwipe({ deltaX: 40, deltaY: 5, durationMs: 80 }),
      true
    );
  });

  test("6. Blocks page swipe inside modals, carousels, sliders, and form inputs", () => {
    const makeEl = ({ tagName = "DIV", attrs = {}, dataset = {}, parent = null } = {}) => ({
      nodeType: 1,
      tagName,
      dataset,
      parentElement: parent,
      getAttribute: (k) => attrs[k] ?? null,
    });

    const dialog = makeEl({ attrs: { role: "dialog", "aria-modal": "true" } });
    const insideDialog = makeEl({ parent: dialog });
    assert.equal(isSwipeBlockedTarget(insideDialog), true);

    const carousel = makeEl({ attrs: { "aria-roledescription": "carousel" } });
    const insideCarousel = makeEl({ parent: carousel });
    assert.equal(isSwipeBlockedTarget(insideCarousel), true);

    const inputEl = makeEl({ tagName: "INPUT" });
    assert.equal(isSwipeBlockedTarget(inputEl), true);

    const normalCard = makeEl({ tagName: "DIV" });
    assert.equal(isSwipeBlockedTarget(normalCard), false);
  });
});
