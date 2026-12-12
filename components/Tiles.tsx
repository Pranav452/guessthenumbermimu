import type { Guess, Mark } from "@/lib/types";
import { DIGITS } from "@/lib/types";

const SIZE = {
  sm: "h-8 w-[26px] text-lg sm:h-11 sm:w-10 sm:text-2xl",
  lg: "h-14 w-12 text-3xl sm:h-16 sm:w-14 sm:text-4xl",
};

export function Tile({
  digit,
  mark,
  state,
  size = "sm",
  delay,
  className = "",
}: {
  digit?: string;
  mark?: Mark;
  state?: "draft" | "filled";
  size?: keyof typeof SIZE;
  delay?: number;
  className?: string;
}) {
  return (
    <div
      className={`tile ${SIZE[size]} ${delay !== undefined ? "reveal" : ""} ${className}`}
      data-mark={mark}
      data-state={state}
      style={delay !== undefined ? { animationDelay: `${delay}ms` } : undefined}
    >
      {digit ?? ""}
    </div>
  );
}

export function countMarks(marks: Mark[]) {
  return {
    correct: marks.filter((m) => m === "correct").length,
    present: marks.filter((m) => m === "present").length,
  };
}

export function Summary({ marks }: { marks: Mark[] }) {
  const { correct, present } = countMarks(marks);
  if (correct === DIGITS) return <span className="font-semibold text-hit">Cracked it!</span>;
  if (correct === 0 && present === 0) return <span>All digits wrong</span>;
  return (
    <span>
      {correct > 0 && (
        <>
          <b className="chip chip-hit">{correct}</b> right place
        </>
      )}
      {correct > 0 && present > 0 && " · "}
      {present > 0 && (
        <>
          <b className="chip chip-near">{present}</b> wrong place
        </>
      )}
    </span>
  );
}

export function GuessRow({ guess, animate }: { guess: Guess; animate: boolean }) {
  return (
    <li className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
      <div className="flex gap-1 sm:gap-1.5" aria-label={`Guess ${guess.n}: ${guess.value}`}>
        {guess.value.split("").map((d, i) => (
          <Tile key={i} digit={d} mark={guess.marks[i]} delay={animate ? i * 110 : undefined} />
        ))}
      </div>
      <div className="text-[11px] leading-tight text-muted sm:text-sm">
        <span className="mr-1 text-muted/60">#{guess.n}</span>
        <Summary marks={guess.marks} />
      </div>
    </li>
  );
}

export function Legend({ compact = false }: { compact?: boolean }) {
  const items: [Mark, string, string][] = [
    ["correct", "7", "Right digit, right place"],
    ["present", "3", "In the number, wrong place"],
    ["absent", "0", "Not in the number"],
  ];
  return (
    <ul className={`flex ${compact ? "flex-wrap gap-x-4 gap-y-1.5" : "flex-col gap-2.5"} text-sm text-muted`}>
      {items.map(([mark, d, label]) => (
        <li key={mark} className="flex items-center gap-2">
          <div className="tile h-6 w-6 text-xs" data-mark={mark}>
            {d}
          </div>
          {label}
        </li>
      ))}
    </ul>
  );
}
