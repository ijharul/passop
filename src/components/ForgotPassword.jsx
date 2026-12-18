import { useState } from "react";
import { ArrowLeft, CheckCircle2, KeyRound, Loader2 } from "lucide-react";
import { toast } from "react-toastify";
import { api, ApiError } from "../services/api";

const DEFAULT_CONFIRMATION =
  "If an account exists for that email address, we've sent password reset instructions.";

export default function ForgotPassword({ setView }) {
  const [email, setEmail] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [confirmationMessage, setConfirmationMessage] = useState(DEFAULT_CONFIRMATION);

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
          : err?.message || "Unable to send reset instructions. Please try again.";
      toast.error(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section
      aria-labelledby="forgot-password-heading"
      className="w-full max-w-[420px] mx-auto bg-white border border-[#E5E3DC] rounded-xl shadow-[0_1px_2px_rgba(24,24,27,0.04)] p-6 sm:p-8 fade-in"
    >
      <div className="flex items-center gap-2.5 mb-6">
        <span
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#18181B] text-white"
          aria-hidden="true"
        >
          <KeyRound className="h-4 w-4" />
        </span>
        <span className="text-[15px] font-semibold tracking-tight text-[#18181B]">
          VaultX
        </span>
      </div>

      {submitted ? (
        <div>
          <div
            className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#F0FDF4] border border-[#BBF7D0] text-[#15803D] mb-4"
            aria-hidden="true"
          >
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <h1
            id="forgot-password-heading"
            className="text-xl font-semibold tracking-tight text-[#18181B]"
          >
            Check your inbox
          </h1>
          <p className="mt-2 text-sm text-[#52525B] leading-relaxed">
            {confirmationMessage}
          </p>
          <p className="mt-3 text-xs text-[#71717A] leading-relaxed">
            If you don&apos;t see the email within a few minutes, check your spam folder before requesting another link.
          </p>
          <button
            type="button"
            onClick={() => setView?.("login")}
            className="mt-6 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm bg-[#18181B] hover:bg-[#27272A] text-white font-medium rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-[#18181B]/15 cursor-pointer"
          >
            Back to sign in
          </button>
        </div>
      ) : (
        <div>
          <h1
            id="forgot-password-heading"
            className="text-xl font-semibold tracking-tight text-[#18181B]"
          >
            Reset your password
          </h1>
          <p className="mt-1.5 text-sm text-[#52525B] leading-relaxed">
            Enter the email address for your VaultX account and we&apos;ll send reset instructions.
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="forgot-email"
                className="block text-sm font-medium text-[#18181B] mb-1.5"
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
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-[#D6D3CB] text-[#18181B] placeholder:text-[#A1A1AA] rounded-lg focus:bg-white focus:border-[#18181B] focus:ring-2 focus:ring-[#18181B]/10 focus:outline-none transition-colors disabled:opacity-60"
              />
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm bg-[#18181B] hover:bg-[#27272A] text-white font-medium rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-[#18181B]/15 cursor-pointer"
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

          <div className="mt-5 pt-5 border-t border-[#E5E3DC] text-center">
            <button
              type="button"
              onClick={() => setView?.("login")}
              disabled={isSubmitting}
              className="inline-flex items-center justify-center gap-1.5 text-sm font-medium text-[#52525B] hover:text-[#18181B] transition-colors disabled:opacity-50 cursor-pointer"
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
