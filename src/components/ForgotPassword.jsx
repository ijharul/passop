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
      className="w-full max-w-[420px] mx-auto bg-white/95 dark:bg-[#111827]/95 backdrop-blur-sm border border-slate-200/80 dark:border-white/[0.08] rounded-3xl shadow-[0_8px_30px_rgb(15,23,42,0.06)] dark:shadow-[0_12px_36px_rgb(0,0,0,0.45)] p-7 sm:p-8 transition-colors duration-200"
    >
      {submitted ? (
        <div className="text-center">
          <div
            className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 mx-auto mb-4"
            aria-hidden="true"
          >
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <h1
            id="forgot-password-heading"
            className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50"
          >
            Check your inbox
          </h1>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
            {confirmationMessage}
          </p>
          <p className="mt-3 text-xs text-slate-400 dark:text-slate-500">
            Don&apos;t see it? Check your spam folder before requesting another
            link.
          </p>
          <button
            type="button"
            onClick={() => setView?.("login")}
            className="mt-6 h-11 w-full bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white text-sm font-semibold rounded-xl shadow-[0_1px_2px_rgba(79,70,229,0.25)] transition-all cursor-pointer focus:outline-none focus:ring-3 focus:ring-indigo-500/25 inline-flex items-center justify-center"
          >
            Back to sign in
          </button>
        </div>
      ) : (
        <div>
          <div className="text-center mb-7">
            <div
              className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 mx-auto mb-4"
              aria-hidden="true"
            >
              <KeyRound className="h-5 w-5" />
            </div>
            <h1
              id="forgot-password-heading"
              className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50"
            >
              Reset password
            </h1>
            <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
              We&apos;ll email you a link to set a new master password.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="forgot-email"
                className="block text-[13px] font-medium text-slate-700 dark:text-slate-300"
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
                className="h-11 w-full px-3.5 rounded-xl bg-slate-50/80 dark:bg-[#0B0F1A]/80 border border-slate-200 dark:border-white/[0.1] text-sm text-slate-900 dark:text-slate-50 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:bg-white dark:focus:bg-[#0B0F1A] focus:border-indigo-500 focus:ring-3 focus:ring-indigo-500/15 focus:outline-none transition-all disabled:opacity-60"
              />
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="mt-1 h-11 w-full bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white text-sm font-semibold rounded-xl shadow-[0_1px_2px_rgba(79,70,229,0.25)] transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-3 focus:ring-indigo-500/25 inline-flex items-center justify-center gap-2"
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
              className="inline-flex items-center justify-center gap-1.5 text-sm text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 font-medium transition-colors disabled:opacity-50 cursor-pointer"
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
