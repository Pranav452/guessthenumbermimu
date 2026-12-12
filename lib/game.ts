// Mimu Duel rules. Pure functions over a Room, used by the API route (server only).
// Secrets live only here and in storage: players get a per-seat view and never see
// the opponent's number until the round is over.

import { validDigits, type GameView, type Guess, type Phase, type Seat } from "./types";

export type Player = { id: string; name: string; secret: string | null; wantsRematch: boolean };

export type Room = {
  code: string;
  v: number; // bumped on every change; used for safe concurrent writes
  digits: number; // 5, 6 or 7, picked by whoever creates the room
  players: [Player, Player | null];
  phase: Phase; // waiting → setting → playing → over → (rematch) setting …
  starter: Seat;
  turn: Seat;
  guesses: Guess[];
  pendingWin: Seat | null; // starter cracked it; the other player gets one last guess to draw
  winner: Seat | "draw" | null;
  round: number;
  score: [number, number];
  tz: string; // room creator's time zone, so "today" means their day
  /** Changu mangu tab: seconds earned per day ("2026-12-12") by seat */
  tab: Record<string, [number, number]>;
};

/** Seconds of changu mangu the winner earns per win. */
export const REWARD_SECS = 5;

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ"; // letters only, so codes never look like guesses

/**
 * Count-only scoring (duplicate-safe). Players learn how many digits are right,
 * never which ones, so only the two counts are ever stored or sent.
 */
export function score(secret: string, guess: string): { correct: number; present: number } {
  let correct = 0;
  let present = 0;
  const left: Record<string, number> = {};
  const unmatched: string[] = [];
  for (let i = 0; i < secret.length; i++) {
    if (guess[i] === secret[i]) correct++;
    else {
      left[secret[i]] = (left[secret[i]] ?? 0) + 1;
      unmatched.push(guess[i]);
    }
  }
  for (const d of unmatched) {
    if ((left[d] ?? 0) > 0) {
      present++;
      left[d]--;
    }
  }
  return { correct, present };
}

export const isNumber = (v: unknown, digits: number): v is string =>
  typeof v === "string" && new RegExp(`^\\d{${digits}}$`).test(v);

export const normCode = (v: unknown) =>
  String(v ?? "")
    .toUpperCase()
    .replace(/[^A-Z]/g, "")
    .slice(0, 4);

const cleanName = (v: unknown) =>
  (typeof v === "string" ? v : "").replace(/\s+/g, " ").trim().slice(0, 16) || "Player";

export const newCode = () =>
  Array.from({ length: 4 }, () => CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)]).join("");

export const newPlayer = (name: unknown, id: string = crypto.randomUUID()): Player => ({
  id,
  name: cleanName(name),
  secret: null,
  wantsRematch: false,
});

const validTz = (tz: unknown) => {
  if (typeof tz !== "string" || !tz) return "UTC";
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return tz;
  } catch {
    return "UTC";
  }
};

/** Calendar day in the given time zone, as YYYY-MM-DD. */
export const dayOf = (tz: string, at = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);

const nameKey = (name: string) => name.trim().toLowerCase();

/** The same two people share one tab, whichever room they play in. */
export const pairKey = (a: string, b: string) => [nameKey(a), nameKey(b)].sort().join("|");

/** Field name used in the stored tab for one player's total on one day. */
export const tabField = (day: string, name: string) => `${day}|${nameKey(name)}`;

export function newRoom(code: string, hostName: unknown, digits: unknown, tz: unknown): Room {
  return {
    code,
    v: 0,
    digits: validDigits(digits),
    players: [newPlayer(hostName), null],
    phase: "waiting",
    starter: Math.random() < 0.5 ? 0 : 1,
    turn: 0,
    guesses: [],
    pendingWin: null,
    winner: null,
    round: 1,
    score: [0, 0],
    tz: validTz(tz),
    tab: {},
  };
}

export function seatOf(room: Room, playerId: unknown): Seat | null {
  if (typeof playerId !== "string" || !playerId) return null;
  const i = room.players.findIndex((p) => p?.id === playerId);
  return i === -1 ? null : (i as Seat);
}

function startSetting(room: Room) {
  room.phase = "setting";
  room.guesses = [];
  room.pendingWin = null;
  room.winner = null;
  for (const p of room.players) {
    if (!p) continue;
    p.secret = null;
    p.wantsRematch = false;
  }
}

/**
 * Seat a second player and bring in this pair's saved tab (`saved` maps tabField → seconds).
 * Returns an error message, or nothing on success.
 */
export function addPlayer(room: Room, player: Player, saved: Record<string, number> = {}): string | void {
  if (room.players[1]) return "This room already has two players.";
  room.players[1] = player;
  const names = room.players.map((p) => nameKey(p!.name));
  const tab: Room["tab"] = {};
  for (const [field, secs] of Object.entries(saved)) {
    const cut = field.indexOf("|");
    const day = field.slice(0, cut);
    const seat = names.indexOf(field.slice(cut + 1));
    if (seat !== -1) (tab[day] ??= [0, 0])[seat] += Number(secs) || 0;
  }
  room.tab = tab;
  startSetting(room);
}

export function setSecret(room: Room, seat: Seat, secret: unknown): string | void {
  if (room.phase !== "setting") return "You can't change your number now.";
  if (!isNumber(secret, room.digits)) return `Your number must be exactly ${room.digits} digits.`;
  room.players[seat]!.secret = secret;
  const [a, b] = room.players;
  if (a.secret && b?.secret) {
    room.phase = "playing";
    room.turn = room.starter;
  }
}

export function makeGuess(room: Room, seat: Seat, guess: unknown): string | void {
  if (room.phase !== "playing") return "The game isn't running.";
  if (room.turn !== seat) return "Wait for your turn.";
  if (!isNumber(guess, room.digits)) return `A guess is exactly ${room.digits} digits.`;

  const other = (1 - seat) as Seat;
  const target = room.players[other]!.secret!;
  const n = room.guesses.filter((g) => g.by === seat).length + 1;
  room.guesses.push({ by: seat, value: guess, ...score(target, guess), n, at: Date.now() });

  const cracked = guess === target;
  const finish = (winner: Seat | "draw") => {
    room.phase = "over";
    room.winner = winner;
    if (winner === "draw") return;
    room.score[winner]++;
    room.tab ??= {};
    (room.tab[dayOf(room.tz)] ??= [0, 0])[winner] += REWARD_SECS;
  };

  if (room.pendingWin !== null) finish(cracked ? "draw" : room.pendingWin); // the last-chance guess
  else if (cracked && seat === room.starter) {
    room.pendingWin = seat; // equal turns: the other player gets one final shot
    room.turn = other;
  } else if (cracked) finish(seat);
  else room.turn = other;
}

export function askRematch(room: Room, seat: Seat): string | void {
  if (room.phase !== "over") return "Nothing to rematch yet.";
  room.players[seat]!.wantsRematch = true;
  if (room.players.every((p) => p?.wantsRematch)) {
    room.round++;
    room.starter = (1 - room.starter) as Seat; // take turns going first
    startSetting(room);
  }
}

export function viewFor(room: Room, you: Seat, online: [boolean, boolean]): GameView {
  const opp = room.players[1 - you];
  return {
    code: room.code,
    v: room.v,
    digits: room.digits,
    you,
    phase: room.phase,
    turn: room.turn,
    starter: room.starter,
    round: room.round,
    score: room.score,
    pendingWin: room.pendingWin,
    winner: room.winner,
    guesses: room.guesses,
    players: room.players.map((p, i) =>
      p ? { name: p.name, connected: online[i], ready: !!p.secret, wantsRematch: p.wantsRematch } : null,
    ) as GameView["players"],
    tab: {
      today: dayOf(room.tz ?? "UTC"),
      reward: REWARD_SECS,
      days: Object.entries(room.tab ?? {})
        .sort((a, b) => b[0].localeCompare(a[0]))
        .slice(0, 14)
        .map(([day, secs]) => ({ day, secs })),
    },
    mySecret: room.players[you]?.secret ?? null,
    opponentSecret: room.phase === "over" && opp ? opp.secret : null,
  };
}
