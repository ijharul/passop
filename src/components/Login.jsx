import { useState } from "react";
import { Eye, EyeOff, Loader2, ShieldCheck } from "lucide-react";
import { GoogleLogin } from "@react-oauth/google";
import { toast } from "react-toastify";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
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
    <section
      aria-labelledby="login-heading"
      className="w-full max-w-[420px] mx-auto bg-white/95 dark:bg-[#111827]/95 backdrop-blur-sm border border-slate-200/80 dark:border-white/[0.08] rounded-3xl shadow-[0_8px_30px_rgb(15,23,42,0.06)] dark:shadow-[0_12px_36px_rgb(0,0,0,0.45)] p-7 sm:p-8 transition-colors duration-200"
    >
      <div className="text-center mb-7">
        <div
          className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 mx-auto mb-4"
          aria-hidden="true"
        >
          <ShieldCheck className="h-5 w-5" />
        </div>
        <h1
          id="login-heading"
          className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50"
        >
          Welcome back
        </h1>
        <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
          Sign in to your VaultX account
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="login-email"
            className="block text-[13px] font-medium text-slate-700 dark:text-slate-300"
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
            className="h-11 w-full px-3.5 rounded-xl bg-slate-50/80 dark:bg-[#0B0F1A]/80 border border-slate-200 dark:border-white/[0.1] text-sm text-slate-900 dark:text-slate-50 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:bg-white dark:focus:bg-[#0B0F1A] focus:border-indigo-500 focus:ring-3 focus:ring-indigo-500/15 focus:outline-none transition-all disabled:opacity-60"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="login-password"
              className="block text-[13px] font-medium text-slate-700 dark:text-slate-300"
            >
              Password
            </label>
            <button
              type="button"
              onClick={() => setView?.("forgot-password")}
              disabled={isBusy}
              className="text-xs text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300 font-medium transition-colors cursor-pointer disabled:opacity-50"
            >
              Forgot?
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
              className="h-11 w-full pl-3.5 pr-11 rounded-xl bg-slate-50/80 dark:bg-[#0B0F1A]/80 border border-slate-200 dark:border-white/[0.1] text-sm text-slate-900 dark:text-slate-50 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:bg-white dark:focus:bg-[#0B0F1A] focus:border-indigo-500 focus:ring-3 focus:ring-indigo-500/15 focus:outline-none transition-all disabled:opacity-60"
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
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-200 transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500/25 cursor-pointer"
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
          className="mt-1 h-11 w-full bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white text-sm font-semibold rounded-xl shadow-[0_1px_2px_rgba(79,70,229,0.25)] transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-3 focus:ring-indigo-500/25 inline-flex items-center justify-center gap-2"
        >
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Signing in…</span>
            </>
          ) : (
            "Sign in"
          )}
        </button>
      </form>

      {hasGoogleClient && (
        <>
          <div className="relative my-5 flex items-center">
            <div className="flex-grow border-t border-slate-200/80 dark:border-white/[0.08]" />
            <span className="mx-3 text-xs text-slate-400 dark:text-slate-500">
              or
            </span>
            <div className="flex-grow border-t border-slate-200/80 dark:border-white/[0.08]" />
          </div>

          <div
            className={`flex justify-center ${isBusy ? "pointer-events-none opacity-60" : ""}`}
          >
            <GoogleLogin
              key={isDark ? "dark" : "light"}
              theme={isDark ? "filled_black" : "outline"}
              shape="pill"
              text="continue_with"
              onSuccess={handleGoogleSuccess}
              onError={() =>
                toast.error("Google sign-in failed. Please try again.")
              }
            />
          </div>
        </>
      )}

      <p className="mt-6 text-center text-sm text-slate-500 dark:text-slate-400">
        Don&apos;t have an account?{" "}
        <button
          type="button"
          onClick={() => setView?.("signup")}
          disabled={isBusy}
          className="text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300 font-medium transition-colors cursor-pointer disabled:opacity-50"
        >
          Create one
        </button>
      </p>
    </section>
  );
}
