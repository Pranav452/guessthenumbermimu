import type { Guess, Mark } from "@/lib/types";

const SIZE = {
  sm: { h: "h-8 text-lg sm:h-11 sm:text-2xl", max: "2.5rem" },
  lg: { h: "h-14 text-3xl sm:h-16 sm:text-4xl", max: "3.5rem" },
};

export function Tile({
  digit,
  mark,
  delay,
  className = "",
}: {
  digit?: string;
  mark?: Mark;
  delay?: number;
  className?: string;
}) {
  return (
    <div
      className={`tile ${delay !== undefined ? "reveal" : ""} ${className}`}
      data-mark={mark}
      style={delay !== undefined ? { animationDelay: `${delay}ms` } : undefined}
    >
      {digit ?? ""}
    </div>
  );
}

/** A row of tiles that shrinks to fit, so 5, 6 and 7 digits all fit on a phone. */
export function TileRow({
  value,
  length,
  mark,
  animate = false,
  size = "sm",
  className = "",
}: {
  value: string;
  length: number;
  mark?: Mark;
  animate?: boolean;
  size?: keyof typeof SIZE;
  className?: string;
}) {
  return (
    <div
      className="grid gap-1 sm:gap-1.5"
      style={{ gridTemplateColumns: `repeat(${length}, minmax(0, ${SIZE[size].max}))` }}
    >
      {Array.from({ length }, (_, i) => (
        <Tile
          key={i}
          digit={value[i]}
          mark={mark}
          delay={animate ? i * 80 : undefined}
          className={`w-full ${SIZE[size].h} ${className}`}
        />
      ))}
    </div>
  );
}

export function Summary({ correct, present, length }: { correct: number; present: number; length: number }) {
  if (correct === length) return <span className="font-semibold text-hit">Cracked it!</span>;
  if (correct === 0 && present === 0) return <span className="font-medium">All digits wrong</span>;
  return (
    <span className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-1">
      <span className="whitespace-nowrap">
        <b className="chip chip-hit">{correct}</b> right place
      </span>
      <span className="whitespace-nowrap">
        <b className="chip chip-near">{present}</b> wrong place
      </span>
    </span>
  );
}

export function GuessRow({ guess, length, animate }: { guess: Guess; length: number; animate: boolean }) {
  const cracked = guess.correct === length;
  return (
    <li className="flex flex-col gap-1.5">
      <TileRow value={guess.value} length={length} mark={cracked ? "correct" : undefined} animate={animate} />
      <div className="text-[11px] leading-tight text-muted sm:text-sm">
        <span className="mr-1.5 text-muted/60">#{guess.n}</span>
        <Summary correct={guess.correct} present={guess.present} length={length} />
      </div>
    </li>
  );
}

export function Legend() {
  const items: [string, string, string][] = [
    ["chip chip-hit", "2", "right place: that many digits are correct and in the right spot"],
    ["chip chip-near", "1", "wrong place: that many are in the number, but somewhere else"],
    ["chip bg-miss text-miss-ink", "0", "All digits wrong: none of them are in the number"],
  ];
  return (
    <div className="text-sm text-muted">
      <ul className="flex flex-col gap-2">
        {items.map(([cls, d, label]) => (
          <li key={label} className="flex items-start gap-2">
            <b className={`${cls} mt-px shrink-0`}>{d}</b>
            <span>{label}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2.5 font-medium text-me">You&apos;re never told which digits. Work it out!</p>
    </div>
  );
}
