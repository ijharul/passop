import { useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import { Check, Copy, RefreshCw, Sparkles } from "lucide-react";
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

const OPTION_CHIPS = [
  { key: "uppercase", label: "A-Z", description: "Uppercase letters" },
  { key: "lowercase", label: "a-z", description: "Lowercase letters" },
  { key: "numbers", label: "0-9", description: "Numbers" },
  { key: "symbols", label: "!@#", description: "Symbols" },
];

function getStrengthMeterStyle(score, hasPassword) {
  if (!hasPassword) {
    return {
      filledBars: 0,
      barClass: "bg-[#DCE6EC] dark:bg-[#2B373F]",
      textClass: "text-[#5F7380] dark:text-[#8CA0AC]",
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
      barClass: "bg-emerald-600 dark:bg-emerald-400",
      textClass: "text-emerald-700 dark:text-emerald-400",
    };
  }
  return {
    filledBars: 4,
    barClass: "bg-emerald-600 dark:bg-emerald-400",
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
    <div className="bg-[#F3F7F9] dark:bg-[#12181C] border border-[#D4DFE6] dark:border-[#2D3A43] rounded-xl p-4 space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-[#0E6B7B] dark:text-[#4BB6C6]" />
          <span className="text-xs font-semibold text-[#0F1C24] dark:text-[#EDF3F6]">
            Password Generator
          </span>
        </div>
        <span className="text-[11px] font-medium text-[#5F7380] dark:text-[#7D919D]">
          Web Crypto CSPRNG
        </span>
      </div>

      {/* Monospace Preview */}
      <div className="bg-white dark:bg-[#1A2227] border border-[#D4DFE6] dark:border-[#2D3A43] rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2.5">
        <code className="font-mono text-[13px] font-medium text-[#0F1C24] dark:text-[#EDF3F6] break-all select-all tracking-tight">
          {generated}
        </code>
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={handleRegenerate}
            aria-label="Generate new password"
            title="Generate new password"
            className="p-1.5 rounded-lg text-[#5F7380] dark:text-[#9EB0BA] hover:text-[#0E6B7B] dark:hover:text-[#4BB6C6] hover:bg-[#EAF1F5] dark:hover:bg-[#242F36] transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleCopy}
            aria-label="Copy generated password"
            title={copied ? "Copied" : "Copy password"}
            className="p-1.5 rounded-lg text-[#5F7380] dark:text-[#9EB0BA] hover:text-[#0E6B7B] dark:hover:text-[#4BB6C6] hover:bg-[#EAF1F5] dark:hover:bg-[#242F36] transition-colors cursor-pointer"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Length Slider */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="gen-length"
            className="text-xs font-medium text-[#475A66] dark:text-[#B9C9D2]"
          >
            Length
          </label>
          <span className="font-mono text-xs font-semibold tabular-nums text-[#0E6B7B] dark:text-[#4BB6C6] bg-[#E8F4F6] dark:bg-[#152B31] px-2 py-0.5 rounded-md">
            {length}
          </span>
        </div>
        <input
          id="gen-length"
          type="range"
          min={12}
          max={48}
          value={length}
          onChange={handleLengthChange}
          className="w-full accent-[#0E6B7B] dark:accent-[#2390A1] cursor-pointer"
        />
        <div className="flex items-center justify-between text-[11px] font-mono text-[#5F7380] dark:text-[#7D919D]">
          <span>12</span>
          <span>24</span>
          <span>36</span>
          <span>48</span>
        </div>
      </div>

      {/* Character-Set Toggle Chips */}
      <div
        className="grid grid-cols-4 gap-1.5"
        role="group"
        aria-label="Character sets"
      >
        {OPTION_CHIPS.map(({ key, label, description }) => {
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
              className={`py-1.5 px-2 text-xs font-mono font-semibold rounded-lg border transition-colors cursor-pointer ${
                isActive
                  ? "bg-[#0E6B7B] dark:bg-[#2390A1] text-white border-[#0E6B7B] dark:border-[#2390A1] shadow-xs"
                  : "bg-white dark:bg-[#1A2227] text-[#475A66] dark:text-[#9EB0BA] border-[#D4DFE6] dark:border-[#2D3A43] hover:border-[#B8CAD5] dark:hover:border-[#3D4F5A] hover:text-[#0F1C24] dark:hover:text-[#EDF3F6]"
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {/* 4-Segment Strength Bar */}
      <div className="space-y-1.5">
        <div className="flex items-center gap-1.5" aria-hidden="true">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className={`h-1 flex-1 rounded-full transition-colors ${
                idx < meter.filledBars
                  ? meter.barClass
                  : "bg-[#DCE6EC] dark:bg-[#2B373F]"
              }`}
            />
          ))}
        </div>
        <div className="flex items-center justify-between text-[11px]">
          <span className={`font-semibold ${meter.textClass}`}>
            {strength.label}
          </span>
          <span className="font-mono text-[#5F7380] dark:text-[#7D919D] tabular-nums">
            ~{Math.round(entropy)} bits
          </span>
        </div>
      </div>

      <button
        type="button"
        onClick={() => onUsePassword?.(generated)}
        className="w-full py-2 px-4 text-sm font-semibold rounded-xl bg-[#0E6B7B] hover:bg-[#0A5663] dark:bg-[#2390A1] dark:hover:bg-[#2BA2B5] text-white shadow-xs transition-colors cursor-pointer"
      >
        Use Password
      </button>
    </div>
  );
}
