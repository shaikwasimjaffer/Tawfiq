import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import {
  User,
  Mail,
  Lock,
  Eye,
  EyeOff,
  Loader2,
  ArrowRight,
  CheckCircle2,
  Check,
} from "lucide-react";
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from "@/components/ui/input-otp";
import AuthLayout from "@/components/AuthLayout";
import GoogleIcon from "@/components/GoogleIcon";
import { toast } from "sonner";

export default function Register() {
  const navigate = useNavigate();
  const { checkUserAuth } = useAuth();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  // OTP Verification state if provider requires confirmation
  const [showOtp, setShowOtp] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [resending, setResending] = useState(false);

  const validateInputs = () => {
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setError("Please enter your email address.");
      return false;
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(cleanEmail)) {
      setError("Please enter a valid email address.");
      return false;
    }
    if (!password) {
      setError("Please choose a password.");
      return false;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return false;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return false;
    }
    return true;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (!validateInputs()) return;

    setLoading(true);
    try {
      const cleanEmail = email.trim();
      const cleanName =
        name.trim() ||
        cleanEmail
          .split("@")[0]
          .replace(/[._-]/g, " ")
          .replace(/\b\w/g, (l) => l.toUpperCase());

      const res = await base44.auth.register({
        email: cleanEmail,
        password,
        name: cleanName,
      });

      // If backend provider requires email confirmation via OTP
      if (res?.requiresOtp || res?.status === "verification_required") {
        setShowOtp(true);
        toast.info("Verification code sent to your email.");
      } else {
        // Successful registration and automatic session creation
        await base44.auth.loginViaEmailPassword(cleanEmail, password);
        await checkUserAuth();
        toast.success("Account created successfully. Welcome to Tawfiq!");
        navigate("/", { replace: true });
      }
    } catch (err) {
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        "Registration failed. Please check your details and try again.";
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    if (e) e.preventDefault();
    setError("");

    if (!otpCode || otpCode.length < 6) {
      setError("Please enter the complete 6-digit verification code.");
      return;
    }

    setLoading(true);
    try {
      const result = await base44.auth.verifyOtp({
        email: email.trim(),
        otpCode,
      });

      if (result?.access_token) {
        base44.auth.setToken(result.access_token);
      }
      await checkUserAuth();
      toast.success("Email verified! Welcome to Tawfiq.");
      navigate("/", { replace: true });
    } catch (err) {
      setError(err?.message || "Invalid or expired verification code.");
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    setError("");
    setResending(true);
    try {
      await base44.auth.resendOtp(email.trim());
      toast.success("A new 6-digit code has been sent to your email.");
    } catch (err) {
      setError(err?.message || "Could not resend verification code.");
    } finally {
      setResending(false);
    }
  };

  const handleGoogle = () => {
    setError("");
    setGoogleLoading(true);
    try {
      base44.auth.loginWithProvider("google", "/");
    } catch (err) {
      setGoogleLoading(false);
      // Honest notification of OAuth setup status
      setError(
        err?.message ||
          "Google Sign-In is not currently available for this deployment. Please register with your email."
      );
    }
  };

  // Password requirements calculation
  const hasMinLength = password.length >= 8;
  const passwordsMatch = password.length > 0 && password === confirmPassword;

  // ── OTP Email Verification View ──────────────────────────────────────────
  if (showOtp) {
    return (
      <AuthLayout
        variant="monochrome"
        showTopNav={false}
        showBrand={false}
        title="Verify your email"
        subtitle={`We sent a 6-digit confirmation code to ${email}`}
        footer={
          <p className="text-[#555555] text-[14px]">
            Entered the wrong email?{" "}
            <button
              type="button"
              onClick={() => setShowOtp(false)}
              className="bg-[#FFFFFF] text-[#111111] font-semibold hover:underline underline-offset-4 ml-1 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111111] focus-visible:ring-offset-2"
            >
              Go back
            </button>
          </p>
        }
      >
        {error && (
          <div
            role="alert"
            aria-live="polite"
            className="mb-5 p-3.5 rounded-[11px] bg-[#FFFFFF] border border-[#333333] text-[#111111] text-[13.5px] leading-relaxed flex items-start gap-2.5"
          >
            <div className="w-1.5 h-1.5 rounded-full bg-[#111111] mt-2 shrink-0" />
            <p className="flex-1 font-medium">{error}</p>
          </div>
        )}

        <div className="flex justify-center my-7">
          <InputOTP
            maxLength={6}
            value={otpCode}
            onChange={(val) => {
              setOtpCode(val);
              if (error) setError("");
            }}
          >
            <InputOTPGroup className="gap-1.5 min-[375px]:gap-2.5">
              {[0, 1, 2, 3, 4, 5].map((index) => (
                <InputOTPSlot
                  key={index}
                  index={index}
                  className="w-10 min-[375px]:w-12 h-12 sm:h-14 text-base sm:text-lg font-semibold rounded-[11px] border border-[#DEDEDE] bg-[#FFFFFF] text-[#222222] shadow-none first:rounded-[11px] last:rounded-[11px] focus:border-[#333333]"
                />
              ))}
            </InputOTPGroup>
          </InputOTP>
        </div>

        <button
          type="button"
          onClick={handleVerifyOtp}
          disabled={loading || otpCode.length < 6}
          className="w-full h-[55px] sm:h-[56px] bg-[#FFFFFF] hover:bg-[#F7F7F7] active:bg-[#F0F0F0] text-[#111111] border border-[#BDBDBD] rounded-[11px] text-[16px] font-semibold flex items-center justify-center gap-2 transition-colors disabled:bg-[#FAFAFA] disabled:text-[#777777] disabled:border-[#E0E0E0] disabled:cursor-not-allowed active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111111] focus-visible:ring-offset-2"
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin text-[#111111]" />
              <span>Verifying code...</span>
            </>
          ) : (
            <>
              <span>Complete registration</span>
              <CheckCircle2 className="w-4 h-4 text-[#111111]" />
            </>
          )}
        </button>

        <div className="mt-5 text-center">
          <button
            type="button"
            onClick={handleResendOtp}
            disabled={resending}
            className="bg-[#FFFFFF] text-[13.5px] text-[#555555] hover:text-[#111111] font-medium transition-colors py-1 px-2 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111111] focus-visible:ring-offset-2 disabled:opacity-50"
          >
            {resending ? "Sending new code..." : "Didn't receive it? Resend code"}
          </button>
        </div>
      </AuthLayout>
    );
  }

  // ── Standard Account Creation Form ──────────────────────────────────────
  return (
    <AuthLayout
      variant="monochrome"
      showTopNav={false}
      showBrand={false}
      title="Create your account"
      subtitle="Join Tawfiq to track Salah, manage Qaza, and discover authentic guidance."
      footer={
        <p className="text-[#777777] text-[14px]">
          Already have an account?{" "}
          <Link
            to="/login"
            className="text-[#111111] font-semibold hover:underline underline-offset-4 transition-colors ml-1 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111111] focus-visible:ring-offset-2"
          >
            Sign in
          </Link>
        </p>
      }
    >
      {/* Google Sign-In Button */}
      <button
        type="button"
        onClick={handleGoogle}
        disabled={googleLoading || loading}
        className="w-full h-[54px] sm:h-[56px] px-4 rounded-[11px] border border-[#DEDEDE] bg-[#FFFFFF] hover:bg-[#F7F7F7] active:bg-[#F0F0F0] text-[#111111] text-[15px] font-medium flex items-center justify-center gap-3 transition-colors active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111111] focus-visible:ring-offset-2 disabled:bg-[#FAFAFA] disabled:text-[#777777] disabled:border-[#E0E0E0] disabled:cursor-not-allowed"
      >
        {googleLoading ? (
          <Loader2 className="w-5 h-5 animate-spin text-[#111111]" />
        ) : (
          <GoogleIcon className="w-5 h-5 shrink-0" />
        )}
        <span>Continue with Google</span>
      </button>

      {/* Divider */}
      <div className="my-7 flex items-center gap-3">
        <div className="flex-1 border-t border-[#EEEEEE]" />
        <span className="text-[12px] uppercase tracking-[0.07em] text-[#777777] font-medium whitespace-nowrap">
          or register with email
        </span>
        <div className="flex-1 border-t border-[#EEEEEE]" />
      </div>

      {/* Error Banner */}
      {error && (
        <div
          role="alert"
          aria-live="polite"
          className="mb-5 p-3.5 rounded-[11px] bg-[#FFFFFF] border border-[#333333] text-[#111111] text-[13.5px] leading-relaxed flex items-start gap-2.5"
        >
          <div className="w-1.5 h-1.5 rounded-full bg-[#111111] mt-2 shrink-0" />
          <p className="flex-1 font-medium">{error}</p>
        </div>
      )}

      {/* Registration Form */}
      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        {/* Full Name (Optional) */}
        <div className="space-y-2 text-left">
          <label
            htmlFor="register-name"
            className="block text-[14px] sm:text-[14.5px] font-medium text-[#222222] leading-snug"
          >
            Full name <span className="text-[#777777] font-normal">(optional)</span>
          </label>
          <div className="relative">
            <User
              className="absolute left-3.5 top-1/2 -translate-y-1/2 w-[18px] h-[18px] text-[#666666] pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="register-name"
              type="text"
              autoComplete="name"
              placeholder="e.g. Wasim Jaffer"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="box-border w-full h-[54px] sm:h-[56px] pl-11 pr-4 bg-[#FFFFFF] border border-[#DEDEDE] rounded-[11px] text-[15px] text-[#222222] placeholder:text-[#898989] focus:outline-none focus:bg-[#FFFFFF] focus:border-[#333333] focus-visible:ring-2 focus-visible:ring-[#111111]/20 transition-colors font-normal"
            />
          </div>
        </div>

        {/* Email */}
        <div className="space-y-2 text-left">
          <label
            htmlFor="register-email"
            className="block text-[14px] sm:text-[14.5px] font-medium text-[#222222] leading-snug"
          >
            Email address
          </label>
          <div className="relative">
            <Mail
              className="absolute left-3.5 top-1/2 -translate-y-1/2 w-[18px] h-[18px] text-[#666666] pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="register-email"
              type="email"
              autoComplete="email"
              required
              placeholder="name@example.com"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (error) setError("");
              }}
              className="box-border w-full h-[54px] sm:h-[56px] pl-11 pr-4 bg-[#FFFFFF] border border-[#DEDEDE] rounded-[11px] text-[15px] text-[#222222] placeholder:text-[#898989] focus:outline-none focus:bg-[#FFFFFF] focus:border-[#333333] focus-visible:ring-2 focus-visible:ring-[#111111]/20 transition-colors font-normal"
            />
          </div>
        </div>

        {/* Password */}
        <div className="space-y-2 text-left">
          <label
            htmlFor="register-password"
            className="block text-[14px] sm:text-[14.5px] font-medium text-[#222222] leading-snug"
          >
            Password
          </label>
          <div className="relative">
            <Lock
              className="absolute left-3.5 top-1/2 -translate-y-1/2 w-[18px] h-[18px] text-[#666666] pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="register-password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              required
              placeholder="At least 8 characters"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (error) setError("");
              }}
              className="box-border w-full h-[54px] sm:h-[56px] pl-11 pr-12 bg-[#FFFFFF] border border-[#DEDEDE] rounded-[11px] text-[15px] text-[#222222] placeholder:text-[#898989] focus:outline-none focus:bg-[#FFFFFF] focus:border-[#333333] focus-visible:ring-2 focus-visible:ring-[#111111]/20 transition-colors font-normal"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center bg-[#FFFFFF] text-[#666666] hover:text-[#111111] hover:bg-[#F7F7F7] transition-colors rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111111]/30"
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? (
                <EyeOff className="w-[18px] h-[18px]" />
              ) : (
                <Eye className="w-[18px] h-[18px]" />
              )}
            </button>
          </div>
        </div>

        {/* Confirm Password */}
        <div className="space-y-2 text-left">
          <label
            htmlFor="register-confirm-password"
            className="block text-[14px] sm:text-[14.5px] font-medium text-[#222222] leading-snug"
          >
            Confirm password
          </label>
          <div className="relative">
            <Lock
              className="absolute left-3.5 top-1/2 -translate-y-1/2 w-[18px] h-[18px] text-[#666666] pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="register-confirm-password"
              type={showConfirmPassword ? "text" : "password"}
              autoComplete="new-password"
              required
              placeholder="Re-enter your password"
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                if (error) setError("");
              }}
              className="box-border w-full h-[54px] sm:h-[56px] pl-11 pr-12 bg-[#FFFFFF] border border-[#DEDEDE] rounded-[11px] text-[15px] text-[#222222] placeholder:text-[#898989] focus:outline-none focus:bg-[#FFFFFF] focus:border-[#333333] focus-visible:ring-2 focus-visible:ring-[#111111]/20 transition-colors font-normal"
            />
            <button
              type="button"
              onClick={() => setShowConfirmPassword(!showConfirmPassword)}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center bg-[#FFFFFF] text-[#666666] hover:text-[#111111] hover:bg-[#F7F7F7] transition-colors rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111111]/30"
              aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
            >
              {showConfirmPassword ? (
                <EyeOff className="w-[18px] h-[18px]" />
              ) : (
                <Eye className="w-[18px] h-[18px]" />
              )}
            </button>
          </div>
        </div>

        {/* Password Requirements Guide */}
        {password.length > 0 && (
          <div className="p-3 rounded-[11px] bg-[#FFFFFF] border border-[#EEEEEE] space-y-1.5 text-[12.5px] text-[#555555]">
            <div className="flex items-center gap-2">
              <span
                className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                  hasMinLength
                    ? "border-[#111111] bg-[#FFFFFF] text-[#111111]"
                    : "border-[#DEDEDE] bg-[#FFFFFF] text-[#898989]"
                }`}
              >
                <Check className="w-2.5 h-2.5" strokeWidth={2.5} />
              </span>
              <span className={hasMinLength ? "text-[#111111] font-medium" : "text-[#777777]"}>
                At least 8 characters
              </span>
            </div>
            {confirmPassword.length > 0 && (
              <div className="flex items-center gap-2">
                <span
                  className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                    passwordsMatch
                      ? "border-[#111111] bg-[#FFFFFF] text-[#111111]"
                      : "border-[#DEDEDE] bg-[#FFFFFF] text-[#898989]"
                  }`}
                >
                  <Check className="w-2.5 h-2.5" strokeWidth={2.5} />
                </span>
                <span
                  className={passwordsMatch ? "text-[#111111] font-medium" : "text-[#777777]"}
                >
                  Passwords match
                </span>
              </div>
            )}
          </div>
        )}

        {/* Submit Button */}
        <div className="pt-1">
          <button
            type="submit"
            disabled={loading || googleLoading}
            className="w-full h-[55px] sm:h-[56px] bg-[#FFFFFF] hover:bg-[#F7F7F7] active:bg-[#F0F0F0] text-[#111111] border border-[#BDBDBD] rounded-[11px] text-[16px] font-semibold flex items-center justify-center gap-2.5 transition-colors disabled:bg-[#FAFAFA] disabled:text-[#777777] disabled:border-[#E0E0E0] disabled:cursor-not-allowed active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111111] focus-visible:ring-offset-2"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin text-[#111111]" />
                <span>Creating your account...</span>
              </>
            ) : (
              <>
                <span>Create account</span>
                <ArrowRight className="w-[18px] h-[18px] text-[#111111]" />
              </>
            )}
          </button>
        </div>
      </form>
    </AuthLayout>
  );
}
