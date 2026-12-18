import { useMemo, useState } from "react";
import { Eye, EyeOff, KeyRound, Loader2 } from "lucide-react";
import { toast } from "react-toastify";
import { useAuth } from "../context/AuthContext";
import { ApiError } from "../services/api";
import { evaluatePasswordStrength } from "../utils/crypto";

const MIN_PASSPHRASE_LENGTH = 12;

function getStrengthMeta(passphrase, rawStrength) {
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

  if (!passphrase) {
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

  const remainingChars = Math.max(0, MIN_PASSPHRASE_LENGTH - passphrase.length);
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
          : err?.message ||
            "Unable to create your encrypted vault. Please try again.";
      setFormError(message);
      toast.error(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section
      aria-labelledby="vault-setup-heading"
      className="w-full max-w-[420px] mx-auto bg-white dark:bg-[#1A2227] border border-[#D9E2E8] dark:border-[#2A353C] rounded-2xl shadow-[0_1px_2px_rgba(15,28,36,0.04),0_8px_24px_-10px_rgba(15,28,36,0.08)] dark:shadow-[0_12px_30px_-10px_rgba(0,0,0,0.48)] p-7 sm:p-8 transition-colors duration-200"
    >
      <div className="text-center mb-6">
        <div
          className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#E6F3F5] dark:bg-[#132B31] text-[#0E6B7B] dark:text-[#4BB6C6] mx-auto mb-4"
          aria-hidden="true"
        >
          <KeyRound className="h-5 w-5" />
        </div>
        <h1
          id="vault-setup-heading"
          className="text-2xl font-semibold tracking-tight text-[#0F1C24] dark:text-[#EDF3F6]"
        >
          Set vault passphrase
        </h1>
        <p className="mt-1.5 text-sm text-[#475A66] dark:text-[#9EB0BA]">
          Choose a local passphrase to encrypt your saved logins.
        </p>
        {user?.email && (
          <p
            className="mt-2 text-xs text-[#6D808C] dark:text-[#718591] truncate"
            title={user.email}
          >
            {user.email}
          </p>
        )}
      </div>

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="vault-passphrase"
            className="block text-[13px] font-medium text-[#354853] dark:text-[#DCE6EB]"
          >
            Passphrase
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
              className="h-11 w-full pl-3.5 pr-11 rounded-xl bg-[#F3F7F9] dark:bg-[#12181C] border border-[#C8D6DF] dark:border-[#313F48] text-sm text-[#0F1C24] dark:text-[#EDF3F6] placeholder:text-[#7F939F] dark:placeholder:text-[#657985] focus:bg-white dark:focus:bg-[#12181C] focus:border-[#0E6B7B] dark:focus:border-[#2390A1] focus:ring-3 focus:ring-[#0E6B7B]/15 dark:focus:ring-[#2390A1]/20 focus:outline-none transition-all disabled:opacity-60"
            />
            <button
              type="button"
              onClick={() => setShowPassphrase((prev) => !prev)}
              aria-label={
                showPassphrase
                  ? "Hide vault passphrase"
                  : "Show vault passphrase"
              }
              title={showPassphrase ? "Hide passphrase" : "Show passphrase"}
              disabled={isSubmitting}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[#6D808C] hover:text-[#0F1C24] dark:text-[#718591] dark:hover:text-[#EDF3F6] transition-colors focus:outline-none focus:ring-2 focus:ring-[#0E6B7B]/25 dark:focus:ring-[#2390A1]/25 cursor-pointer"
            >
              {showPassphrase ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>

          {passphrase.length > 0 ? (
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
                    : `${passphrase.length} characters`}
                </span>
              </div>
            </div>
          ) : (
            <p className="text-xs text-[#6D808C] dark:text-[#718591]">
              At least 12 characters · Never leaves your device
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="vault-passphrase-confirm"
            className="block text-[13px] font-medium text-[#354853] dark:text-[#DCE6EB]"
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
              placeholder="Re-enter your passphrase"
              disabled={isSubmitting}
              aria-invalid={passphrasesMismatch}
              className={`h-11 w-full pl-3.5 pr-11 rounded-xl bg-[#F3F7F9] dark:bg-[#12181C] border text-sm text-[#0F1C24] dark:text-[#EDF3F6] placeholder:text-[#7F939F] dark:placeholder:text-[#657985] focus:bg-white dark:focus:bg-[#12181C] focus:ring-3 focus:outline-none transition-all disabled:opacity-60 ${
                passphrasesMismatch
                  ? "border-red-400 dark:border-red-500/70 focus:border-red-500 focus:ring-red-500/15"
                  : "border-[#C8D6DF] dark:border-[#313F48] focus:border-[#0E6B7B] dark:focus:border-[#2390A1] focus:ring-[#0E6B7B]/15 dark:focus:ring-[#2390A1]/20"
              }`}
            />
            <button
              type="button"
              onClick={() => setShowConfirm((prev) => !prev)}
              aria-label={
                showConfirm
                  ? "Hide confirm passphrase"
                  : "Show confirm passphrase"
              }
              title={showConfirm ? "Hide passphrase" : "Show passphrase"}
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
          {passphrasesMismatch && (
            <p role="alert" className="text-xs text-red-600 dark:text-red-400">
              Passphrases do not match.
            </p>
          )}
        </div>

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
          className="mt-1 h-11 w-full bg-[#0E6B7B] hover:bg-[#0A5663] dark:bg-[#2390A1] dark:hover:bg-[#2BA2B5] text-white text-sm font-semibold rounded-xl shadow-xs transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-3 focus:ring-[#0E6B7B]/20 dark:focus:ring-[#2390A1]/25 inline-flex items-center justify-center gap-2"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Setting up vault…</span>
            </>
          ) : (
            "Continue to vault"
          )}
        </button>
      </form>

      <div className="mt-5 text-center">
        <button
          type="button"
          onClick={logout}
          disabled={isSubmitting}
          className="text-xs font-medium text-[#6D808C] hover:text-[#0F1C24] dark:text-[#718591] dark:hover:text-[#EDF3F6] transition-colors disabled:opacity-50 cursor-pointer"
        >
          Sign out
        </button>
      </div>
    </section>
  );
}
