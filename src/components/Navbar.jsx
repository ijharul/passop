import { Lock, LogOut, Moon, ShieldCheck, Sun } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";

export default function Navbar({ onNavigateHome }) {
  const { user, isAuthenticated, isUnlocked, lockVault, logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();

  return (
    <header className="h-15 bg-[#F5F8FA]/95 dark:bg-[#151B1F]/95 backdrop-blur-md border-b border-[#D9E2E8] dark:border-[#263138] sticky top-0 z-40 transition-colors">
      <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => onNavigateHome?.()}
          className="inline-flex items-center gap-2.5 rounded-xl py-1 pr-1.5 focus:outline-none focus:ring-3 focus:ring-[#0E6B7B]/20 dark:focus:ring-[#2390A1]/25 cursor-pointer group"
        >
          <span
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#0E6B7B] dark:bg-[#2390A1] group-hover:bg-[#0A5663] dark:group-hover:bg-[#2BA2B5] text-white shadow-xs transition-colors"
            aria-hidden="true"
          >
            <ShieldCheck className="h-4.5 w-4.5" />
          </span>
          <span className="text-[15px] font-bold tracking-tight text-[#0F1C24] dark:text-[#EDF3F6]">
            VaultX
          </span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
            title={isDark ? "Switch to light mode" : "Switch to dark mode"}
            className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium rounded-full bg-[#EDF3F6] hover:bg-[#E2EBEF] dark:bg-[#1E272D] dark:hover:bg-[#27323A] text-[#354853] dark:text-[#DCE6EB] border border-[#D4DFE6] dark:border-[#2E3B43] transition-colors focus:outline-none focus:ring-3 focus:ring-[#0E6B7B]/20 dark:focus:ring-[#2390A1]/25 cursor-pointer"
          >
            {isDark ? (
              <>
                <Sun className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                <span className="hidden sm:inline">Light</span>
              </>
            ) : (
              <>
                <Moon className="h-3.5 w-3.5 text-[#6D808C]" aria-hidden="true" />
                <span className="hidden sm:inline">Dark</span>
              </>
            )}
          </button>

          {isAuthenticated && (
            <>
              <span
                className="hidden sm:block h-4 w-px bg-[#D9E2E8] dark:bg-[#2A353C]"
                aria-hidden="true"
              />

              {user?.email && (
                <span
                  className="hidden md:inline-flex items-center h-8 px-3 rounded-full bg-[#EDF3F6] dark:bg-[#1C242A] border border-[#D9E2E8] dark:border-[#2B373F] text-xs font-medium text-[#475A66] dark:text-[#B4C4CD] max-w-[210px] truncate"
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
                  className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium rounded-full bg-[#EDF3F6] hover:bg-[#E2EBEF] dark:bg-[#1E272D] dark:hover:bg-[#27323A] text-[#354853] dark:text-[#DCE6EB] border border-[#D4DFE6] dark:border-[#2E3B43] transition-colors focus:outline-none focus:ring-3 focus:ring-[#0E6B7B]/20 dark:focus:ring-[#2390A1]/25 cursor-pointer"
                >
                  <Lock
                    className="h-3.5 w-3.5 text-[#6D808C] dark:text-[#9EB0BA]"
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
                className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium rounded-full text-[#475A66] hover:text-[#0F1C24] hover:bg-[#E2EBEF] dark:text-[#9EB0BA] dark:hover:text-[#EDF3F6] dark:hover:bg-[#1E272D] transition-colors focus:outline-none focus:ring-3 focus:ring-[#0E6B7B]/20 dark:focus:ring-[#2390A1]/25 cursor-pointer"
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
