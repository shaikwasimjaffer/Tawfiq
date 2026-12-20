/**
 * Instagram-style Swipe Navigation Engine for Tawfiq Main Tabs
 *
 * Defines the canonical left-to-right order matching BottomNav:
 *   0: Salah   (/)
 *   1: Learn   (/learn)
 *   2: Qibla   (/qibla)
 *   3: Qaza    (/qaza)
 *   4: Quran   (/quran)
 *
 * Provides pure, testable helpers for route index resolution, directional
 * slide computation, rubber-band edge damping, velocity/distance thresholds,
 * and conflict detection with carousels, modals, and horizontal scroll strips.
 */

export const NAV_PAGES = [
  { id: "prayers", label: "Salah", path: "/" },
  { id: "learn", label: "Learn", path: "/learn" },
  { id: "qibla", label: "Qibla", path: "/qibla" },
  { id: "qaza", label: "Qaza", path: "/qaza" },
  { id: "quran", label: "Quran", path: "/quran" },
];

/**
 * Resolves the 0..4 tab index for a pathname, or -1 if outside the 5 main pages.
 */
export function getNavPageIndex(pathname = "") {
  if (pathname === "/" || pathname.startsWith("/prayers")) return 0;
  if (pathname.startsWith("/learn")) return 1;
  if (pathname.startsWith("/qibla")) return 2;
  if (pathname.startsWith("/qaza")) return 3;
  if (pathname.startsWith("/quran")) return 4;
  return -1;
}

/**
 * Returns the adjacent page for a horizontal swipe deltaX:
 * - Swiping left (deltaX < 0) moves to next page (index + 1).
 * - Swiping right (deltaX > 0) moves to previous page (index - 1).
 * Returns null at boundaries or when on a non-tab route.
 */
export function getAdjacentNavPage(currentIndex, deltaX) {
  if (currentIndex < 0 || currentIndex >= NAV_PAGES.length || deltaX === 0) {
    return null;
  }
  const targetIndex = deltaX < 0 ? currentIndex + 1 : currentIndex - 1;
  if (targetIndex < 0 || targetIndex >= NAV_PAGES.length) {
    return null;
  }
  return NAV_PAGES[targetIndex];
}

/**
 * Computes slide direction (+1 = moving forward/right, -1 = moving backward/left).
 */
export function getTransitionDirection(prevIndex, nextIndex) {
  if (prevIndex < 0 || nextIndex < 0 || prevIndex === nextIndex) return 0;
  return nextIndex > prevIndex ? 1 : -1;
}

/**
 * Applies smooth clamped drag offset with gentle rubber-band resistance at edges.
 */
export function computeSwipeDragOffset(deltaX, currentIndex, totalPages = NAV_PAGES.length) {
  if (!Number.isFinite(deltaX) || currentIndex < 0) return 0;
  const atStartEdge = currentIndex === 0 && deltaX > 0;
  const atEndEdge = currentIndex === totalPages - 1 && deltaX < 0;

  if (atStartEdge || atEndEdge) {
    return Math.max(-48, Math.min(48, deltaX * 0.22));
  }
  return Math.max(-240, Math.min(240, deltaX));
}

/**
 * Determines whether a completed swipe gesture should commit navigation.
 */
export function shouldTriggerPageSwipe({
  deltaX,
  deltaY,
  durationMs = 250,
  minDistance = 56,
  minFlickDistance = 28,
  minVelocity = 0.35,
}) {
  const absX = Math.abs(deltaX);
  const absY = Math.abs(deltaY);
  if (absX <= absY * 1.15) return false;
  if (absX >= minDistance) return true;
  const velocity = absX / Math.max(1, durationMs);
  return absX >= minFlickDistance && velocity >= minVelocity;
}

/**
 * Checks whether a touch/wheel target belongs to an interactive sub-control,
 * modal/bottom-sheet, carousel, or horizontally scrollable container so page
 * swiping never conflicts with in-page horizontal gestures.
 */
export function isSwipeBlockedTarget(target, rootEl = null) {
  if (!target || typeof target !== "object") return false;
  let el = target.nodeType === 1 ? target : target.parentElement;

  while (el && el !== rootEl) {
    const tag = el.tagName?.toUpperCase?.();
    if (
      tag === "INPUT" ||
      tag === "TEXTAREA" ||
      tag === "SELECT" ||
      tag === "OPTION"
    ) {
      return true;
    }

    const role = el.getAttribute?.("role");
    const ariaModal = el.getAttribute?.("aria-modal");
    const ariaRoleDesc = el.getAttribute?.("aria-roledescription");
    if (
      role === "dialog" ||
      role === "slider" ||
      ariaModal === "true" ||
      ariaRoleDesc === "carousel" ||
      el.dataset?.noPageSwipe === "true" ||
      el.isContentEditable
    ) {
      return true;
    }

    // Respect horizontal scroll strips (e.g. category tabs, pill rows)
    if (
      typeof window !== "undefined" &&
      typeof window.getComputedStyle === "function" &&
      el.scrollWidth > el.clientWidth + 4
    ) {
      const style = window.getComputedStyle(el);
      if (style.overflowX === "auto" || style.overflowX === "scroll") {
        return true;
      }
    }

    el = el.parentElement;
  }

  return false;
}
