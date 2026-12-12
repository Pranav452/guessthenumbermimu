"use client";

import type { Ack, GameView } from "./types";

// Every reply with a fresh view is shared with the room screen right away,
// so your own moves show up without waiting for the next poll.
const viewListeners = new Set<(view: GameView) => void>();
export function onView(fn: (view: GameView) => void) {
  viewListeners.add(fn);
  return () => void viewListeners.delete(fn);
}

/** Call the game API and get back its answer (never throws). */
export async function request<T = object>(action: string, payload: object = {}): Promise<Ack<T>> {
  let res: Ack<T>;
  try {
    const r = await fetch("/api/game", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action, ...payload }),
      cache: "no-store",
    });
    res = await r.json();
  } catch {
    return { ok: false, error: "Can't reach the game server. Check your connection.", offline: true };
  }
  if (res.ok && res.view) viewListeners.forEach((fn) => fn(res.view!));
  return res;
}

/** Each tab is its own player, so two tabs on one computer can play each other. */
export const playerKey = (code: string) => `mimu:pid:${code.toUpperCase()}`;
export const NAME_KEY = "mimu:name";

/** This tab's seat in a room, kept in sessionStorage so a refresh rejoins the same seat. */
const pidListeners = new Set<() => void>();
export const playerIds = {
  subscribe(fn: () => void) {
    pidListeners.add(fn);
    return () => void pidListeners.delete(fn);
  },
  get: (code: string) => sessionStorage.getItem(playerKey(code)),
  set(code: string, id: string) {
    sessionStorage.setItem(playerKey(code), id);
    pidListeners.forEach((fn) => fn());
  },
};
