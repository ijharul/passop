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
    <div className="fade-in w-full max-w-[420px] mx-auto bg-white border border-[#E5E3DC] rounded-xl shadow-[0_1px_2px_rgba(24,24,27,0.04)] p-6 sm:p-8">
      <div className="text-center mb-6">
        <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#FAF9F6] border border-[#E5E3DC] text-[#18181B] mb-4">
          <Lock className="h-5 w-5" aria-hidden="true" />
        </div>
        <h1 className="text-xl font-semibold tracking-tight text-[#18181B]">
          Vault locked
        </h1>
        <p className="mt-1 text-sm text-[#71717A]">
          Enter your master password to decrypt your vault.
        </p>
        {user?.email && (
          <div className="mt-3 inline-flex max-w-full items-center rounded-full bg-[#FAF9F6] border border-[#E5E3DC] px-3 py-1 text-xs font-medium text-[#52525B]">
            <span className="truncate">{user.email}</span>
          </div>
        )}
      </div>

      <form onSubmit={handleUnlock} className="space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="lock-password"
            className="block text-sm font-medium text-[#18181B]"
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
              className="w-full pl-3.5 pr-10 py-2.5 text-sm bg-[#FAF9F6] border border-[#D6D3CB] text-[#18181B] placeholder:text-[#A1A1AA] rounded-lg focus:bg-white focus:border-[#18181B] focus:ring-2 focus:ring-[#18181B]/10 focus:outline-none transition-colors disabled:opacity-60"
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
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-[#71717A] hover:text-[#18181B] transition-colors focus:outline-none focus:ring-2 focus:ring-[#18181B]/15"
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
            className="flex items-start gap-2 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] px-3 py-2.5 text-xs text-[#B45309]"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
            <p className="leading-relaxed">
              Too many incorrect attempts. Please wait{" "}
              <span className="font-medium tabular-nums">
                {cooldownSeconds}s
              </span>{" "}
              before trying again.
            </p>
          </div>
        ) : errorMessage ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg bg-[#FEF2F2] border border-[#FECACA] px-3 py-2.5 text-xs text-[#B91C1C]"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
            <p className="leading-relaxed">{errorMessage}</p>
          </div>
        ) : null}

        <button
          type="submit"
          disabled={unlocking || isCoolingDown || signingOut}
          className="w-full py-2.5 px-4 bg-[#18181B] hover:bg-[#27272A] text-white text-sm font-medium rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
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

      <div className="mt-6 pt-5 border-t border-[#E5E3DC]">
        <button
          type="button"
          onClick={handleSignOut}
          disabled={signingOut}
          className="w-full py-2 px-4 bg-white hover:bg-[#FAF9F6] text-[#18181B] border border-[#D6D3CB] text-sm font-medium rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
        >
          <LogOut className="h-4 w-4 text-[#52525B]" aria-hidden="true" />
          <span>{signingOut ? "Signing out..." : "Sign out"}</span>
        </button>
      </div>
    </div>
  );
}
