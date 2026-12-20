import React, { useRef, useState } from "react";
import { useLocation, useNavigate, useOutlet } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import BottomNav from "@/components/BottomNav";
import {
  getNavPageIndex,
  getAdjacentNavPage,
  getTransitionDirection,
  computeSwipeDragOffset,
  shouldTriggerPageSwipe,
  isSwipeBlockedTarget,
} from "@/lib/swipeNavigation";

export default function AppLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const outlet = useOutlet();
  const prefersReducedMotion = useReducedMotion();

  const isMentor = location.pathname.startsWith("/mentor");
  const isQiblaAR =
    location.pathname.startsWith("/qibla") &&
    (new URLSearchParams(location.search).get("mode") === "ar" || location.state?.mode === "ar");

  const routeIndex = getNavPageIndex(location.pathname);
  const canSwipe = routeIndex !== -1 && !isQiblaAR;
  const pageKey = routeIndex !== -1 ? `tab-${routeIndex}` : location.pathname;

  // Slide transition ONLY applies when navigation came from a swipe gesture.
  // Normal BottomNav clicks and link navigation stay instant/normal (direction = 0).
  const swipeIntentRef = useRef(null);
  const lastRouteRef = useRef({ index: routeIndex, dir: 0 });
  if (routeIndex !== lastRouteRef.current.index) {
    let dir = 0;
    const intent = swipeIntentRef.current;
    if (intent && Date.now() - intent.timestamp < 500 && intent.toIndex === routeIndex) {
      dir = getTransitionDirection(lastRouteRef.current.index, routeIndex);
    }
    swipeIntentRef.current = null;
    lastRouteRef.current = { index: routeIndex, dir };
  }
  const direction = lastRouteRef.current.dir;

  const containerRef = useRef(null);
  const touchRef = useRef({
    active: false,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    startTime: 0,
    locked: null,
  });
  const wheelCooldownRef = useRef(0);

  const [dragX, setDragX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const navigateBySwipe = (targetPage) => {
    if (!targetPage) return;
    const toIndex = getNavPageIndex(targetPage.path);
    swipeIntentRef.current = {
      toIndex,
      timestamp: Date.now(),
    };
    navigate(targetPage.path);
  };

  const handleTouchStart = (e) => {
    if (!canSwipe || e.touches.length !== 1) return;
    if (isSwipeBlockedTarget(e.target, containerRef.current)) {
      touchRef.current.active = false;
      return;
    }
    const touch = e.touches[0];
    touchRef.current = {
      active: true,
      startX: touch.clientX,
      startY: touch.clientY,
      lastX: touch.clientX,
      lastY: touch.clientY,
      startTime: Date.now(),
      locked: null,
    };
  };

  const handleTouchMove = (e) => {
    const st = touchRef.current;
    if (!st.active || e.touches.length !== 1) return;

    const touch = e.touches[0];
    const dx = touch.clientX - st.startX;
    const dy = touch.clientY - st.startY;
    st.lastX = touch.clientX;
    st.lastY = touch.clientY;

    if (st.locked === null) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      if (Math.abs(dy) >= Math.abs(dx) * 0.9) {
        st.locked = "vertical";
        st.active = false;
        return;
      }
      st.locked = "horizontal";
      setIsDragging(true);
    }

    if (st.locked === "horizontal") {
      const offset = computeSwipeDragOffset(dx, routeIndex);
      setDragX(offset);
    }
  };

  const finishTouchSwipe = () => {
    const st = touchRef.current;
    if (!st.active) {
      setIsDragging(false);
      setDragX(0);
      return;
    }

    const dx = st.lastX - st.startX;
    const dy = st.lastY - st.startY;
    const durationMs = Date.now() - st.startTime;
    const wasHorizontal = st.locked === "horizontal";

    touchRef.current.active = false;
    touchRef.current.locked = null;
    setIsDragging(false);
    setDragX(0);

    if (
      wasHorizontal &&
      shouldTriggerPageSwipe({ deltaX: dx, deltaY: dy, durationMs })
    ) {
      const targetPage = getAdjacentNavPage(routeIndex, dx);
      if (targetPage) {
        navigateBySwipe(targetPage);
      }
    }
  };

  // Support two-finger horizontal trackpad swipe on desktop/laptops
  const handleWheel = (e) => {
    if (!canSwipe) return;
    if (isSwipeBlockedTarget(e.target, containerRef.current)) return;

    const absX = Math.abs(e.deltaX);
    const absY = Math.abs(e.deltaY);
    if (absX < 38 || absX <= absY * 1.6) return;

    const now = Date.now();
    if (now - wheelCooldownRef.current < 650) return;

    const swipeDeltaX = -e.deltaX;
    const targetPage = getAdjacentNavPage(routeIndex, swipeDeltaX);
    if (targetPage) {
      wheelCooldownRef.current = now;
      navigateBySwipe(targetPage);
    }
  };

  const slideVariants = {
    enter: (dir) =>
      prefersReducedMotion || dir === 0
        ? { x: 0, opacity: 1 }
        : {
            x: dir > 0 ? "28%" : "-28%",
            opacity: 0.45,
          },
    center: {
      x: 0,
      opacity: 1,
      transition: {
        x: prefersReducedMotion
          ? { duration: 0.01 }
          : { type: "spring", stiffness: 360, damping: 34, mass: 0.85 },
        opacity: { duration: prefersReducedMotion ? 0.01 : 0.16 },
      },
    },
    exit: (dir) =>
      prefersReducedMotion || dir === 0
        ? { x: 0, opacity: 0, transition: { duration: 0 } }
        : {
            x: dir > 0 ? "-28%" : "28%",
            opacity: 0,
            transition: {
              x: { type: "spring", stiffness: 360, damping: 34, mass: 0.85 },
              opacity: { duration: 0.14 },
            },
          },
  };

  return (
    <div
      ref={containerRef}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={finishTouchSwipe}
      onTouchCancel={finishTouchSwipe}
      onWheel={handleWheel}
      className={`relative min-h-screen overflow-x-hidden ${
        routeIndex === 0 ? "bg-white" : "bg-[#F7F5EF]"
      }`}
      style={{ touchAction: canSwipe ? "pan-y" : "auto" }}
    >
      {/* Interactive drag wrapper + swipe-only directional slide */}
      <div
        className="w-full min-h-screen will-change-transform"
        style={{
          transform: dragX !== 0 ? `translate3d(${dragX}px, 0, 0)` : undefined,
          transition: isDragging
            ? "none"
            : "transform 220ms cubic-bezier(0.22, 1, 0.36, 1)",
        }}
      >
        <AnimatePresence mode="popLayout" initial={false} custom={direction}>
          <motion.div
            key={pageKey}
            custom={direction}
            variants={slideVariants}
            initial="enter"
            animate="center"
            exit="exit"
            className="w-full min-h-screen"
          >
            {outlet}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Hide bottom nav on Mentor and full-screen AR mode */}
      {!isMentor && !isQiblaAR && <BottomNav />}
    </div>
  );
}
