import { useState } from "react";
import { Eye, EyeOff, Loader2, ShieldCheck } from "lucide-react";
import { GoogleLogin } from "@react-oauth/google";
import { toast } from "react-toastify";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import { ApiError } from "../services/api";
import { evaluatePasswordStrength } from "../utils/crypto";
import AuthLayout from "./AuthLayout";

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
      barColor: "bg-red-600 dark:bg-red-500",
      textColor: "text-red-700 dark:text-red-400",
    };
  }
  if (score === 2) {
    return {
      activeBars: 2,
      barColor: "bg-amber-500 dark:bg-amber-400",
      textColor: "text-amber-700 dark:text-amber-400",
    };
  }
  if (score === 3) {
    return {
      activeBars: 3,
      barColor: "bg-emerald-600 dark:bg-emerald-500",
      textColor: "text-emerald-700 dark:text-emerald-400",
    };
  }
  return {
    activeBars: 4,
    barColor: "bg-emerald-700 dark:bg-emerald-400",
    textColor: "text-emerald-800 dark:text-emerald-300",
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

  const strength = password.length > 0 ? evaluatePasswordStrength(password) : null;
  const strengthAppearance = strength
    ? getStrengthAppearance(strength.score)
    : null;
  const entropyBits = strength
    ? Math.round(strength.entropy ?? strength.entropyBits ?? 0)
    : 0;
  const feedbackItems = strength
    ? Array.isArray(strength.feedback)
      ? strength.feedback.filter(Boolean)
      : typeof strength.feedback === "string" && strength.feedback.trim().length > 0
        ? [strength.feedback.trim()]
        : []
    : [];

  const remainingChars = Math.max(0, MIN_MASTER_PASSWORD_LENGTH - password.length);
  const strengthHint =
    password.length > 0 && remainingChars > 0
      ? `Use at least ${MIN_MASTER_PASSWORD_LENGTH} characters (${remainingChars} more needed).`
      : feedbackItems.slice(0, 2).join(" · ");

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
    <AuthLayout
      headline="One master password. Zero server trust."
      subheadline="Create a private vault encrypted on your device before anything reaches the cloud."
    >
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-[#F0F6FC]">
          Create your VaultX vault
        </h1>
        <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
          Protect your logins with client-side AES-256 encryption.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="signup-name"
            className="block text-sm font-medium text-slate-800 dark:text-slate-200"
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
            className="w-full px-3.5 py-2.5 text-sm bg-slate-50/80 dark:bg-[#0D1117] border border-slate-300 dark:border-[#30363D] text-slate-900 dark:text-[#F0F6FC] placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-xl focus:bg-white dark:focus:bg-[#0D1117] focus:border-blue-600 dark:focus:border-blue-500 focus:ring-3 focus:ring-blue-600/15 dark:focus:ring-blue-500/20 focus:outline-none transition-colors disabled:opacity-60"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="signup-email"
            className="block text-sm font-medium text-slate-800 dark:text-slate-200"
          >
            Email address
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
            className="w-full px-3.5 py-2.5 text-sm bg-slate-50/80 dark:bg-[#0D1117] border border-slate-300 dark:border-[#30363D] text-slate-900 dark:text-[#F0F6FC] placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-xl focus:bg-white dark:focus:bg-[#0D1117] focus:border-blue-600 dark:focus:border-blue-500 focus:ring-3 focus:ring-blue-600/15 dark:focus:ring-blue-500/20 focus:outline-none transition-colors disabled:opacity-60"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="signup-password"
            className="block text-sm font-medium text-slate-800 dark:text-slate-200"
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
              aria-describedby={strength ? "signup-password-strength" : undefined}
              aria-invalid={password.length > 0 && remainingChars > 0}
              className="w-full pl-3.5 pr-10 py-2.5 text-sm bg-slate-50/80 dark:bg-[#0D1117] border border-slate-300 dark:border-[#30363D] text-slate-900 dark:text-[#F0F6FC] placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-xl focus:bg-white dark:focus:bg-[#0D1117] focus:border-blue-600 dark:focus:border-blue-500 focus:ring-3 focus:ring-blue-600/15 dark:focus:ring-blue-500/20 focus:outline-none transition-colors disabled:opacity-60"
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
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 transition-colors focus:outline-none focus:ring-2 focus:ring-blue-600/20 cursor-pointer"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>

          {strength && strengthAppearance && (
            <div id="signup-password-strength" className="pt-1.5 space-y-1.5">
              <div className="flex gap-1.5" aria-hidden="true">
                {[0, 1, 2, 3].map((index) => (
                  <span
                    key={index}
                    className={`h-1.5 flex-1 rounded-full transition-colors ${
                      index < strengthAppearance.activeBars
                        ? strengthAppearance.barColor
                        : "bg-slate-200 dark:bg-[#2A313C]"
                    }`}
                  />
                ))}
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className={`font-semibold ${strengthAppearance.textColor}`}>
                  {strength.label}
                </span>
                <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                  ~{entropyBits} bits
                </span>
              </div>
              {strengthHint && (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {strengthHint}
                </p>
              )}
            </div>
          )}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="signup-confirm-password"
            className="block text-sm font-medium text-slate-800 dark:text-slate-200"
          >
            Confirm master password
          </label>
          <div className="relative">
            <input
              id="signup-confirm-password"
              name="confirmPassword"
              type={showConfirm ? "text" : "password"}
              autoComplete="new-password"
              required
              placeholder="Re-enter your master password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              disabled={isBusy}
              aria-invalid={passwordsMismatch}
              className={`w-full pl-3.5 pr-10 py-2.5 text-sm bg-slate-50/80 dark:bg-[#0D1117] border text-slate-900 dark:text-[#F0F6FC] placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-xl focus:bg-white dark:focus:bg-[#0D1117] focus:ring-3 focus:outline-none transition-colors disabled:opacity-60 ${
                passwordsMismatch
                  ? "border-red-500 dark:border-red-500/80 focus:border-red-600 dark:focus:border-red-400 focus:ring-red-600/15 dark:focus:ring-red-500/20"
                  : "border-slate-300 dark:border-[#30363D] focus:border-blue-600 dark:focus:border-blue-500 focus:ring-blue-600/15 dark:focus:ring-blue-500/20"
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
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 transition-colors focus:outline-none focus:ring-2 focus:ring-blue-600/20 cursor-pointer"
            >
              {showConfirm ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
          {passwordsMismatch && (
            <p role="alert" className="text-xs text-red-700 dark:text-red-400">
              Passwords do not match.
            </p>
          )}
        </div>

        <div className="bg-slate-50 dark:bg-[#0D1117]/80 border border-slate-200/90 dark:border-[#2A313C] rounded-xl p-3.5 text-xs text-slate-600 dark:text-slate-300 flex gap-2.5 items-start">
          <ShieldCheck
            className="h-4 w-4 text-blue-700 dark:text-blue-400 shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <p className="leading-relaxed">
            Your master password never leaves this device. Keep it safe—it
            cannot be recovered without resetting your vault.
          </p>
        </div>

        <button
          type="submit"
          disabled={isBusy}
          className="w-full py-2.5 px-4 bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-semibold rounded-xl shadow-sm transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-3 focus:ring-blue-600/25 dark:focus:ring-blue-500/30 flex items-center justify-center gap-2"
        >
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Creating vault...</span>
            </>
          ) : (
            "Create account"
          )}
        </button>
      </form>

      {hasGoogleClient && (
        <>
          <div className="relative my-6 flex items-center">
            <div className="flex-grow border-t border-slate-200 dark:border-[#2A313C]" />
            <span className="mx-3 text-xs font-medium text-slate-500 dark:text-slate-400">
              or continue with
            </span>
            <div className="flex-grow border-t border-slate-200 dark:border-[#2A313C]" />
          </div>

          <div
            className={`flex justify-center ${isBusy ? "pointer-events-none opacity-60" : ""}`}
          >
            <GoogleLogin
              key={isDark ? "dark" : "light"}
              theme={isDark ? "filled_black" : "outline"}
              shape="rectangular"
              text="continue_with"
              onSuccess={handleGoogleSuccess}
              onError={() =>
                toast.error("Google sign-in failed. Please try again.")
              }
            />
          </div>
        </>
      )}

      <div className="mt-6 pt-5 border-t border-slate-200 dark:border-[#2A313C] text-center">
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Already have an account?{" "}
          <button
            type="button"
            onClick={() => setView?.("login")}
            disabled={isBusy}
            className="font-semibold text-blue-700 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-300 transition-colors cursor-pointer disabled:opacity-50"
          >
            Sign in
          </button>
        </p>
      </div>
    </AuthLayout>
  );
}
