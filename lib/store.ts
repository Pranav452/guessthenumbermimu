// Where rooms live. On Vercel: Upstash Redis (add it from the project's Storage tab).
// Locally with no Redis configured: an in-memory map, which is fine for `next dev`.

import { Redis } from "@upstash/redis";
import type { Room } from "./game";
import type { Seat } from "./types";

const TTL_S = 6 * 60 * 60; // idle rooms disappear after 6 hours
const SEEN_S = 8; // a player counts as online if they polled in the last 8 seconds

export interface Store {
  get(code: string): Promise<Room | null>;
  /** Save a brand-new room; false if the code is taken. */
  create(room: Room): Promise<boolean>;
  /** Save only if nobody else changed the room since version `expected`. */
  replace(room: Room, expected: number): Promise<boolean>;
  /** Mark `seat` as here right now and report who is online. */
  presence(code: string, seat: Seat): Promise<[boolean, boolean]>;
  /** A pair's changu mangu tab across all rooms: tabField → seconds. */
  getTab(pair: string): Promise<Record<string, number>>;
  addTab(pair: string, field: string, secs: number): Promise<void>;
}

const TAB_TTL_S = 400 * 24 * 60 * 60; // keep tabs for about a year

export class StoreMissingError extends Error {}

const keys = (code: string) => ({
  room: `mimu:${code}`,
  v: `mimu:${code}:v`,
  seen: (seat: number) => `mimu:${code}:seen:${seat}`,
});

// Compare-and-set in one atomic step on the Redis side.
const CAS = `
if (redis.call('GET', KEYS[2]) or '0') ~= ARGV[1] then return 0 end
redis.call('SET', KEYS[1], ARGV[2], 'EX', ARGV[3])
redis.call('SET', KEYS[2], ARGV[4], 'EX', ARGV[3])
return 1`;

function redisStore(redis: Redis): Store {
  return {
    async get(code) {
      return (await redis.get<Room>(keys(code).room)) ?? null;
    },
    async create(room) {
      return (await redis.set(keys(room.code).room, room, { nx: true, ex: TTL_S })) === "OK";
    },
    async replace(room, expected) {
      const k = keys(room.code);
      const res = await redis.eval(CAS, [k.room, k.v], [String(expected), JSON.stringify(room), String(TTL_S), String(room.v)]);
      return Number(res) === 1;
    },
    async presence(code, seat) {
      const k = keys(code);
      const results = await redis.pipeline().set(k.seen(seat), 1, { ex: SEEN_S }).mget(k.seen(0), k.seen(1)).exec();
      const seen = results[1] as unknown[];
      return [seen[0] != null, seen[1] != null];
    },
    async getTab(pair) {
      const all = await redis.hgetall<Record<string, number>>(`mimu:tab:${pair}`);
      return all ?? {};
    },
    async addTab(pair, field, secs) {
      const key = `mimu:tab:${pair}`;
      await redis.pipeline().hincrby(key, field, secs).expire(key, TAB_TTL_S).exec();
    },
  };
}

type Mem = {
  rooms: Map<string, { room: Room; expires: number }>;
  seen: Map<string, number>;
  tabs: Map<string, Record<string, number>>;
};

function memoryStore(): Store {
  // Kept on globalThis so dev hot-reloads don't wipe running games.
  const g = globalThis as unknown as { __mimu?: Mem };
  const mem = (g.__mimu ??= { rooms: new Map(), seen: new Map(), tabs: new Map() });
  mem.tabs ??= new Map();
  const read = (code: string) => {
    const hit = mem.rooms.get(code);
    if (hit && hit.expires < Date.now()) mem.rooms.delete(code);
    return mem.rooms.get(code)?.room ?? null;
  };
  const write = (room: Room) =>
    mem.rooms.set(room.code, { room: structuredClone(room), expires: Date.now() + TTL_S * 1000 });

  return {
    async get(code) {
      const room = read(code);
      return room && structuredClone(room);
    },
    async create(room) {
      if (read(room.code)) return false;
      write(room);
      return true;
    },
    async replace(room, expected) {
      if ((read(room.code)?.v ?? 0) !== expected) return false;
      write(room);
      return true;
    },
    async presence(code, seat) {
      const now = Date.now();
      mem.seen.set(`${code}:${seat}`, now + SEEN_S * 1000);
      const on = (s: number) => (mem.seen.get(`${code}:${s}`) ?? 0) > now;
      return [on(0), on(1)];
    },
    async getTab(pair) {
      return { ...(mem.tabs.get(pair) ?? {}) };
    },
    async addTab(pair, field, secs) {
      const tab = mem.tabs.get(pair) ?? {};
      tab[field] = (tab[field] ?? 0) + secs;
      mem.tabs.set(pair, tab);
    },
  };
}

let store: Store | null = null;

export function getStore(): Store {
  if (store) return store;
  const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
  if (url && token) store = redisStore(new Redis({ url, token }));
  else if (process.env.VERCEL)
    throw new StoreMissingError(
      "The game's database isn't set up yet. In Vercel, open this project → Storage → add Upstash Redis, then redeploy.",
    );
  else store = memoryStore();
  return store;
}
