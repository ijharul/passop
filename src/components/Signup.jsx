import { useState } from "react";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { GoogleLogin } from "@react-oauth/google";
import { toast } from "react-toastify";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import { ApiError } from "../services/api";
import { evaluatePasswordStrength } from "../utils/crypto";

const MIN_MASTER_PASSWORD_LENGTH = 12;

function getErrorMessage(err, fallback) {
  if (err instanceof ApiError && err.message) {
    return err.message;
  }
  if (err && typeof err.message === "string" && err.message.trim().length > 0) {
    return err.message;
  }
  return fallback;
}

function getStrengthAppearance(score) {
  if (score <= 1) {
    return {
      activeBars: 1,
      barColor: "bg-red-500",
      textColor: "text-red-600 dark:text-red-400",
    };
  }
  if (score === 2) {
    return {
      activeBars: 2,
      barColor: "bg-amber-500",
      textColor: "text-amber-700 dark:text-amber-400",
    };
  }
  if (score === 3) {
    return {
      activeBars: 3,
      barColor: "bg-emerald-500",
      textColor: "text-emerald-700 dark:text-emerald-400",
    };
  }
  return {
    activeBars: 4,
    barColor: "bg-emerald-600 dark:bg-emerald-400",
    textColor: "text-emerald-700 dark:text-emerald-300",
  };
}

export default function Signup({ setView }) {
  const { signupWithPassword, loginWithGoogle } = useAuth();
  const { isDark } = useTheme();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const hasGoogleClient = Boolean(import.meta.env.VITE_GOOGLE_CLIENT_ID);
  const isBusy = submitting || googleLoading;

  const strength =
    password.length > 0 ? evaluatePasswordStrength(password) : null;
  const strengthAppearance = strength
    ? getStrengthAppearance(strength.score)
    : null;
  const remainingChars = Math.max(
    0,
    MIN_MASTER_PASSWORD_LENGTH - password.length,
  );
  const passwordsMismatch =
    confirmPassword.length > 0 && confirmPassword !== password;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isBusy) return;

    const trimmedName = name.trim();
    const normalizedEmail = email.trim().toLowerCase();

    if (!trimmedName) {
      toast.error("Please enter your full name.");
      return;
    }
    if (!normalizedEmail) {
      toast.error("Please enter a valid email address.");
      return;
    }
    if (password.length < MIN_MASTER_PASSWORD_LENGTH) {
      toast.error(
        `Master password must be at least ${MIN_MASTER_PASSWORD_LENGTH} characters.`,
      );
      return;
    }
    if (password !== confirmPassword) {
      toast.error("Master passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await signupWithPassword(
        trimmedName,
        normalizedEmail,
        password,
      );
      if (res?.accessToken || res?.token) {
        toast.success("Vault created and unlocked.");
      } else {
        toast.success("Account created. Please sign in to unlock your vault.");
      }
      setView?.("login");
    } catch (err) {
      toast.error(
        getErrorMessage(err, "Unable to create account. Please try again."),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSuccess = async (credentialResponse) => {
    const credential = credentialResponse?.credential;
    if (!credential) {
      toast.error("Google sign-in did not return a valid credential.");
      return;
    }
    if (isBusy) return;

    setGoogleLoading(true);
    try {
      await loginWithGoogle(credential);
    } catch (err) {
      toast.error(
        getErrorMessage(err, "Google sign-in failed. Please try again."),
      );
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <section
      aria-labelledby="signup-heading"
      className="w-full max-w-[420px] mx-auto bg-white dark:bg-[#211F1C] border border-[#E5DFD5] dark:border-[#33302B] rounded-2xl shadow-[0_1px_2px_rgba(28,25,23,0.04),0_8px_24px_-10px_rgba(28,25,23,0.08)] dark:shadow-[0_12px_30px_-10px_rgba(0,0,0,0.45)] p-7 sm:p-8 transition-colors duration-200"
    >
      <div className="text-center mb-6">
        <h1
          id="signup-heading"
          className="text-2xl font-semibold tracking-tight text-[#1C1917] dark:text-[#F5F2EC]"
        >
          Create account
        </h1>
        <p className="mt-1.5 text-sm text-[#57534E] dark:text-[#B5AFA6]">
          Start securing your passwords with VaultX
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div className="space-y-1.5">
          <label
            htmlFor="signup-name"
            className="block text-[13px] font-medium text-[#44403C] dark:text-[#E7E2DA]"
          >
            Full name
          </label>
          <input
            id="signup-name"
            name="name"
            type="text"
            autoComplete="name"
            required
            placeholder="Jane Doe"
            value={name}
            onChange={(e) => setName(e.target.value)}
            disabled={isBusy}
            className="h-11 w-full px-3.5 rounded-xl bg-[#FAF8F4] dark:bg-[#171614] border border-[#DBD4C8] dark:border-[#3A3630] text-sm text-[#1C1917] dark:text-[#F5F2EC] placeholder:text-[#9A9185] dark:placeholder:text-[#787168] focus:bg-white dark:focus:bg-[#171614] focus:border-[#C9542D] dark:focus:border-[#E06B44] focus:ring-3 focus:ring-[#C9542D]/15 dark:focus:ring-[#E06B44]/20 focus:outline-none transition-all disabled:opacity-60"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="signup-email"
            className="block text-[13px] font-medium text-[#44403C] dark:text-[#E7E2DA]"
          >
            Email
          </label>
          <input
            id="signup-email"
            name="email"
            type="email"
            autoComplete="email"
            required
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={isBusy}
            className="h-11 w-full px-3.5 rounded-xl bg-[#FAF8F4] dark:bg-[#171614] border border-[#DBD4C8] dark:border-[#3A3630] text-sm text-[#1C1917] dark:text-[#F5F2EC] placeholder:text-[#9A9185] dark:placeholder:text-[#787168] focus:bg-white dark:focus:bg-[#171614] focus:border-[#C9542D] dark:focus:border-[#E06B44] focus:ring-3 focus:ring-[#C9542D]/15 dark:focus:ring-[#E06B44]/20 focus:outline-none transition-all disabled:opacity-60"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="signup-password"
            className="block text-[13px] font-medium text-[#44403C] dark:text-[#E7E2DA]"
          >
            Master password
          </label>
          <div className="relative">
            <input
              id="signup-password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              required
              placeholder="At least 12 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={isBusy}
              aria-describedby={
                strength ? "signup-password-strength" : "signup-password-hint"
              }
              aria-invalid={password.length > 0 && remainingChars > 0}
              className="h-11 w-full pl-3.5 pr-11 rounded-xl bg-[#FAF8F4] dark:bg-[#171614] border border-[#DBD4C8] dark:border-[#3A3630] text-sm text-[#1C1917] dark:text-[#F5F2EC] placeholder:text-[#9A9185] dark:placeholder:text-[#787168] focus:bg-white dark:focus:bg-[#171614] focus:border-[#C9542D] dark:focus:border-[#E06B44] focus:ring-3 focus:ring-[#C9542D]/15 dark:focus:ring-[#E06B44]/20 focus:outline-none transition-all disabled:opacity-60"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={
                showPassword ? "Hide master password" : "Show master password"
              }
              title={
                showPassword ? "Hide master password" : "Show master password"
              }
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[#78716C] hover:text-[#1C1917] dark:text-[#857F76] dark:hover:text-[#F5F2EC] transition-colors focus:outline-none focus:ring-2 focus:ring-[#C9542D]/25 dark:focus:ring-[#E06B44]/25 cursor-pointer"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>

          {strength && strengthAppearance ? (
            <div id="signup-password-strength" className="pt-1 space-y-1">
              <div className="flex gap-1.5" aria-hidden="true">
                {[0, 1, 2, 3].map((index) => (
                  <span
                    key={index}
                    className={`h-1 flex-1 rounded-full transition-colors ${
                      index < strengthAppearance.activeBars
                        ? strengthAppearance.barColor
                        : "bg-[#EAE4DA] dark:bg-[#33302B]"
                    }`}
                  />
                ))}
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className={`font-medium ${strengthAppearance.textColor}`}>
                  {strength.label}
                </span>
                <span className="text-[#78716C] dark:text-[#857F76] tabular-nums">
                  {remainingChars > 0
                    ? `${remainingChars} more needed`
                    : `${password.length} characters`}
                </span>
              </div>
            </div>
          ) : (
            <p
              id="signup-password-hint"
              className="text-xs text-[#78716C] dark:text-[#857F76]"
            >
              At least 12 characters · Encrypted on your device
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="signup-confirm-password"
            className="block text-[13px] font-medium text-[#44403C] dark:text-[#E7E2DA]"
          >
            Confirm password
          </label>
          <div className="relative">
            <input
              id="signup-confirm-password"
              name="confirmPassword"
              type={showConfirm ? "text" : "password"}
              autoComplete="new-password"
              required
              placeholder="Re-enter your password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              disabled={isBusy}
              aria-invalid={passwordsMismatch}
              className={`h-11 w-full pl-3.5 pr-11 rounded-xl bg-[#FAF8F4] dark:bg-[#171614] border text-sm text-[#1C1917] dark:text-[#F5F2EC] placeholder:text-[#9A9185] dark:placeholder:text-[#787168] focus:bg-white dark:focus:bg-[#171614] focus:ring-3 focus:outline-none transition-all disabled:opacity-60 ${
                passwordsMismatch
                  ? "border-red-400 dark:border-red-500/70 focus:border-red-500 focus:ring-red-500/15"
                  : "border-[#DBD4C8] dark:border-[#3A3630] focus:border-[#C9542D] dark:focus:border-[#E06B44] focus:ring-[#C9542D]/15 dark:focus:ring-[#E06B44]/20"
              }`}
            />
            <button
              type="button"
              onClick={() => setShowConfirm((prev) => !prev)}
              aria-label={
                showConfirm
                  ? "Hide confirmation password"
                  : "Show confirmation password"
              }
              title={
                showConfirm
                  ? "Hide confirmation password"
                  : "Show confirmation password"
              }
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[#78716C] hover:text-[#1C1917] dark:text-[#857F76] dark:hover:text-[#F5F2EC] transition-colors focus:outline-none focus:ring-2 focus:ring-[#C9542D]/25 dark:focus:ring-[#E06B44]/25 cursor-pointer"
            >
              {showConfirm ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
          {passwordsMismatch && (
            <p role="alert" className="text-xs text-red-600 dark:text-red-400">
              Passwords do not match.
            </p>
          )}
        </div>

        <button
          type="submit"
          disabled={isBusy}
          className="mt-1 h-11 w-full bg-[#C9542D] hover:bg-[#B04623] dark:bg-[#E06B44] dark:hover:bg-[#EA7E59] text-white text-sm font-semibold rounded-xl shadow-xs transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-3 focus:ring-[#C9542D]/20 dark:focus:ring-[#E06B44]/25 inline-flex items-center justify-center gap-2"
        >
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Creating account…</span>
            </>
          ) : (
            "Create account"
          )}
        </button>
      </form>

      {hasGoogleClient && (
        <>
          <div className="relative my-5 flex items-center">
            <div className="flex-grow border-t border-[#E5DFD5] dark:border-[#33302B]" />
            <span className="mx-3 text-xs text-[#78716C] dark:text-[#857F76]">
              or
            </span>
            <div className="flex-grow border-t border-[#E5DFD5] dark:border-[#33302B]" />
          </div>

          <div
            className={`flex justify-center ${isBusy ? "pointer-events-none opacity-60" : ""}`}
          >
            <GoogleLogin
              key={isDark ? "dark" : "light"}
              theme={isDark ? "filled_black" : "outline"}
              shape="pill"
              text="continue_with"
              onSuccess={handleGoogleSuccess}
              onError={() =>
                toast.error("Google sign-in failed. Please try again.")
              }
            />
          </div>
        </>
      )}

      <p className="mt-5 text-center text-sm text-[#57534E] dark:text-[#B5AFA6]">
        Already have an account?{" "}
        <button
          type="button"
          onClick={() => setView?.("login")}
          disabled={isBusy}
          className="text-[#B84722] hover:text-[#9A3A1B] dark:text-[#EB825E] dark:hover:text-[#F39C7D] font-medium transition-colors cursor-pointer disabled:opacity-50"
        >
          Sign in
        </button>
      </p>
    </section>
  );
}
