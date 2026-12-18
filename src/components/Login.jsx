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
      className="w-full max-w-[420px] mx-auto bg-white dark:bg-[#211F1C] border border-[#E5DFD5] dark:border-[#33302B] rounded-2xl shadow-[0_1px_2px_rgba(28,25,23,0.04),0_8px_24px_-10px_rgba(28,25,23,0.08)] dark:shadow-[0_12px_30px_-10px_rgba(0,0,0,0.45)] p-7 sm:p-8 transition-colors duration-200"
    >
      <div className="text-center mb-7">
        <div
          className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#C9542D] dark:bg-[#E06B44] text-white shadow-xs mx-auto mb-4"
          aria-hidden="true"
        >
          <ShieldCheck className="h-5 w-5" />
        </div>
        <h1
          id="login-heading"
          className="text-2xl font-semibold tracking-tight text-[#1C1917] dark:text-[#F5F2EC]"
        >
          Welcome back
        </h1>
        <p className="mt-1.5 text-sm text-[#57534E] dark:text-[#B5AFA6]">
          Sign in to your VaultX account
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="login-email"
            className="block text-[13px] font-medium text-[#44403C] dark:text-[#E7E2DA]"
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
            className="h-11 w-full px-3.5 rounded-xl bg-[#FAF8F4] dark:bg-[#171614] border border-[#DBD4C8] dark:border-[#3A3630] text-sm text-[#1C1917] dark:text-[#F5F2EC] placeholder:text-[#9A9185] dark:placeholder:text-[#787168] focus:bg-white dark:focus:bg-[#171614] focus:border-[#C9542D] dark:focus:border-[#E06B44] focus:ring-3 focus:ring-[#C9542D]/15 dark:focus:ring-[#E06B44]/20 focus:outline-none transition-all disabled:opacity-60"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="login-password"
              className="block text-[13px] font-medium text-[#44403C] dark:text-[#E7E2DA]"
            >
              Password
            </label>
            <button
              type="button"
              onClick={() => setView?.("forgot-password")}
              disabled={isBusy}
              className="text-xs text-[#B84722] hover:text-[#9A3A1B] dark:text-[#EB825E] dark:hover:text-[#F39C7D] font-medium transition-colors cursor-pointer disabled:opacity-50"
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

        <button
          type="submit"
          disabled={isBusy}
          className="mt-1 h-11 w-full bg-[#C9542D] hover:bg-[#B04623] dark:bg-[#E06B44] dark:hover:bg-[#EA7E59] text-white text-sm font-semibold rounded-xl shadow-xs transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-3 focus:ring-[#C9542D]/20 dark:focus:ring-[#E06B44]/25 inline-flex items-center justify-center gap-2"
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
            <div className="flex-grow border-t border-[#E5DFD5] dark:border-[#33302B]" />
            <span className="mx-3 text-xs text-[#78716C] dark:text-[#857F76]">
              or
            </span>
            <div className="flex-grow border-t border-[#E5DFD5] dark:border-[#33302B]" />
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

      <p className="mt-6 text-center text-sm text-[#57534E] dark:text-[#B5AFA6]">
        Don&apos;t have an account?{" "}
        <button
          type="button"
          onClick={() => setView?.("signup")}
          disabled={isBusy}
          className="text-[#B84722] hover:text-[#9A3A1B] dark:text-[#EB825E] dark:hover:text-[#F39C7D] font-medium transition-colors cursor-pointer disabled:opacity-50"
        >
          Create one
        </button>
      </p>
    </section>
  );
}
