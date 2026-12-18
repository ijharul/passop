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
      className="w-full max-w-[420px] mx-auto bg-white dark:bg-[#211F1C] border border-[#E5DFD5] dark:border-[#33302B] rounded-2xl shadow-[0_1px_2px_rgba(28,25,23,0.04),0_8px_24px_-10px_rgba(28,25,23,0.08)] dark:shadow-[0_12px_30px_-10px_rgba(0,0,0,0.45)] p-7 sm:p-8 transition-colors duration-200"
    >
      <div className="text-center mb-7">
        <div
          className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#FBF0EB] dark:bg-[#E06B44]/15 text-[#C9542D] dark:text-[#EB825E] mx-auto mb-4"
          aria-hidden="true"
        >
          <Lock className="h-5 w-5" />
        </div>
        <h1
          id="lock-screen-heading"
          className="text-2xl font-semibold tracking-tight text-[#1C1917] dark:text-[#F5F2EC]"
        >
          Vault locked
        </h1>
        {user?.email && (
          <p
            className="mt-1.5 text-sm text-[#57534E] dark:text-[#B5AFA6] truncate"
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
            className="block text-[13px] font-medium text-[#44403C] dark:text-[#E7E2DA]"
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
              className="h-11 w-full pl-3.5 pr-11 rounded-xl bg-[#FAF8F4] dark:bg-[#171614] border border-[#DBD4C8] dark:border-[#3A3630] text-sm text-[#1C1917] dark:text-[#F5F2EC] placeholder:text-[#9A9185] dark:placeholder:text-[#787168] focus:bg-white dark:focus:bg-[#171614] focus:border-[#C9542D] dark:focus:border-[#E06B44] focus:ring-3 focus:ring-[#C9542D]/15 dark:focus:ring-[#E06B44]/20 focus:outline-none transition-all disabled:opacity-60"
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
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[#78716C] hover:text-[#1C1917] dark:text-[#857F76] dark:hover:text-[#F5F2EC] transition-colors focus:outline-none focus:ring-2 focus:ring-[#C9542D]/25 dark:focus:ring-[#E06B44]/25 cursor-pointer"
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
            className="flex items-start gap-2 rounded-xl bg-[#FDF6E7] dark:bg-amber-500/10 border border-[#F0D9A8] dark:border-amber-500/20 px-3.5 py-2.5 text-xs text-[#8A5A12] dark:text-amber-200"
          >
            <AlertCircle
              className="h-4 w-4 shrink-0 mt-0.5 text-[#B7791F] dark:text-amber-400"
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
            className="flex items-start gap-2 rounded-xl bg-[#FDF2F2] dark:bg-red-500/10 border border-[#F3CBCB] dark:border-red-500/20 px-3.5 py-2.5 text-xs text-[#B42318] dark:text-red-300"
          >
            <AlertCircle
              className="h-4 w-4 shrink-0 mt-0.5 text-[#D92D20] dark:text-red-400"
              aria-hidden="true"
            />
            <p className="leading-relaxed">{errorMessage}</p>
          </div>
        ) : null}

        <button
          type="submit"
          disabled={unlocking || isCoolingDown || signingOut}
          className="mt-1 h-11 w-full bg-[#C9542D] hover:bg-[#B04623] dark:bg-[#E06B44] dark:hover:bg-[#EA7E59] text-white text-sm font-semibold rounded-xl shadow-xs transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-3 focus:ring-[#C9542D]/20 dark:focus:ring-[#E06B44]/25 inline-flex items-center justify-center gap-2"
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
          className="text-xs font-medium text-[#78716C] hover:text-[#1C1917] dark:text-[#857F76] dark:hover:text-[#F5F2EC] transition-colors disabled:opacity-50 cursor-pointer"
        >
          {signingOut ? "Signing out…" : "Sign out"}
        </button>
      </div>
    </section>
  );
}
