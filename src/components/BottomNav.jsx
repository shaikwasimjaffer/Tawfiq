import React from "react";
import { Link, useLocation } from "react-router-dom";
import { Clock, BookOpen, Calculator, GraduationCap } from "lucide-react";
import Compass3DIcon from "@/components/Compass3DIcon";

/**
 * Premium Mobile Bottom Navigation
 * - Floating pill container with refined 38px radius and subtle warm border (#E7E2D9).
 * - Five navigation slots in exact order: Salah | Quran | 3D Compass | Qaza | Learn
 * - Compass is a standalone 3D green icon with ZERO background, NO label, floating between Quran & Qaza.
 * - Independent sliding green active indicator (#244A3A) for Salah, Quran, Qaza, Learn (hidden on Compass).
 * - Standardized 12px typography for labeled items.
 */
const NAV_ITEMS = [
  {
    id: "prayers",
    label: "Salah",
    path: "/",
    icon: Clock,
  },
  {
    id: "learn",
    label: "Learn",
    path: "/learn",
    icon: GraduationCap,
  },
  {
    id: "qibla",
    label: "",
    path: "/qibla",
    ariaLabel: "Open Qibla Finder",
    isCompass: true,
  },
  {
    id: "qaza",
    label: "Qaza",
    path: "/qaza",
    icon: Calculator,
  },
  {
    id: "quran",
    label: "Quran",
    path: "/quran",
    icon: BookOpen,
  },
];

export default function BottomNav() {
  const location = useLocation();
  const currentPath = location.pathname;

  const containerRef = React.useRef(null);
  const itemsRef = React.useRef([]);
  const [optimisticIndex, setOptimisticIndex] = React.useState(null);

  // Clear optimistic index once path updates
  React.useEffect(() => {
    setOptimisticIndex(null);
  }, [currentPath]);

  // Resolve active index (0 to 4) based on current route; -1 when on non-bottom-nav pages like /mentor
  const routeIndex = React.useMemo(() => {
    if (currentPath === "/" || currentPath.startsWith("/prayers")) {
      return 0;
    }
    if (currentPath.startsWith("/learn")) {
      return 1;
    }
    if (currentPath.startsWith("/qibla")) {
      return 2;
    }
    if (currentPath.startsWith("/qaza")) {
      return 3;
    }
    if (currentPath.startsWith("/quran")) {
      return 4;
    }
    return -1;
  }, [currentPath]);

  const activeIndex = optimisticIndex !== null ? optimisticIndex : routeIndex;

  // Measured indicator geometry state (left offset and width in px)
  const [indicatorStyle, setIndicatorStyle] = React.useState({
    left: 0,
    width: 0,
    opacity: 0,
  });

  // Measure active item position relative to container
  const updateIndicatorPosition = React.useCallback(() => {
    const container = containerRef.current;
    // Hide indicator if inactive OR if active item is the compass (slot 2)
    // The compass must NEVER have a background pill or color!
    if (!container || activeIndex === -1 || activeIndex === 2) {
      setIndicatorStyle((prev) => ({
        ...prev,
        opacity: 0,
      }));
      return;
    }

    const activeItem = itemsRef.current[activeIndex];
    if (!activeItem) return;

    const containerRect = container.getBoundingClientRect();
    const itemRect = activeItem.getBoundingClientRect();

    const left = itemRect.left - containerRect.left;
    const width = itemRect.width;

    setIndicatorStyle({
      left,
      width,
      opacity: 1,
    });
  }, [activeIndex]);

  // Measure on activeIndex change and mount
  React.useLayoutEffect(() => {
    updateIndicatorPosition();
  }, [updateIndicatorPosition]);

  // Measure on window and container resize
  React.useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleResize = () => {
      updateIndicatorPosition();
    };

    window.addEventListener("resize", handleResize);
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    return () => {
      window.removeEventListener("resize", handleResize);
      resizeObserver.disconnect();
    };
  }, [updateIndicatorPosition]);

  const handleItemClick = (index, isActive) => {
    if (isActive) {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    setOptimisticIndex(index);
  };

  return (
    <div
      role="region"
      aria-label="Navigation Wrapper"
      className="fixed bottom-0 left-0 right-0 z-50 pointer-events-none select-none flex justify-center pb-3"
      style={{
        paddingBottom: "max(0.75rem, env(safe-area-inset-bottom, 0.75rem))",
      }}
    >
      {/* Shell Container: Constrained to compact iOS dock width */}
      <div className="w-full max-w-[400px] px-5 pointer-events-none box-border">
        {/* Navigation Surface: True iOS / BookMyShow-style Liquid Glass floating pill */}
        <nav
          role="navigation"
          aria-label="Main Navigation"
          className="pointer-events-auto w-full h-[56px] bg-white/40 dark:bg-[#161C19]/45 border border-white/75 dark:border-white/15 rounded-[34px] p-1 shadow-[0_12px_36px_rgba(0,0,0,0.12),0_3px_10px_rgba(0,0,0,0.06),inset_0_1.5px_1.5px_rgba(255,255,255,0.95),inset_0_-1px_1.5px_rgba(0,0,0,0.06)] dark:shadow-[0_14px_40px_rgba(0,0,0,0.55),inset_0_1.5px_1px_rgba(255,255,255,0.22),inset_0_-1px_1.5px_rgba(0,0,0,0.35)] relative box-border overflow-hidden"
          style={{
            backdropFilter: "blur(32px) saturate(200%)",
            WebkitBackdropFilter: "blur(32px) saturate(200%)",
          }}
        >
          {/* Diagonal liquid-glass light refraction sheen */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-[38px]"
            style={{
              background:
                "linear-gradient(135deg, rgba(255,255,255,0.55) 0%, rgba(255,255,255,0.14) 45%, rgba(255,255,255,0.02) 100%)",
            }}
          />

          {/* Inner Flex Row */}
          <div
            ref={containerRef}
            className="relative w-full h-full flex items-center box-border"
          >
            {/* Sliding Glossy Green Glass Indicator */}
            <div
              aria-hidden="true"
              className="bottom-nav-indicator absolute top-0 bottom-0 left-0 h-full rounded-[32px] pointer-events-none z-10 will-change-transform motion-reduce:transition-none"
              style={{
                width: indicatorStyle.width > 0 ? `${indicatorStyle.width}px` : "20%",
                transform: `translateX(${indicatorStyle.left}px)`,
                opacity: indicatorStyle.opacity,
                background:
                  "linear-gradient(180deg, rgba(44, 90, 71, 0.92) 0%, rgba(30, 65, 50, 0.88) 100%)",
                backdropFilter: "blur(12px)",
                WebkitBackdropFilter: "blur(12px)",
                boxShadow:
                  "0 4px 14px rgba(36, 74, 58, 0.32), inset 0 1px 1px rgba(255, 255, 255, 0.38), inset 0 -1px 1px rgba(0, 0, 0, 0.15)",
                transition:
                  "transform 300ms cubic-bezier(0.32, 1.15, 0.52, 1), width 300ms cubic-bezier(0.32, 1.15, 0.52, 1), opacity 150ms ease-out",
              }}
            />

            {/* Five Stationary Navigation Items: Salah | Quran | Compass | Qaza | Learn */}
            {NAV_ITEMS.map((item, index) => {
              const isActive = activeIndex === index;

              if (item.isCompass) {
                return (
                  <Link
                    key={item.id}
                    ref={(el) => (itemsRef.current[index] = el)}
                    to={item.path}
                    onClick={() => handleItemClick(index, isActive)}
                    aria-label={item.ariaLabel}
                    aria-current={isActive ? "page" : undefined}
                    className="flex-1 min-w-0 h-full flex items-center justify-center relative z-20 select-none group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#244A3A] rounded-[30px] box-border p-0 active:scale-95 transition-transform duration-150 bg-transparent hover:bg-transparent"
                    style={{ background: "transparent" }}
                  >
                    <Compass3DIcon
                      size={34}
                      className={`transition-all duration-200 group-hover:scale-105 group-hover:brightness-105 ${
                        isActive ? "scale-105 drop-shadow-[0_3px_10px_rgba(21,62,45,0.45)]" : "opacity-95"
                      }`}
                    />
                  </Link>
                );
              }

              const Icon = item.icon;

              return (
                <Link
                  key={item.id}
                  ref={(el) => (itemsRef.current[index] = el)}
                  to={item.path}
                  onClick={() => handleItemClick(index, isActive)}
                  aria-label={item.label}
                  aria-current={isActive ? "page" : undefined}
                  className="flex-1 min-w-0 h-full flex flex-col items-center justify-center relative z-20 select-none group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#244A3A] rounded-[30px] box-border px-1 active:scale-[0.93] transition-all duration-150"
                >
                  <Icon
                    size={18}
                    strokeWidth={isActive ? 2.2 : 1.8}
                    className={`shrink-0 transition-colors duration-200 ${
                      isActive
                        ? "text-[#FFFFFF]"
                        : "text-[#4A4944]/80 group-hover:text-[#1F1E1B] dark:text-stone-300/80 dark:group-hover:text-white"
                    }`}
                  />
                  <span
                    className={`text-[11px] tracking-tight mt-0.5 leading-none transition-colors duration-200 truncate max-w-full text-center px-0.5 ${
                      isActive
                        ? "font-medium text-[#FFFFFF]"
                        : "font-normal text-[#4A4944]/80 group-hover:text-[#1F1E1B] dark:text-stone-300/80 dark:group-hover:text-white"
                    }`}
                  >
                    {item.label}
                  </span>
                </Link>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}

