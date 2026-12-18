import { useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import { Check, Copy, RefreshCw } from "lucide-react";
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
    <div className="bg-[#FAF9F6] border border-[#E5E3DC] rounded-xl p-4 space-y-3.5">
      <div className="bg-white border border-[#D6D3CB] rounded-lg px-3 py-2.5 flex items-center justify-between gap-2">
        <code className="font-mono text-sm text-[#18181B] break-all select-all">
          {generated}
        </code>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={handleRegenerate}
            aria-label="Generate new password"
            title="Generate new password"
            className="p-1.5 rounded-md text-[#52525B] hover:text-[#18181B] hover:bg-[#FAF9F6] transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleCopy}
            aria-label="Copy generated password"
            title={copied ? "Copied" : "Copy generated password"}
            className="p-1.5 rounded-md text-[#52525B] hover:text-[#18181B] hover:bg-[#FAF9F6] transition-colors"
          >
            {copied ? (
              <Check className="w-4 h-4 text-[#15803D]" />
            ) : (
              <Copy className="w-4 h-4" />
            )}
          </button>
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="gen-length"
            className="text-xs font-medium text-[#52525B]"
          >
            Length
          </label>
          <span className="font-mono text-xs font-medium tabular-nums bg-white border border-[#E5E3DC] text-[#18181B] px-2 py-0.5 rounded-md">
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
          className="w-full accent-[#18181B] cursor-pointer"
        />
      </div>

      <div
        className="grid grid-cols-4 gap-2"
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
              className={`px-2.5 py-1.5 text-xs font-mono font-medium rounded-lg border transition-colors ${
                isActive
                  ? "bg-[#18181B] text-white border-[#18181B]"
                  : "bg-white text-[#52525B] border-[#D6D3CB] hover:text-[#18181B]"
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center gap-1.5" aria-hidden="true">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className={`h-1.5 flex-1 rounded-full transition-colors ${
                idx < meter.filledBars ? meter.barClass : "bg-[#E5E3DC]"
              }`}
            />
          ))}
        </div>
        <div className="flex items-center justify-between text-xs">
          <span className="text-[#71717A]">Estimated strength</span>
          <span className={`font-medium tabular-nums ${meter.textClass}`}>
            ~{Math.round(entropy)} bits · {strength.label}
          </span>
        </div>
      </div>

      <button
        type="button"
        onClick={() => onUsePassword?.(generated)}
        className="w-full py-2 px-3.5 text-sm bg-[#18181B] hover:bg-[#27272A] text-white font-medium rounded-lg transition-colors"
      >
        Use password
      </button>
    </div>
  );
}
