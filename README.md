# Mimu Duel

A 2-player online number-guessing game built with Next.js, ready to deploy on Vercel.

Each player picks a secret 5-digit number. You take turns, one guess each, and try to crack the other player's number. Every guess from both players stays on screen, with clues:

| Tile       | Meaning                    |
| ---------- | -------------------------- |
| Hot pink   | Right digit, right place   |
| Light pink | In the number, wrong place |
| Grey       | Not in the number          |

Each row also says it in words, for example "2 right place · 1 wrong place", "All digits wrong" or "Cracked it!".

**Fair finish:** if the player who went first cracks the code, the other player gets one last guess. If they get it too, the round is a draw. Who goes first swaps every round, and the score carries over.

## Deploy on Vercel

1. Push this folder to a GitHub repo, then import it in Vercel (**Add New → Project**). The defaults are fine.
2. In the Vercel project, open **Storage → Create Database → Upstash for Redis** (free plan). Connect it to the project. This adds the `KV_REST_API_URL` and `KV_REST_API_TOKEN` environment variables.
3. **Redeploy** so the new variables take effect.
4. Open your `…vercel.app` link, create a room and send the link to your friend.

Rooms live in Redis and expire after 6 hours of no play. Each open game screen checks for updates about once a second, which uses roughly 3 Redis commands per player per second. The Upstash free plan's monthly allowance covers about 100–150 ten-minute games.

## Run it locally

```bash
npm install
npm run dev          # http://localhost:3000
```

Without Redis variables the game keeps rooms in memory, which is fine for local play. To try it alone, open the room link in a second browser tab: each tab is a separate player. To use a real Redis locally, put `KV_REST_API_URL` and `KV_REST_API_TOKEN` (or `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`) in `.env.local`.

## How it's built

- `app/api/game/route.ts` is the single API endpoint: create, join, state, secret, guess and rematch.
- `lib/game.ts` holds the rules: scoring, turns, the last-chance rule and rematches. Secrets never leave the server until the round is over.
- `lib/store.ts` stores rooms in Upstash Redis (with safe concurrent writes), or in memory when no Redis is set up.
- `app/page.tsx` is the home screen. `app/room/[code]/RoomClient.tsx` covers the lobby, secret picking, the two guess boards and the result screen.
