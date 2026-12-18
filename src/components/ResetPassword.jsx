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
    (score <= 1 ? "Weak" : score === 2 ? "Fair" : score === 3 ? "Strong" : "Very Strong");
  const entropy = rawStrength?.entropyBits ?? rawStrength?.entropy ?? null;
  const feedback = Array.isArray(rawStrength?.feedback)
    ? rawStrength.feedback.filter((item) => typeof item === "string" && item.trim().length > 0)
    : typeof rawStrength?.feedback === "string" && rawStrength.feedback.trim().length > 0
      ? [rawStrength.feedback.trim()]
      : [];

  if (!password) {
    return {
      filledBars: 0,
      barColor: "bg-[#E5E3DC]",
      textColor: "text-[#71717A]",
      label: "",
      entropy: null,
      feedback: [],
    };
  }

  const filledBars = Math.max(1, Math.min(4, score));
  if (score <= 1) {
    return {
      filledBars,
      barColor: "bg-[#B91C1C]",
      textColor: "text-[#B91C1C]",
      label,
      entropy,
      feedback,
    };
  }
  if (score === 2) {
    return {
      filledBars,
      barColor: "bg-[#B45309]",
      textColor: "text-[#B45309]",
      label,
      entropy,
      feedback,
    };
  }
  return {
    filledBars,
    barColor: "bg-[#15803D]",
    textColor: "text-[#15803D]",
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

  const passwordsMismatch = confirmPassword.length > 0 && password !== confirmPassword;

  if (!token || !email) {
    return (
      <section
        aria-labelledby="reset-invalid-heading"
        className="w-full max-w-[420px] mx-auto bg-white border border-[#E5E3DC] rounded-xl shadow-[0_1px_2px_rgba(24,24,27,0.04)] p-6 sm:p-8 fade-in"
      >
        <div className="flex items-center gap-2.5 mb-6">
          <span
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#18181B] text-white"
            aria-hidden="true"
          >
            <KeyRound className="h-4 w-4" />
          </span>
          <span className="text-[15px] font-semibold tracking-tight text-[#18181B]">
            PassOP
          </span>
        </div>

        <div
          className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] mb-4"
          aria-hidden="true"
        >
          <AlertCircle className="h-5 w-5" />
        </div>

        <h1
          id="reset-invalid-heading"
          className="text-xl font-semibold tracking-tight text-[#18181B]"
        >
          Invalid or expired reset link
        </h1>
        <p className="mt-2 text-sm text-[#52525B] leading-relaxed">
          This password reset link is missing required verification details. Request a new reset link to continue.
        </p>

        <button
          type="button"
          onClick={() => onDone?.()}
          className="mt-6 w-full inline-flex items-center justify-center px-4 py-2.5 text-sm bg-[#18181B] hover:bg-[#27272A] text-white font-medium rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-[#18181B]/15 cursor-pointer"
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
          : err?.message || "Unable to reset your master password. Please request a new reset link.";
      setFormError(message);
      toast.error(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section
      aria-labelledby="reset-password-heading"
      className="w-full max-w-[440px] mx-auto bg-white border border-[#E5E3DC] rounded-xl shadow-[0_1px_2px_rgba(24,24,27,0.04)] p-6 sm:p-8 fade-in"
    >
      <div className="flex items-center gap-2.5 mb-6">
        <span
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#18181B] text-white"
          aria-hidden="true"
        >
          <KeyRound className="h-4 w-4" />
        </span>
        <span className="text-[15px] font-semibold tracking-tight text-[#18181B]">
          PassOP
        </span>
      </div>

      <h1
        id="reset-password-heading"
        className="text-xl font-semibold tracking-tight text-[#18181B]"
      >
        Set a new master password
      </h1>
      <p className="mt-1.5 text-sm text-[#71717A] truncate" title={email}>
        For <span className="font-medium text-[#52525B]">{email}</span>
      </p>

      <div
        role="note"
        className="mt-5 bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] rounded-lg p-3.5 text-xs leading-relaxed flex items-start gap-2.5"
      >
        <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-[#B45309]" aria-hidden="true" />
        <p>
          Resetting your master password generates a new encryption key and{" "}
          <span className="font-semibold">permanently clears previously encrypted vault entries</span>.
          Because PassOP uses zero-knowledge encryption, old entries cannot be decrypted without your previous password.
        </p>
      </div>

      <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
        <div>
          <label
            htmlFor="reset-new-password"
            className="block text-sm font-medium text-[#18181B] mb-1.5"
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
              className="w-full pl-3.5 pr-10 py-2.5 text-sm bg-[#FAF9F6] border border-[#D6D3CB] text-[#18181B] placeholder:text-[#A1A1AA] rounded-lg focus:bg-white focus:border-[#18181B] focus:ring-2 focus:ring-[#18181B]/10 focus:outline-none transition-colors disabled:opacity-60"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Hide new master password" : "Show new master password"}
              title={showPassword ? "Hide password" : "Show password"}
              disabled={isSubmitting}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-[#71717A] hover:text-[#18181B] focus:outline-none focus:ring-2 focus:ring-[#18181B]/15 cursor-pointer"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>

          <div className="mt-2.5" aria-live="polite">
            <div className="grid grid-cols-4 gap-1.5" role="presentation">
              {[0, 1, 2, 3].map((segment) => (
                <span
                  key={segment}
                  className={`h-1.5 rounded-full transition-colors ${
                    segment < strength.filledBars ? strength.barColor : "bg-[#E5E3DC]"
                  }`}
                />
              ))}
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-2 text-xs">
              {password.length > 0 ? (
                <span className={`font-medium ${strength.textColor}`}>
                  {strength.label}
                  {typeof strength.entropy === "number" && strength.entropy > 0
                    ? ` · ${strength.entropy} bits`
                    : ""}
                </span>
              ) : (
                <span className="text-[#71717A]">Minimum 12 characters</span>
              )}
              {password.length > 0 && strength.feedback[0] && (
                <span className="text-[#71717A] truncate" title={strength.feedback[0]}>
                  {strength.feedback[0]}
                </span>
              )}
            </div>
          </div>
        </div>

        <div>
          <label
            htmlFor="reset-confirm-password"
            className="block text-sm font-medium text-[#18181B] mb-1.5"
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
              className={`w-full pl-3.5 pr-10 py-2.5 text-sm bg-[#FAF9F6] border text-[#18181B] placeholder:text-[#A1A1AA] rounded-lg focus:bg-white focus:ring-2 focus:outline-none transition-colors disabled:opacity-60 ${
                passwordsMismatch
                  ? "border-[#B91C1C] focus:border-[#B91C1C] focus:ring-[#B91C1C]/15"
                  : "border-[#D6D3CB] focus:border-[#18181B] focus:ring-[#18181B]/10"
              }`}
            />
            <button
              type="button"
              onClick={() => setShowConfirm((prev) => !prev)}
              aria-label={showConfirm ? "Hide confirm password" : "Show confirm password"}
              title={showConfirm ? "Hide password" : "Show password"}
              disabled={isSubmitting}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-[#71717A] hover:text-[#18181B] focus:outline-none focus:ring-2 focus:ring-[#18181B]/15 cursor-pointer"
            >
              {showConfirm ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
          {passwordsMismatch && (
            <p className="mt-1.5 text-xs text-[#B91C1C]" role="alert">
              Passwords do not match.
            </p>
          )}
        </div>

        <div className="flex items-start gap-2.5 pt-1">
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
            className="mt-0.5 h-4 w-4 shrink-0 rounded border-[#D6D3CB] text-[#18181B] accent-[#18181B] focus:ring-2 focus:ring-[#18181B]/15 cursor-pointer"
          />
          <label
            htmlFor="confirm-vault-wipe"
            className="text-xs text-[#52525B] leading-relaxed cursor-pointer select-none"
          >
            I understand this will reset my vault and clear existing encrypted entries
          </label>
        </div>

        {formError && (
          <p
            role="alert"
            className="text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2"
          >
            {formError}
          </p>
        )}

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm bg-[#18181B] hover:bg-[#27272A] text-white font-medium rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-[#18181B]/15 cursor-pointer"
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

      <div className="mt-5 pt-5 border-t border-[#E5E3DC] text-center">
        <button
          type="button"
          onClick={() => onDone?.()}
          disabled={isSubmitting}
          className="text-xs font-medium text-[#71717A] hover:text-[#18181B] transition-colors disabled:opacity-50 cursor-pointer"
        >
          Cancel and return to sign in
        </button>
      </div>
    </section>
  );
}
