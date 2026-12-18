import { useEffect, useState } from "react";
import { AlertCircle, Eye, EyeOff, Loader2, Lock, LogOut } from "lucide-react";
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
      className="fade-in w-full max-w-[440px] mx-auto bg-white dark:bg-[#161B22] border border-slate-200/90 dark:border-[#2A313C] rounded-2xl shadow-[0_1px_3px_rgba(15,23,42,0.06),0_12px_32px_-12px_rgba(15,23,42,0.10)] dark:shadow-[0_12px_32px_-12px_rgba(0,0,0,0.5)] p-6 sm:p-8"
    >
      <div className="text-center mb-6">
        <div className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200/90 dark:border-blue-800/60 text-blue-700 dark:text-blue-400 mb-4">
          <Lock className="h-5 w-5" aria-hidden="true" />
        </div>
        <h1
          id="lock-screen-heading"
          className="text-xl font-bold tracking-tight text-slate-900 dark:text-[#F0F6FC]"
        >
          Vault locked
        </h1>
        <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
          Enter your master password to decrypt your vault.
        </p>
        {user?.email && (
          <div className="mt-3.5 inline-flex max-w-full items-center gap-2 rounded-full bg-slate-100/80 dark:bg-[#0D1117] border border-slate-200/90 dark:border-[#30363D] px-3 py-1 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span
              className="h-1.5 w-1.5 rounded-full bg-blue-700 dark:bg-blue-400 shrink-0"
              aria-hidden="true"
            />
            <span className="truncate" title={user.email}>
              {user.email}
            </span>
          </div>
        )}
      </div>

      <form onSubmit={handleUnlock} className="space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="lock-password"
            className="block text-sm font-medium text-slate-800 dark:text-slate-200"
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
              className="w-full pl-3.5 pr-10 py-2.5 text-sm bg-slate-50/80 dark:bg-[#0D1117] border border-slate-300 dark:border-[#30363D] text-slate-900 dark:text-[#F0F6FC] placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-xl focus:bg-white dark:focus:bg-[#0D1117] focus:border-blue-600 dark:focus:border-blue-500 focus:ring-3 focus:ring-blue-600/15 dark:focus:ring-blue-500/20 focus:outline-none transition-colors disabled:opacity-60"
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
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 transition-colors focus:outline-none focus:ring-2 focus:ring-blue-600/20 cursor-pointer"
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
            className="flex items-start gap-2 rounded-xl bg-amber-50/90 dark:bg-amber-950/35 border border-amber-300/80 dark:border-amber-700/50 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200"
          >
            <AlertCircle
              className="h-4 w-4 shrink-0 mt-0.5 text-amber-700 dark:text-amber-400"
              aria-hidden="true"
            />
            <p className="leading-relaxed">
              Too many incorrect attempts. Please wait{" "}
              <span className="font-semibold tabular-nums">
                {cooldownSeconds}s
              </span>{" "}
              before trying again.
            </p>
          </div>
        ) : errorMessage ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl bg-red-50 dark:bg-red-950/35 border border-red-200 dark:border-red-800/50 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300"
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
          className="w-full py-2.5 px-4 bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-semibold rounded-xl shadow-sm transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-3 focus:ring-blue-600/25 dark:focus:ring-blue-500/30 flex items-center justify-center gap-2"
        >
          {isCoolingDown ? (
            <span className="tabular-nums">
              Try again in {cooldownSeconds}s
            </span>
          ) : unlocking ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Unlocking...</span>
            </>
          ) : (
            "Unlock vault"
          )}
        </button>
      </form>

      <div className="mt-6 pt-5 border-t border-slate-200 dark:border-[#2A313C]">
        <button
          type="button"
          onClick={handleSignOut}
          disabled={signingOut}
          className="w-full py-2.5 px-4 bg-white hover:bg-slate-50 dark:bg-[#21262D] dark:hover:bg-[#2A313C] text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-[#30363D] text-sm font-medium rounded-xl transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-3 focus:ring-slate-400/20 flex items-center justify-center gap-2"
        >
          <LogOut
            className="h-4 w-4 text-slate-500 dark:text-slate-400"
            aria-hidden="true"
          />
          <span>{signingOut ? "Signing out..." : "Sign out"}</span>
        </button>
      </div>
    </section>
  );
}
