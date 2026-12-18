import { useCallback, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { useAuth } from "./context/AuthContext";
import Navbar from "./components/Navbar";
import Footer from "./components/Footer";
import Login from "./components/Login";
import Signup from "./components/Signup";
import ForgotPassword from "./components/ForgotPassword";
import ResetPassword from "./components/ResetPassword";
import VaultSetup from "./components/VaultSetup";
import LockScreen from "./components/LockScreen";
import Manager from "./components/Manager";

const INACTIVITY_LIMIT_MS = 60 * 1000;
const ACTIVITY_THROTTLE_MS = 2000;

function App() {
  const {
    isBootstrapping,
    isAuthenticated,
    needsVaultSetup,
    isLocked,
    isUnlocked,
    lockVault,
  } = useAuth();

  const [view, setView] = useState(() => {
    if (window.location.pathname.startsWith("/reset-password")) {
      return "reset-password";
    }
    return "login";
  });

  const handleNavigateHome = useCallback(() => {
    if (window.location.pathname.startsWith("/reset-password")) {
      window.history.replaceState({}, "", "/");
    }
    setView("login");
  }, []);

  // Throttled inactivity auto-lock: active ONLY while the vault is unlocked
  useEffect(() => {
    if (!isUnlocked) {
      return undefined;
    }

    let timeoutId = null;
    let lastResetAt = 0;

    const scheduleLock = () => {
      if (timeoutId !== null) {
        window.clearTimeout(timeoutId);
      }
      timeoutId = window.setTimeout(() => {
        lockVault();
      }, INACTIVITY_LIMIT_MS);
    };

    const handleActivity = () => {
      const now = Date.now();
      if (now - lastResetAt < ACTIVITY_THROTTLE_MS) {
        return;
      }
      lastResetAt = now;
      scheduleLock();
    };

    const events = ["mousedown", "mousemove", "keydown", "click", "scroll", "touchstart"];
    for (const evt of events) {
      window.addEventListener(evt, handleActivity, { passive: true });
    }

    lastResetAt = Date.now();
    scheduleLock();

    return () => {
      if (timeoutId !== null) {
        window.clearTimeout(timeoutId);
      }
      for (const evt of events) {
        window.removeEventListener(evt, handleActivity);
      }
    };
  }, [isUnlocked, lockVault]);

  const renderMainContent = () => {
    if (isBootstrapping) {
      return (
        <div className="flex-1 flex flex-col items-center justify-center gap-3 py-16 text-slate-500 dark:text-slate-400 fade-in">
          <Loader2 className="w-5 h-5 animate-spin text-blue-600 dark:text-blue-400" />
          <p className="text-sm font-medium">Loading vault…</p>
        </div>
      );
    }

    if (view === "reset-password") {
      return (
        <div className="flex-1 flex items-center justify-center px-4 sm:px-6 py-8 sm:py-12">
          <div className="w-full max-w-md fade-in">
            <ResetPassword onDone={handleNavigateHome} />
          </div>
        </div>
      );
    }

    if (!isAuthenticated) {
      const isSplitAuth = view === "login" || view === "signup";
      return (
        <div className="flex-1 flex items-center justify-center px-4 sm:px-6 py-8 sm:py-12">
          <div className={`w-full ${isSplitAuth ? "max-w-5xl" : "max-w-md"} fade-in`}>
            {view === "login" && <Login setView={setView} />}
            {view === "signup" && <Signup setView={setView} />}
            {view === "forgot-password" && <ForgotPassword setView={setView} />}
          </div>
        </div>
      );
    }

    if (needsVaultSetup) {
      return (
        <div className="flex-1 flex items-center justify-center px-4 sm:px-6 py-8 sm:py-12">
          <div className="w-full max-w-md fade-in">
            <VaultSetup />
          </div>
        </div>
      );
    }

    if (isLocked) {
      return (
        <div className="flex-1 flex items-center justify-center px-4 sm:px-6 py-8 sm:py-12">
          <div className="w-full max-w-md fade-in">
            <LockScreen />
          </div>
        </div>
      );
    }

    if (isUnlocked) {
      return (
        <div className="w-full flex-1 fade-in">
          <Manager />
        </div>
      );
    }

    return null;
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#EEF2F6] dark:bg-[#0E1117] text-[#0F172A] dark:text-[#F0F6FC] font-sans antialiased transition-colors duration-200 selection:bg-blue-600/20">
      <Navbar onNavigateHome={handleNavigateHome} />
      <main className="flex-1 w-full flex flex-col">{renderMainContent()}</main>
      <Footer />
    </div>
  );
}

export default App;
