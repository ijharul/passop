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
      className="w-full max-w-[420px] mx-auto bg-white dark:bg-[#1A2227] border border-[#D9E2E8] dark:border-[#2A353C] rounded-2xl shadow-[0_1px_2px_rgba(15,28,36,0.04),0_8px_24px_-10px_rgba(15,28,36,0.08)] dark:shadow-[0_12px_30px_-10px_rgba(0,0,0,0.48)] p-7 sm:p-8 transition-colors duration-200"
    >
      <div className="text-center mb-7">
        <div
          className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#0E6B7B] dark:bg-[#2390A1] text-white shadow-xs mx-auto mb-4"
          aria-hidden="true"
        >
          <ShieldCheck className="h-5 w-5" />
        </div>
        <h1
          id="login-heading"
          className="text-2xl font-semibold tracking-tight text-[#0F1C24] dark:text-[#EDF3F6]"
        >
          Welcome back
        </h1>
        <p className="mt-1.5 text-sm text-[#475A66] dark:text-[#9EB0BA]">
          Sign in to your VaultX account
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="login-email"
            className="block text-[13px] font-medium text-[#354853] dark:text-[#DCE6EB]"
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
            className="h-11 w-full px-3.5 rounded-xl bg-[#F3F7F9] dark:bg-[#12181C] border border-[#C8D6DF] dark:border-[#313F48] text-sm text-[#0F1C24] dark:text-[#EDF3F6] placeholder:text-[#7F939F] dark:placeholder:text-[#657985] focus:bg-white dark:focus:bg-[#12181C] focus:border-[#0E6B7B] dark:focus:border-[#2390A1] focus:ring-3 focus:ring-[#0E6B7B]/15 dark:focus:ring-[#2390A1]/20 focus:outline-none transition-all disabled:opacity-60"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="login-password"
              className="block text-[13px] font-medium text-[#354853] dark:text-[#DCE6EB]"
            >
              Password
            </label>
            <button
              type="button"
              onClick={() => setView?.("forgot-password")}
              disabled={isBusy}
              className="text-xs text-[#0B5D6B] hover:text-[#084752] dark:text-[#4BB6C6] dark:hover:text-[#73C9D6] font-medium transition-colors cursor-pointer disabled:opacity-50"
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

        <button
          type="submit"
          disabled={isBusy}
          className="mt-1 h-11 w-full bg-[#0E6B7B] hover:bg-[#0A5663] dark:bg-[#2390A1] dark:hover:bg-[#2BA2B5] text-white text-sm font-semibold rounded-xl shadow-xs transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-3 focus:ring-[#0E6B7B]/20 dark:focus:ring-[#2390A1]/25 inline-flex items-center justify-center gap-2"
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
            <div className="flex-grow border-t border-[#E2EBEF] dark:border-[#2A353C]" />
            <span className="mx-3 text-xs text-[#6D808C] dark:text-[#718591]">
              or
            </span>
            <div className="flex-grow border-t border-[#E2EBEF] dark:border-[#2A353C]" />
          </div>

          <div
            style={{ colorScheme: "light" }}
            className={`flex justify-center shrink-0 min-h-[44px] ${isBusy ? "pointer-events-none opacity-60" : ""}`}
          >
            <GoogleLogin
              key={isDark ? "dark" : "light"}
              theme={isDark ? "filled_black" : "outline"}
              shape="pill"
              text="continue_with"
              useOneTap={false}
              ux_mode="popup"
              containerProps={{ style: { minHeight: 44, height: "auto" } }}
              onSuccess={handleGoogleSuccess}
              onError={() =>
                toast.error("Google sign-in failed. Please try again.")
              }
            />
          </div>
        </>
      )}

      <p className="mt-6 text-center text-sm text-[#475A66] dark:text-[#9EB0BA]">
        Don&apos;t have an account?{" "}
        <button
          type="button"
          onClick={() => setView?.("signup")}
          disabled={isBusy}
          className="text-[#0B5D6B] hover:text-[#084752] dark:text-[#4BB6C6] dark:hover:text-[#73C9D6] font-medium transition-colors cursor-pointer disabled:opacity-50"
        >
          Create one
        </button>
      </p>
    </section>
  );
}
