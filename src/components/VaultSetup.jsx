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
      className="w-full max-w-[420px] mx-auto bg-white/95 dark:bg-[#111827]/95 backdrop-blur-sm border border-slate-200/80 dark:border-white/[0.08] rounded-3xl shadow-[0_8px_30px_rgb(15,23,42,0.06)] dark:shadow-[0_12px_36px_rgb(0,0,0,0.45)] p-7 sm:p-8 transition-colors duration-200"
    >
      <div className="text-center mb-6">
        <div
          className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 mx-auto mb-4"
          aria-hidden="true"
        >
          <KeyRound className="h-5 w-5" />
        </div>
        <h1
          id="vault-setup-heading"
          className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50"
        >
          Set vault passphrase
        </h1>
        <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
          Choose a local passphrase to encrypt your saved logins.
        </p>
        {user?.email && (
          <p
            className="mt-2 text-xs text-slate-400 dark:text-slate-500 truncate"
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
            className="block text-[13px] font-medium text-slate-700 dark:text-slate-300"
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
              className="h-11 w-full pl-3.5 pr-11 rounded-xl bg-slate-50/80 dark:bg-[#0B0F1A]/80 border border-slate-200 dark:border-white/[0.1] text-sm text-slate-900 dark:text-slate-50 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:bg-white dark:focus:bg-[#0B0F1A] focus:border-indigo-500 focus:ring-3 focus:ring-indigo-500/15 focus:outline-none transition-all disabled:opacity-60"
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
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-200 transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500/25 cursor-pointer"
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
                    : `${passphrase.length} characters`}
                </span>
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-400 dark:text-slate-500">
              At least 12 characters · Never leaves your device
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="vault-passphrase-confirm"
            className="block text-[13px] font-medium text-slate-700 dark:text-slate-300"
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
              className={`h-11 w-full pl-3.5 pr-11 rounded-xl bg-slate-50/80 dark:bg-[#0B0F1A]/80 border text-sm text-slate-900 dark:text-slate-50 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:bg-white dark:focus:bg-[#0B0F1A] focus:ring-3 focus:outline-none transition-all disabled:opacity-60 ${
                passphrasesMismatch
                  ? "border-red-400 dark:border-red-500/70 focus:border-red-500 focus:ring-red-500/15"
                  : "border-slate-200 dark:border-white/[0.1] focus:border-indigo-500 focus:ring-indigo-500/15"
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
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-200 transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500/25 cursor-pointer"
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
            className="text-xs text-red-600 dark:text-red-300 bg-red-50/90 dark:bg-red-500/10 border border-red-200/80 dark:border-red-500/20 rounded-xl px-3.5 py-2.5"
          >
            {formError}
          </p>
        )}

        <button
          type="submit"
          disabled={isSubmitting}
          className="mt-1 h-11 w-full bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white text-sm font-semibold rounded-xl shadow-[0_1px_2px_rgba(79,70,229,0.25)] transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-3 focus:ring-indigo-500/25 inline-flex items-center justify-center gap-2"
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
          className="text-xs font-medium text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-200 transition-colors disabled:opacity-50 cursor-pointer"
        >
          Sign out
        </button>
      </div>
    </section>
  );
}
