import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Eye,
  EyeOff,
  Loader2,
  ShieldCheck,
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
  const entropy = rawStrength?.entropyBits ?? rawStrength?.entropy ?? null;
  const feedback = Array.isArray(rawStrength?.feedback)
    ? rawStrength.feedback.filter(
        (item) => typeof item === "string" && item.trim().length > 0,
      )
    : typeof rawStrength?.feedback === "string" &&
        rawStrength.feedback.trim().length > 0
      ? [rawStrength.feedback.trim()]
      : [];

  if (!password) {
    return {
      filledBars: 0,
      barColor: "bg-slate-200 dark:bg-[#2A313C]",
      textColor: "text-slate-500 dark:text-slate-400",
      label: "",
      entropy: null,
      feedback: [],
    };
  }

  const filledBars = Math.max(1, Math.min(4, score));
  if (score <= 1) {
    return {
      filledBars,
      barColor: "bg-red-600 dark:bg-red-500",
      textColor: "text-red-700 dark:text-red-400",
      label,
      entropy,
      feedback,
    };
  }
  if (score === 2) {
    return {
      filledBars,
      barColor: "bg-amber-500 dark:bg-amber-400",
      textColor: "text-amber-700 dark:text-amber-400",
      label,
      entropy,
      feedback,
    };
  }
  if (score === 3) {
    return {
      filledBars,
      barColor: "bg-emerald-600 dark:bg-emerald-500",
      textColor: "text-emerald-700 dark:text-emerald-400",
      label,
      entropy,
      feedback,
    };
  }
  return {
    filledBars,
    barColor: "bg-emerald-700 dark:bg-emerald-400",
    textColor: "text-emerald-800 dark:text-emerald-300",
    label,
    entropy,
    feedback,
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

  const passwordsMismatch =
    confirmPassword.length > 0 && password !== confirmPassword;

  if (!token || !email) {
    return (
      <section
        aria-labelledby="reset-invalid-heading"
        className="w-full max-w-[440px] mx-auto bg-white dark:bg-[#161B22] border border-slate-200/90 dark:border-[#2A313C] rounded-2xl shadow-[0_1px_3px_rgba(15,23,42,0.06),0_12px_32px_-12px_rgba(15,23,42,0.10)] dark:shadow-[0_12px_32px_-12px_rgba(0,0,0,0.5)] p-6 sm:p-8 fade-in"
      >
        <div className="flex items-center gap-2.5 mb-6">
          <span
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-blue-700 dark:bg-blue-600 text-white shadow-xs"
            aria-hidden="true"
          >
            <ShieldCheck className="h-4.5 w-4.5" />
          </span>
          <span className="text-[15px] font-bold tracking-tight text-slate-900 dark:text-[#F0F6FC]">
            VaultX
          </span>
        </div>

        <div
          className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/60 text-red-700 dark:text-red-400 mb-4"
          aria-hidden="true"
        >
          <AlertCircle className="h-5 w-5" />
        </div>

        <h1
          id="reset-invalid-heading"
          className="text-xl font-bold tracking-tight text-slate-900 dark:text-[#F0F6FC]"
        >
          Invalid or expired reset link
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
          This password reset link is missing required verification details.
          Request a new reset link to continue.
        </p>

        <button
          type="button"
          onClick={() => onDone?.()}
          className="mt-6 w-full inline-flex items-center justify-center px-4 py-2.5 text-sm bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white font-semibold rounded-xl shadow-sm transition-colors focus:outline-none focus:ring-3 focus:ring-blue-600/25 dark:focus:ring-blue-500/30 cursor-pointer"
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
      className="w-full max-w-[460px] mx-auto bg-white dark:bg-[#161B22] border border-slate-200/90 dark:border-[#2A313C] rounded-2xl shadow-[0_1px_3px_rgba(15,23,42,0.06),0_12px_32px_-12px_rgba(15,23,42,0.10)] dark:shadow-[0_12px_32px_-12px_rgba(0,0,0,0.5)] p-6 sm:p-8 fade-in"
    >
      <div className="flex items-center gap-2.5 mb-6">
        <span
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-blue-700 dark:bg-blue-600 text-white shadow-xs"
          aria-hidden="true"
        >
          <ShieldCheck className="h-4.5 w-4.5" />
        </span>
        <span className="text-[15px] font-bold tracking-tight text-slate-900 dark:text-[#F0F6FC]">
          VaultX
        </span>
      </div>

      <h1
        id="reset-password-heading"
        className="text-xl font-bold tracking-tight text-slate-900 dark:text-[#F0F6FC]"
      >
        Set a new master password
      </h1>
      <p
        className="mt-1.5 text-sm text-slate-500 dark:text-slate-400 truncate"
        title={email}
      >
        For{" "}
        <span className="font-medium text-slate-700 dark:text-slate-200">
          {email}
        </span>
      </p>

      <div
        role="note"
        className="mt-5 bg-amber-50/90 dark:bg-amber-950/35 border border-amber-300/80 dark:border-amber-700/50 text-amber-900 dark:text-amber-200 rounded-xl p-3.5 text-xs leading-relaxed flex items-start gap-2.5"
      >
        <AlertTriangle
          className="h-4 w-4 shrink-0 mt-0.5 text-amber-700 dark:text-amber-400"
          aria-hidden="true"
        />
        <p>
          Resetting your master password generates a new encryption key and{" "}
          <span className="font-semibold">
            permanently clears previously encrypted vault entries
          </span>
          . Because VaultX uses zero-knowledge encryption, old entries cannot be
          decrypted without your previous password.
        </p>
      </div>

      <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="reset-new-password"
            className="block text-sm font-medium text-slate-800 dark:text-slate-200"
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
              className="w-full pl-3.5 pr-10 py-2.5 text-sm bg-slate-50/80 dark:bg-[#0D1117] border border-slate-300 dark:border-[#30363D] text-slate-900 dark:text-[#F0F6FC] placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-xl focus:bg-white dark:focus:bg-[#0D1117] focus:border-blue-600 dark:focus:border-blue-500 focus:ring-3 focus:ring-blue-600/15 dark:focus:ring-blue-500/20 focus:outline-none transition-colors disabled:opacity-60"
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
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 transition-colors focus:outline-none focus:ring-2 focus:ring-blue-600/20 cursor-pointer"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>

          <div className="pt-1.5" aria-live="polite">
            <div className="grid grid-cols-4 gap-1.5" role="presentation">
              {[0, 1, 2, 3].map((segment) => (
                <span
                  key={segment}
                  className={`h-1.5 rounded-full transition-colors ${
                    segment < strength.filledBars
                      ? strength.barColor
                      : "bg-slate-200 dark:bg-[#2A313C]"
                  }`}
                />
              ))}
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-2 text-xs">
              {password.length > 0 ? (
                <span className={`font-semibold ${strength.textColor}`}>
                  {strength.label}
                  {typeof strength.entropy === "number" && strength.entropy > 0
                    ? ` · ${strength.entropy} bits`
                    : ""}
                </span>
              ) : (
                <span className="text-slate-500 dark:text-slate-400">
                  Minimum 12 characters
                </span>
              )}
              {password.length > 0 && strength.feedback[0] && (
                <span
                  className="text-slate-500 dark:text-slate-400 truncate"
                  title={strength.feedback[0]}
                >
                  {strength.feedback[0]}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="reset-confirm-password"
            className="block text-sm font-medium text-slate-800 dark:text-slate-200"
          >
            Confirm new master password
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
              placeholder="Re-enter your new master password"
              disabled={isSubmitting}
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
                showConfirm ? "Hide confirm password" : "Show confirm password"
              }
              title={showConfirm ? "Hide password" : "Show password"}
              disabled={isSubmitting}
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
            <p
              className="mt-1.5 text-xs text-red-700 dark:text-red-400"
              role="alert"
            >
              Passwords do not match.
            </p>
          )}
        </div>

        <div className="flex items-start gap-2.5 rounded-xl bg-slate-50 dark:bg-[#0D1117]/80 border border-slate-200/90 dark:border-[#2A313C] p-3">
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
            className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 dark:border-[#30363D] accent-blue-700 dark:accent-blue-500 focus:ring-2 focus:ring-blue-600/25 cursor-pointer"
          />
          <label
            htmlFor="confirm-vault-wipe"
            className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed cursor-pointer select-none"
          >
            I understand this will reset my vault and clear existing encrypted
            entries
          </label>
        </div>

        {formError && (
          <p
            role="alert"
            className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/35 border border-red-200 dark:border-red-800/50 rounded-xl px-3.5 py-2.5"
          >
            {formError}
          </p>
        )}

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white font-semibold rounded-xl shadow-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-3 focus:ring-blue-600/25 dark:focus:ring-blue-500/30 cursor-pointer"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Resetting vault...</span>
            </>
          ) : (
            <span>Reset master password</span>
          )}
        </button>
      </form>

      <div className="mt-6 pt-5 border-t border-slate-200 dark:border-[#2A313C] text-center">
        <button
          type="button"
          onClick={() => onDone?.()}
          disabled={isSubmitting}
          className="text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-[#F0F6FC] transition-colors disabled:opacity-50 cursor-pointer"
        >
          Cancel and return to sign in
        </button>
      </div>
    </section>
  );
}
