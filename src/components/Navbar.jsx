import { Lock, LogOut, Moon, ShieldCheck, Sun } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";

export default function Navbar({ onNavigateHome }) {
  const { user, isAuthenticated, isUnlocked, lockVault, logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();

  return (
    <header className="h-15 bg-[#FAF8F4]/95 dark:bg-[#1D1B18]/95 backdrop-blur-md border-b border-[#E5DFD5] dark:border-[#2E2B26] sticky top-0 z-40 transition-colors">
      <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => onNavigateHome?.()}
          className="inline-flex items-center gap-2.5 rounded-xl py-1 pr-1.5 focus:outline-none focus:ring-3 focus:ring-[#C9542D]/20 dark:focus:ring-[#E06B44]/25 cursor-pointer group"
        >
          <span
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#C9542D] dark:bg-[#E06B44] group-hover:bg-[#B04623] dark:group-hover:bg-[#EA7E59] text-white shadow-xs transition-colors"
            aria-hidden="true"
          >
            <ShieldCheck className="h-4.5 w-4.5" />
          </span>
          <span className="text-[15px] font-bold tracking-tight text-[#1C1917] dark:text-[#F5F2EC]">
            VaultX
          </span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
            title={isDark ? "Switch to light mode" : "Switch to dark mode"}
            className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium rounded-full bg-[#FAF8F4] hover:bg-[#EFECE5] dark:bg-[#2A2723] dark:hover:bg-[#35312C] text-[#44403C] dark:text-[#E7E2DA] border border-[#E5DFD5] dark:border-[#3A3630] transition-colors focus:outline-none focus:ring-3 focus:ring-[#C9542D]/20 dark:focus:ring-[#E06B44]/25 cursor-pointer"
          >
            {isDark ? (
              <>
                <Sun className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                <span className="hidden sm:inline">Light</span>
              </>
            ) : (
              <>
                <Moon className="h-3.5 w-3.5 text-[#78716C]" aria-hidden="true" />
                <span className="hidden sm:inline">Dark</span>
              </>
            )}
          </button>

          {isAuthenticated && (
            <>
              <span
                className="hidden sm:block h-4 w-px bg-[#E5DFD5] dark:bg-[#33302B]"
                aria-hidden="true"
              />

              {user?.email && (
                <span
                  className="hidden md:inline-flex items-center h-8 px-3 rounded-full bg-[#F3EFE8] dark:bg-[#262320] border border-[#E5DFD5] dark:border-[#33302B] text-xs font-medium text-[#57534E] dark:text-[#B5AFA6] max-w-[210px] truncate"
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
                  className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium rounded-full bg-[#FAF8F4] hover:bg-[#EFECE5] dark:bg-[#2A2723] dark:hover:bg-[#35312C] text-[#44403C] dark:text-[#E7E2DA] border border-[#E5DFD5] dark:border-[#3A3630] transition-colors focus:outline-none focus:ring-3 focus:ring-[#C9542D]/20 dark:focus:ring-[#E06B44]/25 cursor-pointer"
                >
                  <Lock
                    className="h-3.5 w-3.5 text-[#78716C] dark:text-[#B5AFA6]"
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
                className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium rounded-full text-[#57534E] hover:text-[#1C1917] hover:bg-[#EFECE5] dark:text-[#B5AFA6] dark:hover:text-[#F5F2EC] dark:hover:bg-[#2A2723] transition-colors focus:outline-none focus:ring-3 focus:ring-[#C9542D]/20 dark:focus:ring-[#E06B44]/25 cursor-pointer"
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
