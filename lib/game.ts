// Mimu Duel rules. Pure functions over a Room, used by the API route (server only).
// Secrets live only here and in storage: players get a per-seat view and never see
// the opponent's number until the round is over.

import { DIGITS, type GameView, type Guess, type Mark, type Phase, type Seat } from "./types";

export type Player = { id: string; name: string; secret: string | null; wantsRematch: boolean };

export type Room = {
  code: string;
  v: number; // bumped on every change; used for safe concurrent writes
  players: [Player, Player | null];
  phase: Phase; // waiting → setting → playing → over → (rematch) setting …
  starter: Seat;
  turn: Seat;
  guesses: Guess[];
  pendingWin: Seat | null; // starter cracked it; the other player gets one last guess to draw
  winner: Seat | "draw" | null;
  round: number;
  score: [number, number];
};

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ"; // letters only, so codes never look like guesses

/** Wordle-style scoring, duplicate-safe. */
export function score(secret: string, guess: string): Mark[] {
  const marks: Mark[] = Array(DIGITS).fill("absent");
  const left: Record<string, number> = {};
  for (let i = 0; i < DIGITS; i++) {
    if (guess[i] === secret[i]) marks[i] = "correct";
    else left[secret[i]] = (left[secret[i]] ?? 0) + 1;
  }
  for (let i = 0; i < DIGITS; i++) {
    if (marks[i] === "correct") continue;
    if ((left[guess[i]] ?? 0) > 0) {
      marks[i] = "present";
      left[guess[i]]--;
    }
  }
  return marks;
}

export const isNumber = (v: unknown): v is string => typeof v === "string" && new RegExp(`^\\d{${DIGITS}}$`).test(v);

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

export function newRoom(code: string, hostName: unknown): Room {
  return {
    code,
    v: 0,
    players: [newPlayer(hostName), null],
    phase: "waiting",
    starter: Math.random() < 0.5 ? 0 : 1,
    turn: 0,
    guesses: [],
    pendingWin: null,
    winner: null,
    round: 1,
    score: [0, 0],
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

/** Seat a second player. Returns an error message, or nothing on success. */
export function addPlayer(room: Room, player: Player): string | void {
  if (room.players[1]) return "This room already has two players.";
  room.players[1] = player;
  startSetting(room);
}

export function setSecret(room: Room, seat: Seat, secret: unknown): string | void {
  if (room.phase !== "setting") return "You can't change your number now.";
  if (!isNumber(secret)) return `Your number must be exactly ${DIGITS} digits.`;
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
  if (!isNumber(guess)) return `A guess is exactly ${DIGITS} digits.`;

  const other = (1 - seat) as Seat;
  const target = room.players[other]!.secret!;
  const n = room.guesses.filter((g) => g.by === seat).length + 1;
  room.guesses.push({ by: seat, value: guess, marks: score(target, guess), n, at: Date.now() });

  const cracked = guess === target;
  const finish = (winner: Seat | "draw") => {
    room.phase = "over";
    room.winner = winner;
    if (winner !== "draw") room.score[winner]++;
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
    mySecret: room.players[you]?.secret ?? null,
    opponentSecret: room.phase === "over" && opp ? opp.secret : null,
  };
}
