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
      barColor: "bg-green-600 dark:bg-green-500",
      textColor: "text-green-700 dark:text-green-400",
    };
  }
  return {
    activeBars: 4,
    barColor: "bg-green-700 dark:bg-green-400",
    textColor: "text-green-800 dark:text-green-300",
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
      className="w-full max-w-[420px] mx-auto bg-white dark:bg-[#1A2227] border border-[#D9E2E8] dark:border-[#2A353C] rounded-2xl shadow-[0_1px_2px_rgba(15,28,36,0.04),0_8px_24px_-10px_rgba(15,28,36,0.08)] dark:shadow-[0_12px_30px_-10px_rgba(0,0,0,0.48)] p-7 sm:p-8 transition-colors duration-200"
    >
      <div className="text-center mb-6">
        <h1
          id="signup-heading"
          className="text-2xl font-semibold tracking-tight text-[#0F1C24] dark:text-[#EDF3F6]"
        >
          Create account
        </h1>
        <p className="mt-1.5 text-sm text-[#475A66] dark:text-[#9EB0BA]">
          Start securing your passwords with VaultX
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div className="space-y-1.5">
          <label
            htmlFor="signup-name"
            className="block text-[13px] font-medium text-[#354853] dark:text-[#DCE6EB]"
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
            className="h-11 w-full px-3.5 rounded-xl bg-[#F3F7F9] dark:bg-[#12181C] border border-[#C8D6DF] dark:border-[#313F48] text-sm text-[#0F1C24] dark:text-[#EDF3F6] placeholder:text-[#7F939F] dark:placeholder:text-[#657985] focus:bg-white dark:focus:bg-[#12181C] focus:border-[#0E6B7B] dark:focus:border-[#2390A1] focus:ring-3 focus:ring-[#0E6B7B]/15 dark:focus:ring-[#2390A1]/20 focus:outline-none transition-all disabled:opacity-60"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="signup-email"
            className="block text-[13px] font-medium text-[#354853] dark:text-[#DCE6EB]"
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
            className="h-11 w-full px-3.5 rounded-xl bg-[#F3F7F9] dark:bg-[#12181C] border border-[#C8D6DF] dark:border-[#313F48] text-sm text-[#0F1C24] dark:text-[#EDF3F6] placeholder:text-[#7F939F] dark:placeholder:text-[#657985] focus:bg-white dark:focus:bg-[#12181C] focus:border-[#0E6B7B] dark:focus:border-[#2390A1] focus:ring-3 focus:ring-[#0E6B7B]/15 dark:focus:ring-[#2390A1]/20 focus:outline-none transition-all disabled:opacity-60"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="signup-password"
            className="block text-[13px] font-medium text-[#354853] dark:text-[#DCE6EB]"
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
              className="h-11 w-full pl-3.5 pr-11 rounded-xl bg-[#F3F7F9] dark:bg-[#12181C] border border-[#C8D6DF] dark:border-[#313F48] text-sm text-[#0F1C24] dark:text-[#EDF3F6] placeholder:text-[#7F939F] dark:placeholder:text-[#657985] focus:bg-white dark:focus:bg-[#12181C] focus:border-[#0E6B7B] dark:focus:border-[#2390A1] focus:ring-3 focus:ring-[#0E6B7B]/15 dark:focus:ring-[#2390A1]/20 focus:outline-none transition-all disabled:opacity-60"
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
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[#6D808C] hover:text-[#0F1C24] dark:text-[#718591] dark:hover:text-[#EDF3F6] transition-colors focus:outline-none focus:ring-2 focus:ring-[#0E6B7B]/25 dark:focus:ring-[#2390A1]/25 cursor-pointer"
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
                        : "bg-[#E2EBEF] dark:bg-[#2A353C]"
                    }`}
                  />
                ))}
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className={`font-medium ${strengthAppearance.textColor}`}>
                  {strength.label}
                </span>
                <span className="text-[#6D808C] dark:text-[#718591] tabular-nums">
                  {remainingChars > 0
                    ? `${remainingChars} more needed`
                    : `${password.length} characters`}
                </span>
              </div>
            </div>
          ) : (
            <p
              id="signup-password-hint"
              className="text-xs text-[#6D808C] dark:text-[#718591]"
            >
              At least 12 characters · Encrypted on your device
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="signup-confirm-password"
            className="block text-[13px] font-medium text-[#354853] dark:text-[#DCE6EB]"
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
              className={`h-11 w-full pl-3.5 pr-11 rounded-xl bg-[#F3F7F9] dark:bg-[#12181C] border text-sm text-[#0F1C24] dark:text-[#EDF3F6] placeholder:text-[#7F939F] dark:placeholder:text-[#657985] focus:bg-white dark:focus:bg-[#12181C] focus:ring-3 focus:outline-none transition-all disabled:opacity-60 ${
                passwordsMismatch
                  ? "border-red-400 dark:border-red-500/70 focus:border-red-500 focus:ring-red-500/15"
                  : "border-[#C8D6DF] dark:border-[#313F48] focus:border-[#0E6B7B] dark:focus:border-[#2390A1] focus:ring-[#0E6B7B]/15 dark:focus:ring-[#2390A1]/20"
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
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[#6D808C] hover:text-[#0F1C24] dark:text-[#718591] dark:hover:text-[#EDF3F6] transition-colors focus:outline-none focus:ring-2 focus:ring-[#0E6B7B]/25 dark:focus:ring-[#2390A1]/25 cursor-pointer"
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
          className="mt-1 h-11 w-full bg-[#0E6B7B] hover:bg-[#0A5663] dark:bg-[#2390A1] dark:hover:bg-[#2BA2B5] text-white text-sm font-semibold rounded-xl shadow-xs transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-3 focus:ring-[#0E6B7B]/20 dark:focus:ring-[#2390A1]/25 inline-flex items-center justify-center gap-2"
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
            <div className="flex-grow border-t border-[#E2EBEF] dark:border-[#2A353C]" />
            <span className="mx-3 text-xs text-[#6D808C] dark:text-[#718591]">
              or
            </span>
            <div className="flex-grow border-t border-[#E2EBEF] dark:border-[#2A353C]" />
          </div>

          <div
            style={{ colorScheme: "light" }}
            className={`flex justify-center shrink-0 min-h-[44px] ${isBusy ? "pointer-events-none opacity-60" : ""}`}
          >
            <GoogleLogin
              key={isDark ? "dark" : "light"}
              theme={isDark ? "filled_black" : "outline"}
              shape="pill"
              text="continue_with"
              useOneTap={false}
              ux_mode="popup"
              containerProps={{ style: { minHeight: 44, height: "auto" } }}
              onSuccess={handleGoogleSuccess}
              onError={() =>
                toast.error("Google sign-in failed. Please try again.")
              }
            />
          </div>
        </>
      )}

      <p className="mt-5 text-center text-sm text-[#475A66] dark:text-[#9EB0BA]">
        Already have an account?{" "}
        <button
          type="button"
          onClick={() => setView?.("login")}
          disabled={isBusy}
          className="text-[#0B5D6B] hover:text-[#084752] dark:text-[#4BB6C6] dark:hover:text-[#73C9D6] font-medium transition-colors cursor-pointer disabled:opacity-50"
        >
          Sign in
        </button>
      </p>
    </section>
  );
}
