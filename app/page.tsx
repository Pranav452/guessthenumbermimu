"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Legend, Tile } from "@/components/Tiles";
import { NAME_KEY, playerIds, request } from "@/lib/api";
import { DEFAULT_DIGITS, DIGIT_OPTIONS } from "@/lib/types";

const LOGO_TILE = "h-14 w-12 text-3xl sm:h-16 sm:w-14 sm:text-4xl";

export default function Home() {
  const router = useRouter();
  const nameRef = useRef<HTMLInputElement>(null);
  const [code, setCode] = useState("");
  const [digits, setDigits] = useState<number>(DEFAULT_DIGITS);
  const [busy, setBusy] = useState<"create" | "join" | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (nameRef.current) nameRef.current.value = localStorage.getItem(NAME_KEY) ?? "";
  }, []);

  const readName = () => {
    const name = nameRef.current?.value.trim() ?? "";
    if (!name) {
      setError("Type your name first.");
      nameRef.current?.focus();
      return null;
    }
    localStorage.setItem(NAME_KEY, name);
    return name;
  };

  const enter = async (kind: "create" | "join") => {
    setError(null);
    const name = readName();
    if (!name) return;
    if (kind === "join" && code.length !== 4) return setError("Room codes are 4 letters.");
    setBusy(kind);
    const res =
      kind === "create"
        ? await request<{ code: string; playerId: string }>("create", {
            name,
            digits,
            tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
          })
        : await request<{ code: string; playerId: string }>("join", { code, name });
    if (!res.ok) {
      setBusy(null);
      return setError(res.error);
    }
    playerIds.set(res.code, res.playerId);
    router.push(`/room/${res.code}`);
  };

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-5 py-10">
      <div className="mb-8 rise">
        <div className="mb-6 flex gap-1.5" aria-hidden>
          {["4", "8", "2", "1"].map((d, i) => (
            <Tile key={i} digit={d} delay={i * 110} className={LOGO_TILE} />
          ))}
          <Tile digit="?" mark="correct" delay={440} className={LOGO_TILE} />
        </div>
        <h1 className="text-4xl font-bold tracking-tight">
          Mimu <span className="text-me">Duel</span>
        </h1>
        <p className="mt-2 text-muted">
          You and a friend each pick a secret number of 5, 6 or 7 digits, then take turns guessing. Crack theirs
          before they crack yours.
        </p>
      </div>

      <form
        className="rounded-2xl border border-line bg-panel p-5 card-shadow"
        onSubmit={(e) => {
          e.preventDefault();
          enter(code ? "join" : "create");
        }}
      >
        <label className="block text-sm font-medium text-muted" htmlFor="name">
          Your name
        </label>
        <input
          id="name"
          ref={nameRef}
          maxLength={16}
          autoComplete="nickname"
          placeholder="e.g. Mimu"
          className="mt-1.5 w-full rounded-lg border border-line bg-bg px-3 py-2.5 outline-none focus:border-me"
        />

        <p className="mt-4 text-sm font-medium text-muted" id="digits-label">
          Number length for a new room
        </p>
        <div
          role="radiogroup"
          aria-labelledby="digits-label"
          className="mt-1.5 grid grid-cols-3 gap-1 rounded-lg border border-line bg-bg p-1"
        >
          {DIGIT_OPTIONS.map((d) => (
            <button
              key={d}
              type="button"
              role="radio"
              aria-checked={digits === d}
              onClick={() => setDigits(d)}
              className={`rounded-md py-2 text-sm font-semibold transition ${digits === d ? "bg-me text-white shadow-sm" : "text-muted hover:bg-raised hover:text-text"}`}
            >
              {d} digits
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => enter("create")}
          disabled={busy !== null}
          className="mt-4 w-full rounded-lg bg-me py-3 font-semibold text-white transition hover:brightness-110 disabled:opacity-60"
        >
          {busy === "create" ? "Creating…" : "Create a room"}
        </button>

        <div className="my-5 flex items-center gap-3 text-xs uppercase tracking-wider text-muted">
          <span className="h-px flex-1 bg-line" />
          or join a friend
          <span className="h-px flex-1 bg-line" />
        </div>

        <div className="flex gap-2">
          <input
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4))}
            placeholder="CODE"
            aria-label="Room code"
            autoCapitalize="characters"
            autoComplete="off"
            className="w-full min-w-0 rounded-lg border border-line bg-bg px-3 py-2.5 font-mono text-lg tracking-[0.3em] outline-none focus:border-foe"
          />
          <button
            type="button"
            onClick={() => enter("join")}
            disabled={busy !== null}
            className="shrink-0 rounded-lg border border-foe/50 px-5 font-semibold text-foe transition hover:bg-foe/10 disabled:opacity-60"
          >
            {busy === "join" ? "Joining…" : "Join"}
          </button>
        </div>

        {error && <p className="mt-3 text-sm text-foe">{error}</p>}
      </form>

      <section className="mt-8 grid gap-5 text-sm sm:grid-cols-2">
        <div>
          <h2 className="mb-2.5 font-semibold">Clues after every guess</h2>
          <Legend />
        </div>
        <div>
          <h2 className="mb-2.5 font-semibold">Rules</h2>
          <ul className="list-disc space-y-1.5 pl-4 text-muted">
            <li>Clues only say how many digits are right, never which ones.</li>
            <li>One guess each, turn by turn.</li>
            <li>Both players see every guess.</li>
            <li>If the first player cracks it, the other gets one last guess to tie.</li>
          </ul>
        </div>
      </section>
    </main>
  );
}
