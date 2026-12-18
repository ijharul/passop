import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
} from "lucide-react";
import { toast } from "react-toastify";
import { api, ApiError } from "../services/api";
import {
  DEFAULT_KDF_ITERATIONS,
  createKeyCheck,
  deriveSecrets,
  evaluatePasswordStrength,
  generateSalt,
} from "../utils/crypto";

const MIN_PASSWORD_LENGTH = 12;

function getStrengthMeta(password, rawStrength) {
  const score = typeof rawStrength?.score === "number" ? rawStrength.score : 0;
  const label =
    rawStrength?.label ||
    (score <= 1
      ? "Weak"
      : score === 2
        ? "Fair"
        : score === 3
          ? "Strong"
          : "Very Strong");

  if (!password) {
    return {
      filledBars: 0,
      barColor: "bg-slate-200 dark:bg-white/[0.08]",
      textColor: "text-slate-500 dark:text-slate-400",
      label: "",
    };
  }

  const filledBars = Math.max(1, Math.min(4, score));
  if (score <= 1) {
    return {
      filledBars,
      barColor: "bg-red-500",
      textColor: "text-red-600 dark:text-red-400",
      label,
    };
  }
  if (score === 2) {
    return {
      filledBars,
      barColor: "bg-amber-500",
      textColor: "text-amber-600 dark:text-amber-400",
      label,
    };
  }
  if (score === 3) {
    return {
      filledBars,
      barColor: "bg-emerald-500",
      textColor: "text-emerald-600 dark:text-emerald-400",
      label,
    };
  }
  return {
    filledBars,
    barColor: "bg-emerald-600 dark:bg-emerald-400",
    textColor: "text-emerald-700 dark:text-emerald-300",
    label,
  };
}

export default function ResetPassword({ onDone }) {
  const [{ token, email }] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return {
      token: (params.get("token") || "").trim(),
      email: (params.get("email") || "").trim(),
    };
  });

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [confirmVaultWipe, setConfirmVaultWipe] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  useEffect(() => {
    if (window.location.search) {
      window.history.replaceState({}, "", "/reset-password");
    }
  }, []);

  const strength = useMemo(() => {
    const evaluated = password ? evaluatePasswordStrength(password) : null;
    return getStrengthMeta(password, evaluated);
  }, [password]);

  const remainingChars = Math.max(0, MIN_PASSWORD_LENGTH - password.length);
  const passwordsMismatch =
    confirmPassword.length > 0 && password !== confirmPassword;

  if (!token || !email) {
    return (
      <section
        aria-labelledby="reset-invalid-heading"
        className="w-full max-w-[420px] mx-auto bg-white/95 dark:bg-[#111827]/95 backdrop-blur-sm border border-slate-200/80 dark:border-white/[0.08] rounded-3xl shadow-[0_8px_30px_rgb(15,23,42,0.06)] dark:shadow-[0_12px_36px_rgb(0,0,0,0.45)] p-7 sm:p-8 text-center transition-colors duration-200"
      >
        <div
          className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-red-50 dark:bg-red-500/15 text-red-600 dark:text-red-400 mx-auto mb-4"
          aria-hidden="true"
        >
          <AlertCircle className="h-5 w-5" />
        </div>

        <h1
          id="reset-invalid-heading"
          className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50"
        >
          Invalid reset link
        </h1>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
          This link is missing required details or has expired. Request a new
          reset link to continue.
        </p>

        <button
          type="button"
          onClick={() => onDone?.()}
          className="mt-6 h-11 w-full bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white text-sm font-semibold rounded-xl shadow-[0_1px_2px_rgba(79,70,229,0.25)] transition-all cursor-pointer focus:outline-none focus:ring-3 focus:ring-indigo-500/25 inline-flex items-center justify-center"
        >
          Back to sign in
        </button>
      </section>
    );
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError("");

    if (password.length < MIN_PASSWORD_LENGTH) {
      const msg = `Master password must be at least ${MIN_PASSWORD_LENGTH} characters long.`;
      setFormError(msg);
      toast.error(msg);
      return;
    }

    if (password !== confirmPassword) {
      const msg = "Passwords do not match.";
      setFormError(msg);
      toast.error(msg);
      return;
    }

    if (!confirmVaultWipe) {
      const msg =
        "Please confirm that you understand resetting your password will clear existing encrypted entries.";
      setFormError(msg);
      toast.error(msg);
      return;
    }

    setIsSubmitting(true);
    try {
      const kdfSalt = generateSalt();
      const { authHash, vaultKey } = await deriveSecrets(
        password,
        kdfSalt,
        DEFAULT_KDF_ITERATIONS,
      );
      const keyCheck = await createKeyCheck(vaultKey);

      await api.resetPassword({
        email: email.trim().toLowerCase(),
        token,
        authHash,
        kdfSalt,
        kdfIterations: DEFAULT_KDF_ITERATIONS,
        keyCheck,
        confirmVaultWipe: true,
      });

      toast.success("Master password updated. Sign in with your new password.");
      onDone?.();
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : err?.message ||
            "Unable to reset your master password. Please request a new reset link.";
      setFormError(message);
      toast.error(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section
      aria-labelledby="reset-password-heading"
      className="w-full max-w-[420px] mx-auto bg-white/95 dark:bg-[#111827]/95 backdrop-blur-sm border border-slate-200/80 dark:border-white/[0.08] rounded-3xl shadow-[0_8px_30px_rgb(15,23,42,0.06)] dark:shadow-[0_12px_36px_rgb(0,0,0,0.45)] p-7 sm:p-8 transition-colors duration-200"
    >
      <div className="text-center mb-5">
        <div
          className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 mx-auto mb-4"
          aria-hidden="true"
        >
          <KeyRound className="h-5 w-5" />
        </div>
        <h1
          id="reset-password-heading"
          className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50"
        >
          Set new password
        </h1>
        <p
          className="mt-1.5 text-sm text-slate-500 dark:text-slate-400 truncate"
          title={email}
        >
          {email}
        </p>
      </div>

      <div
        role="note"
        className="mb-5 rounded-2xl bg-amber-50/80 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-500/20 px-3.5 py-3 text-xs text-amber-800 dark:text-amber-200/90 leading-relaxed flex items-start gap-2.5"
      >
        <AlertTriangle
          className="h-4 w-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400"
          aria-hidden="true"
        />
        <p>
          Resetting your master password creates a new encryption key and{" "}
          <span className="font-semibold">
            permanently clears previously encrypted entries
          </span>
          .
        </p>
      </div>

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="reset-new-password"
            className="block text-[13px] font-medium text-slate-700 dark:text-slate-300"
          >
            New master password
          </label>
          <div className="relative">
            <input
              id="reset-new-password"
              name="newPassword"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              required
              minLength={MIN_PASSWORD_LENGTH}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (formError) setFormError("");
              }}
              placeholder="At least 12 characters"
              disabled={isSubmitting}
              className="h-11 w-full pl-3.5 pr-11 rounded-xl bg-slate-50/80 dark:bg-[#0B0F1A]/80 border border-slate-200 dark:border-white/[0.1] text-sm text-slate-900 dark:text-slate-50 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:bg-white dark:focus:bg-[#0B0F1A] focus:border-indigo-500 focus:ring-3 focus:ring-indigo-500/15 focus:outline-none transition-all disabled:opacity-60"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={
                showPassword
                  ? "Hide new master password"
                  : "Show new master password"
              }
              title={showPassword ? "Hide password" : "Show password"}
              disabled={isSubmitting}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-200 transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500/25 cursor-pointer"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>

          {password.length > 0 ? (
            <div className="pt-1 space-y-1" aria-live="polite">
              <div className="flex gap-1.5" role="presentation">
                {[0, 1, 2, 3].map((segment) => (
                  <span
                    key={segment}
                    className={`h-1 flex-1 rounded-full transition-colors ${
                      segment < strength.filledBars
                        ? strength.barColor
                        : "bg-slate-200 dark:bg-white/[0.08]"
                    }`}
                  />
                ))}
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className={`font-medium ${strength.textColor}`}>
                  {strength.label}
                </span>
                <span className="text-slate-400 dark:text-slate-500 tabular-nums">
                  {remainingChars > 0
                    ? `${remainingChars} more needed`
                    : `${password.length} characters`}
                </span>
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-400 dark:text-slate-500">
              At least 12 characters
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="reset-confirm-password"
            className="block text-[13px] font-medium text-slate-700 dark:text-slate-300"
          >
            Confirm password
          </label>
          <div className="relative">
            <input
              id="reset-confirm-password"
              name="confirmPassword"
              type={showConfirm ? "text" : "password"}
              autoComplete="new-password"
              required
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                if (formError) setFormError("");
              }}
              placeholder="Re-enter your new password"
              disabled={isSubmitting}
              aria-invalid={passwordsMismatch}
              className={`h-11 w-full pl-3.5 pr-11 rounded-xl bg-slate-50/80 dark:bg-[#0B0F1A]/80 border text-sm text-slate-900 dark:text-slate-50 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:bg-white dark:focus:bg-[#0B0F1A] focus:ring-3 focus:outline-none transition-all disabled:opacity-60 ${
                passwordsMismatch
                  ? "border-red-400 dark:border-red-500/70 focus:border-red-500 focus:ring-red-500/15"
                  : "border-slate-200 dark:border-white/[0.1] focus:border-indigo-500 focus:ring-indigo-500/15"
              }`}
            />
            <button
              type="button"
              onClick={() => setShowConfirm((prev) => !prev)}
              aria-label={
                showConfirm ? "Hide confirm password" : "Show confirm password"
              }
              title={showConfirm ? "Hide password" : "Show password"}
              disabled={isSubmitting}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-200 transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500/25 cursor-pointer"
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

        <label
          htmlFor="confirm-vault-wipe"
          className="flex items-start gap-2.5 cursor-pointer select-none pt-0.5"
        >
          <input
            id="confirm-vault-wipe"
            name="confirmVaultWipe"
            type="checkbox"
            checked={confirmVaultWipe}
            onChange={(e) => {
              setConfirmVaultWipe(e.target.checked);
              if (formError) setFormError("");
            }}
            disabled={isSubmitting}
            className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 dark:border-white/20 accent-indigo-600 dark:accent-indigo-500 focus:ring-2 focus:ring-indigo-500/25 cursor-pointer"
          />
          <span className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            I understand this resets my vault and clears existing encrypted
            entries.
          </span>
        </label>

        {formError && (
          <p
            role="alert"
            className="text-xs text-red-600 dark:text-red-300 bg-red-50/90 dark:bg-red-500/10 border border-red-200/80 dark:border-red-500/20 rounded-xl px-3.5 py-2.5"
          >
            {formError}
          </p>
        )}

        <button
          type="submit"
          disabled={isSubmitting}
          className="h-11 w-full bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white text-sm font-semibold rounded-xl shadow-[0_1px_2px_rgba(79,70,229,0.25)] transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-3 focus:ring-indigo-500/25 inline-flex items-center justify-center gap-2"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Updating password…</span>
            </>
          ) : (
            "Reset master password"
          )}
        </button>
      </form>

      <div className="mt-5 text-center">
        <button
          type="button"
          onClick={() => onDone?.()}
          disabled={isSubmitting}
          className="text-xs font-medium text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-200 transition-colors disabled:opacity-50 cursor-pointer"
        >
          Back to sign in
        </button>
      </div>
    </section>
  );
}
