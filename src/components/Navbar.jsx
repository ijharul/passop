import { Lock, LogOut, Moon, ShieldCheck, Sun } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";

export default function Navbar({ onNavigateHome }) {
  const { user, isAuthenticated, isUnlocked, lockVault, logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();

  return (
    <header className="h-16 bg-white/95 dark:bg-[#161B22]/95 backdrop-blur-md border-b border-slate-200 dark:border-[#2A313C] sticky top-0 z-40 transition-colors">
      <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => onNavigateHome?.()}
            className="inline-flex items-center gap-2.5 rounded-xl py-1 pr-1.5 focus:outline-none focus:ring-3 focus:ring-blue-600/20 dark:focus:ring-blue-500/25 cursor-pointer group"
          >
            <span
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-blue-700 dark:bg-blue-600 group-hover:bg-blue-800 dark:group-hover:bg-blue-500 text-white shadow-xs transition-colors"
              aria-hidden="true"
            >
              <ShieldCheck className="h-4.5 w-4.5" />
            </span>
            <span className="text-[16px] font-bold tracking-tight text-slate-900 dark:text-[#F0F6FC]">
              VaultX
            </span>
          </button>

          {isUnlocked && (
            <span className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200/90 dark:border-emerald-800/60 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
              <span
                className="h-1.5 w-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400"
                aria-hidden="true"
              />
              Encrypted
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 sm:gap-2.5">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
            title={isDark ? "Switch to light mode" : "Switch to dark mode"}
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs sm:text-[13px] font-medium rounded-xl bg-slate-100/90 hover:bg-slate-200/80 dark:bg-[#21262D] dark:hover:bg-[#2A313C] text-slate-700 dark:text-slate-200 border border-slate-200/90 dark:border-[#30363D] transition-colors focus:outline-none focus:ring-3 focus:ring-blue-600/20 dark:focus:ring-blue-500/25 cursor-pointer"
          >
            {isDark ? (
              <>
                <Sun className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                <span className="hidden sm:inline">Light</span>
              </>
            ) : (
              <>
                <Moon className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
                <span className="hidden sm:inline">Dark</span>
              </>
            )}
          </button>

          {isAuthenticated && (
            <>
              <span
                className="hidden sm:block h-5 w-px bg-slate-200 dark:bg-[#2A313C]"
                aria-hidden="true"
              />

              {user?.email && (
                <span
                  className="hidden lg:inline-flex items-center px-3 py-1 rounded-full bg-slate-100/80 dark:bg-[#0D1117] border border-slate-200/90 dark:border-[#30363D] text-xs font-medium text-slate-600 dark:text-slate-300 max-w-[220px] truncate"
                  title={user.email}
                >
                  {user.email}
                </span>
              )}

              {isUnlocked && (
                <button
                  type="button"
                  onClick={lockVault}
                  aria-label="Lock vault"
                  title="Lock vault"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs sm:text-[13px] bg-white hover:bg-slate-50 dark:bg-[#21262D] dark:hover:bg-[#2A313C] text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-[#30363D] font-medium rounded-xl transition-colors focus:outline-none focus:ring-3 focus:ring-blue-600/20 dark:focus:ring-blue-500/25 cursor-pointer"
                >
                  <Lock
                    className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400"
                    aria-hidden="true"
                  />
                  <span>Lock</span>
                </button>
              )}

              <button
                type="button"
                onClick={logout}
                aria-label="Sign out"
                title="Sign out"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs sm:text-[13px] bg-white hover:bg-slate-50 dark:bg-[#21262D] dark:hover:bg-[#2A313C] text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-[#F0F6FC] border border-slate-300 dark:border-[#30363D] font-medium rounded-xl transition-colors focus:outline-none focus:ring-3 focus:ring-blue-600/20 dark:focus:ring-blue-500/25 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Sign out</span>
              </button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
