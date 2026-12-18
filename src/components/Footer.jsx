import { ShieldCheck } from "lucide-react";

export default function Footer() {
  return (
    <footer className="border-t border-slate-200/80 dark:border-[#2A313C] bg-white/60 dark:bg-[#161B22]/60 mt-auto transition-colors">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
        <p className="inline-flex items-center gap-1.5">
          <ShieldCheck
            className="h-3.5 w-3.5 text-blue-700 dark:text-blue-400 shrink-0"
            aria-hidden="true"
          />
          <span>VaultX · Client-side AES-256-GCM encryption</span>
        </p>
        <p>© 2026 VaultX · Built by Ijharul Haque</p>
      </div>
    </footer>
  );
}
