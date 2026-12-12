// Shapes the server sends to each player (see lib/game.ts → viewFor).

export const DIGIT_OPTIONS = [5, 6, 7] as const;
export const DEFAULT_DIGITS = 5;
export const validDigits = (v: unknown): number =>
  (DIGIT_OPTIONS as readonly number[]).includes(Number(v)) ? Number(v) : DEFAULT_DIGITS;

/** Tile colour. Guess rows stay neutral: players only ever learn the counts. */
export type Mark = "correct" | "present" | "absent";
export type Seat = 0 | 1;
export type Phase = "waiting" | "setting" | "playing" | "over";

export type Guess = {
  by: Seat;
  value: string;
  /** how many digits are right and in the right place (not which ones) */
  correct: number;
  /** how many more digits are in the number but in a different place */
  present: number;
  n: number;
  at: number;
};

export type PlayerView = {
  name: string;
  connected: boolean;
  ready: boolean;
  wantsRematch: boolean;
};

export type GameView = {
  code: string;
  v: number;
  digits: number;
  you: Seat;
  phase: Phase;
  turn: Seat;
  starter: Seat;
  round: number;
  score: [number, number];
  pendingWin: Seat | null;
  winner: Seat | "draw" | null;
  guesses: Guess[];
  players: [PlayerView | null, PlayerView | null];
  /** Changu mangu tab: seconds won per day, by seat (newest day first) */
  tab: { today: string; reward: number; days: { day: string; secs: [number, number] }[] };
  mySecret: string | null;
  opponentSecret: string | null;
};

export type Ack<T = object> =
  | ({ ok: true; view?: GameView } & T)
  | { ok: false; error: string; /** room gone or not yours */ fatal?: boolean; /** couldn't reach the server */ offline?: boolean };
