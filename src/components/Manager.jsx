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
  "Social",
  "Developer",
  "Personal",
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

function getStrengthMeterStyle(score, hasPassword) {
  if (!hasPassword) {
    return { filledBars: 0, barClass: "bg-[#E5E3DC]", textClass: "text-[#71717A]" };
  }
  if (score <= 1) {
    return { filledBars: 1, barClass: "bg-[#B91C1C]", textClass: "text-[#B91C1C]" };
  }
  if (score === 2) {
    return { filledBars: 2, barClass: "bg-[#B45309]", textClass: "text-[#B45309]" };
  }
  if (score === 3) {
    return { filledBars: 3, barClass: "bg-[#15803D]", textClass: "text-[#15803D]" };
  }
  return { filledBars: 4, barClass: "bg-[#15803D]", textClass: "text-[#15803D]" };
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
  };

  const focusEntryForm = () => {
    if (editingId !== null) {
      handleCancelEdit();
    }
    if (typeof formCardRef.current?.scrollIntoView === "function") {
      formCardRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    requestAnimationFrame(() => {
      siteInputRef.current?.focus();
    });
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
    if (typeof formCardRef.current?.scrollIntoView === "function") {
      formCardRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    requestAnimationFrame(() => {
      siteInputRef.current?.focus();
    });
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

  const breachedCount = useMemo(
    () =>
      items.reduce(
        (sum, item) =>
          sum + (breachResults[item.id]?.status === "breached" ? 1 : 0),
        0,
      ),
    [items, breachResults],
  );

  const undecryptableCount = useMemo(
    () => items.reduce((sum, item) => sum + (item.decryptionFailed ? 1 : 0), 0),
    [items],
  );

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
    <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Header & Vault Summary Bar */}
      <header className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h1 className="text-2xl font-semibold tracking-tight text-[#18181B]">
              Vault
            </h1>
            <span className="inline-flex items-center gap-1.5 text-xs text-[#71717A]">
              <ShieldCheck className="w-3.5 h-3.5 text-[#15803D]" />
              <span>AES-256-GCM · Encrypted locally</span>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium tabular-nums bg-white border border-[#E5E3DC] text-[#52525B]">
              {items.length} {items.length === 1 ? "entry" : "entries"}
            </span>

            {breachedCount > 0 && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium tabular-nums text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA]">
                <ShieldAlert className="w-3 h-3" />
                <span>{breachedCount} breached</span>
              </span>
            )}

            {undecryptableCount > 0 && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium tabular-nums text-[#B45309] bg-[#FFFBEB] border border-[#FDE68A]">
                <AlertTriangle className="w-3 h-3" />
                <span>{undecryptableCount} unreadable</span>
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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

          <button
            type="button"
            onClick={handleExportBackup}
            disabled={rawItems.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm bg-white hover:bg-[#FAF9F6] text-[#18181B] border border-[#D6D3CB] font-medium rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Download className="w-4 h-4" />
            <span>Export Backup</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={importing}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm bg-white hover:bg-[#FAF9F6] text-[#18181B] border border-[#D6D3CB] font-medium rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {importing ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Upload className="w-4 h-4" />
            )}
            <span>{importing ? "Importing..." : "Import Backup"}</span>
          </button>

          <button
            type="button"
            onClick={focusEntryForm}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm bg-[#18181B] hover:bg-[#27272A] text-white font-medium rounded-lg transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Add entry</span>
          </button>
        </div>
      </header>

      {/* Structured Add / Edit Entry Card */}
      <section
        ref={formCardRef}
        aria-label={editingId ? "Edit vault entry" : "Add new vault entry"}
        className="bg-white border border-[#E5E3DC] rounded-xl shadow-[0_1px_2px_rgba(24,24,27,0.04)] p-5 sm:p-6"
      >
        <div className="flex items-center justify-between gap-3 mb-5">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-[#18181B] truncate">
              {editingId ? `Editing ${editingSiteLabel}` : "New entry"}
            </h2>
            {editingId && (
              <p className="text-xs text-[#71717A] mt-0.5">
                Updated details will be re-encrypted locally before saving.
              </p>
            )}
          </div>

          {editingId && (
            <button
              type="button"
              onClick={handleCancelEdit}
              className="px-3 py-1.5 text-xs bg-white hover:bg-[#FAF9F6] text-[#18181B] border border-[#D6D3CB] font-medium rounded-lg transition-colors shrink-0"
            >
              Cancel edit
            </button>
          )}
        </div>

        <form onSubmit={handleSave} className="space-y-4" noValidate>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Website / Service */}
            <div>
              <label
                htmlFor="entry-site"
                className="block text-xs font-medium text-[#52525B] mb-1.5"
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
                placeholder="github.com"
                autoComplete="off"
                className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D6D3CB] text-[#18181B] placeholder:text-[#A1A1AA] rounded-lg focus:bg-white focus:border-[#18181B] focus:ring-2 focus:ring-[#18181B]/10 focus:outline-none transition-colors"
              />
            </div>

            {/* Username / Email */}
            <div>
              <label
                htmlFor="entry-username"
                className="block text-xs font-medium text-[#52525B] mb-1.5"
              >
                Username / Email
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
                className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D6D3CB] text-[#18181B] placeholder:text-[#A1A1AA] rounded-lg focus:bg-white focus:border-[#18181B] focus:ring-2 focus:ring-[#18181B]/10 focus:outline-none transition-colors"
              />
            </div>

            {/* Password */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="entry-password"
                  className="block text-xs font-medium text-[#52525B]"
                >
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => setShowGenerator((prev) => !prev)}
                  aria-expanded={showGenerator}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:text-[#1D4ED8] transition-colors"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>Generator</span>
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
                  className={`w-full pl-3 pr-20 py-2 text-sm bg-[#FAF9F6] border border-[#D6D3CB] text-[#18181B] placeholder:text-[#A1A1AA] rounded-lg focus:bg-white focus:border-[#18181B] focus:ring-2 focus:ring-[#18181B]/10 focus:outline-none transition-colors ${
                    showFormPassword ? "font-mono" : ""
                  }`}
                />
                <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={handleQuickGenerate}
                    aria-label="Quick generate strong password"
                    title="Quick generate 20-character password"
                    className="p-1.5 rounded-md text-[#71717A] hover:text-[#18181B] hover:bg-[#EFEDE7]/70 transition-colors"
                  >
                    <RefreshCw className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowFormPassword((prev) => !prev)}
                    aria-label={
                      showFormPassword ? "Hide password" : "Show password"
                    }
                    title={showFormPassword ? "Hide password" : "Show password"}
                    className="p-1.5 rounded-md text-[#71717A] hover:text-[#18181B] hover:bg-[#EFEDE7]/70 transition-colors"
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
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5" aria-hidden="true">
                    {[0, 1, 2, 3].map((idx) => (
                      <div
                        key={idx}
                        className={`h-1.5 flex-1 rounded-full transition-colors ${
                          idx < formMeter.filledBars
                            ? formMeter.barClass
                            : "bg-[#E5E3DC]"
                        }`}
                      />
                    ))}
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className={`font-medium ${formMeter.textClass}`}>
                      {formStrength.label}
                    </span>
                    <span className="text-[#71717A] tabular-nums">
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
                className="block text-xs font-medium text-[#52525B] mb-1.5"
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
                className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D6D3CB] text-[#18181B] rounded-lg focus:bg-white focus:border-[#18181B] focus:ring-2 focus:ring-[#18181B]/10 focus:outline-none transition-colors"
              >
                {CATEGORIES.map((category) => (
                  <option key={category} value={category}>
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
                className="block text-xs font-medium text-[#52525B] mb-1.5"
              >
                Notes{" "}
                <span className="font-normal text-[#A1A1AA]">(optional)</span>
              </label>
              <textarea
                id="entry-notes"
                name="notes"
                rows={2}
                value={form.notes}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, notes: e.target.value }))
                }
                placeholder="Optional recovery hints or account notes (encrypted locally)"
                className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D6D3CB] text-[#18181B] placeholder:text-[#A1A1AA] rounded-lg focus:bg-white focus:border-[#18181B] focus:ring-2 focus:ring-[#18181B]/10 focus:outline-none transition-colors resize-y"
              />
            </div>
          </div>

          <div className="flex items-center justify-end pt-1">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm bg-[#18181B] hover:bg-[#27272A] text-white font-medium rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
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
        </form>
      </section>

      {/* Search, Category Filter & Vault List */}
      <section aria-label="Saved vault entries" className="space-y-4">
        <div className="space-y-3">
          <div className="relative">
            <label htmlFor="vault-search" className="sr-only">
              Search vault entries
            </label>
            <Search className="w-4 h-4 text-[#A1A1AA] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="vault-search"
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search sites, usernames, notes..."
              className="w-full pl-9 pr-9 py-2 text-sm bg-white border border-[#D6D3CB] text-[#18181B] placeholder:text-[#A1A1AA] rounded-lg focus:border-[#18181B] focus:ring-2 focus:ring-[#18181B]/10 focus:outline-none transition-colors"
            />
            {searchTerm.length > 0 && (
              <button
                type="button"
                onClick={() => setSearchTerm("")}
                aria-label="Clear search"
                title="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-md text-[#71717A] hover:text-[#18181B] hover:bg-[#FAF9F6] transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Filter by category"
          >
            {["All", ...CATEGORIES].map((cat) => {
              const isSelected = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3 py-1 text-xs font-medium rounded-full border transition-colors ${
                    isSelected
                      ? "bg-[#18181B] text-white border-[#18181B]"
                      : "bg-white text-[#52525B] border-[#E5E3DC] hover:border-[#D6D3CB] hover:text-[#18181B]"
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>

        {/* Loading Skeleton */}
        {loading && (
          <div
            className="bg-white border border-[#E5E3DC] rounded-xl shadow-[0_1px_2px_rgba(24,24,27,0.04)] divide-y divide-[#E5E3DC] overflow-hidden"
            aria-busy="true"
            aria-label="Loading vault entries"
          >
            {[0, 1, 2].map((idx) => (
              <div key={idx} className="p-4 sm:px-5 space-y-2.5 animate-pulse">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-2.5">
                    <div className="h-4 w-36 rounded bg-[#EFEDE7]" />
                    <div className="h-4 w-16 rounded bg-[#EFEDE7]" />
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="h-7 w-24 rounded-lg bg-[#EFEDE7]" />
                    <div className="h-7 w-7 rounded-lg bg-[#EFEDE7]" />
                    <div className="h-7 w-7 rounded-lg bg-[#EFEDE7]" />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div className="h-3.5 w-48 rounded bg-[#EFEDE7]" />
                  <div className="h-3.5 w-40 rounded bg-[#EFEDE7]" />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Load Error State */}
        {!loading && loadError && (
          <div className="bg-white border border-[#FECACA] rounded-xl shadow-[0_1px_2px_rgba(24,24,27,0.04)] p-6 text-center space-y-3">
            <div className="w-10 h-10 mx-auto rounded-lg bg-[#FEF2F2] border border-[#FECACA] flex items-center justify-center text-[#B91C1C]">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-[#18181B]">
                Unable to load vault
              </h3>
              <p className="text-xs text-[#71717A] max-w-md mx-auto">
                {loadError}
              </p>
            </div>
            <button
              type="button"
              onClick={handleRetryLoad}
              className="px-4 py-2 text-xs sm:text-sm bg-[#18181B] hover:bg-[#27272A] text-white font-medium rounded-lg transition-colors"
            >
              Retry
            </button>
          </div>
        )}

        {/* Empty Vault State */}
        {!loading && !loadError && items.length === 0 && (
          <div className="bg-white border border-[#E5E3DC] rounded-xl shadow-[0_1px_2px_rgba(24,24,27,0.04)] px-6 py-12 text-center">
            <div className="w-11 h-11 mx-auto mb-3 rounded-xl bg-[#FAF9F6] border border-[#E5E3DC] flex items-center justify-center text-[#52525B]">
              <KeyRound className="w-5 h-5" />
            </div>
            <h3 className="text-base font-semibold text-[#18181B]">
              Your vault is empty
            </h3>
            <p className="text-sm text-[#71717A] mt-1 max-w-md mx-auto">
              Add your first login above—everything is encrypted in your browser
              before saving.
            </p>
            <button
              type="button"
              onClick={focusEntryForm}
              className="mt-4 px-4 py-2 text-sm bg-[#18181B] hover:bg-[#27272A] text-white font-medium rounded-lg transition-colors"
            >
              Add an entry
            </button>
          </div>
        )}

        {/* Filtered Empty State */}
        {!loading &&
          !loadError &&
          items.length > 0 &&
          filteredItems.length === 0 && (
            <div className="bg-white border border-[#E5E3DC] rounded-xl shadow-[0_1px_2px_rgba(24,24,27,0.04)] px-6 py-10 text-center space-y-2.5">
              <h3 className="text-base font-semibold text-[#18181B]">
                No entries match your filters
              </h3>
              <p className="text-sm text-[#71717A] max-w-md mx-auto">
                No saved logins found
                {searchTerm.trim() ? ` matching "${searchTerm.trim()}"` : ""}
                {selectedCategory !== "All"
                  ? ` in ${selectedCategory}`
                  : ""}
                .
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchTerm("");
                  setSelectedCategory("All");
                }}
                className="px-3.5 py-2 text-sm bg-white hover:bg-[#FAF9F6] text-[#18181B] border border-[#D6D3CB] font-medium rounded-lg transition-colors"
              >
                Clear filters
              </button>
            </div>
          )}

        {/* Vault Entries List */}
        {!loading && !loadError && filteredItems.length > 0 && (
          <div className="bg-white border border-[#E5E3DC] rounded-xl shadow-[0_1px_2px_rgba(24,24,27,0.04)] divide-y divide-[#E5E3DC] overflow-hidden">
            {filteredItems.map((item) => {
              const isConfirmingDelete = confirmDeleteId === item.id;
              const isDeleting = deletingId === item.id;

              if (item.decryptionFailed) {
                return (
                  <div
                    key={item.id}
                    className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#FFFBEB]/40"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-[#B45309] flex items-center justify-center shrink-0">
                        <AlertTriangle className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#18181B]">
                          Could not decrypt entry
                        </p>
                        <p className="text-xs text-[#71717A] mt-0.5">
                          This entry was encrypted with a different key or its
                          ciphertext is corrupted.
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
                            className="px-2.5 py-1.5 text-xs font-medium rounded-lg bg-[#B91C1C] hover:bg-[#991B1B] text-white transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {isDeleting ? "Deleting..." : "Delete"}
                          </button>
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2.5 py-1.5 text-xs font-medium rounded-lg bg-white hover:bg-[#FAF9F6] text-[#18181B] border border-[#D6D3CB] transition-colors disabled:opacity-50"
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
                          className="p-1.5 rounded-lg text-[#71717A] hover:text-[#B91C1C] hover:bg-[#FEF2F2] transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              }

              const safeUrl = getSafeExternalUrl(item.site);
              const isRevealed = Boolean(revealedIds[item.id]);
              const breach = breachResults[item.id];
              const isChecking = checkingId === item.id;
              const isUserCopied = copiedField === `user:${item.id}`;
              const isPassCopied = copiedField === `pass:${item.id}`;

              return (
                <article
                  key={item.id}
                  className="p-4 sm:px-5 hover:bg-[#FAF9F6]/60 transition-colors"
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1.5">
                      {/* Site, external link, category, breach status */}
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <h3 className="text-sm font-semibold text-[#18181B] truncate max-w-full">
                          {item.site}
                        </h3>

                        {safeUrl && (
                          <a
                            href={safeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Open ${item.site} in new tab`}
                            title={`Open ${item.site}`}
                            className="text-[#71717A] hover:text-[#2563EB] transition-colors shrink-0"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}

                        <span className="bg-[#FAF9F6] border border-[#E5E3DC] text-[#52525B] text-[11px] font-medium px-2 py-0.5 rounded-md shrink-0">
                          {item.category}
                        </span>

                        {breach?.status === "breached" && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-md tabular-nums shrink-0 text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA]">
                            <ShieldAlert className="w-3 h-3" />
                            <span>
                              Breached ({breach.count.toLocaleString()})
                            </span>
                          </span>
                        )}

                        {breach?.status === "safe" && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-md shrink-0 text-[#15803D] bg-[#F0FDF4] border border-[#BBF7D0]">
                            <ShieldCheck className="w-3 h-3" />
                            <span>Not found</span>
                          </span>
                        )}

                        {breach?.status === "error" && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-md shrink-0 text-[#B45309] bg-[#FFFBEB] border border-[#FDE68A]">
                            <AlertTriangle className="w-3 h-3" />
                            <span>Check failed</span>
                          </span>
                        )}
                      </div>

                      {/* Username & Password */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-0.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-xs text-[#A1A1AA] shrink-0">
                            User
                          </span>
                          <span
                            className="text-sm text-[#52525B] truncate"
                            title={item.username}
                          >
                            {item.username}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopyUsername(item)}
                            aria-label={`Copy username for ${item.site}`}
                            title="Copy username"
                            className="p-1 rounded-md text-[#71717A] hover:text-[#18181B] hover:bg-[#EFEDE7]/70 transition-colors shrink-0"
                          >
                            {isUserCopied ? (
                              <Check className="w-3.5 h-3.5 text-[#15803D]" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>

                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-xs text-[#A1A1AA] shrink-0">
                            Pass
                          </span>
                          {isRevealed ? (
                            <code className="font-mono text-sm text-[#18181B] break-all select-all min-w-0">
                              {item.password}
                            </code>
                          ) : (
                            <span
                              className="font-mono text-sm text-[#71717A] tracking-wider select-none"
                              aria-label="Hidden password"
                            >
                              ••••••••••••
                            </span>
                          )}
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
                            className="p-1 rounded-md text-[#71717A] hover:text-[#18181B] hover:bg-[#EFEDE7]/70 transition-colors shrink-0"
                          >
                            {isRevealed ? (
                              <EyeOff className="w-3.5 h-3.5" />
                            ) : (
                              <Eye className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCopyPassword(item)}
                            aria-label={`Copy password for ${item.site}`}
                            title="Copy password"
                            className="p-1 rounded-md text-[#71717A] hover:text-[#18181B] hover:bg-[#EFEDE7]/70 transition-colors shrink-0"
                          >
                            {isPassCopied ? (
                              <Check className="w-3.5 h-3.5 text-[#15803D]" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </div>

                      {/* Optional Notes */}
                      {item.notes && (
                        <p className="text-xs text-[#71717A] line-clamp-2 pt-0.5">
                          {item.notes}
                        </p>
                      )}
                    </div>

                    {/* Row Actions */}
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0 self-start lg:self-center">
                      <button
                        type="button"
                        disabled={isChecking}
                        onClick={() => handleCheckBreach(item)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-white hover:bg-[#FAF9F6] text-[#52525B] hover:text-[#18181B] border border-[#E5E3DC] rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {isChecking ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Shield className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {isChecking
                            ? "Checking..."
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
                        className="p-1.5 rounded-lg text-[#71717A] hover:text-[#18181B] hover:bg-[#EFEDE7]/70 transition-colors"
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
                            className="px-2.5 py-1.5 text-xs font-medium rounded-lg bg-[#B91C1C] hover:bg-[#991B1B] text-white transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {isDeleting ? "Deleting..." : "Delete"}
                          </button>
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2.5 py-1.5 text-xs font-medium rounded-lg bg-white hover:bg-[#FAF9F6] text-[#18181B] border border-[#D6D3CB] transition-colors disabled:opacity-50"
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
                          className="p-1.5 rounded-lg text-[#71717A] hover:text-[#B91C1C] hover:bg-[#FEF2F2] transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
