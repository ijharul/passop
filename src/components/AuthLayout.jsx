import { KeyRound, Lock, ShieldCheck } from "lucide-react";

const ARCHITECTURE_HIGHLIGHTS = [
  {
    icon: Lock,
    title: "AES-256-GCM Encryption",
    description:
      "Full entries (sites, usernames, passwords, notes) encrypted locally.",
  },
  {
    icon: KeyRound,
    title: "PBKDF2-SHA256 (600k)",
    description:
      "Split key derivation keeps your master passphrase off the server.",
  },
  {
    icon: ShieldCheck,
    title: "Private Breach Monitor",
    description:
      "HIBP k-Anonymity checks without revealing your passwords.",
  },
];

export default function AuthLayout({
  children,
  headline = "Every password encrypted before it leaves your browser.",
  subheadline = "Client-side cryptography ensures only you can unlock and read your saved credentials.",
}) {
  return (
    <div className="fade-in w-full max-w-[920px] mx-auto grid grid-cols-1 lg:grid-cols-12 rounded-2xl overflow-hidden bg-white dark:bg-[#161B22] border border-slate-200/90 dark:border-[#2A313C] shadow-[0_1px_3px_rgba(15,23,42,0.06),0_16px_40px_-16px_rgba(15,23,42,0.14)] dark:shadow-[0_16px_40px_-16px_rgba(0,0,0,0.6)] transition-colors duration-200">
      <aside
        aria-label="VaultX security architecture"
        className="lg:col-span-5 hidden lg:flex flex-col justify-between p-9 bg-[#0F1F3D] dark:bg-[#0D1526] text-white auth-pattern border-r border-slate-800/40 dark:border-[#2A313C]/80"
      >
        <div>
          <div className="flex items-center justify-between gap-3">
            <div className="inline-flex items-center gap-2.5">
              <span
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm ring-1 ring-white/15"
                aria-hidden="true"
              >
                <ShieldCheck className="h-5 w-5" />
              </span>
              <span className="text-lg font-bold tracking-tight text-white">
                VaultX
              </span>
            </div>
            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-medium bg-white/10 text-blue-100 border border-white/15 whitespace-nowrap">
              Zero-Knowledge Vault
            </span>
          </div>

          <h2 className="mt-9 text-2xl font-bold tracking-tight leading-snug text-white">
            {headline}
          </h2>
          <p className="mt-3 text-sm text-slate-300 leading-relaxed">
            {subheadline}
          </p>

          <ul className="mt-8 space-y-4">
            {ARCHITECTURE_HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.title} className="flex items-start gap-3.5">
                  <span
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/[0.08] border border-white/12 text-blue-300 mt-0.5"
                    aria-hidden="true"
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white leading-snug">
                      {item.title}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-300/90 leading-relaxed">
                      {item.description}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="mt-9 pt-6 border-t border-white/12">
          <p className="text-xs text-slate-300/85 leading-relaxed">
            Your vault key stays strictly in memory and wipes automatically on
            lock.
          </p>
        </div>
      </aside>

      <div className="lg:col-span-7 p-6 sm:p-10 flex flex-col justify-center bg-white dark:bg-[#161B22]">
        <div className="lg:hidden flex items-center justify-between gap-3 mb-6 pb-5 border-b border-slate-200/80 dark:border-[#2A313C]">
          <div className="inline-flex items-center gap-2.5">
            <span
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-blue-700 dark:bg-blue-600 text-white shadow-xs"
              aria-hidden="true"
            >
              <ShieldCheck className="h-4.5 w-4.5" />
            </span>
            <span className="text-base font-bold tracking-tight text-slate-900 dark:text-[#F0F6FC]">
              VaultX
            </span>
          </div>
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 dark:bg-[#21262D] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-[#30363D]">
            Zero-Knowledge
          </span>
        </div>

        <div className="w-full max-w-[400px] mx-auto">{children}</div>
      </div>
    </div>
  );
}
