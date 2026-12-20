import React, { useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { motion } from "framer-motion";

/**
 * Tawfiq Geometric Arch Icon
 * Authentic, minimalist Islamic architectural arch symbol crafted with geometric precision.
 */
export function TawfiqBrandIcon({ className = "w-6 h-6", color = "currentColor" }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Outer mihrab / pointed arch silhouette */}
      <path
        d="M12 2.5C7.5 5.8 4 9.5 4 14.5V21.5H20V14.5C20 9.5 16.5 5.8 12 2.5Z"
        stroke={color}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Inner sacred arch niche */}
      <path
        d="M12 6.5C9 8.8 6.8 11.5 6.8 15V21.5H17.2V15C17.2 11.5 15 8.8 12 6.5Z"
        stroke={color}
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeOpacity="0.75"
      />
      {/* Center ascending axis */}
      <path
        d="M12 10.5V17.5"
        stroke={color}
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <circle cx="12" cy="18.5" r="0.75" fill={color} />
    </svg>
  );
}

/**
 * Premium Brand Mark with Wordmark
 */
export function TawfiqWordmark({ className = "" }) {
  return (
    <Link
      to="/website"
      className={`inline-flex items-center gap-2.5 group transition-transform active:scale-95 ${className}`}
      title="Tawfiq Overview"
    >
      <div className="w-8 sm:w-9 h-8 sm:h-9 rounded-xl bg-[#134D37] flex items-center justify-center text-[#EAF2ED] shadow-[0_2px_8px_rgba(19,77,55,0.18)] transition-all group-hover:bg-[#0E3B2A]">
        <TawfiqBrandIcon className="w-4.5 sm:w-5 h-4.5 sm:h-5" color="currentColor" />
      </div>
      <div className="flex flex-col text-left">
        <span className="font-serif text-[19px] sm:text-[21px] font-bold text-[#134D37] tracking-tight leading-none">
          Tawfiq
        </span>
        <span className="text-[8.5px] sm:text-[9px] uppercase tracking-[0.16em] font-bold text-[#787062] leading-none mt-1">
          Islamic Companion
        </span>
      </div>
    </Link>
  );
}

/**
 * Tawfiq Standalone Square Emblem Logo
 *
 * The official green square logo containing the cream-coloured Islamic arch emblem,
 * matching the authentic brand identity shown in the reference screenshot.
 */
export function TawfiqSquareLogo({ className = "w-14 h-14", imgClassName = "w-full h-full" }) {
  return (
    <Link
      to="/website"
      className={`inline-flex items-center justify-center rounded-2xl bg-[#134D37] overflow-hidden shadow-[0_4px_16px_rgba(19,77,55,0.22)] border border-[#1C5E45] hover:scale-105 active:scale-95 transition-all duration-200 select-none ${className}`}
      title="Tawfiq"
      aria-label="Tawfiq Home"
    >
      <img
        src="/apple-touch-icon.png"
        alt="Tawfiq Emblem"
        className={`object-cover ${imgClassName}`}
        loading="eager"
      />
    </Link>
  );
}

/**
 * Unified, Art-Directed Authentication Shell Layout
 * - Quiet, serene warm stone palette (#F7F5EF) matching Tawfiq core.
 * - Subtly textured background with subtle radial gradient.
 * - High contrast WCAG AA compliant text.
 * - Natural unhindered document scrolling for all viewports (e.g. 425x704).
 */
export default function AuthLayout({
  title,
  subtitle = "",
  footer = null,
  headerAction = null,
  showTopNav = true,
  showBrand = true,
  variant = "default",
  customLogo = null,
  children,
}) {
  const location = useLocation();
  const isLoginPage = location.pathname === "/login";
  const isMonochrome = variant === "monochrome";

  // Ensure pure white full-viewport background (including root & overscroll) on monochrome auth pages
  useEffect(() => {
    if (!isMonochrome || typeof document === "undefined") return;
    const html = document.documentElement;
    const body = document.body;
    const root = document.getElementById("root");
    const prevHtmlBg = html.style.backgroundColor;
    const prevBodyBg = body.style.backgroundColor;
    const prevRootBg = root ? root.style.backgroundColor : "";
    const prevRootWidth = root ? root.style.width : "";
    const prevRootMinHeight = root ? root.style.minHeight : "";
    html.style.backgroundColor = "#FFFFFF";
    body.style.backgroundColor = "#FFFFFF";
    if (root) {
      root.style.backgroundColor = "#FFFFFF";
      root.style.width = "100%";
      root.style.minHeight = "100dvh";
    }
    return () => {
      html.style.backgroundColor = prevHtmlBg;
      body.style.backgroundColor = prevBodyBg;
      if (root) {
        root.style.backgroundColor = prevRootBg;
        root.style.width = prevRootWidth;
        root.style.minHeight = prevRootMinHeight;
      }
    };
  }, [isMonochrome]);

  return (
    <div
      className={
        isMonochrome
          ? "tawfiq-auth-mono box-border min-h-screen min-h-[100dvh] w-full bg-[#FFFFFF] text-[#111111] flex flex-col justify-between selection:bg-[#111111]/10 selection:text-[#111111] font-sans antialiased"
          : "min-h-screen w-full bg-[#F7F5EF] text-[#2A261F] flex flex-col justify-between selection:bg-[#134D37]/15 selection:text-[#134D37] font-sans antialiased relative overflow-x-hidden overflow-y-auto"
      }
    >
      {/* Subtle organic top ambient glow (default theme only) */}
      {!isMonochrome && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-3xl h-72 bg-gradient-to-b from-[#E7E2D5]/50 via-transparent to-transparent blur-3xl opacity-70 -z-10"
        />
      )}

      {/* Top Bar with Brand & Contextual Nav Action */}
      {showTopNav && (
        <header
          className={
            isMonochrome
              ? `w-full max-w-5xl mx-auto px-5 sm:px-8 pt-5 pb-2 sm:pt-7 sm:pb-3 flex items-center ${
                  showBrand ? "justify-between" : "justify-end"
                } z-10 bg-[#FFFFFF]`
              : `w-full max-w-5xl mx-auto px-4 sm:px-8 py-4 sm:py-6 flex items-center ${
                  showBrand ? "justify-between" : "justify-end"
                } z-10`
          }
        >
          {showBrand && <TawfiqWordmark />}
          {headerAction ? (
            headerAction
          ) : isLoginPage ? (
            /* On login page, top-right link is removed as requested */
            null
          ) : (
            <Link
              to="/login"
              className={
                isMonochrome
                  ? "text-[14px] sm:text-[15px] font-medium text-[#111111] hover:text-[#555555] py-1.5 px-2 rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#333333] focus-visible:ring-offset-2"
                  : "text-xs font-semibold text-[#134D37] hover:text-[#0E3B2A] py-1.5 px-3 rounded-full hover:bg-[#EBE5DB]/70 transition-colors"
              }
            >
              Sign in
            </Link>
          )}
        </header>
      )}

      {/* Main Form Container: Starts naturally on mobile, centered on larger screens */}
      <main
        className={`box-border flex-1 flex flex-col items-center w-full ${
          isMonochrome
            ? "justify-center px-5 sm:px-6 pt-10 pb-8 sm:pt-14 sm:pb-10 bg-[#FFFFFF]"
            : `justify-start sm:justify-center px-4 sm:px-6 ${showTopNav ? "py-2 sm:py-8" : "py-6 sm:py-10"} z-10`
        }`}
      >
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          className={isMonochrome ? "w-full max-w-[468px] mx-auto" : "w-full max-w-[420px]"}
        >
          {/* Centered Top Logo when customLogo is provided or on login page */}
          {customLogo && (
            <div className="flex justify-center mb-5 sm:mb-6">
              {customLogo}
            </div>
          )}
          {/* Card Container (borderless editorial composition in monochrome mode) */}
          <div
            className={
              isMonochrome
                ? "w-full bg-transparent border-0 rounded-none p-0 shadow-none"
                : "bg-white/95 backdrop-blur-md rounded-2xl sm:rounded-3xl p-5 sm:p-8 shadow-[0_4px_24px_-4px_rgba(42,38,31,0.06),0_1px_3px_rgba(42,38,31,0.04)] border border-[#E8E2D6] transition-all"
            }
          >
            {/* Header within Form */}
            <div className={isMonochrome ? "mb-6 sm:mb-7 text-center" : "mb-5 sm:mb-6 text-center"}>
              <h1
                className={
                  isMonochrome
                    ? "font-serif text-[28px] min-[375px]:text-[30px] sm:text-[33px] font-semibold text-[#111111] tracking-[-0.02em] leading-[1.16]"
                    : "font-serif text-[24px] sm:text-[27px] font-bold text-[#1C3B2B] tracking-tight leading-tight"
                }
              >
                {title}
              </h1>
              {subtitle && (
                <p
                  className={
                    isMonochrome
                      ? "text-[15px] sm:text-[16px] text-[#555555] mt-3 font-normal leading-relaxed max-w-[38ch] mx-auto"
                      : "text-[13px] sm:text-[13.5px] text-[#5C5549] mt-1.5 font-normal leading-relaxed"
                  }
                >
                  {subtitle}
                </p>
              )}
            </div>

            {/* Form content */}
            {children}
          </div>

          {/* Footer note / navigation link below form */}
          {footer && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.1, duration: 0.25 }}
              className={
                isMonochrome
                  ? "mt-6 text-center text-[14px] text-[#555555]"
                  : "mt-4 sm:mt-5 text-center text-xs text-[#5C5549]"
              }
            >
              {footer}
            </motion.div>
          )}
        </motion.div>
      </main>

      {/* Grounded Minimal Footer */}
      <footer
        className={
          isMonochrome
            ? "box-border w-full max-w-5xl mx-auto px-5 pt-4 pb-8 text-center text-[12.5px] text-[#777777] bg-[#FFFFFF] flex flex-wrap items-center justify-center gap-x-3 gap-y-2"
            : "w-full max-w-5xl mx-auto px-4 py-4 text-center text-[11px] text-[#787062] flex items-center justify-center gap-3 sm:gap-4"
        }
      >
        <span>© {new Date().getFullYear()} Tawfiq</span>
        <span aria-hidden="true" className={isMonochrome ? "text-[#DADADA]" : undefined}>
          •
        </span>
        <Link
          to="/privacy"
          className={
            isMonochrome
              ? "hover:text-[#111111] underline-offset-2 hover:underline transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111111] focus-visible:ring-offset-2 rounded"
              : "hover:text-[#134D37] underline-offset-2 hover:underline transition-colors focus:outline-none focus:ring-1 focus:ring-[#134D37]/30 rounded"
          }
        >
          Privacy Policy
        </Link>
        <span aria-hidden="true" className={isMonochrome ? "text-[#DADADA]" : undefined}>
          •
        </span>
        <Link
          to="/terms"
          className={
            isMonochrome
              ? "hover:text-[#111111] underline-offset-2 hover:underline transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111111] focus-visible:ring-offset-2 rounded"
              : "hover:text-[#134D37] underline-offset-2 hover:underline transition-colors focus:outline-none focus:ring-1 focus:ring-[#134D37]/30 rounded"
          }
        >
          Terms of Service
        </Link>
      </footer>
    </div>
  );
}
