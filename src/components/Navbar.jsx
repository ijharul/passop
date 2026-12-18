import { Lock, LogOut, Moon, ShieldCheck, Sun } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";

export default function Navbar({ onNavigateHome }) {
  const { user, isAuthenticated, isUnlocked, lockVault, logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();

  return (
    <header className="h-16 bg-white/80 dark:bg-[#0B0F1A]/80 backdrop-blur-md border-b border-slate-200/70 dark:border-white/[0.06] sticky top-0 z-40 transition-colors">
      <div className="max-w-4xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => onNavigateHome?.()}
          className="inline-flex items-center gap-2.5 rounded-xl py-1 pr-1.5 focus:outline-none focus:ring-3 focus:ring-indigo-500/20 cursor-pointer group"
        >
          <span
            className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-600 dark:bg-indigo-500 group-hover:bg-indigo-700 dark:group-hover:bg-indigo-400 text-white shadow-[0_1px_2px_rgba(79,70,229,0.25)] transition-colors"
            aria-hidden="true"
          >
            <ShieldCheck className="h-4.5 w-4.5" />
          </span>
          <span className="text-[15px] font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            VaultX
          </span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
            title={isDark ? "Switch to light mode" : "Switch to dark mode"}
            className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium rounded-full bg-slate-100/90 hover:bg-slate-200/80 dark:bg-white/[0.06] dark:hover:bg-white/[0.12] text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-white/[0.08] transition-all focus:outline-none focus:ring-3 focus:ring-indigo-500/20 cursor-pointer"
          >
            {isDark ? (
              <>
                <Sun className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                <span className="hidden sm:inline">Light</span>
              </>
            ) : (
              <>
                <Moon className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                <span className="hidden sm:inline">Dark</span>
              </>
            )}
          </button>

          {isAuthenticated && (
            <>
              <span
                className="hidden sm:block h-4 w-px bg-slate-200/80 dark:bg-white/[0.08]"
                aria-hidden="true"
              />

              {user?.email && (
                <span
                  className="hidden md:inline-flex items-center h-8 px-3 rounded-full bg-slate-100/70 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/[0.07] text-xs font-medium text-slate-600 dark:text-slate-300 max-w-[200px] truncate"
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
                  className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium rounded-full bg-white hover:bg-slate-50 dark:bg-white/[0.06] dark:hover:bg-white/[0.12] text-slate-700 dark:text-slate-200 border border-slate-200/90 dark:border-white/[0.09] transition-all focus:outline-none focus:ring-3 focus:ring-indigo-500/20 cursor-pointer"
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
                className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium rounded-full text-slate-600 hover:text-slate-900 hover:bg-slate-100/90 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-white/[0.08] transition-all focus:outline-none focus:ring-3 focus:ring-indigo-500/20 cursor-pointer"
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
