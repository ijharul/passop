import { useEffect, useState } from "react";
import { AlertCircle, Eye, EyeOff, Loader2, Lock } from "lucide-react";
import { toast } from "react-toastify";
import { useAuth } from "../context/AuthContext";
import { ApiError } from "../services/api";

function getErrorMessage(err, fallback) {
  if (err instanceof ApiError && err.message) {
    return err.message;
  }
  if (err && typeof err.message === "string" && err.message.trim().length > 0) {
    return err.message;
  }
  return fallback;
}

function getCooldownForAttempts(attempts) {
  if (attempts >= 5) return 30;
  if (attempts === 4) return 15;
  if (attempts === 3) return 5;
  return 0;
}

export default function LockScreen() {
  const { user, unlockVault, logout } = useAuth();
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [unlocking, setUnlocking] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [errorMessage, setErrorMessage] = useState("");

  const isCoolingDown = cooldownSeconds > 0;

  useEffect(() => {
    if (!isCoolingDown) {
      return undefined;
    }
    const timerId = window.setInterval(() => {
      setCooldownSeconds((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timerId);
  }, [isCoolingDown]);

  const handleUnlock = async (e) => {
    e.preventDefault();
    if (unlocking || isCoolingDown || signingOut) {
      return;
    }

    if (!password) {
      setErrorMessage("Please enter your master password.");
      return;
    }

    setUnlocking(true);
    setErrorMessage("");

    try {
      const ok = await unlockVault(password);
      if (ok === true) {
        setPassword("");
        setFailedAttempts(0);
        setCooldownSeconds(0);
        setErrorMessage("");
        return;
      }

      const nextAttempts = failedAttempts + 1;
      setFailedAttempts(nextAttempts);
      const nextCooldown = getCooldownForAttempts(nextAttempts);
      if (nextCooldown > 0) {
        setCooldownSeconds(nextCooldown);
      }
      setErrorMessage("Incorrect master password. Please try again.");
    } catch (err) {
      const nextAttempts = failedAttempts + 1;
      setFailedAttempts(nextAttempts);
      const nextCooldown = getCooldownForAttempts(nextAttempts);
      if (nextCooldown > 0) {
        setCooldownSeconds(nextCooldown);
      }
      const message = getErrorMessage(
        err,
        "Unable to unlock vault. Please check your master password and try again.",
      );
      setErrorMessage(message);
      if (err instanceof ApiError) {
        toast.error(message);
      }
    } finally {
      setUnlocking(false);
    }
  };

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await logout();
    } catch (err) {
      toast.error(
        getErrorMessage(err, "Unable to sign out right now. Please try again."),
      );
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <section
      aria-labelledby="lock-screen-heading"
      className="w-full max-w-[420px] mx-auto bg-white dark:bg-[#1A2227] border border-[#D9E2E8] dark:border-[#2A353C] rounded-2xl shadow-[0_1px_2px_rgba(15,28,36,0.04),0_8px_24px_-10px_rgba(15,28,36,0.08)] dark:shadow-[0_12px_30px_-10px_rgba(0,0,0,0.48)] p-7 sm:p-8 transition-colors duration-200"
    >
      <div className="text-center mb-7">
        <div
          className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#E6F3F5] dark:bg-[#132B31] text-[#0E6B7B] dark:text-[#4BB6C6] mx-auto mb-4"
          aria-hidden="true"
        >
          <Lock className="h-5 w-5" />
        </div>
        <h1
          id="lock-screen-heading"
          className="text-2xl font-semibold tracking-tight text-[#0F1C24] dark:text-[#EDF3F6]"
        >
          Vault locked
        </h1>
        {user?.email && (
          <p
            className="mt-1.5 text-sm text-[#475A66] dark:text-[#9EB0BA] truncate"
            title={user.email}
          >
            {user.email}
          </p>
        )}
      </div>

      <form onSubmit={handleUnlock} className="space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="lock-password"
            className="block text-[13px] font-medium text-[#354853] dark:text-[#DCE6EB]"
          >
            Master password
          </label>
          <div className="relative">
            <input
              id="lock-password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              autoFocus
              required
              placeholder="Enter your master password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (errorMessage) {
                  setErrorMessage("");
                }
              }}
              disabled={unlocking || isCoolingDown || signingOut}
              aria-invalid={Boolean(errorMessage) || isCoolingDown}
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
        </div>

        {isCoolingDown ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl bg-amber-50/90 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/25 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200"
          >
            <AlertCircle
              className="h-4 w-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400"
              aria-hidden="true"
            />
            <p className="leading-relaxed">
              Too many failed attempts. Try again in{" "}
              <span className="font-semibold tabular-nums">
                {cooldownSeconds}s
              </span>
              .
            </p>
          </div>
        ) : errorMessage ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/25 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300"
          >
            <AlertCircle
              className="h-4 w-4 shrink-0 mt-0.5 text-red-600 dark:text-red-400"
              aria-hidden="true"
            />
            <p className="leading-relaxed">{errorMessage}</p>
          </div>
        ) : null}

        <button
          type="submit"
          disabled={unlocking || isCoolingDown || signingOut}
          className="mt-1 h-11 w-full bg-[#0E6B7B] hover:bg-[#0A5663] dark:bg-[#2390A1] dark:hover:bg-[#2BA2B5] text-white text-sm font-semibold rounded-xl shadow-xs transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-3 focus:ring-[#0E6B7B]/20 dark:focus:ring-[#2390A1]/25 inline-flex items-center justify-center gap-2"
        >
          {isCoolingDown ? (
            <span className="tabular-nums">
              Try again in {cooldownSeconds}s
            </span>
          ) : unlocking ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Unlocking…</span>
            </>
          ) : (
            "Unlock"
          )}
        </button>
      </form>

      <div className="mt-5 text-center">
        <button
          type="button"
          onClick={handleSignOut}
          disabled={signingOut}
          className="text-xs font-medium text-[#6D808C] hover:text-[#0F1C24] dark:text-[#718591] dark:hover:text-[#EDF3F6] transition-colors disabled:opacity-50 cursor-pointer"
        >
          {signingOut ? "Signing out…" : "Sign out"}
        </button>
      </div>
    </section>
  );
}
