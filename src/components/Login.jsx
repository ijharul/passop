import { useState } from "react";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { GoogleLogin } from "@react-oauth/google";
import { toast } from "react-toastify";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import { ApiError } from "../services/api";
import AuthLayout from "./AuthLayout";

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
  const { isDark } = useTheme();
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
    <AuthLayout
      headline="Welcome back to your vault."
      subheadline="Unlock your encrypted credentials locally in seconds."
    >
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-[#F0F6FC]">
          Sign in to VaultX
        </h1>
        <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
          Decrypt your vault locally on this device.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="login-email"
            className="block text-sm font-medium text-slate-800 dark:text-slate-200"
          >
            Email address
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
            className="w-full px-3.5 py-2.5 text-sm bg-slate-50/80 dark:bg-[#0D1117] border border-slate-300 dark:border-[#30363D] text-slate-900 dark:text-[#F0F6FC] placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-xl focus:bg-white dark:focus:bg-[#0D1117] focus:border-blue-600 dark:focus:border-blue-500 focus:ring-3 focus:ring-blue-600/15 dark:focus:ring-blue-500/20 focus:outline-none transition-colors disabled:opacity-60"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="login-password"
              className="block text-sm font-medium text-slate-800 dark:text-slate-200"
            >
              Master password
            </label>
            <button
              type="button"
              onClick={() => setView?.("forgot-password")}
              disabled={isBusy}
              className="text-xs font-medium text-blue-700 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-300 transition-colors cursor-pointer disabled:opacity-50"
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

        <button
          type="submit"
          disabled={isBusy}
          className="w-full py-2.5 px-4 bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-semibold rounded-xl shadow-sm transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-3 focus:ring-blue-600/25 dark:focus:ring-blue-500/30 flex items-center justify-center gap-2"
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
            <div className="flex-grow border-t border-slate-200 dark:border-[#2A313C]" />
            <span className="mx-3 text-xs font-medium text-slate-500 dark:text-slate-400">
              or continue with
            </span>
            <div className="flex-grow border-t border-slate-200 dark:border-[#2A313C]" />
          </div>

          <div
            className={`flex justify-center ${isBusy ? "pointer-events-none opacity-60" : ""}`}
          >
            <GoogleLogin
              key={isDark ? "dark" : "light"}
              theme={isDark ? "filled_black" : "outline"}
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

      <div className="mt-6 pt-5 border-t border-slate-200 dark:border-[#2A313C] text-center">
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Don&apos;t have an account?{" "}
          <button
            type="button"
            onClick={() => setView?.("signup")}
            disabled={isBusy}
            className="font-semibold text-blue-700 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-300 transition-colors cursor-pointer disabled:opacity-50"
          >
            Create an account
          </button>
        </p>
      </div>
    </AuthLayout>
  );
}
