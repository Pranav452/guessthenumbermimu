"use client";

import { useState, type Ref } from "react";

const SIZE = {
  md: { h: "h-13 text-2xl sm:h-14 sm:text-3xl", max: "3rem" },
  lg: { h: "h-15 text-3xl sm:h-16 sm:text-4xl", max: "3.5rem" },
};

/**
 * Boxes you type straight into (5, 6 or 7 of them). A transparent real <input> sits on top,
 * so phones still open the number keyboard and paste works.
 */
export function DigitBoxes({
  value,
  length,
  onChange,
  inputRef,
  label,
  masked = false,
  shake = false,
  autoFocus = false,
  disabled = false,
  size = "md",
  className = "",
}: {
  value: string;
  length: number;
  onChange: (value: string) => void;
  inputRef?: Ref<HTMLInputElement>;
  label: string;
  masked?: boolean;
  shake?: boolean;
  autoFocus?: boolean;
  disabled?: boolean;
  size?: keyof typeof SIZE;
  className?: string;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <div
      className={`relative grid justify-center gap-1 sm:gap-2 ${shake ? "shake" : ""} ${disabled ? "opacity-60" : ""} ${className}`}
      style={{ gridTemplateColumns: `repeat(${length}, minmax(0, ${SIZE[size].max}))` }}
    >
      {Array.from({ length }, (_, i) => {
        const digit = value[i];
        const caret = focused && !disabled && value.length < length && i === value.length;
        return (
          <div key={i} className={`tile w-full ${SIZE[size].h}`} data-state={caret ? "caret" : digit ? "filled" : "empty"}>
            {digit ? (masked ? "•" : digit) : caret ? <span className="caret" /> : ""}
          </div>
        );
      })}
      <input
        ref={inputRef}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, length))}
        onFocus={(e) => {
          setFocused(true);
          const end = e.target.value.length;
          e.target.setSelectionRange(end, end);
        }}
        onBlur={() => setFocused(false)}
        autoFocus={autoFocus}
        disabled={disabled}
        inputMode="numeric"
        enterKeyHint="go"
        autoComplete="off"
        maxLength={length}
        aria-label={label}
        className="absolute inset-0 h-full w-full cursor-text bg-transparent text-base text-transparent caret-transparent outline-none selection:bg-transparent"
      />
    </div>
  );
}
