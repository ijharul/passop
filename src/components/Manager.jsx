import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "react-toastify";
import {
  AlertTriangle,
  Briefcase,
  Check,
  Code2,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Folder,
  Globe,
  KeyRound,
  LayoutGrid,
  Loader2,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Upload,
  User,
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
  "General",
  "Work",
  "Finance",
  "Developer",
  "Social",
  "Personal",
];

const CATEGORY_META = {
  All: { label: "All Items", Icon: LayoutGrid },
  General: { label: "General", Icon: Folder },
  Work: { label: "Work", Icon: Briefcase },
  Finance: { label: "Finance", Icon: CreditCard },
  Developer: { label: "Developer", Icon: Code2 },
  Social: { label: "Social", Icon: Globe },
  Personal: { label: "Personal", Icon: User },
};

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

const SURFACE_CARD_CLASS =
  "bg-white dark:bg-[#161B22] border border-slate-200/90 dark:border-[#2A313C] rounded-2xl shadow-[0_1px_3px_rgba(15,23,42,0.05),0_8px_24px_-12px_rgba(15,23,42,0.08)] dark:shadow-[0_8px_24px_-12px_rgba(0,0,0,0.45)]";

const INPUT_CLASS =
  "w-full px-3.5 py-2.5 text-sm bg-slate-50/90 dark:bg-[#0D1117] border border-slate-300 dark:border-[#30363D] text-slate-900 dark:text-[#F0F6FC] placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-xl focus:bg-white dark:focus:bg-[#0D1117] focus:border-blue-600 dark:focus:border-blue-500 focus:ring-3 focus:ring-blue-600/15 dark:focus:ring-blue-500/20 focus:outline-none transition-colors";

const PRIMARY_BTN_CLASS =
  "bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white font-semibold rounded-xl shadow-sm transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed";

const SECONDARY_BTN_CLASS =
  "bg-white hover:bg-slate-50 dark:bg-[#21262D] dark:hover:bg-[#2A313C] text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-[#30363D] font-medium rounded-xl transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed";

const AVATAR_PALETTES = [
  "bg-blue-50 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300 border-blue-200/80 dark:border-blue-800/60",
  "bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 border-indigo-200/80 dark:border-indigo-800/60",
  "bg-teal-50 dark:bg-teal-950/70 text-teal-700 dark:text-teal-300 border-teal-200/80 dark:border-teal-800/60",
  "bg-amber-50 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 border-amber-200/80 dark:border-amber-800/60",
  "bg-rose-50 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 border-rose-200/80 dark:border-rose-800/60",
  "bg-violet-50 dark:bg-violet-950/70 text-violet-700 dark:text-violet-300 border-violet-200/80 dark:border-violet-800/60",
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
      barClass: "bg-slate-200 dark:bg-[#2A313C]",
      textClass: "text-slate-500 dark:text-slate-400",
      dotClass: "bg-slate-400 dark:bg-slate-500",
    };
  }
  if (score <= 1) {
    return {
      filledBars: 1,
      barClass: "bg-red-600 dark:bg-red-500",
      textClass: "text-red-600 dark:text-red-400",
      dotClass: "bg-red-500",
    };
  }
  if (score === 2) {
    return {
      filledBars: 2,
      barClass: "bg-amber-500 dark:bg-amber-400",
      textClass: "text-amber-600 dark:text-amber-400",
      dotClass: "bg-amber-500",
    };
  }
  if (score === 3) {
    return {
      filledBars: 3,
      barClass: "bg-emerald-600 dark:bg-emerald-500",
      textClass: "text-emerald-700 dark:text-emerald-400",
      dotClass: "bg-emerald-500",
    };
  }
  return {
    filledBars: 4,
    barClass: "bg-emerald-600 dark:bg-emerald-500",
    textClass: "text-emerald-700 dark:text-emerald-400",
    dotClass: "bg-emerald-500",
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
  const [formFocusTick, setFormFocusTick] = useState(0);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState(null);
  const [editingSiteLabel, setEditingSiteLabel] = useState("");
  const [showFormPassword, setShowFormPassword] = useState(false);
  const [showGenerator, setShowGenerator] = useState(false);
  const [saving, setSaving] = useState(false);

  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");

  const [revealedIds, setRevealedIds] = useState({});
  const [copiedField, setCopiedField] = useState(null);
  const [breachResults, setBreachResults] = useState({});
  const [checkingId, setCheckingId] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [importing, setImporting] = useState(false);

  const formCardRef = useRef(null);
  const siteInputRef = useRef(null);
  const fileInputRef = useRef(null);
  const timersRef = useRef({ reveal: {}, clipboard: null, copied: null });

  const showFormCard = isFormOpen || editingId !== null;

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

  useEffect(() => {
    if (!showFormCard || formFocusTick === 0) {
      return;
    }
    if (typeof formCardRef.current?.scrollIntoView === "function") {
      formCardRef.current.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
    const rafId = requestAnimationFrame(() => {
      siteInputRef.current?.focus();
    });
    return () => cancelAnimationFrame(rafId);
  }, [showFormCard, formFocusTick]);

  useEffect(() => {
    if (!vaultKey) {
      return;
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

  const handleCancelEdit = () => {
    setEditingId(null);
    setEditingSiteLabel("");
    setForm(EMPTY_FORM);
    setShowFormPassword(false);
    setShowGenerator(false);
    setIsFormOpen(false);
  };

  const openEntryForm = () => {
    if (editingId !== null) {
      setEditingId(null);
      setEditingSiteLabel("");
      setForm(EMPTY_FORM);
      setShowFormPassword(false);
      setShowGenerator(false);
    }
    setIsFormOpen(true);
    setFormFocusTick((n) => n + 1);
  };

  const handleToggleAddForm = () => {
    if (editingId !== null) {
      openEntryForm();
      return;
    }

    if (isFormOpen) {
      const hasDraft =
        form.site.trim().length > 0 ||
        form.username.trim().length > 0 ||
        form.password.length > 0 ||
        form.notes.trim().length > 0;
      if (hasDraft) {
        setFormFocusTick((n) => n + 1);
      } else {
        setIsFormOpen(false);
        setShowGenerator(false);
        setShowFormPassword(false);
      }
      return;
    }

    openEntryForm();
  };

  const handleStartEdit = (item) => {
    setEditingId(item.id);
    setEditingSiteLabel(item.site);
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
    setIsFormOpen(true);
    setFormFocusTick((n) => n + 1);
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
        setForm(EMPTY_FORM);
        setShowFormPassword(false);
        setShowGenerator(false);
        setIsFormOpen(false);
        toast.success("Entry saved to vault.");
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

        setEditingId(null);
        setEditingSiteLabel("");
        setForm(EMPTY_FORM);
        setShowFormPassword(false);
        setShowGenerator(false);
        setIsFormOpen(false);
        toast.success("Entry updated.");
      }
    } catch (err) {
      toast.error(
        getErrorMessage(
          err,
          editingId ? "Failed to update entry." : "Failed to save entry.",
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
        handleCancelEdit();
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

  const itemStrengthMap = useMemo(() => {
    const map = {};
    for (const item of items) {
      if (!item.decryptionFailed) {
        map[item.id] = evaluatePasswordStrength(item.password || "");
      }
    }
    return map;
  }, [items]);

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

  const metrics = useMemo(() => {
    let decryptableCount = 0;
    let strongCount = 0;
    let weakCount = 0;
    let breachedCount = 0;
    let checkedCount = 0;
    let undecryptableCount = 0;
    const usedCategories = new Set();

    for (const item of items) {
      if (item.decryptionFailed) {
        undecryptableCount += 1;
        continue;
      }
      decryptableCount += 1;
      usedCategories.add(item.category);

      const strength = itemStrengthMap[item.id];
      const score = strength?.score ?? 0;
      if (score >= 3) {
        strongCount += 1;
      } else if (score <= 1) {
        weakCount += 1;
      }

      const breach = breachResults[item.id];
      if (breach?.status === "breached") {
        breachedCount += 1;
        checkedCount += 1;
      } else if (breach?.status === "safe") {
        checkedCount += 1;
      }
    }

    return {
      decryptableCount,
      strongCount,
      weakCount,
      breachedCount,
      checkedCount,
      undecryptableCount,
      activeCategoryCount: usedCategories.size,
    };
  }, [items, itemStrengthMap, breachResults]);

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

  const healthTile = (() => {
    if (metrics.breachedCount > 0) {
      return {
        iconBg:
          "bg-red-50 dark:bg-red-950/60 text-red-600 dark:text-red-400 border border-red-200/80 dark:border-red-900/60",
        Icon: ShieldAlert,
        value: `${metrics.breachedCount} Breached`,
        valueClass: "text-red-600 dark:text-red-400",
        detail: `${metrics.strongCount} of ${metrics.decryptableCount} strong passwords`,
      };
    }
    if (metrics.weakCount > 0) {
      return {
        iconBg:
          "bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 border border-amber-200/80 dark:border-amber-900/60",
        Icon: AlertTriangle,
        value: `${metrics.strongCount}/${metrics.decryptableCount} Strong`,
        valueClass: "text-slate-900 dark:text-[#F0F6FC]",
        detail: `${metrics.weakCount} weak ${metrics.weakCount === 1 ? "password" : "passwords"} to review`,
      };
    }
    if (metrics.decryptableCount > 0) {
      return {
        iconBg:
          "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-200/80 dark:border-emerald-900/60",
        Icon: ShieldCheck,
        value: `${metrics.strongCount}/${metrics.decryptableCount} Strong`,
        valueClass: "text-slate-900 dark:text-[#F0F6FC]",
        detail:
          metrics.checkedCount > 0
            ? `${metrics.checkedCount} breach-checked · 0 found`
            : "No weak or breached logins",
      };
    }
    return {
      iconBg:
        "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-200/80 dark:border-emerald-900/60",
      Icon: ShieldCheck,
      value: loading ? "—" : "All Clear",
      valueClass: "text-slate-900 dark:text-[#F0F6FC]",
      detail: "Live entropy & HIBP checks ready",
    };
  })();

  const HealthIcon = healthTile.Icon;

  return (
    <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 py-7 space-y-6">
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

      {/* Top Vault Overview Bar */}
      <header className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight text-slate-900 dark:text-[#F0F6FC]">
              Your Vault
            </h1>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200/80 dark:border-blue-800/60">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>AES-256-GCM · Local encryption</span>
            </span>
            {metrics.undecryptableCount > 0 && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium tabular-nums bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/60">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>{metrics.undecryptableCount} unreadable</span>
              </span>
            )}
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Manage your encrypted credentials, run k-anonymity breach checks,
            and keep offline encrypted snapshots.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportBackup}
            disabled={rawItems.length === 0}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm ${SECONDARY_BTN_CLASS}`}
          >
            <Download className="w-4 h-4" />
            <span>Export</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={importing}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm ${SECONDARY_BTN_CLASS}`}
          >
            {importing ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Upload className="w-4 h-4" />
            )}
            <span>{importing ? "Importing..." : "Import"}</span>
          </button>

          <button
            type="button"
            onClick={handleToggleAddForm}
            aria-expanded={showFormCard}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm ${PRIMARY_BTN_CLASS}`}
          >
            <Plus className="w-4 h-4" />
            <span>Add item</span>
          </button>
        </div>
      </header>

      {/* 3 Compact Summary Stat Cards */}
      <section
        aria-label="Vault overview metrics"
        className="grid grid-cols-1 sm:grid-cols-3 gap-4"
      >
        {/* Stat 1: Saved Logins */}
        <div className={`${SURFACE_CARD_CLASS} p-4 sm:p-5 flex items-start gap-3.5`}>
          <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 border border-blue-200/70 dark:border-blue-800/60 flex items-center justify-center shrink-0">
            <KeyRound className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Saved Logins
            </p>
            <p className="text-xl font-bold tabular-nums text-slate-900 dark:text-[#F0F6FC] mt-0.5">
              {loading ? "—" : items.length}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
              {items.length === 0
                ? "Encrypted in browser"
                : `${metrics.activeCategoryCount} ${metrics.activeCategoryCount === 1 ? "category" : "categories"} organized`}
            </p>
          </div>
        </div>

        {/* Stat 2: Password Health */}
        <div className={`${SURFACE_CARD_CLASS} p-4 sm:p-5 flex items-start gap-3.5`}>
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${healthTile.iconBg}`}
          >
            <HealthIcon className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Password Health
            </p>
            <p
              className={`text-xl font-bold tabular-nums mt-0.5 truncate ${healthTile.valueClass}`}
            >
              {healthTile.value}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
              {healthTile.detail}
            </p>
          </div>
        </div>

        {/* Stat 3: Vault Protection */}
        <div className={`${SURFACE_CARD_CLASS} p-4 sm:p-5 flex items-start gap-3.5`}>
          <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-400 border border-indigo-200/70 dark:border-indigo-800/60 flex items-center justify-center shrink-0">
            <Lock className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Vault Protection
            </p>
            <p className="text-xl font-bold text-slate-900 dark:text-[#F0F6FC] mt-0.5 truncate">
              Zero-Knowledge
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
              Auto-lock 60s · Clipboard 30s
            </p>
          </div>
        </div>
      </section>

      {/* Sidebar + Main Workspace Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Navigation Rail */}
        <aside className="lg:col-span-3 space-y-4">
          {/* Categories Navigation Card */}
          <nav
            aria-label="Vault categories"
            className={`${SURFACE_CARD_CLASS} p-3.5`}
          >
            <div className="px-2.5 pt-0.5 pb-2.5 flex items-center justify-between">
              <h2 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Categories
              </h2>
              {selectedCategory !== "All" && (
                <button
                  type="button"
                  onClick={() => setSelectedCategory("All")}
                  className="text-[11px] font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  Reset
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-1 gap-1">
              {["All", ...CATEGORIES].map((cat) => {
                const { label, Icon } = CATEGORY_META[cat];
                const isSelected = selectedCategory === cat;
                const count = categoryCounts[cat] ?? 0;

                return (
                  <button
                    key={cat}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setSelectedCategory(cat)}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-xs sm:text-[13px] rounded-xl border transition-colors cursor-pointer ${
                      isSelected
                        ? "bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-semibold border-blue-200/80 dark:border-blue-800/60"
                        : "bg-transparent text-slate-600 dark:text-slate-300 font-medium border-transparent hover:bg-slate-50 dark:hover:bg-[#21262D] hover:text-slate-900 dark:hover:text-[#F0F6FC]"
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          isSelected
                            ? "text-blue-700 dark:text-blue-400"
                            : "text-slate-400 dark:text-slate-500"
                        }`}
                      />
                      <span className="truncate">{label}</span>
                    </span>
                    <span
                      className={`px-2 py-0.5 text-[11px] font-semibold tabular-nums rounded-full shrink-0 ${
                        isSelected
                          ? "bg-blue-100/90 dark:bg-blue-900/70 text-blue-700 dark:text-blue-200"
                          : "bg-slate-100 dark:bg-[#21262D] text-slate-500 dark:text-slate-400"
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </nav>

          {/* Encrypted Backup & Security Posture Card */}
          <div className={`${SURFACE_CARD_CLASS} p-4 space-y-3`}>
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-[#21262D] border border-slate-200/80 dark:border-[#30363D] flex items-center justify-center text-slate-700 dark:text-slate-300 shrink-0">
                <Shield className="w-3.5 h-3.5" />
              </div>
              <h2 className="text-xs font-semibold text-slate-900 dark:text-[#F0F6FC]">
                Encrypted Backup
              </h2>
            </div>

            <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Backups stay AES-256-GCM encrypted. Imports are cryptographically
              verified with your vault key before syncing.
            </p>

            <div className="grid grid-cols-2 gap-2 pt-0.5">
              <button
                type="button"
                onClick={handleExportBackup}
                disabled={rawItems.length === 0}
                className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs ${SECONDARY_BTN_CLASS}`}
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={importing}
                className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs ${SECONDARY_BTN_CLASS}`}
              >
                {importing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5" />
                )}
                <span>{importing ? "Working..." : "Import"}</span>
              </button>
            </div>

            <div className="pt-2 border-t border-slate-100 dark:border-[#21262D] flex items-start gap-1.5 text-[11px] text-slate-400 dark:text-slate-500">
              <Lock className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>
                Revealed passwords auto-hide in 15s and copied secrets clear in
                30s.
              </span>
            </div>
          </div>
        </aside>

        {/* Main Vault Column */}
        <div className="lg:col-span-9 space-y-5">
          {/* Collapsible / Contextual Add & Edit Entry Card */}
          {showFormCard && (
            <section
              ref={formCardRef}
              aria-label={editingId ? "Edit vault entry" : "Add new vault entry"}
              className={`${SURFACE_CARD_CLASS} overflow-hidden`}
            >
              {/* Colored Accent Header Strip */}
              <div
                className={`px-5 sm:px-6 py-3.5 border-b flex items-center justify-between gap-3 ${
                  editingId
                    ? "bg-amber-50/90 dark:bg-amber-950/40 border-amber-200/80 dark:border-amber-800/50"
                    : "bg-blue-50/60 dark:bg-blue-950/35 border-blue-200/70 dark:border-blue-900/50"
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                      editingId
                        ? "bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300"
                        : "bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-300"
                    }`}
                  >
                    {editingId ? (
                      <Pencil className="w-4 h-4" />
                    ) : (
                      <Plus className="w-4 h-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-[#F0F6FC] truncate">
                      {editingId
                        ? `Editing ${editingSiteLabel}`
                        : "Add new login"}
                    </h2>
                    <p className="text-xs text-slate-600 dark:text-slate-400 truncate">
                      {editingId
                        ? "Changes will be re-encrypted locally with a fresh IV before saving."
                        : "Details are encrypted in your browser with AES-256-GCM before saving."}
                    </p>
                  </div>
                </div>

                {editingId ? (
                  <button
                    type="button"
                    onClick={handleCancelEdit}
                    className={`px-3 py-1.5 text-xs shrink-0 ${SECONDARY_BTN_CLASS}`}
                  >
                    Cancel edit
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleCancelEdit}
                    aria-label="Close add item form"
                    title="Close"
                    className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-[#F0F6FC] hover:bg-white/80 dark:hover:bg-[#21262D] transition-colors cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <form onSubmit={handleSave} className="p-5 sm:p-6 space-y-4" noValidate>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Website / Service */}
                  <div>
                    <label
                      htmlFor="entry-site"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      Website / Service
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

                  {/* Username / Email */}
                  <div>
                    <label
                      htmlFor="entry-username"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      Username / Email
                    </label>
                    <input
                      id="entry-username"
                      name="username"
                      type="text"
                      value={form.username}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          username: e.target.value,
                        }))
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
                        className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                      >
                        Password
                      </label>
                      <button
                        type="button"
                        onClick={() => setShowGenerator((prev) => !prev)}
                        aria-expanded={showGenerator}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 transition-colors cursor-pointer"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                        <span>{showGenerator ? "Hide generator" : "Generator"}</span>
                      </button>
                    </div>

                    <div className="relative">
                      <input
                        id="entry-password"
                        name="password"
                        type={showFormPassword ? "text" : "password"}
                        value={form.password}
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            password: e.target.value,
                          }))
                        }
                        placeholder="Enter or generate a strong password"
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
                          title="Quick generate 20-character password"
                          className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-[#F0F6FC] hover:bg-slate-200/70 dark:hover:bg-[#21262D] transition-colors cursor-pointer"
                        >
                          <RefreshCw className="w-4 h-4" />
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
                          className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-[#F0F6FC] hover:bg-slate-200/70 dark:hover:bg-[#21262D] transition-colors cursor-pointer"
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
                              className={`h-1.5 flex-1 rounded-full transition-colors ${
                                idx < formMeter.filledBars
                                  ? formMeter.barClass
                                  : "bg-slate-200 dark:bg-[#2A313C]"
                              }`}
                            />
                          ))}
                        </div>
                        <div className="flex items-center justify-between text-xs">
                          <span className={`font-semibold ${formMeter.textClass}`}>
                            {formStrength.label}
                          </span>
                          <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                            ~{Math.round(formEntropy)} bits
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Category */}
                  <div>
                    <label
                      htmlFor="entry-category"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      Category
                    </label>
                    <select
                      id="entry-category"
                      name="category"
                      value={form.category}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          category: e.target.value,
                        }))
                      }
                      className={`${INPUT_CLASS} cursor-pointer`}
                    >
                      {CATEGORIES.map((category) => (
                        <option
                          key={category}
                          value={category}
                          className="bg-white dark:bg-[#161B22] text-slate-900 dark:text-[#F0F6FC]"
                        >
                          {category}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Expandable Password Generator */}
                  {showGenerator && (
                    <div className="md:col-span-2">
                      <PasswordGenerator
                        onUsePassword={(pwd) => {
                          setForm((prev) => ({ ...prev, password: pwd }));
                          setShowGenerator(false);
                        }}
                      />
                    </div>
                  )}

                  {/* Notes */}
                  <div className="md:col-span-2">
                    <label
                      htmlFor="entry-notes"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      Notes{" "}
                      <span className="font-normal text-slate-400 dark:text-slate-500">
                        (optional · encrypted)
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
                      placeholder="Recovery hints, security questions, or account notes"
                      className={`${INPUT_CLASS} resize-y`}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-[#21262D]">
                  <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                    <Lock className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
                    <span>Zero-knowledge · Plaintext never leaves device</span>
                  </span>

                  <div className="flex items-center gap-2 ml-auto">
                    <button
                      type="button"
                      onClick={handleCancelEdit}
                      className={`px-3.5 py-2 text-sm ${SECONDARY_BTN_CLASS}`}
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={saving}
                      className={`inline-flex items-center justify-center gap-2 px-4 py-2 text-sm ${PRIMARY_BTN_CLASS}`}
                    >
                      {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                      <span>
                        {saving
                          ? "Saving..."
                          : editingId
                            ? "Save changes"
                            : "Save to vault"}
                      </span>
                    </button>
                  </div>
                </div>
              </form>
            </section>
          )}

          {/* Search & Filter Toolbar */}
          <section aria-label="Saved vault entries" className="space-y-4">
            <div
              className={`${SURFACE_CARD_CLASS} p-3 sm:p-3.5 flex flex-col sm:flex-row sm:items-center gap-3`}
            >
              <div className="relative flex-1">
                <label htmlFor="vault-search" className="sr-only">
                  Search vault entries
                </label>
                <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="vault-search"
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search by site, username, notes..."
                  className="w-full pl-10 pr-9 py-2 text-sm bg-slate-50/90 dark:bg-[#0D1117] border border-slate-300 dark:border-[#30363D] text-slate-900 dark:text-[#F0F6FC] placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-xl focus:bg-white dark:focus:bg-[#0D1117] focus:border-blue-600 dark:focus:border-blue-500 focus:ring-3 focus:ring-blue-600/15 dark:focus:ring-blue-500/20 focus:outline-none transition-colors"
                />
                {searchTerm.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSearchTerm("")}
                    aria-label="Clear search"
                    title="Clear search"
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 dark:text-slate-500 hover:text-slate-900 dark:hover:text-[#F0F6FC] hover:bg-slate-200/70 dark:hover:bg-[#21262D] transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0 px-0.5">
                {selectedCategory !== "All" && (
                  <button
                    type="button"
                    onClick={() => setSelectedCategory("All")}
                    title={`Clear ${selectedCategory} filter`}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200/80 dark:border-blue-800/60 hover:bg-blue-100/80 dark:hover:bg-blue-950 transition-colors cursor-pointer"
                  >
                    <span>{selectedCategory}</span>
                    <X className="w-3 h-3" />
                  </button>
                )}
                <span className="text-xs font-medium tabular-nums text-slate-500 dark:text-slate-400">
                  {loading
                    ? "Loading..."
                    : filteredItems.length === items.length
                      ? `${items.length} ${items.length === 1 ? "item" : "items"}`
                      : `${filteredItems.length} of ${items.length}`}
                </span>
              </div>
            </div>

            {/* Loading Skeleton */}
            {loading && (
              <div
                className="space-y-3"
                aria-busy="true"
                aria-label="Loading vault entries"
              >
                {[0, 1, 2].map((idx) => (
                  <div
                    key={idx}
                    className={`${SURFACE_CARD_CLASS} p-4 sm:p-5 space-y-3.5 animate-pulse`}
                  >
                    <div className="flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-slate-200/80 dark:bg-[#2A313C]" />
                        <div className="space-y-2">
                          <div className="h-4 w-36 rounded-md bg-slate-200/80 dark:bg-[#2A313C]" />
                          <div className="h-3 w-20 rounded-md bg-slate-200/60 dark:bg-[#21262D]" />
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="h-8 w-24 rounded-xl bg-slate-200/80 dark:bg-[#2A313C]" />
                        <div className="h-8 w-8 rounded-xl bg-slate-200/80 dark:bg-[#2A313C]" />
                        <div className="h-8 w-8 rounded-xl bg-slate-200/80 dark:bg-[#2A313C]" />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      <div className="h-11 rounded-xl bg-slate-100 dark:bg-[#0D1117]" />
                      <div className="h-11 rounded-xl bg-slate-100 dark:bg-[#0D1117]" />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Load Error State */}
            {!loading && loadError && (
              <div
                className={`${SURFACE_CARD_CLASS} border-red-200 dark:border-red-900/60 p-8 text-center space-y-3.5`}
              >
                <div className="w-11 h-11 mx-auto rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900/60 flex items-center justify-center text-red-600 dark:text-red-400">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-base font-semibold text-slate-900 dark:text-[#F0F6FC]">
                    Unable to load vault
                  </h3>
                  <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                    {loadError}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleRetryLoad}
                  className={`px-4 py-2 text-sm ${PRIMARY_BTN_CLASS}`}
                >
                  Retry
                </button>
              </div>
            )}

            {/* Empty Vault State */}
            {!loading && !loadError && items.length === 0 && (
              <div className={`${SURFACE_CARD_CLASS} px-6 py-14 text-center`}>
                <div className="w-12 h-12 mx-auto mb-4 rounded-2xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200/80 dark:border-blue-800/60 flex items-center justify-center text-blue-700 dark:text-blue-400">
                  <KeyRound className="w-6 h-6" />
                </div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-[#F0F6FC]">
                  Your vault is empty
                </h3>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1.5 max-w-md mx-auto">
                  Add your first login or restore an encrypted backup. Every
                  credential is encrypted in your browser before leaving your
                  device.
                </p>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={openEntryForm}
                    className={`inline-flex items-center gap-1.5 px-4 py-2.5 text-sm ${PRIMARY_BTN_CLASS}`}
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add your first item</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={importing}
                    className={`inline-flex items-center gap-1.5 px-4 py-2.5 text-sm ${SECONDARY_BTN_CLASS}`}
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
                <div
                  className={`${SURFACE_CARD_CLASS} px-6 py-12 text-center space-y-3`}
                >
                  <div className="w-11 h-11 mx-auto rounded-xl bg-slate-100 dark:bg-[#21262D] border border-slate-200 dark:border-[#30363D] flex items-center justify-center text-slate-500 dark:text-slate-400">
                    <Search className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-base font-semibold text-slate-900 dark:text-[#F0F6FC]">
                      No entries match your filters
                    </h3>
                    <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                      No saved logins found
                      {searchTerm.trim()
                        ? ` matching "${searchTerm.trim()}"`
                        : ""}
                      {selectedCategory !== "All"
                        ? ` in ${selectedCategory}`
                        : ""}
                      .
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchTerm("");
                      setSelectedCategory("All");
                    }}
                    className={`px-4 py-2 text-sm ${SECONDARY_BTN_CLASS}`}
                  >
                    Clear filters
                  </button>
                </div>
              )}

            {/* Rich Vault Item Cards */}
            {!loading && !loadError && filteredItems.length > 0 && (
              <div className="space-y-3">
                {filteredItems.map((item) => {
                  const isConfirmingDelete = confirmDeleteId === item.id;
                  const isDeleting = deletingId === item.id;

                  if (item.decryptionFailed) {
                    return (
                      <article
                        key={item.id}
                        className="bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200/90 dark:border-amber-800/50 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs"
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-xl bg-amber-100/90 dark:bg-amber-900/50 border border-amber-200 dark:border-amber-800/60 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                            <AlertTriangle className="w-5 h-5" />
                          </div>
                          <div className="min-w-0">
                            <h3 className="text-sm font-semibold text-slate-900 dark:text-[#F0F6FC]">
                              Could not decrypt entry
                            </h3>
                            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                              This entry was encrypted with a different key or
                              its ciphertext is corrupted. It has been kept
                              intact until you choose to remove it.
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
                                className="px-3 py-1.5 text-xs font-semibold rounded-xl bg-red-600 hover:bg-red-700 dark:bg-red-600 dark:hover:bg-red-500 text-white transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                              >
                                {isDeleting ? "Deleting..." : "Delete"}
                              </button>
                              <button
                                type="button"
                                disabled={isDeleting}
                                onClick={() => setConfirmDeleteId(null)}
                                className={`px-3 py-1.5 text-xs ${SECONDARY_BTN_CLASS}`}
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
                              className="p-2 rounded-xl text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors cursor-pointer"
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
                  const isEditingThis = editingId === item.id;

                  const itemStrength = itemStrengthMap[item.id];
                  const itemMeter = getStrengthMeterStyle(
                    itemStrength?.score ?? 0,
                    Boolean(item.password),
                  );
                  const itemEntropy =
                    itemStrength?.entropy ?? itemStrength?.entropyBits ?? 0;

                  return (
                    <article
                      key={item.id}
                      className={`${SURFACE_CARD_CLASS} p-4 sm:p-5 transition-all ${
                        isEditingThis
                          ? "ring-2 ring-blue-600/35 dark:ring-blue-500/40 border-blue-400 dark:border-blue-600"
                          : "hover:border-slate-300 dark:hover:border-[#3A4351]"
                      }`}
                    >
                      {/* Top Header Row: Avatar, Title, Badges & Actions */}
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="flex items-start gap-3.5 min-w-0 flex-1">
                          {/* Deterministic Domain Monogram Avatar */}
                          <div
                            className={`w-10 h-10 rounded-xl border font-bold text-sm flex items-center justify-center shrink-0 select-none ${avatar.paletteClass}`}
                            aria-hidden="true"
                          >
                            {avatar.letter}
                          </div>

                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-2 min-w-0">
                              <h3 className="text-[15px] font-semibold text-slate-900 dark:text-[#F0F6FC] truncate max-w-full">
                                {item.site}
                              </h3>

                              {safeUrl && (
                                <a
                                  href={safeUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  aria-label={`Open ${item.site} in new tab`}
                                  title={`Open ${item.site}`}
                                  className="p-1 -m-0.5 rounded-md text-slate-400 dark:text-slate-500 hover:text-blue-700 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/50 transition-colors shrink-0"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" />
                                </a>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-100 dark:bg-[#21262D] text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-[#30363D]">
                                {item.category}
                              </span>

                              {/* Password Strength Dot */}
                              {itemStrength && (
                                <span
                                  className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400"
                                  title={`Password strength: ${itemStrength.label} (~${Math.round(itemEntropy)} bits)`}
                                >
                                  <span
                                    className={`w-2 h-2 rounded-full shrink-0 ${itemMeter.dotClass}`}
                                    aria-hidden="true"
                                  />
                                  <span>{itemStrength.label}</span>
                                </span>
                              )}

                              {/* Breach Status Badges */}
                              {breach?.status === "breached" && (
                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full tabular-nums bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300 border border-red-200/90 dark:border-red-800/60">
                                  <ShieldAlert className="w-3 h-3 shrink-0" />
                                  <span>
                                    Breached ({breach.count.toLocaleString()})
                                  </span>
                                </span>
                              )}

                              {breach?.status === "safe" && (
                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200/90 dark:border-emerald-800/60">
                                  <ShieldCheck className="w-3 h-3 shrink-0" />
                                  <span>No breaches</span>
                                </span>
                              )}

                              {breach?.status === "error" && (
                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200/90 dark:border-amber-800/60">
                                  <AlertTriangle className="w-3 h-3 shrink-0" />
                                  <span>Retry</span>
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Row Action Controls */}
                        <div className="flex flex-wrap items-center gap-1.5 shrink-0 self-start">
                          <button
                            type="button"
                            disabled={isChecking}
                            onClick={() => handleCheckBreach(item)}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs ${SECONDARY_BTN_CLASS}`}
                          >
                            {isChecking ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600 dark:text-blue-400" />
                            ) : (
                              <Shield className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                            )}
                            <span>
                              {isChecking
                                ? "Checking..."
                                : breach?.status === "error"
                                  ? "Retry"
                                  : breach
                                    ? "Re-check"
                                    : "Check breach"}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleStartEdit(item)}
                            aria-label={`Edit ${item.site}`}
                            title="Edit entry"
                            className="p-1.5 rounded-xl text-slate-500 dark:text-slate-400 hover:text-blue-700 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/50 transition-colors cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>

                          {isConfirmingDelete ? (
                            <div
                              className="flex items-center gap-1.5"
                              role="group"
                              aria-label={`Confirm delete ${item.site}`}
                            >
                              <button
                                type="button"
                                disabled={isDeleting}
                                onClick={() => handleConfirmDelete(item.id)}
                                className="px-2.5 py-1.5 text-xs font-semibold rounded-xl bg-red-600 hover:bg-red-700 dark:bg-red-600 dark:hover:bg-red-500 text-white transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                              >
                                {isDeleting ? "Deleting..." : "Delete"}
                              </button>
                              <button
                                type="button"
                                disabled={isDeleting}
                                onClick={() => setConfirmDeleteId(null)}
                                className={`px-2.5 py-1.5 text-xs ${SECONDARY_BTN_CLASS}`}
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(item.id)}
                              aria-label={`Delete ${item.site}`}
                              title="Delete entry"
                              className="p-1.5 rounded-xl text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Credential Fields Row */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 mt-3.5">
                        {/* Username Field */}
                        <div className="bg-slate-50/90 dark:bg-[#0D1117] border border-slate-200/80 dark:border-[#2A313C] rounded-xl px-3 py-2 flex items-center justify-between gap-2 min-w-0">
                          <div className="min-w-0 flex-1">
                            <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                              Username
                            </span>
                            <span
                              className="block text-sm text-slate-800 dark:text-slate-200 truncate"
                              title={item.username}
                            >
                              {item.username}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCopyUsername(item)}
                            aria-label={`Copy username for ${item.site}`}
                            title={
                              isUserCopied ? "Copied" : "Copy username"
                            }
                            className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-[#F0F6FC] hover:bg-white dark:hover:bg-[#21262D] transition-colors shrink-0 cursor-pointer"
                          >
                            {isUserCopied ? (
                              <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                            ) : (
                              <Copy className="w-4 h-4" />
                            )}
                          </button>
                        </div>

                        {/* Password Field */}
                        <div className="bg-slate-50/90 dark:bg-[#0D1117] border border-slate-200/80 dark:border-[#2A313C] rounded-xl px-3 py-2 flex items-center justify-between gap-2 min-w-0">
                          <div className="min-w-0 flex-1">
                            <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                              Password
                            </span>
                            {isRevealed ? (
                              <code className="block font-mono text-sm text-slate-900 dark:text-[#F0F6FC] break-all select-all">
                                {item.password}
                              </code>
                            ) : (
                              <span
                                className="block font-mono text-sm text-slate-500 dark:text-slate-400 tracking-widest select-none"
                                aria-label="Hidden password"
                              >
                                ••••••••••••
                              </span>
                            )}
                          </div>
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
                              className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-[#F0F6FC] hover:bg-white dark:hover:bg-[#21262D] transition-colors cursor-pointer"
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
                                  ? "Copied"
                                  : "Copy password (clears in 30s)"
                              }
                              className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-[#F0F6FC] hover:bg-white dark:hover:bg-[#21262D] transition-colors cursor-pointer"
                            >
                              {isPassCopied ? (
                                <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                              ) : (
                                <Copy className="w-4 h-4" />
                              )}
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Optional Encrypted Notes */}
                      {item.notes && (
                        <div className="mt-2.5 flex items-start gap-2 rounded-xl bg-slate-50/70 dark:bg-[#0D1117]/70 border border-slate-200/60 dark:border-[#21262D] px-3 py-2 text-xs text-slate-600 dark:text-slate-400">
                          <FileText className="w-3.5 h-3.5 shrink-0 mt-0.5 text-slate-400 dark:text-slate-500" />
                          <p className="line-clamp-2 leading-relaxed">
                            {item.notes}
                          </p>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
