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
      barColor: "bg-[#E2EBEF] dark:bg-[#2A353C]",
      textColor: "text-[#6D808C] dark:text-[#718591]",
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
      textColor: "text-amber-700 dark:text-amber-400",
      label,
    };
  }
  if (score === 3) {
    return {
      filledBars,
      barColor: "bg-green-600 dark:bg-green-500",
      textColor: "text-green-700 dark:text-green-400",
      label,
    };
  }
  return {
    filledBars,
    barColor: "bg-green-700 dark:bg-green-400",
    textColor: "text-green-800 dark:text-green-300",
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
        className="w-full max-w-[420px] mx-auto bg-white dark:bg-[#1A2227] border border-[#D9E2E8] dark:border-[#2A353C] rounded-2xl shadow-[0_1px_2px_rgba(15,28,36,0.04),0_8px_24px_-10px_rgba(15,28,36,0.08)] dark:shadow-[0_12px_30px_-10px_rgba(0,0,0,0.48)] p-7 sm:p-8 text-center transition-colors duration-200"
      >
        <div
          className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-red-50 dark:bg-red-500/15 text-red-600 dark:text-red-400 mx-auto mb-4"
          aria-hidden="true"
        >
          <AlertCircle className="h-5 w-5" />
        </div>

        <h1
          id="reset-invalid-heading"
          className="text-2xl font-semibold tracking-tight text-[#0F1C24] dark:text-[#EDF3F6]"
        >
          Invalid reset link
        </h1>
        <p className="mt-2 text-sm text-[#475A66] dark:text-[#9EB0BA] leading-relaxed">
          This link is missing required details or has expired. Request a new
          reset link to continue.
        </p>

        <button
          type="button"
          onClick={() => onDone?.()}
          className="mt-6 h-11 w-full bg-[#0E6B7B] hover:bg-[#0A5663] dark:bg-[#2390A1] dark:hover:bg-[#2BA2B5] text-white text-sm font-semibold rounded-xl shadow-xs transition-colors cursor-pointer focus:outline-none focus:ring-3 focus:ring-[#0E6B7B]/20 dark:focus:ring-[#2390A1]/25 inline-flex items-center justify-center"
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
      className="w-full max-w-[420px] mx-auto bg-white dark:bg-[#1A2227] border border-[#D9E2E8] dark:border-[#2A353C] rounded-2xl shadow-[0_1px_2px_rgba(15,28,36,0.04),0_8px_24px_-10px_rgba(15,28,36,0.08)] dark:shadow-[0_12px_30px_-10px_rgba(0,0,0,0.48)] p-7 sm:p-8 transition-colors duration-200"
    >
      <div className="text-center mb-5">
        <div
          className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#E6F3F5] dark:bg-[#132B31] text-[#0E6B7B] dark:text-[#4BB6C6] mx-auto mb-4"
          aria-hidden="true"
        >
          <KeyRound className="h-5 w-5" />
        </div>
        <h1
          id="reset-password-heading"
          className="text-2xl font-semibold tracking-tight text-[#0F1C24] dark:text-[#EDF3F6]"
        >
          Set new password
        </h1>
        <p
          className="mt-1.5 text-sm text-[#475A66] dark:text-[#9EB0BA] truncate"
          title={email}
        >
          {email}
        </p>
      </div>

      <div
        role="note"
        className="mb-5 rounded-xl bg-amber-50/90 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/25 px-3.5 py-3 text-xs text-amber-900 dark:text-amber-200 leading-relaxed flex items-start gap-2.5"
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
            className="block text-[13px] font-medium text-[#354853] dark:text-[#DCE6EB]"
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
              className="h-11 w-full pl-3.5 pr-11 rounded-xl bg-[#F3F7F9] dark:bg-[#12181C] border border-[#C8D6DF] dark:border-[#313F48] text-sm text-[#0F1C24] dark:text-[#EDF3F6] placeholder:text-[#7F939F] dark:placeholder:text-[#657985] focus:bg-white dark:focus:bg-[#12181C] focus:border-[#0E6B7B] dark:focus:border-[#2390A1] focus:ring-3 focus:ring-[#0E6B7B]/15 dark:focus:ring-[#2390A1]/20 focus:outline-none transition-all disabled:opacity-60"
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
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[#6D808C] hover:text-[#0F1C24] dark:text-[#718591] dark:hover:text-[#EDF3F6] transition-colors focus:outline-none focus:ring-2 focus:ring-[#0E6B7B]/25 dark:focus:ring-[#2390A1]/25 cursor-pointer"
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
                        : "bg-[#E2EBEF] dark:bg-[#2A353C]"
                    }`}
                  />
                ))}
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className={`font-medium ${strength.textColor}`}>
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
            <p className="text-xs text-[#6D808C] dark:text-[#718591]">
              At least 12 characters
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="reset-confirm-password"
            className="block text-[13px] font-medium text-[#354853] dark:text-[#DCE6EB]"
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
                showConfirm ? "Hide confirm password" : "Show confirm password"
              }
              title={showConfirm ? "Hide password" : "Show password"}
              disabled={isSubmitting}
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
            className="mt-0.5 h-4 w-4 shrink-0 rounded border-[#C8D6DF] dark:border-[#313F48] accent-[#0E6B7B] dark:accent-[#2390A1] focus:ring-2 focus:ring-[#0E6B7B]/25 dark:focus:ring-[#2390A1]/25 cursor-pointer"
          />
          <span className="text-xs text-[#475A66] dark:text-[#9EB0BA] leading-relaxed">
            I understand this resets my vault and clears existing encrypted
            entries.
          </span>
        </label>

        {formError && (
          <p
            role="alert"
            className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/25 rounded-xl px-3.5 py-2.5"
          >
            {formError}
          </p>
        )}

        <button
          type="submit"
          disabled={isSubmitting}
          className="h-11 w-full bg-[#0E6B7B] hover:bg-[#0A5663] dark:bg-[#2390A1] dark:hover:bg-[#2BA2B5] text-white text-sm font-semibold rounded-xl shadow-xs transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-3 focus:ring-[#0E6B7B]/20 dark:focus:ring-[#2390A1]/25 inline-flex items-center justify-center gap-2"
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
          className="text-xs font-medium text-[#6D808C] hover:text-[#0F1C24] dark:text-[#718591] dark:hover:text-[#EDF3F6] transition-colors disabled:opacity-50 cursor-pointer"
        >
          Back to sign in
        </button>
      </div>
    </section>
  );
}
