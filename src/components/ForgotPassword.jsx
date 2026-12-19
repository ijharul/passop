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
      className="w-full max-w-[420px] mx-auto bg-white dark:bg-[#1A2227] border border-[#D9E2E8] dark:border-[#2A353C] rounded-2xl shadow-[0_1px_2px_rgba(15,28,36,0.04),0_8px_24px_-10px_rgba(15,28,36,0.08)] dark:shadow-[0_12px_30px_-10px_rgba(0,0,0,0.48)] p-7 sm:p-8 transition-colors duration-200"
    >
      {submitted ? (
        <div className="text-center">
          <div
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-green-50 dark:bg-green-500/15 text-green-700 dark:text-green-400 mx-auto mb-4"
            aria-hidden="true"
          >
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <h1
            id="forgot-password-heading"
            className="text-2xl font-semibold tracking-tight text-[#0F1C24] dark:text-[#EDF3F6]"
          >
            Check your inbox
          </h1>
          <p className="mt-2 text-sm text-[#475A66] dark:text-[#9EB0BA] leading-relaxed">
            {confirmationMessage}
          </p>
          <p className="mt-3 text-xs text-[#6D808C] dark:text-[#718591]">
            Don&apos;t see it? Check your spam folder before requesting another
            link.
          </p>
          <p className="mt-2 text-xs text-[#6D808C] dark:text-[#718591]">
            Signed up with Google? Return to sign in and use Continue with
            Google instead — Google accounts don&apos;t receive password reset
            emails.
          </p>
          <button
            type="button"
            onClick={() => setView?.("login")}
            className="mt-6 h-11 w-full bg-[#0E6B7B] hover:bg-[#0A5663] dark:bg-[#2390A1] dark:hover:bg-[#2BA2B5] text-white text-sm font-semibold rounded-xl shadow-xs transition-colors cursor-pointer focus:outline-none focus:ring-3 focus:ring-[#0E6B7B]/20 dark:focus:ring-[#2390A1]/25 inline-flex items-center justify-center"
          >
            Back to sign in
          </button>
        </div>
      ) : (
        <div>
          <div className="text-center mb-7">
            <div
              className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#E6F3F5] dark:bg-[#132B31] text-[#0E6B7B] dark:text-[#4BB6C6] mx-auto mb-4"
              aria-hidden="true"
            >
              <KeyRound className="h-5 w-5" />
            </div>
            <h1
              id="forgot-password-heading"
              className="text-2xl font-semibold tracking-tight text-[#0F1C24] dark:text-[#EDF3F6]"
            >
              Reset password
            </h1>
            <p className="mt-1.5 text-sm text-[#475A66] dark:text-[#9EB0BA]">
              We&apos;ll email you a link to set a new master password.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="forgot-email"
                className="block text-[13px] font-medium text-[#354853] dark:text-[#DCE6EB]"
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
                className="h-11 w-full px-3.5 rounded-xl bg-[#F3F7F9] dark:bg-[#12181C] border border-[#C8D6DF] dark:border-[#313F48] text-sm text-[#0F1C24] dark:text-[#EDF3F6] placeholder:text-[#7F939F] dark:placeholder:text-[#657985] focus:bg-white dark:focus:bg-[#12181C] focus:border-[#0E6B7B] dark:focus:border-[#2390A1] focus:ring-3 focus:ring-[#0E6B7B]/15 dark:focus:ring-[#2390A1]/20 focus:outline-none transition-all disabled:opacity-60"
              />
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="mt-1 h-11 w-full bg-[#0E6B7B] hover:bg-[#0A5663] dark:bg-[#2390A1] dark:hover:bg-[#2BA2B5] text-white text-sm font-semibold rounded-xl shadow-xs transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-3 focus:ring-[#0E6B7B]/20 dark:focus:ring-[#2390A1]/25 inline-flex items-center justify-center gap-2"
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
              className="inline-flex items-center justify-center gap-1.5 text-sm text-[#475A66] hover:text-[#0F1C24] dark:text-[#9EB0BA] dark:hover:text-[#EDF3F6] font-medium transition-colors disabled:opacity-50 cursor-pointer"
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
