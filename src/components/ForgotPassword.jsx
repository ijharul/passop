import { useState } from "react";
import { ArrowLeft, CheckCircle2, Loader2, ShieldCheck } from "lucide-react";
import { toast } from "react-toastify";
import { api, ApiError } from "../services/api";

const DEFAULT_CONFIRMATION =
  "If an account exists for that email address, we've sent password reset instructions.";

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
      className="w-full max-w-[440px] mx-auto bg-white dark:bg-[#161B22] border border-slate-200/90 dark:border-[#2A313C] rounded-2xl shadow-[0_1px_3px_rgba(15,23,42,0.06),0_12px_32px_-12px_rgba(15,23,42,0.10)] dark:shadow-[0_12px_32px_-12px_rgba(0,0,0,0.5)] p-6 sm:p-8 fade-in"
    >
      <div className="flex items-center gap-2.5 mb-6">
        <span
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-blue-700 dark:bg-blue-600 text-white shadow-xs"
          aria-hidden="true"
        >
          <ShieldCheck className="h-4.5 w-4.5" />
        </span>
        <span className="text-[15px] font-bold tracking-tight text-slate-900 dark:text-[#F0F6FC]">
          VaultX
        </span>
      </div>

      {submitted ? (
        <div>
          <div
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-400 mb-4"
            aria-hidden="true"
          >
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <h1
            id="forgot-password-heading"
            className="text-xl font-bold tracking-tight text-slate-900 dark:text-[#F0F6FC]"
          >
            Check your inbox
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {confirmationMessage}
          </p>
          <p className="mt-3 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            If you don&apos;t see the email within a few minutes, check your spam
            folder before requesting another link.
          </p>
          <button
            type="button"
            onClick={() => setView?.("login")}
            className="mt-6 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white font-semibold rounded-xl shadow-sm transition-colors focus:outline-none focus:ring-3 focus:ring-blue-600/25 dark:focus:ring-blue-500/30 cursor-pointer"
          >
            Back to sign in
          </button>
        </div>
      ) : (
        <div>
          <h1
            id="forgot-password-heading"
            className="text-xl font-bold tracking-tight text-slate-900 dark:text-[#F0F6FC]"
          >
            Reset your password
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            Enter the email address for your VaultX account and we&apos;ll send
            reset instructions.
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="forgot-email"
                className="block text-sm font-medium text-slate-800 dark:text-slate-200"
              >
                Email address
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
                className="w-full px-3.5 py-2.5 text-sm bg-slate-50/80 dark:bg-[#0D1117] border border-slate-300 dark:border-[#30363D] text-slate-900 dark:text-[#F0F6FC] placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-xl focus:bg-white dark:focus:bg-[#0D1117] focus:border-blue-600 dark:focus:border-blue-500 focus:ring-3 focus:ring-blue-600/15 dark:focus:ring-blue-500/20 focus:outline-none transition-colors disabled:opacity-60"
              />
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white font-semibold rounded-xl shadow-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-3 focus:ring-blue-600/25 dark:focus:ring-blue-500/30 cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Sending...</span>
                </>
              ) : (
                <span>Send reset link</span>
              )}
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-slate-200 dark:border-[#2A313C] text-center">
            <button
              type="button"
              onClick={() => setView?.("login")}
              disabled={isSubmitting}
              className="inline-flex items-center justify-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-[#F0F6FC] transition-colors disabled:opacity-50 cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Back to sign in</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
