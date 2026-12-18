import { useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import { Check, Copy, RefreshCw, ShieldCheck } from "lucide-react";
import {
  evaluatePasswordStrength,
  generateStrongPassword,
} from "../utils/crypto";

const DEFAULT_OPTIONS = {
  uppercase: true,
  lowercase: true,
  numbers: true,
  symbols: true,
};

const OPTION_PILLS = [
  { key: "uppercase", label: "A-Z", description: "Uppercase letters" },
  { key: "lowercase", label: "a-z", description: "Lowercase letters" },
  { key: "numbers", label: "0-9", description: "Numbers" },
  { key: "symbols", label: "!@#", description: "Symbols" },
];

function getStrengthMeterStyle(score, hasPassword) {
  if (!hasPassword) {
    return {
      filledBars: 0,
      barClass: "bg-slate-200 dark:bg-[#2A313C]",
      textClass: "text-slate-500 dark:text-slate-400",
    };
  }
  if (score <= 1) {
    return {
      filledBars: 1,
      barClass: "bg-red-600 dark:bg-red-500",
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
      barClass: "bg-emerald-600 dark:bg-emerald-500",
      textClass: "text-emerald-700 dark:text-emerald-400",
    };
  }
  return {
    filledBars: 4,
    barClass: "bg-emerald-600 dark:bg-emerald-500",
    textClass: "text-emerald-700 dark:text-emerald-400",
  };
}

export default function PasswordGenerator({ onUsePassword }) {
  const [length, setLength] = useState(20);
  const [options, setOptions] = useState(DEFAULT_OPTIONS);
  const [generated, setGenerated] = useState(() =>
    generateStrongPassword({
      length: 20,
      uppercase: true,
      lowercase: true,
      numbers: true,
      symbols: true,
    }),
  );
  const [copied, setCopied] = useState(false);

  const timersRef = useRef({ copy: null });

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      if (timers.copy) {
        clearTimeout(timers.copy);
      }
    };
  }, []);

  const clearCopiedState = () => {
    if (timersRef.current.copy) {
      clearTimeout(timersRef.current.copy);
      timersRef.current.copy = null;
    }
    setCopied(false);
  };

  const handleLengthChange = (e) => {
    const nextLength = Number.parseInt(e.target.value, 10);
    setLength(nextLength);
    setGenerated(generateStrongPassword({ length: nextLength, ...options }));
    clearCopiedState();
  };

  const handleToggleOption = (key) => {
    const nextOptions = { ...options, [key]: !options[key] };
    const activeCount = Object.values(nextOptions).filter(Boolean).length;
    if (activeCount < 1) {
      return;
    }
    setOptions(nextOptions);
    setGenerated(generateStrongPassword({ length, ...nextOptions }));
    clearCopiedState();
  };

  const handleRegenerate = () => {
    setGenerated(generateStrongPassword({ length, ...options }));
    clearCopiedState();
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(generated);
      setCopied(true);
      if (timersRef.current.copy) {
        clearTimeout(timersRef.current.copy);
      }
      timersRef.current.copy = setTimeout(() => {
        setCopied(false);
        timersRef.current.copy = null;
      }, 2000);
    } catch {
      toast.error("Unable to copy generated password.");
    }
  };

  const strength = evaluatePasswordStrength(generated);
  const entropy = strength.entropy ?? strength.entropyBits ?? 0;
  const meter = getStrengthMeterStyle(strength.score ?? 0, generated.length > 0);
  const activeOptionCount = Object.values(options).filter(Boolean).length;

  return (
    <div className="bg-slate-50 dark:bg-[#0D1117] border border-slate-200 dark:border-[#30363D] rounded-xl p-4 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-blue-700 dark:text-blue-400" />
          <span className="text-xs font-semibold text-slate-800 dark:text-[#F0F6FC]">
            Password Generator
          </span>
        </div>
        <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 bg-white dark:bg-[#161B22] border border-slate-200 dark:border-[#2A313C] px-2 py-0.5 rounded-md">
          CSPRNG
        </span>
      </div>

      {/* Monospace Preview Box */}
      <div className="bg-white dark:bg-[#161B22] border border-slate-300 dark:border-[#30363D] rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-3 shadow-xs">
        <code className="font-mono text-sm font-medium text-slate-900 dark:text-[#F0F6FC] break-all select-all tracking-tight">
          {generated}
        </code>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={handleRegenerate}
            aria-label="Generate new password"
            title="Generate new password"
            className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-[#F0F6FC] hover:bg-slate-100 dark:hover:bg-[#21262D] transition-colors cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleCopy}
            aria-label="Copy generated password"
            title={copied ? "Copied" : "Copy generated password"}
            className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-[#F0F6FC] hover:bg-slate-100 dark:hover:bg-[#21262D] transition-colors cursor-pointer"
          >
            {copied ? (
              <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <Copy className="w-4 h-4" />
            )}
          </button>
        </div>
      </div>

      {/* Length Slider */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="gen-length"
            className="text-xs font-medium text-slate-600 dark:text-slate-300"
          >
            Length
          </label>
          <span className="font-mono text-xs font-semibold tabular-nums bg-white dark:bg-[#161B22] border border-slate-200 dark:border-[#30363D] text-slate-900 dark:text-[#F0F6FC] px-2.5 py-0.5 rounded-md">
            {length} chars
          </span>
        </div>
        <input
          id="gen-length"
          type="range"
          min={12}
          max={48}
          value={length}
          onChange={handleLengthChange}
          className="w-full accent-blue-600 dark:accent-blue-500 cursor-pointer"
        />
        <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 dark:text-slate-500">
          <span>12</span>
          <span>24</span>
          <span>36</span>
          <span>48</span>
        </div>
      </div>

      {/* Character-Set Toggle Pills */}
      <div
        className="grid grid-cols-2 sm:grid-cols-4 gap-2"
        role="group"
        aria-label="Character sets"
      >
        {OPTION_PILLS.map(({ key, label, description }) => {
          const isActive = options[key];
          const isLastActive = isActive && activeOptionCount === 1;
          return (
            <button
              key={key}
              type="button"
              aria-pressed={isActive}
              onClick={() => handleToggleOption(key)}
              title={
                isLastActive
                  ? `${description} (at least one character set is required)`
                  : description
              }
              className={`px-3 py-2 text-xs font-mono font-semibold rounded-xl border transition-colors cursor-pointer ${
                isActive
                  ? "bg-blue-700 dark:bg-blue-600 text-white border-blue-700 dark:border-blue-600 shadow-xs"
                  : "bg-white dark:bg-[#161B22] text-slate-600 dark:text-slate-300 border-slate-300 dark:border-[#30363D] hover:bg-slate-100/80 dark:hover:bg-[#21262D] hover:text-slate-900 dark:hover:text-[#F0F6FC]"
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {/* Live 4-Bar Strength Meter */}
      <div className="space-y-1.5">
        <div className="flex items-center gap-1.5" aria-hidden="true">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className={`h-1.5 flex-1 rounded-full transition-colors ${
                idx < meter.filledBars
                  ? meter.barClass
                  : "bg-slate-200 dark:bg-[#2A313C]"
              }`}
            />
          ))}
        </div>
        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-500 dark:text-slate-400">
            Estimated strength
          </span>
          <span className={`font-semibold tabular-nums ${meter.textClass}`}>
            ~{Math.round(entropy)} bits · {strength.label}
          </span>
        </div>
      </div>

      <button
        type="button"
        onClick={() => onUsePassword?.(generated)}
        className="w-full py-2.5 px-4 text-sm bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white font-semibold rounded-xl shadow-sm transition-colors cursor-pointer"
      >
        Use password
      </button>
    </div>
  );
}
