import React, { useState, useEffect } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { Eye, EyeOff, Loader2, ArrowRight } from "lucide-react";
import AuthLayout from "@/components/AuthLayout";
import GoogleIcon from "@/components/GoogleIcon";
import { toast } from "sonner";
import { createUserVault, setActiveUserSession } from "@/lib/userStorage";

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const { checkUserAuth } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  // Preserve intended destination after login
  const from = location.state?.from?.pathname || "/";

  // Google Identity Services (GSI) prompt listener if official Client ID is configured in environment
  useEffect(() => {
    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;

    if (clientId && window.google?.accounts?.id) {
      try {
        window.google.accounts.id.initialize({
          client_id: clientId,
          callback: async (res) => {
            if (res?.credential) {
              try {
                const base64Url = res.credential.split(".")[1];
                const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
                const jsonPayload = decodeURIComponent(
                  atob(base64)
                    .split("")
                    .map((c) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2))
                    .join("")
                );
                const payload = JSON.parse(jsonPayload);
                if (payload?.email) {
                  const user = createUserVault(
                    payload.email,
                    payload.name || payload.given_name,
                    "google",
                    payload.picture || ""
                  );
                  setActiveUserSession(user);
                  await checkUserAuth();
                  toast.success(`Welcome back, ${payload.name || payload.email}`);
                  navigate(from, { replace: true });
                }
              } catch (err) {
                console.error("GSI Token decode error:", err);
              }
            }
          },
          auto_select: false,
        });

        // Trigger Google One Tap if configured
        window.google.accounts.id.prompt();
      } catch (e) {
        console.warn("[GSI] Initialization notice:", e);
      }
    }
  }, [from, navigate, checkUserAuth]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading || googleLoading) return;
    setError("");

    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setError("Please enter your email address.");
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(cleanEmail)) {
      setError("Please enter a valid email address.");
      return;
    }

    if (!password) {
      setError("Please enter your password.");
      return;
    }

    setLoading(true);
    try {
      await base44.auth.loginViaEmailPassword(cleanEmail, password);
      await checkUserAuth();
      toast.success("Welcome back to Tawfiq.");
      navigate(from, { replace: true });
    } catch (err) {
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        "Invalid email or password. Please verify your credentials.";
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = () => {
    setError("");
    setGoogleLoading(true);
    try {
      base44.auth.loginWithProvider("google", from);
    } catch (err) {
      setGoogleLoading(false);
      // Honest reporting of configuration status
      setError(
        err?.message ||
          "Google Sign-In is not currently available for this deployment. Please sign in with email and password."
      );
    }
  };

  return (
    <AuthLayout
      variant="monochrome"
      showTopNav={false}
      showBrand={false}
      title="Sign in"
      subtitle=""
      footer={
        <p className="text-[#777777] text-[14px]">
          New to Tawfiq?{" "}
          <Link
            to="/register"
            className="text-[#111111] font-semibold hover:underline underline-offset-4 transition-colors ml-1 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111111] focus-visible:ring-offset-2"
          >
            Create an account
          </Link>
        </p>
      }
    >
      {/* Google Sign-In Button */}
      <button
        type="button"
        onClick={handleGoogle}
        disabled={googleLoading || loading}
        className="w-full h-[54px] sm:h-[56px] px-4 rounded-[11px] border border-[#DEDEDE] bg-[#FFFFFF] hover:bg-[#F7F7F7] active:bg-[#F0F0F0] text-[#111111] text-[15px] font-medium flex items-center justify-center gap-3 transition-colors active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111111] focus-visible:ring-offset-2 disabled:bg-[#FAFAFA] disabled:text-[#777777] disabled:border-[#E0E0E0] disabled:cursor-not-allowed cursor-pointer"
        aria-label="Continue with Google"
      >
        {googleLoading ? (
          <Loader2 className="w-5 h-5 animate-spin text-[#111111]" aria-hidden="true" />
        ) : (
          <GoogleIcon className="w-5 h-5 shrink-0" />
        )}
        <span>Continue with Google</span>
      </button>

      {/* Divider */}
      <div className="my-7 flex items-center gap-3">
        <div className="flex-1 border-t border-[#EEEEEE]" />
        <span className="text-[12px] uppercase tracking-[0.07em] text-[#777777] font-medium whitespace-nowrap">
          or sign in with email
        </span>
        <div className="flex-1 border-t border-[#EEEEEE]" />
      </div>

      {/* Error Banner */}
      {error && (
        <div
          id="login-error"
          role="alert"
          aria-live="polite"
          className="mb-5 p-3.5 rounded-[11px] bg-[#FFFFFF] border border-[#333333] text-[#111111] text-[13.5px] leading-relaxed flex items-start gap-2.5"
        >
          <div className="w-1.5 h-1.5 rounded-full bg-[#111111] mt-2 shrink-0" />
          <p className="flex-1 font-medium">{error}</p>
        </div>
      )}

      {/* Sign-in Form */}
      <form onSubmit={handleSubmit} className="space-y-5" noValidate aria-busy={loading}>
        {/* Email Field */}
        <div className="space-y-2 text-left">
          <label
            htmlFor="login-email"
            className="block text-[14px] sm:text-[14.5px] font-medium text-[#222222] leading-snug"
          >
            Email address
          </label>
          <input
            id="login-email"
            type="email"
            autoComplete="email"
            required
            aria-invalid={Boolean(error)}
            aria-describedby={error ? "login-error" : undefined}
            placeholder="Enter your email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (error) setError("");
            }}
            className="box-border w-full h-[54px] sm:h-[56px] px-4 bg-[#FFFFFF] border border-[#DEDEDE] rounded-[11px] text-[15px] text-[#222222] placeholder:text-[#898989] focus:outline-none focus:bg-[#FFFFFF] focus:border-[#333333] focus-visible:ring-2 focus-visible:ring-[#111111]/20 transition-colors font-normal"
          />
        </div>

        {/* Password Field */}
        <div className="space-y-2 text-left">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="login-password"
              className="block text-[14px] sm:text-[14.5px] font-medium text-[#222222] leading-snug"
            >
              Password
            </label>
            <Link
              to="/forgot-password"
              className="text-[13.5px] font-medium text-[#333333] hover:text-[#111111] hover:underline underline-offset-4 py-1 px-1 -mr-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111111] focus-visible:ring-offset-2 rounded shrink-0"
            >
              Forgot password?
            </Link>
          </div>
          <div className="relative">
            <input
              id="login-password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              required
              aria-invalid={Boolean(error)}
              aria-describedby={error ? "login-error" : undefined}
              placeholder="Enter your password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (error) setError("");
              }}
              className="box-border w-full h-[54px] sm:h-[56px] pl-4 pr-12 bg-[#FFFFFF] border border-[#DEDEDE] rounded-[11px] text-[15px] text-[#222222] placeholder:text-[#898989] focus:outline-none focus:bg-[#FFFFFF] focus:border-[#333333] focus-visible:ring-2 focus-visible:ring-[#111111]/20 transition-colors font-normal"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center bg-[#FFFFFF] text-[#666666] hover:text-[#111111] hover:bg-[#F7F7F7] transition-colors rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111111]/30 cursor-pointer"
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? (
                <EyeOff className="w-[18px] h-[18px]" aria-hidden="true" />
              ) : (
                <Eye className="w-[18px] h-[18px]" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Primary Submit Button */}
        <div className="pt-1">
          <button
            type="submit"
            disabled={loading || googleLoading}
            className="w-full h-[55px] sm:h-[56px] bg-[#FFFFFF] hover:bg-[#F7F7F7] active:bg-[#F0F0F0] text-[#111111] border border-[#BDBDBD] rounded-[11px] text-[16px] font-semibold flex items-center justify-center gap-2.5 transition-colors disabled:bg-[#FAFAFA] disabled:text-[#777777] disabled:border-[#E0E0E0] disabled:cursor-not-allowed active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111111] focus-visible:ring-offset-2 cursor-pointer"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin text-[#111111]" aria-hidden="true" />
                <span>Signing in...</span>
              </>
            ) : (
              <>
                <span>Sign in to Tawfiq</span>
                <ArrowRight className="w-[18px] h-[18px] text-[#111111]" aria-hidden="true" />
              </>
            )}
          </button>
        </div>
      </form>
    </AuthLayout>
  );
}

