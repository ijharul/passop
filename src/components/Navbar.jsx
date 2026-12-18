import { KeyRound, Lock, LogOut } from "lucide-react";
import { useAuth } from "../context/AuthContext";

export default function Navbar({ onNavigateHome }) {
  const { user, isAuthenticated, isUnlocked, lockVault, logout } = useAuth();

  return (
    <header className="h-16 bg-white/95 backdrop-blur-sm border-b border-[#E5E3DC] sticky top-0 z-40">
      <div className="max-w-5xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => onNavigateHome?.()}
          className="inline-flex items-center gap-2.5 rounded-lg py-1 pr-1 focus:outline-none focus:ring-2 focus:ring-[#18181B]/15 cursor-pointer"
        >
          <span
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#18181B] text-white"
            aria-hidden="true"
          >
            <KeyRound className="h-4 w-4" />
          </span>
          <span className="text-[15px] font-semibold tracking-tight text-[#18181B]">
            VaultX
          </span>
        </button>

        {isAuthenticated && (
          <div className="flex items-center gap-2 sm:gap-2.5">
            {user?.email && (
              <span
                className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-full bg-[#FAF9F6] border border-[#E5E3DC] text-xs text-[#52525B] max-w-[220px] truncate"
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
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs sm:text-[13px] bg-white hover:bg-[#FAF9F6] text-[#18181B] border border-[#D6D3CB] font-medium rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-[#18181B]/15 cursor-pointer"
              >
                <Lock className="h-3.5 w-3.5 text-[#52525B]" aria-hidden="true" />
                <span>Lock</span>
              </button>
            )}

            <button
              type="button"
              onClick={logout}
              aria-label="Sign out"
              title="Sign out"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs sm:text-[13px] bg-white hover:bg-[#FAF9F6] text-[#52525B] hover:text-[#18181B] border border-[#D6D3CB] font-medium rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-[#18181B]/15 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign out</span>
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
