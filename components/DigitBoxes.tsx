"use client";

import { useState, type Ref } from "react";
import { DIGITS } from "@/lib/types";

const SIZE = {
  md: "h-13 w-11 text-2xl sm:h-14 sm:w-12 sm:text-3xl",
  lg: "h-15 w-13 text-3xl sm:h-16 sm:w-14 sm:text-4xl",
};

/**
 * Five boxes you type straight into. A transparent real <input> sits on top,
 * so phones still open the number keyboard and paste works.
 */
export function DigitBoxes({
  value,
  onChange,
  inputRef,
  label,
  masked = false,
  shake = false,
  autoFocus = false,
  disabled = false,
  size = "md",
}: {
  value: string;
  onChange: (value: string) => void;
  inputRef?: Ref<HTMLInputElement>;
  label: string;
  masked?: boolean;
  shake?: boolean;
  autoFocus?: boolean;
  disabled?: boolean;
  size?: keyof typeof SIZE;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <div className={`relative flex justify-center gap-1.5 sm:gap-2 ${shake ? "shake" : ""} ${disabled ? "opacity-60" : ""}`}>
      {Array.from({ length: DIGITS }, (_, i) => {
        const digit = value[i];
        const caret = focused && !disabled && i === Math.min(value.length, DIGITS - 1) && value.length < DIGITS;
        return (
          <div
            key={i}
            className={`tile ${SIZE[size]}`}
            data-state={caret ? "caret" : digit ? "filled" : "empty"}
          >
            {digit ? (masked ? "•" : digit) : caret ? <span className="caret" /> : ""}
          </div>
        );
      })}
      <input
        ref={inputRef}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, DIGITS))}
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
        maxLength={DIGITS}
        aria-label={label}
        className="absolute inset-0 h-full w-full cursor-text bg-transparent text-base text-transparent caret-transparent outline-none selection:bg-transparent"
      />
    </div>
  );
}
