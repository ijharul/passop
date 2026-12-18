import { useMemo, useState } from "react";
import { Eye, EyeOff, KeyRound, Loader2, LogOut, ShieldCheck } from "lucide-react";
import { toast } from "react-toastify";
import { useAuth } from "../context/AuthContext";
import { ApiError } from "../services/api";
import { evaluatePasswordStrength } from "../utils/crypto";

const MIN_PASSPHRASE_LENGTH = 12;

function getStrengthMeta(passphrase, rawStrength) {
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

  if (!passphrase) {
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

export default function VaultSetup() {
  const { user, completeVaultSetup, logout } = useAuth();

  const [passphrase, setPassphrase] = useState("");
  const [confirmPassphrase, setConfirmPassphrase] = useState("");
  const [showPassphrase, setShowPassphrase] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  const strength = useMemo(() => {
    const evaluated = passphrase ? evaluatePasswordStrength(passphrase) : null;
    return getStrengthMeta(passphrase, evaluated);
  }, [passphrase]);

  const passphrasesMismatch =
    confirmPassphrase.length > 0 && passphrase !== confirmPassphrase;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError("");

    if (passphrase.length < MIN_PASSPHRASE_LENGTH) {
      const msg = `Vault passphrase must be at least ${MIN_PASSPHRASE_LENGTH} characters long.`;
      setFormError(msg);
      toast.error(msg);
      return;
    }

    if (passphrase !== confirmPassphrase) {
      const msg = "Passphrases do not match.";
      setFormError(msg);
      toast.error(msg);
      return;
    }

    setIsSubmitting(true);
    try {
      await completeVaultSetup(passphrase);
      toast.success("Encrypted vault created.");
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : err?.message || "Unable to create your encrypted vault. Please try again.";
      setFormError(message);
      toast.error(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section
      aria-labelledby="vault-setup-heading"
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
        id="vault-setup-heading"
        className="text-xl font-semibold tracking-tight text-[#18181B]"
      >
        Set your Vault Passphrase
      </h1>
      <p className="mt-1.5 text-sm text-[#52525B] leading-relaxed">
        Your Google account handles sign-in, while this local passphrase encrypts your saved logins before they leave your browser.
      </p>

      {user?.email && (
        <div className="mt-4 inline-flex items-center gap-2 max-w-full px-3 py-1.5 rounded-full bg-[#FAF9F6] border border-[#E5E3DC] text-xs text-[#52525B]">
          <span
            className="h-1.5 w-1.5 rounded-full bg-[#15803D] shrink-0"
            aria-hidden="true"
          />
          <span className="truncate" title={user.email}>
            Signed in as <span className="font-medium text-[#18181B]">{user.email}</span>
          </span>
        </div>
      )}

      <div className="mt-4 bg-[#FAF9F6] border border-[#E5E3DC] rounded-lg p-3 text-xs text-[#52525B] leading-relaxed flex items-start gap-2.5">
        <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5 text-[#52525B]" aria-hidden="true" />
        <p>
          Your passphrase never leaves this device. Choose one you will remember—we cannot recover it for you.
        </p>
      </div>

      <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
        <div>
          <label
            htmlFor="vault-passphrase"
            className="block text-sm font-medium text-[#18181B] mb-1.5"
          >
            Vault passphrase
          </label>
          <div className="relative">
            <input
              id="vault-passphrase"
              name="vaultPassphrase"
              type={showPassphrase ? "text" : "password"}
              autoComplete="new-password"
              required
              minLength={MIN_PASSPHRASE_LENGTH}
              value={passphrase}
              onChange={(e) => {
                setPassphrase(e.target.value);
                if (formError) setFormError("");
              }}
              placeholder="At least 12 characters"
              disabled={isSubmitting}
              className="w-full pl-3.5 pr-10 py-2.5 text-sm bg-[#FAF9F6] border border-[#D6D3CB] text-[#18181B] placeholder:text-[#A1A1AA] rounded-lg focus:bg-white focus:border-[#18181B] focus:ring-2 focus:ring-[#18181B]/10 focus:outline-none transition-colors disabled:opacity-60"
            />
            <button
              type="button"
              onClick={() => setShowPassphrase((prev) => !prev)}
              aria-label={showPassphrase ? "Hide vault passphrase" : "Show vault passphrase"}
              title={showPassphrase ? "Hide passphrase" : "Show passphrase"}
              disabled={isSubmitting}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-[#71717A] hover:text-[#18181B] focus:outline-none focus:ring-2 focus:ring-[#18181B]/15 cursor-pointer"
            >
              {showPassphrase ? (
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
              {passphrase.length > 0 ? (
                <span className={`font-medium ${strength.textColor}`}>
                  {strength.label}
                  {typeof strength.entropy === "number" && strength.entropy > 0
                    ? ` · ${strength.entropy} bits`
                    : ""}
                </span>
              ) : (
                <span className="text-[#71717A]">Minimum 12 characters</span>
              )}
              {passphrase.length > 0 && strength.feedback[0] && (
                <span className="text-[#71717A] truncate" title={strength.feedback[0]}>
                  {strength.feedback[0]}
                </span>
              )}
            </div>
          </div>
        </div>

        <div>
          <label
            htmlFor="vault-passphrase-confirm"
            className="block text-sm font-medium text-[#18181B] mb-1.5"
          >
            Confirm passphrase
          </label>
          <div className="relative">
            <input
              id="vault-passphrase-confirm"
              name="confirmVaultPassphrase"
              type={showConfirm ? "text" : "password"}
              autoComplete="new-password"
              required
              value={confirmPassphrase}
              onChange={(e) => {
                setConfirmPassphrase(e.target.value);
                if (formError) setFormError("");
              }}
              placeholder="Re-enter your vault passphrase"
              disabled={isSubmitting}
              aria-invalid={passphrasesMismatch}
              className={`w-full pl-3.5 pr-10 py-2.5 text-sm bg-[#FAF9F6] border text-[#18181B] placeholder:text-[#A1A1AA] rounded-lg focus:bg-white focus:ring-2 focus:outline-none transition-colors disabled:opacity-60 ${
                passphrasesMismatch
                  ? "border-[#B91C1C] focus:border-[#B91C1C] focus:ring-[#B91C1C]/15"
                  : "border-[#D6D3CB] focus:border-[#18181B] focus:ring-[#18181B]/10"
              }`}
            />
            <button
              type="button"
              onClick={() => setShowConfirm((prev) => !prev)}
              aria-label={showConfirm ? "Hide confirm passphrase" : "Show confirm passphrase"}
              title={showConfirm ? "Hide passphrase" : "Show passphrase"}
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
          {passphrasesMismatch && (
            <p className="mt-1.5 text-xs text-[#B91C1C]" role="alert">
              Passphrases do not match.
            </p>
          )}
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
              <span>Encrypting vault...</span>
            </>
          ) : (
            <span>Create encrypted vault</span>
          )}
        </button>
      </form>

      <div className="mt-5 pt-5 border-t border-[#E5E3DC] flex items-center justify-between gap-3 text-xs text-[#71717A]">
        <span>Wrong account?</span>
        <button
          type="button"
          onClick={logout}
          disabled={isSubmitting}
          className="inline-flex items-center gap-1.5 font-medium text-[#52525B] hover:text-[#18181B] transition-colors disabled:opacity-50 cursor-pointer"
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Sign out</span>
        </button>
      </div>
    </section>
  );
}
