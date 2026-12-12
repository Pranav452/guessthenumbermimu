// One endpoint for the whole game. Every reply carries the caller's own view of the room,
// and clients poll { action: "state" } about once a second to see the other player's moves.

import * as game from "@/lib/game";
import { getStore, StoreMissingError, type Store } from "@/lib/store";
import type { Seat } from "@/lib/types";

type Body = {
  action?: string;
  code?: string;
  playerId?: string;
  name?: string;
  digits?: number;
  tz?: string;
  secret?: string;
  guess?: string;
};

const fail = (error: string, extra: object = {}, status = 200) => Response.json({ ok: false, error, ...extra }, { status });

const NOT_FOUND = "Room not found. It may have expired. Start a new one from the home page.";
const NOT_YOURS = "You're not a player in this room.";

/** Read, change and save a room, retrying if the other player saved at the same moment. */
type Mutated = { room: game.Room } | { error: string; fatal?: boolean };

async function mutate(store: Store, code: string, change: (room: game.Room) => string | void): Promise<Mutated> {
  for (let attempt = 0; attempt < 6; attempt++) {
    const room = await store.get(code);
    if (!room) return { error: NOT_FOUND, fatal: true };
    const next = structuredClone(room);
    const err = change(next);
    if (typeof err === "string") return { error: err };
    next.v = room.v + 1;
    if (await store.replace(next, room.v)) return { room: next };
  }
  return { error: "The room is busy. Try again." };
}

async function reply(store: Store, room: game.Room, seat: Seat, extra: object = {}) {
  const online = await store.presence(room.code, seat);
  return Response.json({ ok: true, ...extra, view: game.viewFor(room, seat, online) });
}

export async function POST(request: Request) {
  let body: Body;
  try {
    body = await request.json();
  } catch {
    return fail("Bad request.", {}, 400);
  }

  try {
    const store = getStore();
    const code = game.normCode(body.code);

    switch (body.action) {
      case "create": {
        for (let i = 0; i < 10; i++) {
          const room = game.newRoom(game.newCode(), body.name, body.digits, body.tz);
          if (await store.create(room)) return reply(store, room, 0, { code: room.code, playerId: room.players[0].id });
        }
        return fail("Couldn't open a room. Try again.");
      }

      case "join": {
        const room = await store.get(code);
        if (!room) return fail(NOT_FOUND, { fatal: true });
        const seat = game.seatOf(room, body.playerId);
        if (seat !== null) return reply(store, room, seat, { code, playerId: body.playerId }); // already in

        const player = game.newPlayer(body.name);
        const saved = await store.getTab(game.pairKey(room.players[0].name, player.name));
        const res = await mutate(store, code, (r) => game.addPlayer(r, player, saved));
        if ("error" in res) return fail(res.error, { fatal: true });
        return reply(store, res.room, 1, { code, playerId: player.id });
      }

      case "state": {
        const room = await store.get(code);
        if (!room) return fail(NOT_FOUND, { fatal: true });
        const seat = game.seatOf(room, body.playerId);
        if (seat === null) return fail(NOT_YOURS, { fatal: true });
        return reply(store, room, seat);
      }

      case "secret":
      case "guess":
      case "rematch": {
        const action = body.action;
        const res = await mutate(store, code, (r) => {
          const seat = game.seatOf(r, body.playerId);
          if (seat === null) return NOT_YOURS;
          if (action === "secret") return game.setSecret(r, seat, body.secret);
          if (action === "guess") return game.makeGuess(r, seat, body.guess);
          return game.askRematch(r, seat);
        });
        if ("error" in res) return fail(res.error, { fatal: !!res.fatal });

        // A guess that ended the round with a winner: save the reward to this pair's long-term tab.
        const { room } = res;
        if (action === "guess" && room.phase === "over" && typeof room.winner === "number") {
          const [a, b] = room.players;
          const winner = room.players[room.winner]!;
          await store.addTab(game.pairKey(a.name, b!.name), game.tabField(game.dayOf(room.tz), winner.name), game.REWARD_SECS);
        }
        return reply(store, room, game.seatOf(room, body.playerId)!);
      }

      default:
        return fail("Unknown action.", {}, 400);
    }
  } catch (e) {
    if (e instanceof StoreMissingError) return fail(e.message, { fatal: true }, 500);
    console.error("[mimu] request failed", e);
    return fail("Something went wrong on the server. Try again.", {}, 500);
  }
}
