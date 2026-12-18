import { useMemo, useState } from "react";
import { Eye, EyeOff, Loader2, LogOut, ShieldCheck } from "lucide-react";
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
  const entropy = rawStrength?.entropyBits ?? rawStrength?.entropy ?? null;
  const feedback = Array.isArray(rawStrength?.feedback)
    ? rawStrength.feedback.filter(
        (item) => typeof item === "string" && item.trim().length > 0,
      )
    : typeof rawStrength?.feedback === "string" &&
        rawStrength.feedback.trim().length > 0
      ? [rawStrength.feedback.trim()]
      : [];

  if (!passphrase) {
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
        id="vault-setup-heading"
        className="text-xl font-bold tracking-tight text-slate-900 dark:text-[#F0F6FC]"
      >
        Set your Vault Passphrase
      </h1>
      <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
        Your Google account handles sign-in, while this local passphrase
        encrypts your saved logins before they leave your browser.
      </p>

      {user?.email && (
        <div className="mt-4 inline-flex items-center gap-2 max-w-full px-3 py-1.5 rounded-full bg-slate-100/80 dark:bg-[#0D1117] border border-slate-200/90 dark:border-[#30363D] text-xs text-slate-600 dark:text-slate-300">
          <span
            className="h-1.5 w-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400 shrink-0"
            aria-hidden="true"
          />
          <span className="truncate" title={user.email}>
            Signed in as{" "}
            <span className="font-semibold text-slate-900 dark:text-[#F0F6FC]">
              {user.email}
            </span>
          </span>
        </div>
      )}

      <div className="mt-4 bg-slate-50 dark:bg-[#0D1117]/80 border border-slate-200/90 dark:border-[#2A313C] rounded-xl p-3.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed flex items-start gap-2.5">
        <ShieldCheck
          className="h-4 w-4 shrink-0 mt-0.5 text-blue-700 dark:text-blue-400"
          aria-hidden="true"
        />
        <p>
          Your passphrase never leaves this device. Choose one you will
          remember—we cannot recover it for you.
        </p>
      </div>

      <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="vault-passphrase"
            className="block text-sm font-medium text-slate-800 dark:text-slate-200"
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
              className="w-full pl-3.5 pr-10 py-2.5 text-sm bg-slate-50/80 dark:bg-[#0D1117] border border-slate-300 dark:border-[#30363D] text-slate-900 dark:text-[#F0F6FC] placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-xl focus:bg-white dark:focus:bg-[#0D1117] focus:border-blue-600 dark:focus:border-blue-500 focus:ring-3 focus:ring-blue-600/15 dark:focus:ring-blue-500/20 focus:outline-none transition-colors disabled:opacity-60"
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
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 transition-colors focus:outline-none focus:ring-2 focus:ring-blue-600/20 cursor-pointer"
            >
              {showPassphrase ? (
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
              {passphrase.length > 0 ? (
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
              {passphrase.length > 0 && strength.feedback[0] && (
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
            htmlFor="vault-passphrase-confirm"
            className="block text-sm font-medium text-slate-800 dark:text-slate-200"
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
              className={`w-full pl-3.5 pr-10 py-2.5 text-sm bg-slate-50/80 dark:bg-[#0D1117] border text-slate-900 dark:text-[#F0F6FC] placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-xl focus:bg-white dark:focus:bg-[#0D1117] focus:ring-3 focus:outline-none transition-colors disabled:opacity-60 ${
                passphrasesMismatch
                  ? "border-red-500 dark:border-red-500/80 focus:border-red-600 dark:focus:border-red-400 focus:ring-red-600/15 dark:focus:ring-red-500/20"
                  : "border-slate-300 dark:border-[#30363D] focus:border-blue-600 dark:focus:border-blue-500 focus:ring-blue-600/15 dark:focus:ring-blue-500/20"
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
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 transition-colors focus:outline-none focus:ring-2 focus:ring-blue-600/20 cursor-pointer"
            >
              {showConfirm ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
          {passphrasesMismatch && (
            <p
              className="mt-1.5 text-xs text-red-700 dark:text-red-400"
              role="alert"
            >
              Passphrases do not match.
            </p>
          )}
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
              <span>Encrypting vault...</span>
            </>
          ) : (
            <span>Create encrypted vault</span>
          )}
        </button>
      </form>

      <div className="mt-6 pt-5 border-t border-slate-200 dark:border-[#2A313C] flex items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
        <span>Wrong account?</span>
        <button
          type="button"
          onClick={logout}
          disabled={isSubmitting}
          className="inline-flex items-center gap-1.5 font-medium text-slate-700 hover:text-slate-900 dark:text-slate-300 dark:hover:text-[#F0F6FC] transition-colors disabled:opacity-50 cursor-pointer"
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Sign out</span>
        </button>
      </div>
    </section>
  );
}
