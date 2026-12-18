import { useState } from "react";
import { Eye, EyeOff, KeyRound, Loader2 } from "lucide-react";
import { GoogleLogin } from "@react-oauth/google";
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

export default function Login({ setView }) {
  const { loginWithPassword, loginWithGoogle } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const hasGoogleClient = Boolean(import.meta.env.VITE_GOOGLE_CLIENT_ID);
  const isBusy = submitting || googleLoading;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isBusy) return;

    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !password) {
      toast.error("Please enter your email and master password.");
      return;
    }

    setSubmitting(true);
    try {
      await loginWithPassword(normalizedEmail, password);
    } catch (err) {
      toast.error(
        getErrorMessage(
          err,
          "Unable to sign in. Please check your credentials and try again.",
        ),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSuccess = async (credentialResponse) => {
    const credential = credentialResponse?.credential;
    if (!credential) {
      toast.error("Google sign-in did not return a valid credential.");
      return;
    }
    if (isBusy) return;

    setGoogleLoading(true);
    try {
      await loginWithGoogle(credential);
    } catch (err) {
      toast.error(
        getErrorMessage(err, "Google sign-in failed. Please try again."),
      );
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <div className="fade-in w-full max-w-[420px] mx-auto bg-white border border-[#E5E3DC] rounded-xl shadow-[0_1px_2px_rgba(24,24,27,0.04)] p-6 sm:p-8">
      <div className="mb-6">
        <div className="flex items-center gap-2.5 mb-5">
          <div className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[#18181B] text-white">
            <KeyRound className="h-4.5 w-4.5" aria-hidden="true" />
          </div>
          <span className="text-base font-semibold tracking-tight text-[#18181B]">
            VaultX
          </span>
        </div>
        <h1 className="text-xl font-semibold tracking-tight text-[#18181B]">
          Sign in to VaultX
        </h1>
        <p className="mt-1 text-sm text-[#71717A]">
          Decrypt your vault locally on this device.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="login-email"
            className="block text-sm font-medium text-[#18181B]"
          >
            Email
          </label>
          <input
            id="login-email"
            name="email"
            type="email"
            autoComplete="email"
            required
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={isBusy}
            className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-[#D6D3CB] text-[#18181B] placeholder:text-[#A1A1AA] rounded-lg focus:bg-white focus:border-[#18181B] focus:ring-2 focus:ring-[#18181B]/10 focus:outline-none transition-colors disabled:opacity-60"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="login-password"
              className="block text-sm font-medium text-[#18181B]"
            >
              Master password
            </label>
            <button
              type="button"
              onClick={() => setView?.("forgot-password")}
              disabled={isBusy}
              className="text-xs font-medium text-[#2563EB] hover:text-[#1D4ED8] transition-colors disabled:opacity-50"
            >
              Forgot password?
            </button>
          </div>
          <div className="relative">
            <input
              id="login-password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              required
              placeholder="Enter your master password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={isBusy}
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

        <button
          type="submit"
          disabled={isBusy}
          className="w-full py-2.5 px-4 bg-[#18181B] hover:bg-[#27272A] text-white text-sm font-medium rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
        >
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Unlocking vault...</span>
            </>
          ) : (
            "Sign in"
          )}
        </button>
      </form>

      {hasGoogleClient && (
        <>
          <div className="relative my-6 flex items-center">
            <div className="flex-grow border-t border-[#E5E3DC]" />
            <span className="mx-3 text-xs font-medium text-[#71717A]">or</span>
            <div className="flex-grow border-t border-[#E5E3DC]" />
          </div>

          <div
            className={`flex justify-center ${isBusy ? "pointer-events-none opacity-60" : ""}`}
          >
            <GoogleLogin
              theme="outline"
              shape="rectangular"
              text="continue_with"
              onSuccess={handleGoogleSuccess}
              onError={() =>
                toast.error("Google sign-in failed. Please try again.")
              }
            />
          </div>
        </>
      )}

      <div className="mt-6 pt-5 border-t border-[#E5E3DC] text-center">
        <p className="text-sm text-[#52525B]">
          Don&apos;t have an account?{" "}
          <button
            type="button"
            onClick={() => setView?.("signup")}
            disabled={isBusy}
            className="font-medium text-[#2563EB] hover:text-[#1D4ED8] transition-colors disabled:opacity-50"
          >
            Create an account
          </button>
        </p>
      </div>
    </div>
  );
}
