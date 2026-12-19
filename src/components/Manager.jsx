import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "react-toastify";
import {
  AlertTriangle,
  ArrowLeft,
  Briefcase,
  Check,
  ChevronRight,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Folder,
  Globe,
  KeyRound,
  Landmark,
  Loader2,
  Lock,
  Pencil,
  Plus,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Upload,
  User,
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

const CATEGORY_NAV = [
  { id: "All", label: "All Passwords", shortLabel: "All", icon: KeyRound },
  { id: "Work", label: "Work", shortLabel: "Work", icon: Briefcase },
  { id: "Developer", label: "Developer", shortLabel: "Developer", icon: Code2 },
  { id: "Finance", label: "Finance", shortLabel: "Finance", icon: Landmark },
  { id: "Social", label: "Social", shortLabel: "Social", icon: Globe },
  { id: "Personal", label: "Personal", shortLabel: "Personal", icon: User },
  { id: "General", label: "General", shortLabel: "General", icon: Folder },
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
  "w-full px-3.5 py-2.5 text-sm bg-white dark:bg-[#12181C] border border-[#C8D6DF] dark:border-[#313F48] text-[#0F1C24] dark:text-[#EDF3F6] placeholder:text-[#7C8F9B] dark:placeholder:text-[#5F7380] rounded-xl focus:border-[#0E6B7B] dark:focus:border-[#2390A1] focus:ring-3 focus:ring-[#0E6B7B]/15 dark:focus:ring-[#2390A1]/20 focus:outline-none transition-all";

const AVATAR_PALETTES = [
  "bg-[#E6F3F5] dark:bg-[#162C32] text-[#0E6B7B] dark:text-[#5DC2D1] border-[#C2E0E5] dark:border-[#234852]",
  "bg-[#EBF2F8] dark:bg-[#1A2835] text-[#2B5C84] dark:text-[#78B2DF] border-[#CCE0EE] dark:border-[#2A4054]",
  "bg-[#EAF4EE] dark:bg-[#192C23] text-[#266B48] dark:text-[#6EC394] border-[#C9E4D4] dark:border-[#274637]",
  "bg-[#F7F1E3] dark:bg-[#2E271A] text-[#9A6114] dark:text-[#E2B15B] border-[#E7D8B7] dark:border-[#493D26]",
  "bg-[#F6ECEE] dark:bg-[#2E2024] text-[#9B3F4F] dark:text-[#DF8998] border-[#E6CDD2] dark:border-[#4A3038]",
  "bg-[#E5F4F6] dark:bg-[#142B30] text-[#146C7E] dark:text-[#5CC6DA] border-[#BEE2E8] dark:border-[#21464E]",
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

function formatEntryDate(isoString) {
  if (!isoString) return null;
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

function getStrengthMeterStyle(score, hasPassword) {
  if (!hasPassword) {
    return {
      filledBars: 0,
      barClass: "bg-[#DCE6EC] dark:bg-[#2B373F]",
      textClass: "text-[#5F7380] dark:text-[#8CA0AC]",
      badgeClass:
        "bg-[#EDF3F6] dark:bg-[#222D34] text-[#475A66] dark:text-[#9EB0BA]",
      dotClass: "bg-[#8FA3B0]",
    };
  }
  if (score <= 1) {
    return {
      filledBars: 1,
      barClass: "bg-red-500 dark:bg-red-400",
      textClass: "text-red-600 dark:text-red-400",
      badgeClass:
        "bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-400",
      dotClass: "bg-red-500 dark:bg-red-400",
    };
  }
  if (score === 2) {
    return {
      filledBars: 2,
      barClass: "bg-amber-500 dark:bg-amber-400",
      textClass: "text-amber-600 dark:text-amber-400",
      badgeClass:
        "bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300",
      dotClass: "bg-amber-500 dark:bg-amber-400",
    };
  }
  if (score === 3) {
    return {
      filledBars: 3,
      barClass: "bg-emerald-600 dark:bg-emerald-400",
      textClass: "text-emerald-700 dark:text-emerald-400",
      badgeClass:
        "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
      dotClass: "bg-emerald-600 dark:bg-emerald-400",
    };
  }
  return {
    filledBars: 4,
    barClass: "bg-emerald-600 dark:bg-emerald-400",
    textClass: "text-emerald-700 dark:text-emerald-400",
    badgeClass:
      "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
    dotClass: "bg-emerald-600 dark:bg-emerald-400",
  };
}

function getInlineStrengthLabel(score) {
  if (score >= 3) return "Strong";
  if (score === 2) return "Fair";
  return "Weak";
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

  const [selectedId, setSelectedId] = useState(null);
  const [panelMode, setPanelMode] = useState("view"); // "view" | "add" | "edit"
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);

  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState(null);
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

  const siteInputRef = useRef(null);
  const fileInputRef = useRef(null);
  const timersRef = useRef({ reveal: {}, clipboard: null, copied: null });

  const handleCancelForm = useCallback(() => {
    const wasAdding = panelMode === "add";
    setEditingId(null);
    setForm(EMPTY_FORM);
    setShowFormPassword(false);
    setShowGenerator(false);
    setPanelMode("view");
    if (wasAdding) {
      setMobileDetailOpen(false);
    }
  }, [panelMode]);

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

  // Focus first field & support Escape to close Add/Edit form
  useEffect(() => {
    if (panelMode !== "add" && panelMode !== "edit") {
      return undefined;
    }

    const rafId = requestAnimationFrame(() => {
      siteInputRef.current?.focus();
    });

    const handleKeyDown = (e) => {
      if (e.key === "Escape" && !saving) {
        handleCancelForm();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      cancelAnimationFrame(rafId);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [panelMode, saving, handleCancelForm]);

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

  const handleSelectCategory = (cat) => {
    setSelectedCategory(cat);
    setConfirmDeleteId(null);
    if (panelMode !== "view") {
      setPanelMode("view");
      setEditingId(null);
      setForm(EMPTY_FORM);
      setShowFormPassword(false);
      setShowGenerator(false);
    }
    setMobileDetailOpen(false);
  };

  const handleSelectEntry = (id) => {
    setSelectedId(id);
    setPanelMode("view");
    setEditingId(null);
    setForm(EMPTY_FORM);
    setShowFormPassword(false);
    setShowGenerator(false);
    setConfirmDeleteId(null);
    setMobileDetailOpen(true);
  };

  const handleOpenAdd = () => {
    setEditingId(null);
    setForm({
      ...EMPTY_FORM,
      category: CATEGORIES.includes(selectedCategory)
        ? selectedCategory
        : "General",
    });
    setShowFormPassword(false);
    setShowGenerator(false);
    setConfirmDeleteId(null);
    setPanelMode("add");
    setMobileDetailOpen(true);
  };

  const handleStartEdit = (item) => {
    setSelectedId(item.id);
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
    setPanelMode("edit");
    setMobileDetailOpen(true);
  };

  const handleBackToList = () => {
    setConfirmDeleteId(null);
    if (panelMode !== "view") {
      setPanelMode("view");
      setEditingId(null);
      setForm(EMPTY_FORM);
      setShowFormPassword(false);
      setShowGenerator(false);
    }
    setMobileDetailOpen(false);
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

      const ensureVisibleAfterSave = () => {
        if (selectedCategory !== "All" && selectedCategory !== category) {
          setSelectedCategory("All");
        }
        const query = searchTerm.trim().toLowerCase();
        if (query) {
          const matchesQuery =
            payload.site.toLowerCase().includes(query) ||
            payload.username.toLowerCase().includes(query) ||
            payload.notes.toLowerCase().includes(query) ||
            payload.category.toLowerCase().includes(query);
          if (!matchesQuery) {
            setSearchTerm("");
          }
        }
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

        ensureVisibleAfterSave();
        setSelectedId(id);
        setEditingId(null);
        setForm(EMPTY_FORM);
        setShowFormPassword(false);
        setShowGenerator(false);
        setPanelMode("view");
        toast.success("Password saved to vault.");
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

        ensureVisibleAfterSave();
        setSelectedId(currentEditId);
        setEditingId(null);
        setForm(EMPTY_FORM);
        setShowFormPassword(false);
        setShowGenerator(false);
        setPanelMode("view");
        toast.success("Password updated.");
      }
    } catch (err) {
      toast.error(
        getErrorMessage(
          err,
          editingId ? "Failed to update password." : "Failed to save password.",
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
        setEditingId(null);
        setForm(EMPTY_FORM);
        setShowFormPassword(false);
        setShowGenerator(false);
        setPanelMode("view");
      }
      if (selectedId === id) {
        setSelectedId(null);
      }
      setMobileDetailOpen(false);
      setConfirmDeleteId(null);
      toast.success("Password deleted.");
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to delete password."));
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

  // Auto-select first visible entry cleanly without setState-in-effect
  const activeSelectedId = useMemo(() => {
    if (filteredItems.length === 0) return null;
    if (selectedId && filteredItems.some((item) => item.id === selectedId)) {
      return selectedId;
    }
    return filteredItems[0].id;
  }, [filteredItems, selectedId]);

  const selectedItem = useMemo(
    () => filteredItems.find((item) => item.id === activeSelectedId) ?? null,
    [filteredItems, activeSelectedId],
  );

  const selectedPasswordStrength = useMemo(() => {
    if (!selectedItem || selectedItem.decryptionFailed || !selectedItem.password) {
      return null;
    }
    const result = evaluatePasswordStrength(selectedItem.password);
    return {
      ...result,
      shortLabel: getInlineStrengthLabel(result.score ?? 0),
      style: getStrengthMeterStyle(result.score ?? 0, true),
    };
  }, [selectedItem]);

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
    <div className="w-full flex-1 flex flex-col min-h-0">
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

      {/* Full-Viewport 3-Pane Application Workspace */}
      <div className="bg-white dark:bg-[#1A2227] flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
        {/* PANE 1 — Slim Left Sidebar */}
        <aside
          aria-label="Vault categories and backup tools"
          className={`${
            mobileDetailOpen ? "hidden lg:flex" : "flex"
          } lg:w-[240px] xl:w-[260px] shrink-0 bg-[#F5F8FA] dark:bg-[#151B1F] border-b lg:border-b-0 lg:border-r border-[#D9E2E8] dark:border-[#263138] p-4 flex-col justify-between gap-4 min-h-0`}
        >
          <div className="flex flex-col min-h-0">
            <button
              type="button"
              onClick={handleOpenAdd}
              className="w-full bg-[#0E6B7B] hover:bg-[#0A5663] dark:bg-[#2390A1] dark:hover:bg-[#2BA2B5] text-white text-sm font-semibold rounded-xl py-2.5 px-4 flex items-center justify-center gap-2 shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4 stroke-[2.25]" />
              <span>Add Password</span>
            </button>

            {/* Mobile Compact Horizontal Category Strip */}
            <nav
              aria-label="Password categories"
              className="flex lg:hidden no-scrollbar items-center gap-1.5 overflow-x-auto pt-3 pb-0.5 -mx-1 px-1"
            >
              {CATEGORY_NAV.map((cat) => {
                const Icon = cat.icon;
                const isActive = selectedCategory === cat.id;
                const count = categoryCounts[cat.id] ?? 0;

                return (
                  <button
                    key={cat.id}
                    type="button"
                    aria-current={isActive ? "page" : undefined}
                    onClick={() => handleSelectCategory(cat.id)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      isActive
                        ? "bg-[#E5EFF3] dark:bg-[#222D34] text-[#0F1C24] dark:text-[#EDF3F6] font-semibold"
                        : "text-[#475A66] dark:text-[#9EB0BA] hover:bg-[#EAF1F5] dark:hover:bg-[#1D262C] hover:text-[#0F1C24] dark:hover:text-[#EDF3F6] font-medium"
                    }`}
                  >
                    <Icon
                      className={`w-3.5 h-3.5 shrink-0 ${
                        isActive
                          ? "text-[#0E6B7B] dark:text-[#4BB6C6]"
                          : "text-[#6B7F8C] dark:text-[#7D919D]"
                      }`}
                    />
                    <span>{cat.shortLabel}</span>
                    {!loading && (
                      <span className="text-[11px] tabular-nums text-[#6B7F8C] dark:text-[#7D919D]">
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            {/* Desktop Vertical Category Navigation */}
            <nav
              aria-label="Vault categories"
              className="hidden lg:flex flex-col gap-0.5 mt-4 overflow-y-auto pr-0.5"
            >
              {CATEGORY_NAV.map((cat) => {
                const Icon = cat.icon;
                const isActive = selectedCategory === cat.id;
                const count = categoryCounts[cat.id] ?? 0;

                return (
                  <button
                    key={cat.id}
                    type="button"
                    aria-current={isActive ? "page" : undefined}
                    onClick={() => handleSelectCategory(cat.id)}
                    className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-sm transition-colors cursor-pointer ${
                      isActive
                        ? "bg-[#E5EFF3] dark:bg-[#222D34] text-[#0F1C24] dark:text-[#EDF3F6] font-semibold"
                        : "text-[#475A66] dark:text-[#9EB0BA] hover:bg-[#EAF1F5] dark:hover:bg-[#1D262C] hover:text-[#0F1C24] dark:hover:text-[#EDF3F6] font-medium"
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          isActive
                            ? "text-[#0E6B7B] dark:text-[#4BB6C6]"
                            : "text-[#6B7F8C] dark:text-[#7D919D]"
                        }`}
                      />
                      <span className="truncate">{cat.label}</span>
                    </span>
                    {!loading && (
                      <span
                        className={`text-xs tabular-nums shrink-0 ${
                          isActive
                            ? "text-[#354853] dark:text-[#C5D3DB] font-semibold"
                            : "text-[#6B7F8C] dark:text-[#728693]"
                        }`}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Bottom Quiet Utility Section */}
          <div className="border-t border-[#D9E2E8] dark:border-[#263138] pt-3 space-y-1 shrink-0">
            <div className="grid grid-cols-2 gap-1.5 lg:grid-cols-1 lg:gap-1">
              <button
                type="button"
                onClick={handleExportBackup}
                disabled={rawItems.length === 0}
                className="w-full flex items-center justify-center lg:justify-start gap-2 px-2.5 py-2 rounded-xl text-xs font-medium text-[#475A66] dark:text-[#9EB0BA] hover:bg-[#EAF1F5] dark:hover:bg-[#1D262C] hover:text-[#0F1C24] dark:hover:text-[#EDF3F6] transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <Download className="w-3.5 h-3.5 text-[#6B7F8C] dark:text-[#7D919D] shrink-0" />
                <span className="truncate">Export Backup</span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={importing}
                className="w-full flex items-center justify-center lg:justify-start gap-2 px-2.5 py-2 rounded-xl text-xs font-medium text-[#475A66] dark:text-[#9EB0BA] hover:bg-[#EAF1F5] dark:hover:bg-[#1D262C] hover:text-[#0F1C24] dark:hover:text-[#EDF3F6] transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                {importing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0E6B7B] dark:text-[#4BB6C6] shrink-0" />
                ) : (
                  <Upload className="w-3.5 h-3.5 text-[#6B7F8C] dark:text-[#7D919D] shrink-0" />
                )}
                <span className="truncate">
                  {importing ? "Importing..." : "Import Backup"}
                </span>
              </button>
            </div>

            <div className="hidden lg:flex items-center gap-1.5 px-2.5 pt-2 text-[11px] text-[#6B7F8C] dark:text-[#728693]">
              <Lock className="w-3 h-3 shrink-0" />
              <span>AES-256-GCM · Local Vault</span>
            </div>
          </div>
        </aside>

        {/* PANE 2 — Middle Password List */}
        <section
          aria-label="Saved passwords list"
          className={`${
            mobileDetailOpen ? "hidden lg:flex" : "flex"
          } lg:w-[320px] xl:w-[360px] shrink-0 border-b lg:border-b-0 lg:border-r border-[#D9E2E8] dark:border-[#263138] flex-col bg-white dark:bg-[#1A2227] min-h-0`}
        >
          {/* Pinned Top Search Bar */}
          <div className="p-3.5 border-b border-[#E6EDF1] dark:border-[#242E35] shrink-0">
            <div className="flex items-center gap-2 h-10 px-3 bg-[#F3F7F9] dark:bg-[#12181C] border border-[#C8D6DF] dark:border-[#313F48] rounded-xl focus-within:bg-white dark:focus-within:bg-[#1A2227] focus-within:border-[#0E6B7B] dark:focus-within:border-[#2390A1] focus-within:ring-3 focus-within:ring-[#0E6B7B]/15 dark:focus-within:ring-[#2390A1]/20 transition-all">
              <label htmlFor="vault-search" className="sr-only">
                Search passwords
              </label>
              <Search className="w-4 h-4 text-[#6B7F8C] dark:text-[#7D919D] shrink-0 pointer-events-none" />
              <input
                id="vault-search"
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search passwords..."
                className="w-full min-w-0 bg-transparent text-sm text-[#0F1C24] dark:text-[#EDF3F6] placeholder:text-[#7C8F9B] dark:placeholder:text-[#5F7380] focus:outline-none"
              />
              {searchTerm.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSearchTerm("")}
                  aria-label="Clear search"
                  title="Clear search"
                  className="p-1 rounded-lg text-[#6B7F8C] dark:text-[#7D919D] hover:text-[#0F1C24] dark:hover:text-[#EDF3F6] hover:bg-[#E5EFF3] dark:hover:bg-[#222D34] transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Scrollable List Content */}
          <div className="divide-y divide-[#ECF2F5] dark:divide-[#232D34] overflow-y-auto flex-1">
            {/* Loading Skeleton Rows */}
            {loading && (
              <div
                className="divide-y divide-[#ECF2F5] dark:divide-[#232D34]"
                aria-busy="true"
                aria-label="Loading vault passwords"
              >
                {[0, 1, 2, 3, 4].map((idx) => (
                  <div
                    key={idx}
                    className="px-4 py-3.5 flex items-center gap-3 animate-pulse"
                  >
                    <div className="h-9 w-9 rounded-lg bg-[#E6EEF2] dark:bg-[#222D34] shrink-0" />
                    <div className="space-y-2 flex-1 min-w-0">
                      <div className="h-3.5 w-28 rounded bg-[#E6EEF2] dark:bg-[#222D34]" />
                      <div className="h-3 w-40 rounded bg-[#EFF4F7] dark:bg-[#1E272D]" />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Load Error State */}
            {!loading && loadError && (
              <div className="p-6 text-center space-y-3 my-8">
                <div className="w-10 h-10 mx-auto rounded-xl bg-red-50 dark:bg-red-500/15 border border-red-200/80 dark:border-red-500/25 flex items-center justify-center text-red-600 dark:text-red-400">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <h2 className="text-sm font-semibold text-[#0F1C24] dark:text-[#EDF3F6]">
                    Unable to load vault
                  </h2>
                  <p className="text-xs text-[#5F7380] dark:text-[#8CA0AC] leading-relaxed">
                    {loadError}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleRetryLoad}
                  className="inline-flex items-center justify-center px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-[#0E6B7B] hover:bg-[#0A5663] dark:bg-[#2390A1] dark:hover:bg-[#2BA2B5] text-white shadow-xs transition-colors cursor-pointer"
                >
                  Retry
                </button>
              </div>
            )}

            {/* Empty Vault State */}
            {!loading && !loadError && items.length === 0 && (
              <div className="p-7 text-center space-y-3 my-8 lg:my-16">
                <div className="w-10 h-10 mx-auto rounded-xl bg-[#E8F4F6] dark:bg-[#152B31] border border-[#BFE0E6] dark:border-[#244A54] flex items-center justify-center text-[#0E6B7B] dark:text-[#4BB6C6]">
                  <KeyRound className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <h2 className="text-sm font-semibold text-[#0F1C24] dark:text-[#EDF3F6]">
                    No passwords yet
                  </h2>
                  <p className="text-xs text-[#5F7380] dark:text-[#8CA0AC] leading-relaxed">
                    Your encrypted entries will appear here once added.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleOpenAdd}
                  className="inline-flex lg:hidden items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl bg-[#0E6B7B] hover:bg-[#0A5663] dark:bg-[#2390A1] dark:hover:bg-[#2BA2B5] text-white shadow-xs transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Password</span>
                </button>
              </div>
            )}

            {/* Filtered Empty State */}
            {!loading &&
              !loadError &&
              items.length > 0 &&
              filteredItems.length === 0 && (
                <div className="p-7 text-center space-y-3 my-8">
                  <div className="w-10 h-10 mx-auto rounded-xl bg-[#EFF4F7] dark:bg-[#222D34] flex items-center justify-center text-[#6B7F8C] dark:text-[#7D919D]">
                    <Search className="w-4.5 h-4.5" />
                  </div>
                  <div className="space-y-1">
                    <h2 className="text-sm font-semibold text-[#0F1C24] dark:text-[#EDF3F6]">
                      No matching passwords
                    </h2>
                    <p className="text-xs text-[#5F7380] dark:text-[#8CA0AC] leading-relaxed">
                      Nothing found
                      {searchTerm.trim() ? ` for "${searchTerm.trim()}"` : ""}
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
                    className="inline-flex items-center justify-center px-3.5 py-1.5 text-xs font-medium rounded-lg bg-[#F3F7F9] hover:bg-[#E6EEF2] dark:bg-[#242F36] dark:hover:bg-[#2D3A43] text-[#283943] dark:text-[#DCE6EB] border border-[#D4DFE6] dark:border-[#33424B] transition-colors cursor-pointer"
                  >
                    Clear filters
                  </button>
                </div>
              )}

            {/* Compact Scannable Password Rows */}
            {!loading &&
              !loadError &&
              filteredItems.map((item) => {
                const isSelected =
                  (panelMode === "view" && activeSelectedId === item.id) ||
                  (panelMode === "edit" && editingId === item.id);

                if (item.decryptionFailed) {
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectEntry(item.id)}
                      aria-current={isSelected ? "true" : undefined}
                      className={`w-full text-left px-3.5 py-3 flex items-center gap-3 border-l-[3px] transition-colors cursor-pointer ${
                        isSelected
                          ? "bg-[#EDF6F8] dark:bg-[#1D2B32] border-l-[#0E6B7B] dark:border-l-[#2390A1]"
                          : "border-l-transparent hover:bg-[#F5F9FB] dark:hover:bg-[#1E272D]"
                      }`}
                    >
                      <div className="h-9 w-9 rounded-lg bg-amber-50 dark:bg-amber-500/15 border border-amber-200/80 dark:border-amber-500/25 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                        <AlertTriangle className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold text-[#0F1C24] dark:text-[#EDF3F6] truncate">
                          Unreadable entry
                        </div>
                        <div className="text-xs text-[#5F7380] dark:text-[#8CA0AC] truncate mt-0.5">
                          Could not decrypt record
                        </div>
                      </div>
                      <span
                        className="h-2 w-2 rounded-full bg-amber-500 dark:bg-amber-400 shrink-0"
                        title="Could not decrypt entry"
                        aria-label="Could not decrypt entry"
                      />
                    </button>
                  );
                }

                const avatar = getDomainAvatar(item.site);
                const isBreached = breachResults[item.id]?.status === "breached";

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectEntry(item.id)}
                    aria-current={isSelected ? "true" : undefined}
                    className={`w-full text-left px-3.5 py-3 flex items-center gap-3 border-l-[3px] transition-colors cursor-pointer ${
                      isSelected
                        ? "bg-[#EDF6F8] dark:bg-[#1D2B32] border-l-[#0E6B7B] dark:border-l-[#2390A1]"
                        : "border-l-transparent hover:bg-[#F5F9FB] dark:hover:bg-[#1E272D]"
                    }`}
                  >
                    <div
                      className={`h-9 w-9 rounded-lg border font-semibold text-xs flex items-center justify-center shrink-0 select-none ${avatar.paletteClass}`}
                      aria-hidden="true"
                    >
                      {avatar.letter}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold text-[#0F1C24] dark:text-[#EDF3F6] truncate">
                        {item.site}
                      </div>
                      <div className="text-xs text-[#5F7380] dark:text-[#8CA0AC] truncate mt-0.5">
                        {item.username}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {isBreached && (
                        <span
                          className="h-2 w-2 rounded-full bg-red-500 dark:bg-red-400"
                          title="Password exposed in a known breach"
                          aria-label="Password exposed in a known breach"
                        />
                      )}
                      <ChevronRight className="w-4 h-4 text-[#A8B9C4] dark:text-[#4B5D68] lg:hidden" />
                    </div>
                  </button>
                );
              })}
          </div>
        </section>

        {/* PANE 3 — Right Detail Inspector / Add & Edit Pane */}
        <section
          aria-label={
            panelMode === "add"
              ? "Add password form"
              : panelMode === "edit"
                ? "Edit password form"
                : "Password details"
          }
          className={`${
            mobileDetailOpen ? "flex" : "hidden lg:flex"
          } flex-1 min-w-0 bg-[#FAFDFE] dark:bg-[#171E23] p-5 sm:p-8 lg:p-10 flex-col overflow-y-auto min-h-0`}
        >
          {/* MODE A — Add or Edit Password Form */}
          {(panelMode === "add" || panelMode === "edit") && (
            <div className="flex-1 flex flex-col w-full max-w-2xl mx-auto">
              <button
                type="button"
                onClick={handleBackToList}
                disabled={saving}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5F7380] dark:text-[#9EB0BA] hover:text-[#0F1C24] dark:hover:text-[#EDF3F6] mb-4 lg:hidden self-start cursor-pointer disabled:opacity-50"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to list</span>
              </button>

              <div className="flex items-start justify-between gap-3 pb-4 border-b border-[#E6EDF1] dark:border-[#242E35]">
                <div>
                  <h2 className="text-lg font-semibold tracking-tight text-[#0F1C24] dark:text-[#EDF3F6]">
                    {panelMode === "edit" ? "Edit Password" : "Add Password"}
                  </h2>
                  <p className="text-xs text-[#5F7380] dark:text-[#7D919D] mt-0.5">
                    Encrypted locally with AES-256-GCM before saving.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleCancelForm}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg bg-[#F3F7F9] hover:bg-[#E6EEF2] dark:bg-[#242F36] dark:hover:bg-[#2D3A43] text-[#283943] dark:text-[#DCE6EB] border border-[#D4DFE6] dark:border-[#33424B] transition-colors cursor-pointer disabled:opacity-50 shrink-0"
                >
                  Cancel
                </button>
              </div>

              <form
                onSubmit={handleSave}
                className="space-y-4 mt-5 flex-1 flex flex-col"
                noValidate
              >
                {/* Website */}
                <div>
                  <label
                    htmlFor="entry-site"
                    className="block text-xs font-medium text-[#354853] dark:text-[#B9C9D2] mb-1.5"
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
                    className="block text-xs font-medium text-[#354853] dark:text-[#B9C9D2] mb-1.5"
                  >
                    Username or email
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
                      className="block text-xs font-medium text-[#354853] dark:text-[#B9C9D2]"
                    >
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowGenerator((prev) => !prev)}
                      aria-expanded={showGenerator}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#0B5D6B] dark:text-[#4BB6C6] hover:text-[#0A5663] dark:hover:text-[#63C5D4] transition-colors cursor-pointer"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      <span>
                        {showGenerator ? "Hide Generator" : "Generator"}
                      </span>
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
                        className="p-1.5 rounded-lg text-[#5F7380] dark:text-[#9EB0BA] hover:text-[#0E6B7B] dark:hover:text-[#4BB6C6] hover:bg-[#EAF1F5] dark:hover:bg-[#222D34] transition-colors cursor-pointer"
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
                        className="p-1.5 rounded-lg text-[#5F7380] dark:text-[#9EB0BA] hover:text-[#0F1C24] dark:hover:text-[#EDF3F6] hover:bg-[#EAF1F5] dark:hover:bg-[#222D34] transition-colors cursor-pointer"
                      >
                        {showFormPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Compact 4-segment strength bar when typing */}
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
                                : "bg-[#DCE6EC] dark:bg-[#2B373F]"
                            }`}
                          />
                        ))}
                      </div>
                      <div className="flex items-center justify-between text-[11px]">
                        <span className={`font-semibold ${formMeter.textClass}`}>
                          {formStrength.label}
                        </span>
                        <span className="font-mono text-[#5F7380] dark:text-[#7D919D] tabular-nums">
                          ~{Math.round(formEntropy)} bits
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Expandable Password Generator */}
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
                    className="block text-xs font-medium text-[#354853] dark:text-[#B9C9D2] mb-1.5"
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
                        className="bg-white dark:bg-[#1A2227] text-[#0F1C24] dark:text-[#EDF3F6]"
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
                    className="block text-xs font-medium text-[#354853] dark:text-[#B9C9D2] mb-1.5"
                  >
                    Notes{" "}
                    <span className="font-normal text-[#6B7F8C] dark:text-[#7D919D]">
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

                {/* Form Actions */}
                <div className="pt-4 pb-2 mt-auto border-t border-[#E6EDF1] dark:border-[#242E35] flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleCancelForm}
                    className="px-4 py-2 text-sm font-medium rounded-xl bg-[#F3F7F9] hover:bg-[#E6EEF2] dark:bg-[#242F36] dark:hover:bg-[#2D3A43] text-[#283943] dark:text-[#DCE6EB] border border-[#D4DFE6] dark:border-[#33424B] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold rounded-xl bg-[#0E6B7B] hover:bg-[#0A5663] dark:bg-[#2390A1] dark:hover:bg-[#2BA2B5] text-white shadow-xs transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>
                      {saving
                        ? "Saving..."
                        : panelMode === "edit"
                          ? "Save Changes"
                          : "Save Password"}
                    </span>
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* MODE B — Viewing Selected Password */}
          {panelMode === "view" && selectedItem && (
            <div className="flex-1 flex flex-col w-full max-w-2xl mx-auto">
              <button
                type="button"
                onClick={handleBackToList}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5F7380] dark:text-[#9EB0BA] hover:text-[#0F1C24] dark:hover:text-[#EDF3F6] mb-4 lg:hidden self-start cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to list</span>
              </button>

              {selectedItem.decryptionFailed ? (
                /* Undecryptable Entry Non-Destructive Fallback View */
                <div className="flex-1 flex flex-col">
                  <div className="flex items-start gap-3.5 pb-5">
                    <div className="h-12 w-12 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200/80 dark:border-amber-500/25 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                      <AlertTriangle className="w-6 h-6" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-xl font-semibold tracking-tight text-[#0F1C24] dark:text-[#EDF3F6]">
                        Could not decrypt entry
                      </h2>
                      <span className="inline-flex items-center mt-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300">
                        Unreadable record
                      </span>
                    </div>
                  </div>

                  <div className="bg-white dark:bg-[#1E272D] border border-amber-200/80 dark:border-amber-500/25 rounded-xl p-4 space-y-3">
                    <p className="text-sm text-[#354853] dark:text-[#C5D3DB] leading-relaxed">
                      This record was encrypted with a different vault key or
                      its ciphertext is corrupted. It is kept intact and no
                      placeholder password is displayed.
                    </p>

                    <div className="pt-2 border-t border-[#E8EFF3] dark:border-[#28333B] flex items-center gap-2">
                      {confirmDeleteId === selectedItem.id ? (
                        <div
                          className="flex items-center gap-2"
                          role="group"
                          aria-label="Confirm delete unreadable entry"
                        >
                          <button
                            type="button"
                            disabled={deletingId === selectedItem.id}
                            onClick={() => handleConfirmDelete(selectedItem.id)}
                            className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-red-600 hover:bg-red-700 dark:bg-red-500 dark:hover:bg-red-400 text-white transition-colors cursor-pointer disabled:opacity-50"
                          >
                            {deletingId === selectedItem.id
                              ? "Deleting..."
                              : "Confirm Delete"}
                          </button>
                          <button
                            type="button"
                            disabled={deletingId === selectedItem.id}
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-3 py-1.5 text-xs font-medium rounded-lg bg-[#F3F7F9] hover:bg-[#E6EEF2] dark:bg-[#242F36] dark:hover:bg-[#2D3A43] text-[#283943] dark:text-[#DCE6EB] border border-[#D4DFE6] dark:border-[#33424B] transition-colors cursor-pointer disabled:opacity-50"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(selectedItem.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-red-200 dark:border-red-500/30 bg-red-50/70 dark:bg-red-500/10 text-red-700 dark:text-red-400 hover:bg-red-100/80 dark:hover:bg-red-500/20 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete Entry</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <footer className="mt-auto pt-5 flex items-center justify-between text-xs text-[#6B7F8C] dark:text-[#7D919D]">
                    <span>
                      {formatEntryDate(
                        selectedItem.updatedAt || selectedItem.createdAt,
                      )
                        ? `Updated ${formatEntryDate(selectedItem.updatedAt || selectedItem.createdAt)}`
                        : "Encrypted record"}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Lock className="w-3 h-3" />
                      <span>AES-256-GCM</span>
                    </span>
                  </footer>
                </div>
              ) : (
                /* Normal Decrypted Password Detail View */
                (() => {
                  const avatar = getDomainAvatar(selectedItem.site);
                  const safeUrl = getSafeExternalUrl(selectedItem.site);
                  const isRevealed = Boolean(revealedIds[selectedItem.id]);
                  const isUserCopied = copiedField === `user:${selectedItem.id}`;
                  const isPassCopied = copiedField === `pass:${selectedItem.id}`;
                  const breach = breachResults[selectedItem.id];
                  const isChecking = checkingId === selectedItem.id;
                  const isConfirmingDelete =
                    confirmDeleteId === selectedItem.id;
                  const isDeleting = deletingId === selectedItem.id;
                  const formattedUpdated = formatEntryDate(
                    selectedItem.updatedAt || selectedItem.createdAt,
                  );

                  return (
                    <>
                      {/* Rich Header */}
                      <header className="flex flex-wrap items-start justify-between gap-4 pb-5">
                        <div className="flex items-start gap-3.5 min-w-0 flex-1">
                          <div
                            className={`h-12 w-12 rounded-xl border font-semibold text-base flex items-center justify-center shrink-0 select-none ${avatar.paletteClass}`}
                            aria-hidden="true"
                          >
                            {avatar.letter}
                          </div>
                          <div className="min-w-0 flex-1">
                            <h2 className="text-xl font-semibold tracking-tight text-[#0F1C24] dark:text-[#EDF3F6] break-words leading-snug">
                              {selectedItem.site}
                            </h2>
                            <span className="inline-flex items-center mt-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#E8F0F4] dark:bg-[#222D34] text-[#354853] dark:text-[#B9C9D2]">
                              {selectedItem.category}
                            </span>
                          </div>
                        </div>

                        {/* Right-Aligned Edit & Inline 2-Step Delete Controls */}
                        <div className="flex items-center gap-1.5 shrink-0">
                          {isConfirmingDelete ? (
                            <div
                              className="flex items-center gap-1.5"
                              role="group"
                              aria-label={`Confirm delete ${selectedItem.site}`}
                            >
                              <button
                                type="button"
                                disabled={isDeleting}
                                onClick={() =>
                                  handleConfirmDelete(selectedItem.id)
                                }
                                className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-red-600 hover:bg-red-700 dark:bg-red-500 dark:hover:bg-red-400 text-white transition-colors cursor-pointer disabled:opacity-50"
                              >
                                {isDeleting ? "Deleting..." : "Confirm Delete"}
                              </button>
                              <button
                                type="button"
                                disabled={isDeleting}
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2.5 py-1.5 text-xs font-medium rounded-lg bg-[#F3F7F9] hover:bg-[#E6EEF2] dark:bg-[#242F36] dark:hover:bg-[#2D3A43] text-[#283943] dark:text-[#DCE6EB] border border-[#D4DFE6] dark:border-[#33424B] transition-colors cursor-pointer disabled:opacity-50"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => handleStartEdit(selectedItem)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#F3F7F9] hover:bg-[#E6EEF2] dark:bg-[#242F36] dark:hover:bg-[#2D3A43] text-[#283943] dark:text-[#DCE6EB] border border-[#D4DFE6] dark:border-[#33424B] transition-colors cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5 text-[#5F7380] dark:text-[#9EB0BA]" />
                                <span>Edit</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmDeleteId(selectedItem.id)
                                }
                                aria-label={`Delete ${selectedItem.site}`}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#F3F7F9] dark:bg-[#242F36] border border-[#D4DFE6] dark:border-[#33424B] text-[#475A66] dark:text-[#9EB0BA] hover:text-red-600 dark:hover:text-red-400 hover:border-red-200 dark:hover:border-red-500/30 hover:bg-red-50/70 dark:hover:bg-red-500/10 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Delete</span>
                              </button>
                            </>
                          )}
                        </div>
                      </header>

                      {/* Structured Detail Card */}
                      <div className="bg-white dark:bg-[#1E272D] border border-[#D9E2E8] dark:border-[#2C3840] rounded-xl divide-y divide-[#E8EFF3] dark:divide-[#28333B]">
                        {/* Username */}
                        <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="text-[11px] font-medium uppercase tracking-wider text-[#6B7F8C] dark:text-[#7D919D]">
                              Username
                            </div>
                            <div className="text-sm font-medium text-[#0F1C24] dark:text-[#EDF3F6] break-all mt-0.5">
                              {selectedItem.username}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCopyUsername(selectedItem)}
                            aria-label={`Copy username for ${selectedItem.site}`}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-[#F3F7F9] hover:bg-[#E6EEF2] dark:bg-[#242F36] dark:hover:bg-[#2D3A43] text-[#283943] dark:text-[#DCE6EB] border border-[#D4DFE6] dark:border-[#33424B] transition-colors cursor-pointer shrink-0"
                          >
                            {isUserCopied ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                <span className="text-emerald-700 dark:text-emerald-400">
                                  Copied
                                </span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                        </div>

                        {/* Password */}
                        <div className="px-4 py-3.5 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-medium uppercase tracking-wider text-[#6B7F8C] dark:text-[#7D919D]">
                              Password
                            </span>
                            {selectedPasswordStrength && (
                              <span
                                title={`${selectedPasswordStrength.label} (~${selectedPasswordStrength.entropyBits} bits)`}
                                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold ${selectedPasswordStrength.style.badgeClass}`}
                              >
                                <span
                                  className={`h-1.5 w-1.5 rounded-full ${selectedPasswordStrength.style.dotClass}`}
                                  aria-hidden="true"
                                />
                                <span>
                                  {selectedPasswordStrength.shortLabel}
                                </span>
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2.5">
                            <div className="min-w-0 flex-1">
                              {isRevealed ? (
                                <code className="inline-block font-mono text-sm text-[#0F1C24] dark:text-[#EDF3F6] bg-[#F3F7F9] dark:bg-[#12181C] border border-[#D4DFE6] dark:border-[#2D3A43] px-2.5 py-1 rounded-lg break-all select-all">
                                  {selectedItem.password}
                                </code>
                              ) : (
                                <span
                                  className="font-mono text-sm tracking-[0.2em] text-[#5F7380] dark:text-[#8CA0AC] select-none"
                                  aria-label="Hidden password"
                                >
                                  ••••••••••••
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  toggleRevealPassword(selectedItem.id)
                                }
                                aria-label={
                                  isRevealed
                                    ? `Hide password for ${selectedItem.site}`
                                    : `Show password for ${selectedItem.site}`
                                }
                                title={
                                  isRevealed
                                    ? "Hide password"
                                    : "Reveal password (auto-hides in 15s)"
                                }
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                                  isRevealed
                                    ? "bg-[#E8F4F6] dark:bg-[#152B31] border-[#BFE0E6] dark:border-[#244A54] text-[#0E6B7B] dark:text-[#4BB6C6]"
                                    : "bg-[#F3F7F9] hover:bg-[#E6EEF2] dark:bg-[#242F36] dark:hover:bg-[#2D3A43] text-[#283943] dark:text-[#DCE6EB] border-[#D4DFE6] dark:border-[#33424B]"
                                }`}
                              >
                                {isRevealed ? (
                                  <>
                                    <EyeOff className="w-3.5 h-3.5" />
                                    <span>Hide</span>
                                  </>
                                ) : (
                                  <>
                                    <Eye className="w-3.5 h-3.5" />
                                    <span>Show</span>
                                  </>
                                )}
                              </button>

                              <button
                                type="button"
                                onClick={() => handleCopyPassword(selectedItem)}
                                aria-label={`Copy password for ${selectedItem.site}`}
                                title="Copy password (clears clipboard in 30s)"
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-[#F3F7F9] hover:bg-[#E6EEF2] dark:bg-[#242F36] dark:hover:bg-[#2D3A43] text-[#283943] dark:text-[#DCE6EB] border border-[#D4DFE6] dark:border-[#33424B] transition-colors cursor-pointer"
                              >
                                {isPassCopied ? (
                                  <>
                                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                    <span className="text-emerald-700 dark:text-emerald-400">
                                      Copied
                                    </span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3.5 h-3.5" />
                                    <span>Copy</span>
                                  </>
                                )}
                              </button>
                            </div>
                          </div>
                        </div>

                        {/* Website */}
                        <div className="px-4 py-3.5">
                          <div className="text-[11px] font-medium uppercase tracking-wider text-[#6B7F8C] dark:text-[#7D919D]">
                            Website
                          </div>
                          {safeUrl ? (
                            <a
                              href={safeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="mt-0.5 inline-flex items-center gap-1.5 text-sm font-medium text-[#0B5D6B] dark:text-[#4BB6C6] hover:underline break-all"
                            >
                              <span>{safeUrl}</span>
                              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                            </a>
                          ) : (
                            <div className="mt-0.5 text-sm font-medium text-[#0F1C24] dark:text-[#EDF3F6] break-all">
                              {selectedItem.site}
                            </div>
                          )}
                        </div>

                        {/* Notes (when present) */}
                        {selectedItem.notes && (
                          <div className="px-4 py-3.5">
                            <div className="text-[11px] font-medium uppercase tracking-wider text-[#6B7F8C] dark:text-[#7D919D]">
                              Notes
                            </div>
                            <p className="mt-1 text-sm text-[#354853] dark:text-[#C5D3DB] whitespace-pre-wrap break-words leading-relaxed">
                              {selectedItem.notes}
                            </p>
                          </div>
                        )}
                      </div>

                      {/* Security Check Card (HIBP k-Anonymity) */}
                      <div
                        className={`mt-4 rounded-xl border p-4 transition-colors ${
                          breach?.status === "breached"
                            ? "bg-red-50/80 dark:bg-red-500/[0.08] border-red-200/80 dark:border-red-500/25"
                            : breach?.status === "safe"
                              ? "bg-emerald-50/70 dark:bg-emerald-500/[0.08] border-emerald-200/80 dark:border-emerald-500/25"
                              : breach?.status === "error"
                                ? "bg-amber-50/80 dark:bg-amber-500/[0.08] border-amber-200/80 dark:border-amber-500/25"
                                : "bg-white dark:bg-[#1E272D] border-[#D9E2E8] dark:border-[#2C3840]"
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-start gap-2.5 min-w-0 flex-1">
                            {breach?.status === "breached" ? (
                              <ShieldAlert className="w-4.5 h-4.5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                            ) : breach?.status === "safe" ? (
                              <ShieldCheck className="w-4.5 h-4.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                            ) : breach?.status === "error" ? (
                              <AlertTriangle className="w-4.5 h-4.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                            ) : (
                              <Shield className="w-4.5 h-4.5 text-[#6B7F8C] dark:text-[#7D919D] shrink-0 mt-0.5" />
                            )}

                            <div className="min-w-0">
                              {breach?.status === "breached" ? (
                                <p className="text-xs font-semibold text-red-700 dark:text-red-300 leading-relaxed">
                                  Exposed in {breach.count.toLocaleString()}{" "}
                                  known{" "}
                                  {breach.count === 1 ? "breach" : "breaches"} —
                                  change this password
                                </p>
                              ) : breach?.status === "safe" ? (
                                <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 leading-relaxed">
                                  Not found in known breaches
                                </p>
                              ) : breach?.status === "error" ? (
                                <p className="text-xs font-semibold text-amber-700 dark:text-amber-300 leading-relaxed">
                                  Check failed — retry
                                </p>
                              ) : (
                                <>
                                  <div className="text-xs font-semibold text-[#0F1C24] dark:text-[#EDF3F6]">
                                    Security Check
                                  </div>
                                  <p className="text-xs text-[#5F7380] dark:text-[#8CA0AC] mt-0.5">
                                    Check privately against known data breaches.
                                  </p>
                                </>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {breach?.status === "breached" && (
                              <button
                                type="button"
                                onClick={() => handleStartEdit(selectedItem)}
                                className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#0E6B7B] hover:bg-[#0A5663] dark:bg-[#2390A1] dark:hover:bg-[#2BA2B5] text-white transition-colors cursor-pointer"
                              >
                                Update Password
                              </button>
                            )}

                            <button
                              type="button"
                              disabled={isChecking}
                              onClick={() => handleCheckBreach(selectedItem)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#F3F7F9] hover:bg-[#E6EEF2] dark:bg-[#242F36] dark:hover:bg-[#2D3A43] text-[#283943] dark:text-[#DCE6EB] border border-[#D4DFE6] dark:border-[#33424B] transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-wait"
                            >
                              {isChecking && (
                                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0E6B7B] dark:text-[#4BB6C6]" />
                              )}
                              <span>
                                {isChecking
                                  ? "Checking..."
                                  : breach?.status === "error"
                                    ? "Retry"
                                    : breach
                                      ? "Re-check"
                                      : "Check for breaches"}
                              </span>
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Quiet Metadata Footer */}
                      <footer className="mt-auto pt-5 flex items-center justify-between text-xs text-[#6B7F8C] dark:text-[#7D919D]">
                        <span>
                          {formattedUpdated
                            ? `Updated ${formattedUpdated}`
                            : "End-to-end encrypted"}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Lock className="w-3 h-3" />
                          <span>AES-256-GCM</span>
                        </span>
                      </footer>
                    </>
                  );
                })()
              )}
            </div>
          )}

          {/* MODE C — Placeholder States (Loading, Empty Vault, Filtered Empty) */}
          {panelMode === "view" && !selectedItem && (
            <div className="flex-1 flex flex-col items-center justify-center text-center px-4 py-12">
              {loading ? (
                <div className="space-y-3 text-[#6B7F8C] dark:text-[#7D919D]">
                  <Loader2 className="w-5 h-5 animate-spin mx-auto text-[#0E6B7B] dark:text-[#4BB6C6]" />
                  <p className="text-xs font-medium">Decrypting vault...</p>
                </div>
              ) : loadError ? (
                <div className="space-y-2 max-w-xs">
                  <p className="text-sm font-medium text-[#354853] dark:text-[#B9C9D2]">
                    Vault unavailable
                  </p>
                  <p className="text-xs text-[#6B7F8C] dark:text-[#7D919D]">
                    Retry loading your passwords to inspect saved details.
                  </p>
                </div>
              ) : items.length === 0 ? (
                <div className="space-y-6 max-w-md w-full">
                  <div className="space-y-4">
                    <div className="w-14 h-14 mx-auto rounded-2xl bg-[#E8F4F6] dark:bg-[#152B31] border border-[#BFE0E6] dark:border-[#244A54] flex items-center justify-center text-[#0E6B7B] dark:text-[#4BB6C6] shadow-xs">
                      <KeyRound className="w-7 h-7" />
                    </div>
                    <div className="space-y-1.5">
                      <h2 className="text-xl font-semibold tracking-tight text-[#0F1C24] dark:text-[#EDF3F6]">
                        Your vault is ready
                      </h2>
                      <p className="text-sm text-[#5F7380] dark:text-[#8CA0AC] leading-relaxed">
                        Save your first login or import an encrypted VaultX backup.
                        Everything is encrypted locally on your device before syncing.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={handleOpenAdd}
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-semibold rounded-xl bg-[#0E6B7B] hover:bg-[#0A5663] dark:bg-[#2390A1] dark:hover:bg-[#2BA2B5] text-white shadow-xs transition-colors cursor-pointer"
                    >
                      <Plus className="w-4 h-4 stroke-[2.25]" />
                      <span>Add Password</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={importing}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium rounded-xl bg-white hover:bg-[#EDF3F6] dark:bg-[#1E272D] dark:hover:bg-[#27323A] text-[#354853] dark:text-[#DCE6EB] border border-[#D4DFE6] dark:border-[#2E3B43] transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <Upload className="w-4 h-4" />
                      <span>Import Backup</span>
                    </button>
                  </div>

                  <div className="pt-4 border-t border-[#E6EDF1] dark:border-[#242E35] grid grid-cols-3 gap-3 text-center">
                    <div className="space-y-1">
                      <p className="text-xs font-semibold text-[#0F1C24] dark:text-[#EDF3F6]">
                        AES-256-GCM
                      </p>
                      <p className="text-[11px] text-[#6B7F8C] dark:text-[#7D919D]">
                        On-device crypto
                      </p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs font-semibold text-[#0F1C24] dark:text-[#EDF3F6]">
                        Zero-Knowledge
                      </p>
                      <p className="text-[11px] text-[#6B7F8C] dark:text-[#7D919D]">
                        Key stays local
                      </p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs font-semibold text-[#0F1C24] dark:text-[#EDF3F6]">
                        Breach Alerts
                      </p>
                      <p className="text-[11px] text-[#6B7F8C] dark:text-[#7D919D]">
                        HIBP k-Anonymity
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-3 max-w-xs">
                  <div className="w-11 h-11 mx-auto rounded-xl bg-[#E8F0F4] dark:bg-[#222D34] flex items-center justify-center text-[#6B7F8C] dark:text-[#7D919D]">
                    <Search className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <h2 className="text-sm font-semibold text-[#0F1C24] dark:text-[#EDF3F6]">
                      No password selected
                    </h2>
                    <p className="text-xs text-[#5F7380] dark:text-[#8CA0AC] leading-relaxed">
                      Clear your search or choose another category to view
                      saved passwords.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchTerm("");
                      setSelectedCategory("All");
                    }}
                    className="inline-flex items-center justify-center px-3.5 py-1.5 text-xs font-medium rounded-lg bg-[#F3F7F9] hover:bg-[#E6EEF2] dark:bg-[#242F36] dark:hover:bg-[#2D3A43] text-[#283943] dark:text-[#DCE6EB] border border-[#D4DFE6] dark:border-[#33424B] transition-colors cursor-pointer"
                  >
                    Clear filters
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
