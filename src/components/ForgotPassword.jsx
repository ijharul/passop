import { useState } from "react";
import { ArrowLeft, CheckCircle2, KeyRound, Loader2 } from "lucide-react";
import { toast } from "react-toastify";
import { api, ApiError } from "../services/api";

const DEFAULT_CONFIRMATION =
  "If an account exists for that email address, we've sent a password reset link.";

export default function ForgotPassword({ setView }) {
  const [email, setEmail] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [confirmationMessage, setConfirmationMessage] = useState(
    DEFAULT_CONFIRMATION,
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) {
      toast.error("Please enter your email address.");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await api.forgotPassword(normalizedEmail);
      setConfirmationMessage(res?.message || res?.msg || DEFAULT_CONFIRMATION);
      setSubmitted(true);
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : err?.message ||
            "Unable to send reset instructions. Please try again.";
      toast.error(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section
      aria-labelledby="forgot-password-heading"
      className="w-full max-w-[420px] mx-auto bg-white dark:bg-[#211F1C] border border-[#E5DFD5] dark:border-[#33302B] rounded-2xl shadow-[0_1px_2px_rgba(28,25,23,0.04),0_8px_24px_-10px_rgba(28,25,23,0.08)] dark:shadow-[0_12px_30px_-10px_rgba(0,0,0,0.45)] p-7 sm:p-8 transition-colors duration-200"
    >
      {submitted ? (
        <div className="text-center">
          <div
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 mx-auto mb-4"
            aria-hidden="true"
          >
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <h1
            id="forgot-password-heading"
            className="text-2xl font-semibold tracking-tight text-[#1C1917] dark:text-[#F5F2EC]"
          >
            Check your inbox
          </h1>
          <p className="mt-2 text-sm text-[#57534E] dark:text-[#B5AFA6] leading-relaxed">
            {confirmationMessage}
          </p>
          <p className="mt-3 text-xs text-[#78716C] dark:text-[#857F76]">
            Don&apos;t see it? Check your spam folder before requesting another
            link.
          </p>
          <button
            type="button"
            onClick={() => setView?.("login")}
            className="mt-6 h-11 w-full bg-[#C9542D] hover:bg-[#B04623] dark:bg-[#E06B44] dark:hover:bg-[#EA7E59] text-white text-sm font-semibold rounded-xl shadow-xs transition-colors cursor-pointer focus:outline-none focus:ring-3 focus:ring-[#C9542D]/20 dark:focus:ring-[#E06B44]/25 inline-flex items-center justify-center"
          >
            Back to sign in
          </button>
        </div>
      ) : (
        <div>
          <div className="text-center mb-7">
            <div
              className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#FBF0EB] dark:bg-[#E06B44]/15 text-[#C9542D] dark:text-[#EB825E] mx-auto mb-4"
              aria-hidden="true"
            >
              <KeyRound className="h-5 w-5" />
            </div>
            <h1
              id="forgot-password-heading"
              className="text-2xl font-semibold tracking-tight text-[#1C1917] dark:text-[#F5F2EC]"
            >
              Reset password
            </h1>
            <p className="mt-1.5 text-sm text-[#57534E] dark:text-[#B5AFA6]">
              We&apos;ll email you a link to set a new master password.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="forgot-email"
                className="block text-[13px] font-medium text-[#44403C] dark:text-[#E7E2DA]"
              >
                Email
              </label>
              <input
                id="forgot-email"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                disabled={isSubmitting}
                className="h-11 w-full px-3.5 rounded-xl bg-[#FAF8F4] dark:bg-[#171614] border border-[#DBD4C8] dark:border-[#3A3630] text-sm text-[#1C1917] dark:text-[#F5F2EC] placeholder:text-[#9A9185] dark:placeholder:text-[#787168] focus:bg-white dark:focus:bg-[#171614] focus:border-[#C9542D] dark:focus:border-[#E06B44] focus:ring-3 focus:ring-[#C9542D]/15 dark:focus:ring-[#E06B44]/20 focus:outline-none transition-all disabled:opacity-60"
              />
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="mt-1 h-11 w-full bg-[#C9542D] hover:bg-[#B04623] dark:bg-[#E06B44] dark:hover:bg-[#EA7E59] text-white text-sm font-semibold rounded-xl shadow-xs transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-3 focus:ring-[#C9542D]/20 dark:focus:ring-[#E06B44]/25 inline-flex items-center justify-center gap-2"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Sending…</span>
                </>
              ) : (
                "Send reset link"
              )}
            </button>
          </form>

          <div className="mt-6 text-center">
            <button
              type="button"
              onClick={() => setView?.("login")}
              disabled={isSubmitting}
              className="inline-flex items-center justify-center gap-1.5 text-sm text-[#57534E] hover:text-[#1C1917] dark:text-[#B5AFA6] dark:hover:text-[#F5F2EC] font-medium transition-colors disabled:opacity-50 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Back to sign in</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
