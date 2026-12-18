import { useState } from "react";
import { Eye, EyeOff, KeyRound, Loader2, ShieldCheck } from "lucide-react";
import { GoogleLogin } from "@react-oauth/google";
import { toast } from "react-toastify";
import { useAuth } from "../context/AuthContext";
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
      barColor: "bg-[#DC2626]",
      textColor: "text-[#B91C1C]",
    };
  }
  if (score === 2) {
    return {
      activeBars: 2,
      barColor: "bg-[#D97706]",
      textColor: "text-[#B45309]",
    };
  }
  if (score === 3) {
    return {
      activeBars: 3,
      barColor: "bg-[#16A34A]",
      textColor: "text-[#15803D]",
    };
  }
  return {
    activeBars: 4,
    barColor: "bg-[#15803D]",
    textColor: "text-[#15803D]",
  };
}

export default function Signup({ setView }) {
  const { signupWithPassword, loginWithGoogle } = useAuth();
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
    <div className="fade-in w-full max-w-[440px] mx-auto bg-white border border-[#E5E3DC] rounded-xl shadow-[0_1px_2px_rgba(24,24,27,0.04)] p-6 sm:p-8">
      <div className="mb-6">
        <div className="flex items-center gap-2.5 mb-5">
          <div className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[#18181B] text-white">
            <KeyRound className="h-4.5 w-4.5" aria-hidden="true" />
          </div>
          <span className="text-base font-semibold tracking-tight text-[#18181B]">
            PassOP
          </span>
        </div>
        <h1 className="text-xl font-semibold tracking-tight text-[#18181B]">
          Create your PassOP vault
        </h1>
        <p className="mt-1 text-sm text-[#71717A]">
          Protect your logins with zero-knowledge encryption.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="signup-name"
            className="block text-sm font-medium text-[#18181B]"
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
            className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-[#D6D3CB] text-[#18181B] placeholder:text-[#A1A1AA] rounded-lg focus:bg-white focus:border-[#18181B] focus:ring-2 focus:ring-[#18181B]/10 focus:outline-none transition-colors disabled:opacity-60"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="signup-email"
            className="block text-sm font-medium text-[#18181B]"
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
            className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-[#D6D3CB] text-[#18181B] placeholder:text-[#A1A1AA] rounded-lg focus:bg-white focus:border-[#18181B] focus:ring-2 focus:ring-[#18181B]/10 focus:outline-none transition-colors disabled:opacity-60"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="signup-password"
            className="block text-sm font-medium text-[#18181B]"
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
              className="w-full pl-3.5 pr-10 py-2.5 text-sm bg-[#FAF9F6] border border-[#D6D3CB] text-[#18181B] placeholder:text-[#A1A1AA] rounded-lg focus:bg-white focus:border-[#18181B] focus:ring-2 focus:ring-[#18181B]/10 focus:outline-none transition-colors disabled:opacity-60"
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
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-[#71717A] hover:text-[#18181B] transition-colors focus:outline-none focus:ring-2 focus:ring-[#18181B]/15"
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
                        : "bg-[#E5E3DC]"
                    }`}
                  />
                ))}
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className={`font-medium ${strengthAppearance.textColor}`}>
                  {strength.label}
                </span>
                <span className="text-[#71717A] tabular-nums">
                  ~{entropyBits} bits
                </span>
              </div>
              {strengthHint && (
                <p className="text-xs text-[#71717A]">{strengthHint}</p>
              )}
            </div>
          )}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="signup-confirm-password"
            className="block text-sm font-medium text-[#18181B]"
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
              className={`w-full pl-3.5 pr-10 py-2.5 text-sm bg-[#FAF9F6] border text-[#18181B] placeholder:text-[#A1A1AA] rounded-lg focus:bg-white focus:ring-2 focus:outline-none transition-colors disabled:opacity-60 ${
                passwordsMismatch
                  ? "border-[#FECACA] focus:border-[#B91C1C] focus:ring-[#B91C1C]/10"
                  : "border-[#D6D3CB] focus:border-[#18181B] focus:ring-[#18181B]/10"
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
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-[#71717A] hover:text-[#18181B] transition-colors focus:outline-none focus:ring-2 focus:ring-[#18181B]/15"
            >
              {showConfirm ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
          {passwordsMismatch && (
            <p role="alert" className="text-xs text-[#B91C1C]">
              Passwords do not match.
            </p>
          )}
        </div>

        <div className="bg-[#FAF9F6] border border-[#E5E3DC] rounded-lg p-3 text-xs text-[#52525B] flex gap-2.5 items-start">
          <ShieldCheck
            className="h-4 w-4 text-[#18181B] shrink-0 mt-0.5"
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
          className="w-full py-2.5 px-4 bg-[#18181B] hover:bg-[#27272A] text-white text-sm font-medium rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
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
            <div className="flex-grow border-t border-[#E5E3DC]" />
            <span className="mx-3 text-xs font-medium text-[#71717A]">or</span>
            <div className="flex-grow border-t border-[#E5E3DC]" />
          </div>

          <div
            className={`flex justify-center ${isBusy ? "pointer-events-none opacity-60" : ""}`}
          >
            <GoogleLogin
              theme="outline"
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

      <div className="mt-6 pt-5 border-t border-[#E5E3DC] text-center">
        <p className="text-sm text-[#52525B]">
          Already have an account?{" "}
          <button
            type="button"
            onClick={() => setView?.("login")}
            disabled={isBusy}
            className="font-medium text-[#2563EB] hover:text-[#1D4ED8] transition-colors disabled:opacity-50"
          >
            Sign in
          </button>
        </p>
      </div>
    </div>
  );
}
