// Shapes the server sends to each player (see lib/game.ts → viewFor).

export const DIGITS = 5;

export type Mark = "correct" | "present" | "absent";
export type Seat = 0 | 1;
export type Phase = "waiting" | "setting" | "playing" | "over";

export type Guess = {
  by: Seat;
  value: string;
  marks: Mark[];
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
  mySecret: string | null;
  opponentSecret: string | null;
};

export type Ack<T = object> =
  | ({ ok: true; view?: GameView } & T)
  | { ok: false; error: string; /** room gone or not yours */ fatal?: boolean; /** couldn't reach the server */ offline?: boolean };
