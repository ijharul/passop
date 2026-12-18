import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "react-toastify";
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Upload,
  Wand2,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { api, ApiError } from "../services/api";
import {
  decryptVaultEntry,
  encryptVaultEntry,
  evaluatePasswordStrength,
  generateStrongPassword,
} from "../utils/crypto";
import { checkPasswordBreach } from "../utils/hibp";
import PasswordGenerator from "./PasswordGenerator";

const CATEGORIES = [
  "Work",
  "Developer",
  "Finance",
  "Social",
  "Personal",
  "General",
];

const EMPTY_FORM = {
  site: "",
  username: "",
  password: "",
  category: "General",
  notes: "",
};

const REVEAL_TIMEOUT_MS = 15000;
const CLIPBOARD_CLEAR_MS = 30000;
const COPIED_BADGE_MS = 2000;

const INPUT_CLASS =
  "w-full px-3.5 py-2.5 text-sm bg-slate-50/80 dark:bg-[#0B0F1A] border border-slate-200/90 dark:border-white/[0.1] text-slate-900 dark:text-slate-50 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-xl focus:bg-white dark:focus:bg-[#0B0F1A] focus:border-indigo-500 dark:focus:border-indigo-400 focus:ring-3 focus:ring-indigo-500/15 dark:focus:ring-indigo-400/20 focus:outline-none transition-all";

const AVATAR_PALETTES = [
  "bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 border-indigo-200/70 dark:border-indigo-400/20",
  "bg-violet-50 dark:bg-violet-500/15 text-violet-600 dark:text-violet-300 border-violet-200/70 dark:border-violet-400/20",
  "bg-sky-50 dark:bg-sky-500/15 text-sky-600 dark:text-sky-300 border-sky-200/70 dark:border-sky-400/20",
  "bg-teal-50 dark:bg-teal-500/15 text-teal-600 dark:text-teal-300 border-teal-200/70 dark:border-teal-400/20",
  "bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-200/70 dark:border-amber-400/20",
  "bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-300 border-rose-200/70 dark:border-rose-400/20",
];

function getErrorMessage(err, fallback) {
  if (err instanceof ApiError && err.message) {
    return err.message;
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return fallback;
}

function getSafeExternalUrl(site) {
  if (typeof site !== "string") return null;
  const trimmed = site.trim();
  if (!trimmed.startsWith("https://") && !trimmed.startsWith("http://")) {
    return null;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

function getDomainAvatar(site) {
  const raw = typeof site === "string" ? site.trim() : "";
  const cleaned = raw
    .replace(/^https?:\/\//i, "")
    .replace(/^www\./i, "")
    .split(/[/?#:]/)[0]
    .trim();
  const source = cleaned || raw || "V";
  const match = source.match(/[a-zA-Z0-9]/);
  const letter = (match ? match[0] : "V").toUpperCase();

  let hash = 0;
  const key = source.toLowerCase();
  for (let i = 0; i < key.length; i += 1) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }

  return {
    letter,
    paletteClass: AVATAR_PALETTES[hash % AVATAR_PALETTES.length],
  };
}

function getStrengthMeterStyle(score, hasPassword) {
  if (!hasPassword) {
    return {
      filledBars: 0,
      barClass: "bg-slate-200 dark:bg-white/[0.08]",
      textClass: "text-slate-500 dark:text-slate-400",
    };
  }
  if (score <= 1) {
    return {
      filledBars: 1,
      barClass: "bg-red-500 dark:bg-red-400",
      textClass: "text-red-600 dark:text-red-400",
    };
  }
  if (score === 2) {
    return {
      filledBars: 2,
      barClass: "bg-amber-500 dark:bg-amber-400",
      textClass: "text-amber-600 dark:text-amber-400",
    };
  }
  if (score === 3) {
    return {
      filledBars: 3,
      barClass: "bg-emerald-500 dark:bg-emerald-400",
      textClass: "text-emerald-600 dark:text-emerald-400",
    };
  }
  return {
    filledBars: 4,
    barClass: "bg-emerald-500 dark:bg-emerald-400",
    textClass: "text-emerald-600 dark:text-emerald-400",
  };
}

function readFileAsText(file) {
  if (typeof file.text === "function") {
    return file.text();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Unable to read selected file."));
    reader.readAsText(file);
  });
}

async function safeDecryptRecord(record, vaultKey) {
  if (!record || typeof record.id !== "string" || !record.id) {
    return null;
  }

  const entryId = record.id;
  if (
    typeof record.encryptedPayload !== "string" ||
    !record.encryptedPayload ||
    typeof record.iv !== "string" ||
    !record.iv
  ) {
    return {
      id: entryId,
      decryptionFailed: true,
      createdAt: record.createdAt || null,
      updatedAt: record.updatedAt || null,
    };
  }

  try {
    const decrypted = await decryptVaultEntry(
      record.encryptedPayload,
      record.iv,
      vaultKey,
      entryId,
    );

    if (
      !decrypted ||
      typeof decrypted !== "object" ||
      decrypted.decryptionFailed === true ||
      decrypted.password === "DECRYPTION_FAILED" ||
      decrypted.site === "DECRYPTION_FAILED"
    ) {
      return {
        id: entryId,
        decryptionFailed: true,
        createdAt: record.createdAt || null,
        updatedAt: record.updatedAt || null,
      };
    }

    return {
      id: entryId,
      site: typeof decrypted.site === "string" ? decrypted.site : "",
      username: typeof decrypted.username === "string" ? decrypted.username : "",
      password: typeof decrypted.password === "string" ? decrypted.password : "",
      category: CATEGORIES.includes(decrypted.category)
        ? decrypted.category
        : "General",
      notes: typeof decrypted.notes === "string" ? decrypted.notes : "",
      decryptionFailed: false,
      createdAt: record.createdAt || null,
      updatedAt: record.updatedAt || decrypted.updatedAt || null,
    };
  } catch {
    return {
      id: entryId,
      decryptionFailed: true,
      createdAt: record.createdAt || null,
      updatedAt: record.updatedAt || null,
    };
  }
}

export default function Manager() {
  const { user, vaultKey } = useAuth();

  const [items, setItems] = useState([]);
  const [rawItems, setRawItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [reloadToken, setReloadToken] = useState(0);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState(null);
  const [showFormPassword, setShowFormPassword] = useState(false);
  const [showGenerator, setShowGenerator] = useState(false);
  const [saving, setSaving] = useState(false);

  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");

  const [revealedIds, setRevealedIds] = useState({});
  const [copiedField, setCopiedField] = useState(null);
  const [breachResults, setBreachResults] = useState({});
  const [checkingId, setCheckingId] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [importing, setImporting] = useState(false);

  const siteInputRef = useRef(null);
  const fileInputRef = useRef(null);
  const menuRef = useRef(null);
  const timersRef = useRef({ reveal: {}, clipboard: null, copied: null });

  const closeModal = useCallback(() => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setShowFormPassword(false);
    setShowGenerator(false);
    setIsFormOpen(false);
  }, []);

  // Cleanup all active reveal, clipboard, and copied-badge timers on unmount
  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      Object.values(timers.reveal).forEach((timerId) => clearTimeout(timerId));
      if (timers.clipboard) {
        clearTimeout(timers.clipboard);
      }
      if (timers.copied) {
        clearTimeout(timers.copied);
      }
    };
  }, []);

  // Modal Escape key, body scroll lock, and initial input focus
  useEffect(() => {
    if (!isFormOpen) {
      return undefined;
    }

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const rafId = requestAnimationFrame(() => {
      siteInputRef.current?.focus();
    });

    const handleKeyDown = (e) => {
      if (e.key === "Escape" && !saving) {
        closeModal();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      cancelAnimationFrame(rafId);
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [isFormOpen, saving, closeModal]);

  // Close backup popover menu on outside click or Escape key
  useEffect(() => {
    if (!isMenuOpen) {
      return undefined;
    }

    const handleMouseDown = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setIsMenuOpen(false);
      }
    };

    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        setIsMenuOpen(false);
      }
    };

    document.addEventListener("mousedown", handleMouseDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isMenuOpen]);

  // Load and decrypt vault records
  useEffect(() => {
    if (!vaultKey) {
      return undefined;
    }

    let cancelled = false;

    async function loadVault() {
      try {
        const res = await api.getPasswords();
        if (cancelled) return;

        const rawList = Array.isArray(res)
          ? res
          : Array.isArray(res?.items)
            ? res.items
            : [];

        const normalizedRaw = rawList
          .filter((r) => r && typeof r.id === "string" && r.id.length > 0)
          .map((r) => ({
            id: r.id,
            encryptedPayload: r.encryptedPayload,
            iv: r.iv,
            version: r.version ?? 2,
            createdAt: r.createdAt || null,
            updatedAt: r.updatedAt || null,
          }));

        const decryptedEntries = await Promise.all(
          normalizedRaw.map((record) => safeDecryptRecord(record, vaultKey)),
        );

        if (cancelled) return;

        setRawItems(normalizedRaw);
        setItems(decryptedEntries.filter(Boolean));
        setLoadError(null);
        setLoading(false);
      } catch (err) {
        if (cancelled) return;
        setLoadError(getErrorMessage(err, "Unable to load your vault entries."));
        setLoading(false);
      }
    }

    loadVault();

    return () => {
      cancelled = true;
    };
  }, [vaultKey, reloadToken]);

  const clearRevealTimer = useCallback((id) => {
    if (timersRef.current.reveal[id]) {
      clearTimeout(timersRef.current.reveal[id]);
      delete timersRef.current.reveal[id];
    }
  }, []);

  const handleRetryLoad = () => {
    setLoading(true);
    setLoadError(null);
    setReloadToken((n) => n + 1);
  };

  const openAddModal = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setShowFormPassword(false);
    setShowGenerator(false);
    setIsMenuOpen(false);
    setIsFormOpen(true);
  };

  const handleStartEdit = (item) => {
    setEditingId(item.id);
    setForm({
      site: item.site || "",
      username: item.username || "",
      password: item.password || "",
      category: CATEGORIES.includes(item.category) ? item.category : "General",
      notes: item.notes || "",
    });
    setShowFormPassword(false);
    setShowGenerator(false);
    setConfirmDeleteId(null);
    setIsMenuOpen(false);
    setIsFormOpen(true);
  };

  const handleQuickGenerate = () => {
    const generated = generateStrongPassword({
      length: 20,
      uppercase: true,
      lowercase: true,
      numbers: true,
      symbols: true,
    });
    setForm((prev) => ({ ...prev, password: generated }));
  };

  const handleSave = async (e) => {
    e.preventDefault();

    const trimmedSite = form.site.trim();
    const trimmedUsername = form.username.trim();
    const trimmedNotes = form.notes.trim();

    if (!vaultKey) {
      toast.error("Vault key is unavailable. Please unlock your vault.");
      return;
    }

    if (
      trimmedSite.length < 1 ||
      trimmedUsername.length < 1 ||
      form.password.length < 1
    ) {
      toast.warn("Website, username, and password are required.");
      return;
    }

    setSaving(true);
    try {
      const category = CATEGORIES.includes(form.category)
        ? form.category
        : "General";
      const updatedAt = new Date().toISOString();
      const payload = {
        site: trimmedSite,
        username: trimmedUsername,
        password: form.password,
        category,
        notes: trimmedNotes,
        updatedAt,
      };

      if (!editingId) {
        const id = crypto.randomUUID();
        const encrypted = await encryptVaultEntry(payload, vaultKey, id);
        const recordToSave = {
          id,
          encryptedPayload: encrypted.encryptedPayload,
          iv: encrypted.iv,
          version: encrypted.version,
        };

        await api.createPassword(recordToSave);

        setItems((prev) => [
          {
            id,
            site: payload.site,
            username: payload.username,
            password: payload.password,
            category: payload.category,
            notes: payload.notes,
            decryptionFailed: false,
            createdAt: updatedAt,
            updatedAt,
          },
          ...prev,
        ]);
        setRawItems((prev) => [
          { ...recordToSave, createdAt: updatedAt, updatedAt },
          ...prev,
        ]);
        closeModal();
        toast.success("Login saved to vault.");
      } else {
        const currentEditId = editingId;
        const encrypted = await encryptVaultEntry(
          payload,
          vaultKey,
          currentEditId,
        );
        const updatePayload = {
          encryptedPayload: encrypted.encryptedPayload,
          iv: encrypted.iv,
          version: encrypted.version,
        };

        await api.updatePassword(currentEditId, updatePayload);

        setItems((prev) =>
          prev.map((item) =>
            item.id === currentEditId
              ? {
                  ...item,
                  site: payload.site,
                  username: payload.username,
                  password: payload.password,
                  category: payload.category,
                  notes: payload.notes,
                  decryptionFailed: false,
                  updatedAt,
                }
              : item,
          ),
        );
        setRawItems((prev) =>
          prev.map((r) =>
            r.id === currentEditId ? { ...r, ...updatePayload, updatedAt } : r,
          ),
        );
        setBreachResults((prev) => {
          if (!(currentEditId in prev)) return prev;
          const next = { ...prev };
          delete next[currentEditId];
          return next;
        });

        closeModal();
        toast.success("Login updated.");
      }
    } catch (err) {
      toast.error(
        getErrorMessage(
          err,
          editingId ? "Failed to update login." : "Failed to save login.",
        ),
      );
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async (id) => {
    setDeletingId(id);
    try {
      await api.deletePassword(id);
      clearRevealTimer(id);
      setItems((prev) => prev.filter((item) => item.id !== id));
      setRawItems((prev) => prev.filter((r) => r.id !== id));
      setBreachResults((prev) => {
        if (!(id in prev)) return prev;
        const next = { ...prev };
        delete next[id];
        return next;
      });
      setRevealedIds((prev) => {
        if (!prev[id]) return prev;
        const next = { ...prev };
        delete next[id];
        return next;
      });
      if (editingId === id) {
        closeModal();
      }
      setConfirmDeleteId(null);
      toast.success("Entry deleted.");
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to delete entry."));
    } finally {
      setDeletingId(null);
    }
  };

  const toggleRevealPassword = (id) => {
    const isRevealed = Boolean(revealedIds[id]);
    clearRevealTimer(id);

    if (isRevealed) {
      setRevealedIds((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      return;
    }

    setRevealedIds((prev) => ({ ...prev, [id]: true }));
    timersRef.current.reveal[id] = setTimeout(() => {
      setRevealedIds((prev) => {
        if (!prev[id]) return prev;
        const next = { ...prev };
        delete next[id];
        return next;
      });
      delete timersRef.current.reveal[id];
    }, REVEAL_TIMEOUT_MS);
  };

  const showCopiedBadge = (key) => {
    setCopiedField(key);
    if (timersRef.current.copied) {
      clearTimeout(timersRef.current.copied);
    }
    timersRef.current.copied = setTimeout(() => {
      setCopiedField((current) => (current === key ? null : current));
      timersRef.current.copied = null;
    }, COPIED_BADGE_MS);
  };

  const handleCopyUsername = async (item) => {
    try {
      await navigator.clipboard.writeText(item.username);
      showCopiedBadge(`user:${item.id}`);
      toast.success("Username copied.");
    } catch {
      toast.error("Unable to copy username to clipboard.");
    }
  };

  const handleCopyPassword = async (item) => {
    const secret = item.password;
    try {
      await navigator.clipboard.writeText(secret);
      showCopiedBadge(`pass:${item.id}`);
      toast.success("Password copied. Clipboard will clear in 30s.");

      if (timersRef.current.clipboard) {
        clearTimeout(timersRef.current.clipboard);
      }
      timersRef.current.clipboard = setTimeout(async () => {
        timersRef.current.clipboard = null;
        try {
          if (
            navigator.clipboard &&
            typeof navigator.clipboard.readText === "function"
          ) {
            const currentText = await navigator.clipboard.readText();
            if (currentText === secret) {
              await navigator.clipboard.writeText("");
            }
          }
        } catch {
          // Best-effort clipboard clear; permission may not be granted.
        }
      }, CLIPBOARD_CLEAR_MS);
    } catch {
      toast.error("Unable to copy password to clipboard.");
    }
  };

  const handleCheckBreach = async (item) => {
    if (!item?.password) return;
    setCheckingId(item.id);
    try {
      const result = await checkPasswordBreach(item.password, {
        proxyFetcher: (prefix) =>
          api
            .getBreachRange(prefix)
            .then((r) =>
              typeof r === "string"
                ? r
                : (r?.range ?? r?.rangeText ?? r?.data ?? ""),
            ),
      });

      const count =
        typeof result === "number" ? result : Number(result?.count ?? 0);
      const breached =
        typeof result === "boolean"
          ? result
          : typeof result?.breached === "boolean"
            ? result.breached
            : count > 0;

      setBreachResults((prev) => ({
        ...prev,
        [item.id]: {
          status: breached ? "breached" : "safe",
          count: Number.isFinite(count) ? count : 0,
        },
      }));

      if (breached) {
        toast.warn(
          `Password for ${item.site} appeared in ${count.toLocaleString()} known breaches.`,
        );
      } else {
        toast.success(`No known breaches found for ${item.site}.`);
      }
    } catch (err) {
      setBreachResults((prev) => ({
        ...prev,
        [item.id]: { status: "error", count: 0 },
      }));
      toast.error(
        getErrorMessage(err, "Breach check failed. Please try again."),
      );
    } finally {
      setCheckingId((current) => (current === item.id ? null : current));
    }
  };

  const handleExportBackup = () => {
    setIsMenuOpen(false);
    if (rawItems.length === 0) return;

    const payload = {
      format: "vaultx-encrypted-backup-v2",
      exportedAt: new Date().toISOString(),
      kdfSalt: user?.kdfSalt || null,
      kdfIterations: user?.kdfIterations || null,
      items: rawItems.map((r) => ({
        id: r.id,
        encryptedPayload: r.encryptedPayload,
        iv: r.iv,
        version: r.version ?? 2,
      })),
    };

    const dateStr = new Date().toISOString().slice(0, 10);
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `vaultx-encrypted-backup-${dateStr}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    toast.success("Encrypted backup exported.");
  };

  const handleImportFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !vaultKey) return;

    setImporting(true);
    try {
      const text = await readFileAsText(file);
      let parsed;
      try {
        parsed = JSON.parse(text);
      } catch {
        toast.error(
          "Invalid backup file. Please select a valid VaultX JSON backup.",
        );
        return;
      }

      const supportedFormats = new Set([
        "vaultx-encrypted-backup-v2",
        "passop-encrypted-backup-v2",
      ]);
      if (
        !supportedFormats.has(parsed?.format) ||
        !Array.isArray(parsed.items) ||
        parsed.items.length === 0
      ) {
        toast.error(
          "Unsupported or empty backup file. Expected vaultx-encrypted-backup-v2.",
        );
        return;
      }

      const verifiedEntries = [];
      for (const candidate of parsed.items) {
        if (
          !candidate ||
          typeof candidate.id !== "string" ||
          !candidate.id.trim() ||
          typeof candidate.encryptedPayload !== "string" ||
          !candidate.encryptedPayload ||
          typeof candidate.iv !== "string" ||
          !candidate.iv
        ) {
          toast.error("Backup file contains malformed entries.");
          return;
        }

        let decrypted;
        try {
          decrypted = await decryptVaultEntry(
            candidate.encryptedPayload,
            candidate.iv,
            vaultKey,
            candidate.id,
          );
        } catch {
          toast.error(
            "Backup could not be decrypted with your current vault key.",
          );
          return;
        }

        if (
          !decrypted ||
          typeof decrypted !== "object" ||
          decrypted.decryptionFailed === true ||
          decrypted.password === "DECRYPTION_FAILED"
        ) {
          toast.error(
            "Backup could not be decrypted with your current vault key.",
          );
          return;
        }

        verifiedEntries.push({
          raw: {
            id: candidate.id,
            encryptedPayload: candidate.encryptedPayload,
            iv: candidate.iv,
            version: 2,
          },
          decrypted: {
            id: candidate.id,
            site: typeof decrypted.site === "string" ? decrypted.site : "",
            username:
              typeof decrypted.username === "string" ? decrypted.username : "",
            password:
              typeof decrypted.password === "string" ? decrypted.password : "",
            category: CATEGORIES.includes(decrypted.category)
              ? decrypted.category
              : "General",
            notes: typeof decrypted.notes === "string" ? decrypted.notes : "",
            decryptionFailed: false,
            createdAt: null,
            updatedAt: decrypted.updatedAt || null,
          },
        });
      }

      const existingIds = new Set(items.map((item) => item.id));
      const seenInFile = new Set();
      const newEntries = [];
      let skippedCount = 0;

      for (const entry of verifiedEntries) {
        if (existingIds.has(entry.raw.id) || seenInFile.has(entry.raw.id)) {
          skippedCount += 1;
          continue;
        }
        seenInFile.add(entry.raw.id);
        newEntries.push(entry);
      }

      if (newEntries.length === 0) {
        toast.info("All entries in this backup are already in your vault.");
        return;
      }

      const toUpload = newEntries.map((entry) => entry.raw);
      const BATCH_SIZE = 500;
      for (let i = 0; i < toUpload.length; i += BATCH_SIZE) {
        await api.importPasswords(toUpload.slice(i, i + BATCH_SIZE));
      }

      const importedDecrypted = newEntries.map((entry) => entry.decrypted);
      const importedRaw = newEntries.map((entry) => entry.raw);

      setItems((prev) => [...importedDecrypted, ...prev]);
      setRawItems((prev) => [...importedRaw, ...prev]);

      const entryWord = newEntries.length === 1 ? "entry" : "entries";
      if (skippedCount > 0) {
        toast.success(
          `Imported ${newEntries.length} ${entryWord} (${skippedCount} skipped as duplicates).`,
        );
      } else {
        toast.success(`Imported ${newEntries.length} ${entryWord}.`);
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to import encrypted backup."));
    } finally {
      setImporting(false);
    }
  };

  const categoryCounts = useMemo(() => {
    const counts = { All: items.length };
    for (const cat of CATEGORIES) {
      counts[cat] = 0;
    }
    for (const item of items) {
      if (!item.decryptionFailed && Object.hasOwn(counts, item.category)) {
        counts[item.category] += 1;
      }
    }
    return counts;
  }, [items]);

  const statusCounts = useMemo(() => {
    let breachedCount = 0;
    let undecryptableCount = 0;

    for (const item of items) {
      if (item.decryptionFailed) {
        undecryptableCount += 1;
        continue;
      }
      if (breachResults[item.id]?.status === "breached") {
        breachedCount += 1;
      }
    }

    return { breachedCount, undecryptableCount };
  }, [items, breachResults]);

  const filteredItems = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return items.filter((item) => {
      if (item.decryptionFailed) {
        return selectedCategory === "All" && query.length === 0;
      }
      if (selectedCategory !== "All" && item.category !== selectedCategory) {
        return false;
      }
      if (!query) return true;
      return (
        item.site.toLowerCase().includes(query) ||
        item.username.toLowerCase().includes(query) ||
        item.notes.toLowerCase().includes(query) ||
        item.category.toLowerCase().includes(query)
      );
    });
  }, [items, searchTerm, selectedCategory]);

  const formStrength = useMemo(
    () =>
      form.password.length > 0 ? evaluatePasswordStrength(form.password) : null,
    [form.password],
  );

  const formMeter = formStrength
    ? getStrengthMeterStyle(formStrength.score ?? 0, true)
    : null;
  const formEntropy = formStrength
    ? (formStrength.entropy ?? formStrength.entropyBits ?? 0)
    : 0;

  return (
    <div className="w-full max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
      {/* Hidden Backup File Input */}
      <label htmlFor="vault-import-file" className="sr-only">
        Import encrypted backup file
      </label>
      <input
        ref={fileInputRef}
        id="vault-import-file"
        type="file"
        accept="application/json,.json"
        onChange={handleImportFileChange}
        className="hidden"
      />

      {/* Clean Top Header Row */}
      <header className="flex items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            Vault
          </h1>

          {!loading && !loadError && (
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium tabular-nums bg-slate-200/75 dark:bg-white/[0.07] text-slate-600 dark:text-slate-300">
              {items.length} {items.length === 1 ? "item" : "items"}
            </span>
          )}

          {statusCounts.breachedCount > 0 && (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold tabular-nums bg-red-50 dark:bg-red-500/15 text-red-600 dark:text-red-400 border border-red-200/80 dark:border-red-500/25">
              <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
              <span>{statusCounts.breachedCount} breached</span>
            </span>
          )}

          {statusCounts.undecryptableCount > 0 && (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium tabular-nums bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-200/80 dark:border-amber-500/25">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>{statusCounts.undecryptableCount} unreadable</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white rounded-xl px-4 py-2 text-sm font-semibold shadow-sm transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add login</span>
          </button>

          {/* Compact Backup Menu Popover */}
          <div ref={menuRef} className="relative">
            <button
              type="button"
              onClick={() => setIsMenuOpen((prev) => !prev)}
              aria-haspopup="menu"
              aria-expanded={isMenuOpen}
              aria-label="Backup options"
              title="Backup options"
              className="inline-flex items-center justify-center h-9 w-9 rounded-xl bg-white/95 dark:bg-[#111827]/95 border border-slate-200/80 dark:border-white/[0.08] hover:border-slate-300 dark:hover:border-white/[0.15] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 shadow-2xs transition-colors cursor-pointer"
            >
              {importing ? (
                <Loader2 className="w-4 h-4 animate-spin text-indigo-600 dark:text-indigo-400" />
              ) : (
                <MoreHorizontal className="w-4 h-4" />
              )}
            </button>

            {isMenuOpen && (
              <div
                role="menu"
                aria-label="Vault backup actions"
                className="absolute right-0 mt-2 w-60 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200/80 dark:border-white/[0.08] shadow-xl p-1.5 z-30"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={handleExportBackup}
                  disabled={rawItems.length === 0}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-sm font-medium rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-white/[0.06] transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <Download className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0" />
                  <span>Export encrypted backup</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setIsMenuOpen(false);
                    fileInputRef.current?.click();
                  }}
                  disabled={importing}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-sm font-medium rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-white/[0.06] transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <Upload className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0" />
                  <span>{importing ? "Importing..." : "Import backup"}</span>
                </button>

                <div className="mt-1 pt-1.5 px-3 pb-1 border-t border-slate-100 dark:border-white/[0.06] flex items-center gap-1.5 text-[11px] text-slate-400 dark:text-slate-500">
                  <Lock className="w-3 h-3 shrink-0" />
                  <span>AES-256-GCM verified JSON</span>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Sleek Search & Category Filter Row */}
      <section aria-label="Search and filter vault" className="space-y-3">
        <div className="relative">
          <label htmlFor="vault-search" className="sr-only">
            Search vault
          </label>
          <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            id="vault-search"
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search vault..."
            className="w-full pl-11 pr-10 py-2.5 text-sm bg-white/95 dark:bg-[#111827]/95 border border-slate-200/80 dark:border-white/[0.08] text-slate-900 dark:text-slate-50 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-2xl shadow-[0_2px_8px_rgba(15,23,42,0.03)] dark:shadow-none focus:border-indigo-500 dark:focus:border-indigo-400 focus:ring-3 focus:ring-indigo-500/15 dark:focus:ring-indigo-400/20 focus:outline-none transition-all"
          />
          {searchTerm.length > 0 && (
            <button
              type="button"
              onClick={() => setSearchTerm("")}
              aria-label="Clear search"
              title="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 dark:text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Horizontal Scrollable Category Pills */}
        <nav
          aria-label="Filter by category"
          className="flex items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1"
        >
          {["All", ...CATEGORIES].map((cat) => {
            const isActive = selectedCategory === cat;
            const count = categoryCounts[cat] ?? 0;

            return (
              <button
                key={cat}
                type="button"
                aria-pressed={isActive}
                onClick={() => setSelectedCategory(cat)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap shrink-0 border transition-all cursor-pointer ${
                  isActive
                    ? "bg-indigo-600 dark:bg-indigo-500 text-white border-transparent shadow-xs"
                    : "bg-white/85 dark:bg-[#111827]/85 text-slate-600 dark:text-slate-300 border-slate-200/80 dark:border-white/[0.08] hover:border-slate-300 dark:hover:border-white/[0.15] hover:text-slate-900 dark:hover:text-slate-100"
                }`}
              >
                <span>{cat}</span>
                {!loading && count > 0 && (
                  <span
                    className={`text-[11px] tabular-nums ${
                      isActive
                        ? "text-white/80"
                        : "text-slate-400 dark:text-slate-500"
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </section>

      {/* Vault Entries Section */}
      <section aria-label="Saved vault logins">
        {/* Loading Skeleton */}
        {loading && (
          <div
            className="space-y-2.5"
            aria-busy="true"
            aria-label="Loading vault entries"
          >
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                className="bg-white/95 dark:bg-[#111827]/95 border border-slate-200/80 dark:border-white/[0.08] rounded-2xl px-4 sm:px-5 py-4 flex items-center justify-between gap-4 animate-pulse"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="h-10 w-10 rounded-xl bg-slate-200/75 dark:bg-white/[0.07] shrink-0" />
                  <div className="space-y-2">
                    <div className="h-4 w-36 rounded-md bg-slate-200/75 dark:bg-white/[0.07]" />
                    <div className="h-3 w-48 rounded-md bg-slate-200/50 dark:bg-white/[0.05]" />
                  </div>
                </div>
                <div className="hidden sm:flex items-center gap-2">
                  <div className="h-5 w-16 rounded-md bg-slate-200/60 dark:bg-white/[0.06]" />
                  <div className="h-8 w-8 rounded-xl bg-slate-200/70 dark:bg-white/[0.07]" />
                  <div className="h-8 w-8 rounded-xl bg-slate-200/70 dark:bg-white/[0.07]" />
                  <div className="h-8 w-8 rounded-xl bg-slate-200/70 dark:bg-white/[0.07]" />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Load Error State */}
        {!loading && loadError && (
          <div className="bg-white/95 dark:bg-[#111827]/95 border border-red-200/80 dark:border-red-500/25 rounded-2xl px-6 py-10 text-center space-y-3.5">
            <div className="w-11 h-11 mx-auto rounded-2xl bg-red-50 dark:bg-red-500/15 border border-red-200/70 dark:border-red-500/25 flex items-center justify-center text-red-600 dark:text-red-400">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                Unable to load vault
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                {loadError}
              </p>
            </div>
            <button
              type="button"
              onClick={handleRetryLoad}
              className="inline-flex items-center justify-center px-4 py-2 text-sm font-semibold rounded-xl bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white shadow-sm transition-colors cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {/* Empty Vault State */}
        {!loading && !loadError && items.length === 0 && (
          <div className="bg-white/95 dark:bg-[#111827]/95 border border-slate-200/80 dark:border-white/[0.08] rounded-3xl px-6 py-16 text-center shadow-[0_2px_8px_rgba(15,23,42,0.03)]">
            <div className="w-12 h-12 mx-auto mb-4 rounded-2xl bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/70 dark:border-indigo-400/20 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
              <KeyRound className="w-6 h-6" />
            </div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
              Your vault is empty
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1.5 max-w-sm mx-auto leading-relaxed">
              Save your first login or import an encrypted backup. Everything is
              encrypted locally before syncing.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={openAddModal}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold rounded-xl bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white shadow-sm transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add your first login</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={importing}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium rounded-xl bg-white dark:bg-[#0B0F1A] border border-slate-200/90 dark:border-white/[0.1] hover:border-slate-300 dark:hover:border-white/[0.2] text-slate-700 dark:text-slate-200 transition-colors cursor-pointer disabled:opacity-50"
              >
                <Upload className="w-4 h-4" />
                <span>Import backup</span>
              </button>
            </div>
          </div>
        )}

        {/* Filtered Empty State */}
        {!loading &&
          !loadError &&
          items.length > 0 &&
          filteredItems.length === 0 && (
            <div className="bg-white/95 dark:bg-[#111827]/95 border border-slate-200/80 dark:border-white/[0.08] rounded-3xl px-6 py-14 text-center space-y-3">
              <div className="w-11 h-11 mx-auto rounded-2xl bg-slate-100 dark:bg-white/[0.06] flex items-center justify-center text-slate-400 dark:text-slate-500">
                <Search className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                  No matching logins
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                  Nothing found
                  {searchTerm.trim() ? ` for "${searchTerm.trim()}"` : ""}
                  {selectedCategory !== "All" ? ` in ${selectedCategory}` : ""}.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSearchTerm("");
                  setSelectedCategory("All");
                }}
                className="inline-flex items-center justify-center px-4 py-2 text-sm font-medium rounded-xl bg-slate-100 hover:bg-slate-200/80 dark:bg-white/[0.07] dark:hover:bg-white/[0.12] text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
              >
                Clear filters
              </button>
            </div>
          )}

        {/* Airy, Tactile Vault Entry Rows */}
        {!loading && !loadError && filteredItems.length > 0 && (
          <div className="space-y-2.5">
            {filteredItems.map((item) => {
              const isConfirmingDelete = confirmDeleteId === item.id;
              const isDeleting = deletingId === item.id;

              if (item.decryptionFailed) {
                return (
                  <article
                    key={item.id}
                    className="bg-amber-50/75 dark:bg-amber-500/[0.08] border border-amber-200/80 dark:border-amber-500/25 rounded-2xl px-4 sm:px-5 py-3.5 sm:py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-all"
                  >
                    <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                      <div className="h-10 w-10 rounded-xl bg-amber-100/90 dark:bg-amber-500/20 border border-amber-200/80 dark:border-amber-400/25 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                        <AlertTriangle className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                          Could not decrypt entry
                        </h3>
                        <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                          Encrypted with a different key or corrupted
                          ciphertext. Kept intact until you remove it.
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                      {isConfirmingDelete ? (
                        <div
                          className="flex items-center gap-1.5"
                          role="group"
                          aria-label="Confirm delete unreadable entry"
                        >
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => handleConfirmDelete(item.id)}
                            className="px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-red-600 hover:bg-red-700 dark:bg-red-500 dark:hover:bg-red-400 text-white transition-colors cursor-pointer disabled:opacity-50"
                          >
                            {isDeleting ? "Deleting..." : "Confirm"}
                          </button>
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2.5 py-1.5 text-xs font-medium rounded-lg bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-white/[0.1] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 transition-colors cursor-pointer disabled:opacity-50"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(item.id)}
                          aria-label="Delete unreadable entry"
                          title="Delete unreadable entry"
                          className="p-2 rounded-xl text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/15 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </article>
                );
              }

              const safeUrl = getSafeExternalUrl(item.site);
              const avatar = getDomainAvatar(item.site);
              const isRevealed = Boolean(revealedIds[item.id]);
              const breach = breachResults[item.id];
              const isChecking = checkingId === item.id;
              const isUserCopied = copiedField === `user:${item.id}`;
              const isPassCopied = copiedField === `pass:${item.id}`;

              const breachTitle = isChecking
                ? "Checking breach status..."
                : breach?.status === "breached"
                  ? `Breached (${breach.count.toLocaleString()} exposures) — click to re-check`
                  : breach?.status === "safe"
                    ? "No known breaches — click to re-check"
                    : breach?.status === "error"
                      ? "Breach check failed — click to retry"
                      : "Check password breach (HIBP)";

              return (
                <article
                  key={item.id}
                  className="group bg-white/95 dark:bg-[#111827]/95 border border-slate-200/80 dark:border-white/[0.08] hover:border-slate-300 dark:hover:border-white/[0.15] rounded-2xl px-4 sm:px-5 py-3.5 sm:py-4 shadow-[0_2px_8px_rgba(15,23,42,0.03)] dark:shadow-[0_2px_10px_rgba(0,0,0,0.2)] transition-all"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
                    {/* Left Group: Avatar, Site, Category, Clickable Username, Optional Notes */}
                    <div className="flex items-start sm:items-center gap-3.5 min-w-0 flex-1">
                      <div
                        className={`h-10 w-10 rounded-xl border font-semibold text-sm flex items-center justify-center shrink-0 select-none ${avatar.paletteClass}`}
                        aria-hidden="true"
                      >
                        {avatar.letter}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 min-w-0 flex-wrap sm:flex-nowrap">
                          <h3 className="text-[15px] font-semibold text-slate-900 dark:text-slate-50 truncate">
                            {item.site}
                          </h3>

                          {safeUrl && (
                            <a
                              href={safeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`Open ${item.site} in new tab`}
                              title={`Open ${item.site}`}
                              className="p-0.5 rounded-md text-slate-400 dark:text-slate-500 opacity-65 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 hover:text-indigo-600 dark:hover:text-indigo-400 transition-all shrink-0"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          )}

                          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-100 dark:bg-white/[0.06] text-slate-500 dark:text-slate-400 shrink-0">
                            {item.category}
                          </span>

                          {breach?.status === "breached" && (
                            <span
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold tabular-nums bg-red-50 dark:bg-red-500/15 text-red-600 dark:text-red-400 shrink-0"
                              title={`Exposed in ${breach.count.toLocaleString()} known breaches`}
                            >
                              Breached
                            </span>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => handleCopyUsername(item)}
                          aria-label={`Copy username for ${item.site}`}
                          title={
                            isUserCopied ? "Username copied" : "Click to copy username"
                          }
                          className="group/user mt-0.5 inline-flex items-center gap-1.5 max-w-full text-[13px] text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer text-left"
                        >
                          <span className="truncate">{item.username}</span>
                          {isUserCopied ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400 shrink-0">
                              <Check className="w-3.5 h-3.5" />
                              <span>Copied</span>
                            </span>
                          ) : (
                            <Copy className="w-3 h-3 shrink-0 opacity-0 group-hover/user:opacity-100 sm:group-hover:opacity-50 transition-opacity" />
                          )}
                        </button>

                        {item.notes && (
                          <p
                            className="mt-1 text-xs text-slate-400 dark:text-slate-500 truncate"
                            title={item.notes}
                          >
                            {item.notes}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Right Group: Compact Password Display & Sleek Action Toolbar */}
                    <div className="flex items-center justify-between sm:justify-end gap-2.5 sm:gap-3 shrink-0 pt-2.5 sm:pt-0 border-t sm:border-t-0 border-slate-100 dark:border-white/[0.06]">
                      {isRevealed ? (
                        <code className="font-mono text-xs sm:text-[13px] text-slate-800 dark:text-slate-100 bg-indigo-50/75 dark:bg-indigo-500/10 border border-indigo-200/70 dark:border-indigo-400/20 px-2.5 py-1 rounded-lg max-w-[200px] sm:max-w-[220px] break-all select-all">
                          {item.password}
                        </code>
                      ) : (
                        <span
                          className="font-mono text-xs tracking-[0.22em] text-slate-400 dark:text-slate-500 select-none px-1"
                          aria-label="Hidden password"
                        >
                          ••••••••
                        </span>
                      )}

                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => toggleRevealPassword(item.id)}
                          aria-label={
                            isRevealed
                              ? `Hide password for ${item.site}`
                              : `Reveal password for ${item.site}`
                          }
                          title={
                            isRevealed
                              ? "Hide password"
                              : "Reveal password (auto-hides in 15s)"
                          }
                          className={`p-2 rounded-xl transition-colors cursor-pointer ${
                            isRevealed
                              ? "text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-500/15"
                              : "text-slate-400 dark:text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                          }`}
                        >
                          {isRevealed ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleCopyPassword(item)}
                          aria-label={`Copy password for ${item.site}`}
                          title={
                            isPassCopied
                              ? "Password copied"
                              : "Copy password (clears in 30s)"
                          }
                          className="p-2 rounded-xl text-slate-400 dark:text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                        >
                          {isPassCopied ? (
                            <Check className="w-4 h-4 text-emerald-500 dark:text-emerald-400" />
                          ) : (
                            <Copy className="w-4 h-4" />
                          )}
                        </button>

                        <button
                          type="button"
                          disabled={isChecking}
                          onClick={() => handleCheckBreach(item)}
                          aria-label={`Check breach status for ${item.site}`}
                          title={breachTitle}
                          className={`p-2 rounded-xl transition-colors cursor-pointer disabled:cursor-wait ${
                            breach?.status === "breached"
                              ? "text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-500/15 hover:bg-red-100/80 dark:hover:bg-red-500/25"
                              : breach?.status === "safe"
                                ? "text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-500/15"
                                : breach?.status === "error"
                                  ? "text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-500/15"
                                  : "text-slate-400 dark:text-slate-500 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                          }`}
                        >
                          {isChecking ? (
                            <Loader2 className="w-4 h-4 animate-spin text-indigo-600 dark:text-indigo-400" />
                          ) : breach?.status === "breached" ? (
                            <ShieldAlert className="w-4 h-4" />
                          ) : breach?.status === "safe" ? (
                            <ShieldCheck className="w-4 h-4" />
                          ) : breach?.status === "error" ? (
                            <AlertTriangle className="w-4 h-4" />
                          ) : (
                            <Shield className="w-4 h-4" />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleStartEdit(item)}
                          aria-label={`Edit ${item.site}`}
                          title="Edit login"
                          className="p-2 rounded-xl text-slate-400 dark:text-slate-500 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>

                        {isConfirmingDelete ? (
                          <div
                            className="flex items-center gap-1 pl-1"
                            role="group"
                            aria-label={`Confirm delete ${item.site}`}
                          >
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => handleConfirmDelete(item.id)}
                              className="px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-red-600 hover:bg-red-700 dark:bg-red-500 dark:hover:bg-red-400 text-white transition-colors cursor-pointer disabled:opacity-50"
                            >
                              {isDeleting ? "..." : "Confirm"}
                            </button>
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1.5 text-xs font-medium rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors cursor-pointer disabled:opacity-50"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(item.id)}
                            aria-label={`Delete ${item.site}`}
                            title="Delete login"
                            className="p-2 rounded-xl text-slate-400 dark:text-slate-500 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/15 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Centered Add / Edit Modal Dialog */}
      {isFormOpen && (
        <div
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget && !saving) {
              closeModal();
            }
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-950/45 dark:bg-black/65 backdrop-blur-xs overflow-y-auto"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="vault-modal-title"
            className="bg-white dark:bg-[#111827] border border-slate-200/80 dark:border-white/[0.08] rounded-3xl shadow-2xl max-w-lg w-full p-6 sm:p-7 my-auto max-h-[92vh] overflow-y-auto"
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between gap-3 mb-5">
              <h2
                id="vault-modal-title"
                className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-50"
              >
                {editingId ? "Edit login" : "Add login"}
              </h2>
              <button
                type="button"
                disabled={saving}
                onClick={closeModal}
                aria-label="Close modal"
                title="Close"
                className="p-1.5 rounded-xl text-slate-400 dark:text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/[0.08] transition-colors cursor-pointer disabled:opacity-50"
              >
                <X className="w-4.5 h-4.5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4" noValidate>
              {/* Website */}
              <div>
                <label
                  htmlFor="entry-site"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5"
                >
                  Website
                </label>
                <input
                  ref={siteInputRef}
                  id="entry-site"
                  name="site"
                  type="text"
                  value={form.site}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, site: e.target.value }))
                  }
                  placeholder="https://github.com"
                  autoComplete="off"
                  className={INPUT_CLASS}
                />
              </div>

              {/* Username or email */}
              <div>
                <label
                  htmlFor="entry-username"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5"
                >
                  Username or email
                </label>
                <input
                  id="entry-username"
                  name="username"
                  type="text"
                  value={form.username}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, username: e.target.value }))
                  }
                  placeholder="name@company.com"
                  autoComplete="off"
                  className={INPUT_CLASS}
                />
              </div>

              {/* Password */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="entry-password"
                    className="block text-xs font-medium text-slate-600 dark:text-slate-300"
                  >
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowGenerator((prev) => !prev)}
                    aria-expanded={showGenerator}
                    className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 transition-colors cursor-pointer"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>{showGenerator ? "Hide generator" : "Customize"}</span>
                  </button>
                </div>

                <div className="relative">
                  <input
                    id="entry-password"
                    name="password"
                    type={showFormPassword ? "text" : "password"}
                    value={form.password}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, password: e.target.value }))
                    }
                    placeholder="Enter or generate a password"
                    autoComplete="new-password"
                    spellCheck={false}
                    className={`${INPUT_CLASS} pr-20 ${
                      showFormPassword ? "font-mono" : ""
                    }`}
                  />
                  <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={handleQuickGenerate}
                      aria-label="Quick generate strong password"
                      title="Quick generate strong password"
                      className="p-1.5 rounded-lg text-slate-400 dark:text-slate-500 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-200/60 dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
                    >
                      <Wand2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowFormPassword((prev) => !prev)}
                      aria-label={
                        showFormPassword ? "Hide password" : "Show password"
                      }
                      title={
                        showFormPassword ? "Hide password" : "Show password"
                      }
                      className="p-1.5 rounded-lg text-slate-400 dark:text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/60 dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
                    >
                      {showFormPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {formStrength && formMeter && (
                  <div className="space-y-1 pt-0.5">
                    <div
                      className="flex items-center gap-1.5"
                      aria-hidden="true"
                    >
                      {[0, 1, 2, 3].map((idx) => (
                        <div
                          key={idx}
                          className={`h-1 flex-1 rounded-full transition-colors ${
                            idx < formMeter.filledBars
                              ? formMeter.barClass
                              : "bg-slate-200 dark:bg-white/[0.08]"
                          }`}
                        />
                      ))}
                    </div>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className={`font-semibold ${formMeter.textClass}`}>
                        {formStrength.label}
                      </span>
                      <span className="font-mono text-slate-400 dark:text-slate-500 tabular-nums">
                        ~{Math.round(formEntropy)} bits
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Expandable Custom Password Generator */}
              {showGenerator && (
                <PasswordGenerator
                  onUsePassword={(pwd) => {
                    setForm((prev) => ({ ...prev, password: pwd }));
                    setShowGenerator(false);
                  }}
                />
              )}

              {/* Category */}
              <div>
                <label
                  htmlFor="entry-category"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5"
                >
                  Category
                </label>
                <select
                  id="entry-category"
                  name="category"
                  value={form.category}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, category: e.target.value }))
                  }
                  className={`${INPUT_CLASS} cursor-pointer`}
                >
                  {CATEGORIES.map((category) => (
                    <option
                      key={category}
                      value={category}
                      className="bg-white dark:bg-[#111827] text-slate-900 dark:text-slate-50"
                    >
                      {category}
                    </option>
                  ))}
                </select>
              </div>

              {/* Optional Notes */}
              <div>
                <label
                  htmlFor="entry-notes"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5"
                >
                  Notes{" "}
                  <span className="font-normal text-slate-400 dark:text-slate-500">
                    (optional)
                  </span>
                </label>
                <textarea
                  id="entry-notes"
                  name="notes"
                  rows={2}
                  value={form.notes}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, notes: e.target.value }))
                  }
                  placeholder="Recovery hints or account notes"
                  className={`${INPUT_CLASS} resize-y`}
                />
              </div>

              {/* Modal Footer */}
              <div className="flex items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-white/[0.06]">
                <span className="hidden sm:inline-flex items-center gap-1.5 text-xs text-slate-400 dark:text-slate-500">
                  <Lock className="w-3.5 h-3.5 text-indigo-500 dark:text-indigo-400" />
                  <span>Encrypted locally</span>
                </span>

                <div className="flex items-center gap-2 ml-auto">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={closeModal}
                    className="px-4 py-2 text-sm font-medium rounded-xl text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold rounded-xl bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white shadow-sm transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>
                      {saving
                        ? "Saving..."
                        : editingId
                          ? "Save changes"
                          : "Save login"}
                    </span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
