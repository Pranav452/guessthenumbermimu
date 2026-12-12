# Mimu Duel

A 2-player online number-guessing game built with Next.js, ready to deploy on Vercel.

Each player picks a secret number of 5, 6 or 7 digits (the room's creator picks the length). You take turns, one guess each, and try to crack the other player's number. Every guess from both players stays on screen.

Clues are counts only. You're told **how many** digits are right, **never which ones**:

- **right place**: how many digits are correct and in the right spot
- **wrong place**: how many more are in the number, but somewhere else
- **All digits wrong**: none of the guessed digits are in the number

For example, if the secret is `12345`, the guess `13579` gets "1 right place · 2 wrong place". You have to work out that the 1 is the right one. The server only ever sends the two counts, so nobody can peek at per-digit results in the browser.

**Changu mangu tab:** every win adds 5 seconds of changu mangu to the winner's tab. The strip at the top of the game shows today's totals, and tapping it shows past days. Tabs are kept per pair of player names (capitals don't matter), so they carry across rooms. "Today" follows the room creator's time zone.

**Fair finish:** if the player who went first cracks the code, the other player gets one last guess. If they get it too, the round is a draw. Who goes first swaps every round, and the score carries over.

## Deploy on Vercel

1. Push this folder to a GitHub repo, then import it in Vercel (**Add New → Project**). The defaults are fine.
2. In the Vercel project, open **Storage → Create Database → Upstash for Redis** (free plan). Connect it to the project. This adds the `KV_REST_API_URL` and `KV_REST_API_TOKEN` environment variables.
3. **Redeploy** so the new variables take effect.
4. Open your `…vercel.app` link, create a room and send the link to your friend.

Rooms live in Redis and expire after 6 hours of no play. Changu mangu tabs are kept for about a year. Each open game screen checks for updates about once a second, which uses roughly 3 Redis commands per player per second. The Upstash free plan's monthly allowance covers about 100–150 ten-minute games.

## Run it locally

```bash
npm install
npm run dev          # http://localhost:3000
```

Without Redis variables the game keeps rooms in memory, which is fine for local play. To try it alone, open the room link in a second browser tab: each tab is a separate player. To use a real Redis locally, put `KV_REST_API_URL` and `KV_REST_API_TOKEN` (or `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`) in `.env.local`.

## How it's built

- `app/api/game/route.ts` is the single API endpoint: create, join, state, secret, guess and rematch.
- `lib/game.ts` holds the rules: count-only scoring, turns, the last-chance rule and rematches. Secrets never leave the server until the round is over.
- `lib/store.ts` stores rooms in Upstash Redis (with safe concurrent writes), or in memory when no Redis is set up.
- `app/page.tsx` is the home screen. `app/room/[code]/RoomClient.tsx` covers the lobby, secret picking, the two guess boards and the result screen.
