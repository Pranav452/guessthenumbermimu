"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { DigitBoxes } from "@/components/DigitBoxes";
import { GuessRow, Legend, TileRow } from "@/components/Tiles";
import { NAME_KEY, onView, playerIds, request } from "@/lib/api";
import type { GameView, Guess, PlayerView } from "@/lib/types";

export default function RoomClient() {
  const params = useParams<{ code: string }>();
  const code = (params.code ?? "").toUpperCase();
  const [view, setView] = useState<GameView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [online, setOnline] = useState(true);
  // undefined while rendering on the server, null when this tab hasn't joined the room yet.
  const playerId = useSyncExternalStore(
    playerIds.subscribe,
    () => playerIds.get(code),
    () => undefined,
  );

  // First visit from an invite link: join with a name.
  const join = useCallback(
    async (name: string) => {
      const res = await request<{ playerId: string }>("join", { code, name });
      if (!res.ok) return setError(res.error);
      playerIds.set(code, res.playerId);
    },
    [code],
  );

  // Already have a seat: check the room about once a second (slower when the tab is hidden).
  useEffect(() => {
    if (!playerId) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const off = onView((v) => {
      if (v.code !== code) return;
      setView((prev) => (prev && JSON.stringify(prev) === JSON.stringify(v) ? prev : v));
    });
    const tick = async () => {
      const res = await request("state", { code, playerId });
      if (stopped) return;
      if (!res.ok && res.fatal) return setError(res.error);
      setOnline(res.ok || !res.offline);
      timer = setTimeout(tick, document.hidden ? 4000 : 1000);
    };
    const wake = () => {
      if (document.hidden || stopped) return;
      clearTimeout(timer);
      tick();
    };
    tick();
    document.addEventListener("visibilitychange", wake);
    return () => {
      stopped = true;
      clearTimeout(timer);
      off();
      document.removeEventListener("visibilitychange", wake);
    };
  }, [code, playerId]);

  let body: ReactNode;
  if (error) body = <ErrorCard message={error} />;
  else if (playerId === null) body = <JoinCard code={code} onJoin={join} />;
  else if (!view) body = <p className="m-auto text-muted">Connecting…</p>;
  else if (view.phase === "waiting") body = <Waiting code={code} digits={view.digits} />;
  else if (view.phase === "setting") body = <PickSecret key={view.round} view={view} />;
  else body = <Match key={view.round} view={view} />;

  return (
    <div className="mx-auto flex h-dvh w-full max-w-4xl flex-col px-3 sm:px-6">
      <TopBar code={code} view={view} online={online} />
      {view && view.phase !== "waiting" && !error && <TabStrip view={view} />}
      {body}
    </div>
  );
}

/* ───────────────────────── chrome ───────────────────────── */

/** 0 → "0s", 45 → "45s", 125 → "2m 5s" */
function formatSecs(secs: number) {
  if (secs < 60) return `${secs}s`;
  const m = Math.floor(secs / 60);
  const r = secs % 60;
  return r ? `${m}m ${r}s` : `${m}m`;
}

function dayLabel(day: string, today: string) {
  if (day === today) return "Today";
  return new Date(`${day}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
}

/** The changu mangu tab: what each player has won today, with past days on tap. */
function TabStrip({ view }: { view: GameView }) {
  const [open, setOpen] = useState(false);
  const opp = view.players[1 - view.you];
  if (!opp) return null;
  const today = view.tab.days.find((d) => d.day === view.tab.today)?.secs ?? [0, 0];
  const past = view.tab.days.filter((d) => d.day !== view.tab.today);
  return (
    <div className="mt-2 rounded-xl border border-line bg-white/80 text-xs sm:text-sm">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center gap-2 px-3 py-2 text-left"
      >
        <span className="font-semibold text-me">💗 Changu mangu today</span>
        <span className="ml-auto whitespace-nowrap font-mono">
          <span className="text-me">You {formatSecs(today[view.you])}</span>
          <span className="text-muted"> · </span>
          <span className="text-foe">
            {opp.name} {formatSecs(today[1 - view.you])}
          </span>
        </span>
        <span className="text-muted">{open ? "▴" : "▾"}</span>
      </button>
      {open && (
        <div className="border-t border-line px-3 py-2 text-muted">
          <p>Every win adds {view.tab.reward} sec to the winner&apos;s tab. The other person pays up!</p>
          {past.length > 0 ? (
            <ul className="mt-2 space-y-1">
              {past.map((d) => (
                <li key={d.day} className="flex justify-between gap-3 font-mono">
                  <span className="font-sans">{dayLabel(d.day, view.tab.today)}</span>
                  <span>
                    <span className="text-me">You {formatSecs(d.secs[view.you])}</span> ·{" "}
                    <span className="text-foe">
                      {opp.name} {formatSecs(d.secs[1 - view.you])}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1">Past days will show up here.</p>
          )}
        </div>
      )}
    </div>
  );
}

function TopBar({ code, view, online }: { code: string; view: GameView | null; online: boolean }) {
  const opp = view ? view.players[1 - view.you] : null;
  return (
    <header className="flex items-center gap-3 border-b border-line py-3 text-sm">
      <Link href="/" className="font-bold tracking-tight">
        Mimu<span className="text-me">Duel</span>
      </Link>
      <span className="rounded-md border border-line px-2 py-0.5 font-mono text-xs tracking-widest text-muted">{code}</span>
      {view && view.phase !== "waiting" && opp && (
        <span className="ml-auto flex items-center gap-2 whitespace-nowrap">
          <span className="hidden text-muted sm:inline">
            Round {view.round} · {view.digits} digits
          </span>
          <span className="font-mono">
            <span className="text-me">You {view.score[view.you]}</span>
            <span className="text-muted"> : </span>
            <span className="text-foe">
              {view.score[1 - view.you]} {opp.name}
            </span>
          </span>
          {!opp.connected && <span className="rounded bg-foe/10 px-1.5 py-0.5 text-xs text-foe">offline</span>}
        </span>
      )}
      {!online && (
        <span className={`${view && view.phase !== "waiting" ? "" : "ml-auto"} rounded bg-near px-1.5 py-0.5 text-xs text-near-ink`}>
          reconnecting…
        </span>
      )}
    </header>
  );
}

function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rise rounded-2xl border border-line bg-panel p-6 card-shadow ${className}`}>{children}</div>;
}

function ErrorCard({ message }: { message: string }) {
  return (
    <Card className="m-auto max-w-sm text-center">
      <p className="text-lg font-semibold">Can&apos;t open this room</p>
      <p className="mt-2 text-muted">{message}</p>
      <Link href="/" className="mt-5 inline-block rounded-lg bg-me px-5 py-2.5 font-semibold text-white">
        Back to start
      </Link>
    </Card>
  );
}

function JoinCard({ code, onJoin }: { code: string; onJoin: (name: string) => Promise<void> }) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (ref.current) ref.current.value = localStorage.getItem(NAME_KEY) ?? "";
    ref.current?.focus();
  }, []);
  return (
    <Card className="m-auto w-full max-w-sm">
      <p className="text-sm text-muted">You&apos;ve been invited to room</p>
      <p className="font-mono text-3xl font-bold tracking-[0.3em]">{code}</p>
      <form
        className="mt-5"
        onSubmit={async (e) => {
          e.preventDefault();
          const name = ref.current?.value.trim();
          if (!name) return ref.current?.focus();
          localStorage.setItem(NAME_KEY, name);
          setBusy(true);
          await onJoin(name);
          setBusy(false);
        }}
      >
        <label htmlFor="join-name" className="text-sm font-medium text-muted">
          Your name
        </label>
        <input
          id="join-name"
          ref={ref}
          maxLength={16}
          className="mt-1.5 w-full rounded-lg border border-line bg-bg px-3 py-2.5 outline-none focus:border-foe"
        />
        <button disabled={busy} className="mt-4 w-full rounded-lg bg-foe py-3 font-semibold text-white disabled:opacity-60">
          {busy ? "Joining…" : "Join the duel"}
        </button>
      </form>
    </Card>
  );
}

/* ───────────────────────── waiting for player 2 ───────────────────────── */

function Waiting({ code, digits }: { code: string; digits: number }) {
  const link = `${window.location.origin}/room/${code}`;
  const inputRef = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      inputRef.current?.select(); // clipboard API needs https; let them copy by hand
    }
  };

  return (
    <Card className="m-auto w-full max-w-md text-center">
      <p className="text-sm text-muted">Room code</p>
      <p className="mt-1 font-mono text-5xl font-bold tracking-[0.3em] text-me">{code}</p>
      <p className="mt-2 text-sm font-medium text-foe">{digits}-digit duel</p>
      <p className="mt-5 text-sm text-muted">Send this link to your friend:</p>
      <div className="mt-2 flex gap-2">
        <input
          ref={inputRef}
          readOnly
          value={link}
          onFocus={(e) => e.target.select()}
          className="w-full min-w-0 rounded-lg border border-line bg-bg px-3 py-2 font-mono text-sm text-muted"
        />
        <button onClick={copy} className="shrink-0 rounded-lg bg-me px-4 font-semibold text-white">
          {copied ? "Copied!" : "Copy"}
        </button>
      </div>
      <p className="mt-6 flex items-center justify-center gap-2 text-sm text-muted">
        <span className="h-2 w-2 animate-pulse rounded-full bg-hit" />
        Waiting for them to join…
      </p>
    </Card>
  );
}

/* ───────────────────────── picking the secret number ───────────────────────── */

function PickSecret({ view }: { view: GameView }) {
  const opp = view.players[1 - view.you] as PlayerView;
  const [value, setValue] = useState(view.mySecret ?? "");
  const [editing, setEditing] = useState(!view.mySecret);
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shake, setShake] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const locked = !!view.mySecret && !editing;
  const n = view.digits;
  const firstName = view.starter === view.you ? "You" : opp.name;

  const lock = async () => {
    if (value.length !== n) {
      setShake(true);
      setTimeout(() => setShake(false), 400);
      return setError(`Your number needs exactly ${n} digits.`);
    }
    const res = await request("secret", { code: view.code, playerId: playerIds.get(view.code), secret: value });
    if (!res.ok) return setError(res.error);
    setError(null);
    setEditing(false);
  };

  const random = () => {
    setValue(Array.from({ length: n }, () => Math.floor(Math.random() * 10)).join(""));
    setError(null);
    inputRef.current?.focus(); // so Enter locks it in instead of re-rolling
  };

  return (
    <div className="m-auto w-full max-w-md">
      <Card>
        <p className="text-sm text-muted">Round {view.round}</p>
        <h2 className="mt-1 text-2xl font-bold">{locked ? "You're locked in" : "Pick your secret number"}</h2>
        <p className="mt-1 text-muted">
          {locked
            ? `${opp.name} will try to guess it.`
            : `${n} digits. Repeats and leading zeros are fine. ${opp.name} won't see it.`}
        </p>

        {locked ? (
          <div className="mt-5">
            <TileRow value={show ? view.mySecret! : "•".repeat(n)} length={n} mark="correct" size="lg" />
          </div>
        ) : (
          <form
            className="mt-5"
            onSubmit={(e) => {
              e.preventDefault();
              lock();
            }}
          >
            <DigitBoxes
              inputRef={inputRef}
              value={value}
              length={n}
              onChange={(v) => {
                setValue(v);
                setError(null);
              }}
              label="Your secret number"
              masked={!show}
              shake={shake}
              size="lg"
              autoFocus
            />
            {error && <p className="mt-2 text-sm text-foe">{error}</p>}
            <div className="mt-4 grid grid-cols-[auto_auto_1fr] gap-2">
              <button type="button" onClick={() => setShow((s) => !s)} className="rounded-lg border border-line px-3 py-2.5 text-sm text-muted hover:text-text">
                {show ? "Hide" : "Show"}
              </button>
              <button type="button" onClick={random} className="rounded-lg border border-line px-3 py-2.5 text-sm text-muted hover:text-text">
                🎲 Random
              </button>
              <button className="rounded-lg bg-me py-2.5 font-semibold text-white transition hover:brightness-110">Lock it in</button>
            </div>
          </form>
        )}

        {locked && (
          <div className="mt-4 flex gap-2 text-sm">
            <button onClick={() => setShow((s) => !s)} className="rounded-lg border border-line px-3 py-2 text-muted hover:text-text">
              {show ? "Hide" : "Show"}
            </button>
            <button onClick={() => setEditing(true)} className="rounded-lg border border-line px-3 py-2 text-muted hover:text-text">
              Change
            </button>
          </div>
        )}

        <div className="mt-6 space-y-2 border-t border-line pt-4 text-sm">
          <StatusLine ok={!!view.mySecret} label="You" text={view.mySecret ? "locked in" : "choosing…"} />
          <StatusLine ok={opp.ready} label={opp.name} text={opp.ready ? "locked in" : "choosing…"} foe />
          <p className="pt-1 text-muted">
            {view.round === 1 ? "🪙 Coin flip:" : "🔁 Swapped this round:"} <b className="text-text">{firstName}</b> guess
            {firstName === "You" ? "" : "es"} first.
          </p>
        </div>
      </Card>
      <div className="mt-5 px-1">
        <Legend />
      </div>
    </div>
  );
}

function StatusLine({ ok, label, text, foe }: { ok: boolean; label: string; text: string; foe?: boolean }) {
  return (
    <p className="flex items-center gap-2">
      <span className={`grid h-5 w-5 place-items-center rounded-full text-xs ${ok ? "bg-hit text-white" : "bg-raised text-muted"}`}>
        {ok ? "✓" : "…"}
      </span>
      <b className={foe ? "text-foe" : "text-me"}>{label}</b>
      <span className="text-muted">{text}</span>
    </p>
  );
}

/* ───────────────────────── the duel ───────────────────────── */

function Match({ view }: { view: GameView }) {
  const you = view.you;
  const foe = (1 - you) as 0 | 1;
  const opp = view.players[foe] as PlayerView;
  const me = view.players[you] as PlayerView;
  const playing = view.phase === "playing";
  const myTurn = playing && view.turn === you;
  const n = view.digits;

  const mine = view.guesses.filter((g) => g.by === you);
  const theirs = view.guesses.filter((g) => g.by === foe);

  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [shake, setShake] = useState(false);
  const [sending, setSending] = useState(false);
  const [showMine, setShowMine] = useState(true);
  const inputRef = useRef<HTMLInputElement>(null);

  const bump = (msg: string) => {
    setError(msg);
    setShake(true);
    setTimeout(() => setShake(false), 400);
  };

  const submit = async () => {
    if (!myTurn || sending) return;
    if (draft.length !== n) return bump(`Type all ${n} digits.`);
    setSending(true);
    const res = await request("guess", { code: view.code, playerId: playerIds.get(view.code), guess: draft });
    setSending(false);
    if (!res.ok) return bump(res.error);
    setDraft("");
    setError(null);
    inputRef.current?.focus();
  };

  // Put the cursor in the box when your turn starts.
  useEffect(() => {
    if (myTurn) inputRef.current?.focus({ preventScroll: true });
  }, [myTurn]);

  // Typing a digit anywhere on the page goes into the box.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || !/^\d$/.test(e.key)) return;
      if (document.activeElement !== inputRef.current) inputRef.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Let a player in another tab know it's their move.
  useEffect(() => {
    document.title = view.phase === "over" ? "Game over · Mimu Duel" : myTurn ? "● Your turn · Mimu Duel" : "Mimu Duel";
    return () => {
      document.title = "Mimu Duel";
    };
  }, [myTurn, view.phase]);

  return (
    <>
      <div className="grid min-h-0 flex-1 grid-cols-2 gap-2 py-3 sm:gap-6 sm:py-5">
        <Board
          title="Your guesses"
          subtitle={`on ${opp.name}'s number`}
          tone="me"
          active={myTurn}
          rows={mine}
          length={n}
          target={view.opponentSecret ?? "?".repeat(n)}
          targetRevealed={!!view.opponentSecret}
        />
        <Board
          title={`${opp.name}'s guesses`}
          subtitle="on your number"
          tone="foe"
          active={playing && !myTurn}
          rows={theirs}
          length={n}
          target={showMine ? view.mySecret ?? "" : "•".repeat(n)}
          targetRevealed
          onToggleTarget={() => setShowMine((s) => !s)}
          targetHidden={!showMine}
          footer={playing && !myTurn && <ThinkingRow name={opp.name} />}
        />
      </div>

      <div className="border-t border-line pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
        {view.phase === "over" ? (
          <Result view={view} me={me} opp={opp} mine={mine} theirs={theirs} />
        ) : (
          <div className="mx-auto max-w-lg">
            <TurnBanner view={view} oppName={opp.name} myTurn={myTurn} error={error} />
            <form
              className="flex items-center justify-center gap-2 sm:gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                submit();
              }}
            >
              <DigitBoxes
                inputRef={inputRef}
                value={draft}
                length={n}
                className="min-w-0 flex-1"
                onChange={(v) => {
                  setDraft(v);
                  setError(null);
                }}
                label={myTurn ? "Your guess" : "Your next guess"}
                shake={shake}
              />
              <button
                disabled={!myTurn || sending}
                className="h-13 shrink-0 rounded-xl bg-me px-5 font-semibold text-white sm:h-14 sm:px-6 transition hover:brightness-110 disabled:bg-raised disabled:text-muted"
              >
                {sending ? "…" : myTurn ? "Guess" : "Wait"}
              </button>
            </form>
          </div>
        )}
      </div>
    </>
  );
}

function Board({
  title,
  subtitle,
  tone,
  active,
  rows,
  length,
  target,
  targetRevealed,
  targetHidden,
  onToggleTarget,
  footer,
}: {
  title: string;
  subtitle: string;
  tone: "me" | "foe";
  active: boolean;
  rows: Guess[];
  length: number;
  target: string;
  targetRevealed: boolean;
  targetHidden?: boolean;
  onToggleTarget?: () => void;
  footer?: ReactNode;
}) {
  const listRef = useRef<HTMLDivElement>(null);
  const [alreadyShown] = useState(rows.length); // rows present on first paint don't animate in
  const hasFooter = !!footer;

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [rows.length, hasFooter]);

  const ring = tone === "me" ? "border-me/60 shadow-me/10" : "border-foe/60 shadow-foe/10";
  return (
    <section
      className={`flex min-h-0 flex-col rounded-2xl border bg-panel/80 transition-colors ${active ? `${ring} shadow-xl` : "border-line"}`}
    >
      <header className="border-b border-line px-2 py-2.5 sm:px-4">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className={`truncate font-semibold ${tone === "me" ? "text-me" : "text-foe"}`}>{title}</h2>
          <span className="shrink-0 font-mono text-xs text-muted">{rows.length}</span>
        </div>
        <div className="flex items-baseline justify-between gap-2 text-xs text-muted">
          <p className="truncate">{subtitle}</p>
          {onToggleTarget && (
            <button onClick={onToggleTarget} className="shrink-0 underline-offset-2 hover:text-text hover:underline">
              {targetHidden ? "show" : "hide"}
            </button>
          )}
        </div>
        <div className="mt-2">
          <TileRow value={target} length={length} className={targetRevealed && !targetHidden ? "" : "opacity-50"} />
        </div>
      </header>
      <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto px-2 py-3 sm:px-4">
        {rows.length === 0 && !footer && <p className="text-sm text-muted">No guesses yet.</p>}
        <ol className="flex flex-col gap-2.5 sm:gap-2">
          {rows.map((g, i) => (
            <GuessRow key={g.at + g.value} guess={g} length={length} animate={i >= alreadyShown} />
          ))}
          {footer && <li>{footer}</li>}
        </ol>
      </div>
    </section>
  );
}

function ThinkingRow({ name }: { name: string }) {
  return (
    <div className="flex items-center gap-2 text-[11px] text-muted sm:text-sm">
      <span className="flex gap-1">
        {[0, 150, 300].map((d) => (
          <span key={d} className="h-1.5 w-1.5 animate-bounce rounded-full bg-foe" style={{ animationDelay: `${d}ms` }} />
        ))}
      </span>
      {name} is thinking…
    </div>
  );
}

function TurnBanner({ view, oppName, myTurn, error }: { view: GameView; oppName: string; myTurn: boolean; error: string | null }) {
  let text: ReactNode;
  let tone = myTurn ? "text-me" : "text-muted";
  if (view.pendingWin === view.you) {
    text = `You cracked it! ${oppName} gets one last guess to tie…`;
    tone = "text-hit";
  } else if (view.pendingWin !== null) {
    text = `${oppName} cracked your number! Last chance — get theirs to tie.`;
    tone = "text-foe";
  } else if (myTurn) {
    text = `Your turn — guess ${oppName}'s number`;
  } else {
    text = `${oppName} is guessing your number…`;
  }
  return (
    <div className="mb-2.5 flex min-h-6 items-center justify-center gap-2 text-center text-sm font-medium">
      {error ? (
        <span className="text-foe">{error}</span>
      ) : (
        <>
          {myTurn && <span className="h-2 w-2 animate-pulse rounded-full bg-me" />}
          <span className={tone}>{text}</span>
        </>
      )}
    </div>
  );
}

function Result({
  view,
  me,
  opp,
  mine,
  theirs,
}: {
  view: GameView;
  me: PlayerView;
  opp: PlayerView;
  mine: Guess[];
  theirs: Guess[];
}) {
  const [asked, setAsked] = useState(false);
  const won = view.winner === view.you;
  const draw = view.winner === "draw";

  const headline = draw ? "It's a draw!" : won ? "You cracked it! 🎉" : `${opp.name} cracked your number`;
  const detail = draw
    ? `You both cracked it in ${mine.length} guesses.`
    : won
      ? `${mine.length} guess${mine.length === 1 ? "" : "es"}. ${opp.name}'s number was ${view.opponentSecret}.`
      : `${theirs.length} guess${theirs.length === 1 ? "" : "es"}. Their number was ${view.opponentSecret}.`;
  const reward = view.tab.reward;
  const tabLine = draw
    ? "No changu mangu this round."
    : won
      ? `+${reward} sec of changu mangu on your tab 💗`
      : `+${reward} sec of changu mangu on ${opp.name}'s tab 💗`;

  const rematch = async () => {
    setAsked(true);
    await request("rematch", { code: view.code, playerId: playerIds.get(view.code) });
  };

  const waiting = me.wantsRematch || asked;
  return (
    <div className="rise mx-auto flex max-w-lg flex-col items-center gap-3 py-2 text-center">
      <div>
        <p className={`text-2xl font-bold ${draw ? "text-foe" : won ? "text-hit" : "text-foe"}`}>{headline}</p>
        <p className="mt-1 text-sm text-muted">{detail}</p>
        <p className={`mt-2 inline-block rounded-full px-3 py-1 text-sm font-semibold ${draw ? "bg-raised text-muted" : "bg-near text-near-ink"}`}>
          {tabLine}
        </p>
      </div>
      <div className="flex w-full gap-2">
        <Link href="/" className="rounded-lg border border-line px-4 py-3 text-sm text-muted hover:text-text">
          Leave
        </Link>
        <button
          onClick={rematch}
          disabled={waiting}
          className="flex-1 rounded-lg bg-me py-3 font-semibold text-white transition hover:brightness-110 disabled:bg-raised disabled:text-muted"
        >
          {waiting ? `Waiting for ${opp.name}…` : opp.wantsRematch ? `${opp.name} wants a rematch — play again` : "Play again"}
        </button>
      </div>
    </div>
  );
}
