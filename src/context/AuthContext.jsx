import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { api, setAccessToken, setUnauthorizedHandler } from "../services/api";
import {
  DEFAULT_KDF_ITERATIONS,
  createKeyCheck,
  deriveSecrets,
  generateSalt,
  verifyKeyCheck,
} from "../utils/crypto";

const AuthContext = createContext(null);
const AUTH_BROADCAST_CHANNEL = "passop-auth";

function normalizeUser(rawUser) {
  if (!rawUser || typeof rawUser !== "object") {
    return null;
  }
  const hasVaultKey =
    typeof rawUser.hasVaultKey === "boolean"
      ? rawUser.hasVaultKey
      : Boolean(rawUser.kdfSalt && rawUser.keyCheck);

  return {
    ...rawUser,
    hasVaultKey,
  };
}

export function AuthProvider({ children }) {
  const [accessToken, setAccessTokenState] = useState(null);
  const [user, setUser] = useState(null);
  const [vaultKey, setVaultKey] = useState(null);
  const [isBootstrapping, setIsBootstrapping] = useState(true);
  const broadcastRef = useRef(null);

  const clearAuthState = useCallback(() => {
    setAccessToken(null);
    setAccessTokenState(null);
    setUser(null);
    setVaultKey(null);
  }, []);

  const applySession = useCallback((token, nextUser, nextVaultKey = null) => {
    const normalizedToken = typeof token === "string" && token.length > 0 ? token : null;
    setAccessToken(normalizedToken);
    setAccessTokenState(normalizedToken);
    setUser(normalizeUser(nextUser));
    setVaultKey(nextVaultKey);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearAuthState();
    });
    return () => {
      setUnauthorizedHandler(null);
    };
  }, [clearAuthState]);

  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") {
      return undefined;
    }

    const channel = new BroadcastChannel(AUTH_BROADCAST_CHANNEL);
    broadcastRef.current = channel;

    channel.onmessage = (event) => {
      if (event?.data === "logout" || event?.data?.type === "logout") {
        clearAuthState();
      }
    };

    return () => {
      channel.close();
      broadcastRef.current = null;
    };
  }, [clearAuthState]);

  useEffect(() => {
    let cancelled = false;

    async function bootstrapSession() {
      try {
        const res = await api.refreshSession();
        if (cancelled) return;
        const token = res?.accessToken || res?.token || null;
        if (token && res?.user) {
          applySession(token, res.user, null);
        }
      } catch {
        // Silent ignore (expected 401 when no valid HttpOnly refresh session exists)
      } finally {
        if (!cancelled) {
          setIsBootstrapping(false);
        }
      }
    }

    bootstrapSession();

    return () => {
      cancelled = true;
    };
  }, [applySession]);

  const loginWithPassword = useCallback(
    async (email, masterPassword) => {
      const normalizedEmail = String(email || "").trim().toLowerCase();
      const kdfParams = await api.getKdfParams(normalizedEmail);
      const kdfSalt = kdfParams?.kdfSalt;
      const kdfIterations = kdfParams?.kdfIterations || DEFAULT_KDF_ITERATIONS;

      if (!kdfSalt) {
        throw new Error("Invalid credentials");
      }

      const { authHash, vaultKey: derivedVaultKey } = await deriveSecrets(
        masterPassword,
        kdfSalt,
        kdfIterations,
      );

      const res = await api.login({ email: normalizedEmail, authHash });
      const token = res?.accessToken || res?.token || null;
      const hydratedUser = normalizeUser({
        kdfSalt,
        kdfIterations,
        ...(res?.user || {}),
      });

      if (hydratedUser?.keyCheck) {
        const verified = await verifyKeyCheck(derivedVaultKey, hydratedUser.keyCheck);
        if (!verified) {
          throw new Error("Vault key verification failed. Please check your master password.");
        }
      }

      applySession(token, hydratedUser, derivedVaultKey);
      return hydratedUser;
    },
    [applySession],
  );

  const signupWithPassword = useCallback(
    async (name, email, masterPassword) => {
      const trimmedName = String(name || "").trim();
      const normalizedEmail = String(email || "").trim().toLowerCase();
      const kdfSalt = generateSalt();

      const { authHash, vaultKey: derivedVaultKey } = await deriveSecrets(
        masterPassword,
        kdfSalt,
        DEFAULT_KDF_ITERATIONS,
      );
      const keyCheck = await createKeyCheck(derivedVaultKey);

      const res = await api.signup({
        name: trimmedName,
        email: normalizedEmail,
        authHash,
        kdfSalt,
        kdfIterations: DEFAULT_KDF_ITERATIONS,
        keyCheck,
      });

      const token = res?.accessToken || res?.token || null;
      const hydratedUser = normalizeUser({
        name: trimmedName,
        email: normalizedEmail,
        kdfSalt,
        kdfIterations: DEFAULT_KDF_ITERATIONS,
        keyCheck,
        hasVaultKey: true,
        ...(res?.user || {}),
      });

      if (token) {
        applySession(token, hydratedUser, derivedVaultKey);
      }

      return res;
    },
    [applySession],
  );

  const loginWithGoogle = useCallback(
    async (credential) => {
      const res = await api.googleLogin(credential);
      const token = res?.accessToken || res?.token || null;
      const normalizedUser = normalizeUser(res?.user);
      // Vault key stays null: UI routes to VaultSetup (!hasVaultKey) or LockScreen (hasVaultKey)
      applySession(token, normalizedUser, null);
      return normalizedUser;
    },
    [applySession],
  );

  const completeVaultSetup = useCallback(async (masterPassword) => {
    const kdfSalt = generateSalt();
    const { vaultKey: derivedVaultKey } = await deriveSecrets(
      masterPassword,
      kdfSalt,
      DEFAULT_KDF_ITERATIONS,
    );
    const keyCheck = await createKeyCheck(derivedVaultKey);

    const res = await api.setupVaultKey({
      kdfSalt,
      kdfIterations: DEFAULT_KDF_ITERATIONS,
      keyCheck,
    });

    let updatedUser = null;
    setUser((prev) => {
      updatedUser = normalizeUser({
        ...(prev || {}),
        ...(res?.user || {}),
        kdfSalt,
        kdfIterations: DEFAULT_KDF_ITERATIONS,
        keyCheck,
        hasVaultKey: true,
      });
      return updatedUser;
    });
    setVaultKey(derivedVaultKey);

    return updatedUser;
  }, []);

  const unlockVault = useCallback(
    async (masterPassword) => {
      if (!user?.kdfSalt || typeof masterPassword !== "string" || masterPassword.length === 0) {
        return false;
      }

      try {
        const iterations = user.kdfIterations || DEFAULT_KDF_ITERATIONS;
        const { vaultKey: candidateKey } = await deriveSecrets(
          masterPassword,
          user.kdfSalt,
          iterations,
        );
        const isValid = await verifyKeyCheck(candidateKey, user.keyCheck);
        if (!isValid) {
          return false;
        }
        setVaultKey(candidateKey);
        return true;
      } catch {
        return false;
      }
    },
    [user],
  );

  const lockVault = useCallback(() => {
    setVaultKey(null);
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      // Best-effort server revocation; always clear local state
    } finally {
      clearAuthState();
      try {
        broadcastRef.current?.postMessage({ type: "logout" });
      } catch {
        // Ignore broadcast errors in restricted environments
      }
    }
  }, [clearAuthState]);

  const isAuthenticated = Boolean(accessToken && user);
  const needsVaultSetup = Boolean(isAuthenticated && !user.hasVaultKey);
  const isLocked = Boolean(isAuthenticated && user.hasVaultKey && !vaultKey);
  const isUnlocked = Boolean(isAuthenticated && user.hasVaultKey && vaultKey);

  const value = useMemo(
    () => ({
      user,
      accessToken,
      vaultKey,
      isBootstrapping,
      isAuthenticated,
      needsVaultSetup,
      isLocked,
      isUnlocked,
      loginWithPassword,
      signupWithPassword,
      loginWithGoogle,
      completeVaultSetup,
      unlockVault,
      lockVault,
      logout,
    }),
    [
      user,
      accessToken,
      vaultKey,
      isBootstrapping,
      isAuthenticated,
      needsVaultSetup,
      isLocked,
      isUnlocked,
      loginWithPassword,
      signupWithPassword,
      loginWithGoogle,
      completeVaultSetup,
      unlockVault,
      lockVault,
      logout,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}
