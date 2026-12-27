# Server authority — coin/XP (v36 audit)

## Server-decided (client cannot forge)
- Daily tournament: questions, clock, scoring, prize (correct × 20) — server credit, idempotent.
- Friend challenge: server re-scores answers, winner ◉200 / draw ◉50 — server credit.
- Live show prize (v36): room server decides winner+amount; account winner credited
  server-side (`live-prize:<matchId>`, session-token verified, sync-race guarded).
- Duel/private match stats: server-recorded, sync cannot forge.
- Avatar metadata, admin coin adjustments, payment order credits (payments OFF).

## Client-reported, server-clamped (sync)
Solo coins/XP, daily reward, missions/badges/season claims, shop purchases,
live entry fee/refunds and guest live prizes are reported by the client as an
absolute balance and clamped by the server:
- gain ≤ ◉5,500 per sync, ≤ ◉12,000 per hour; loss ≤ ◉5,500/◉20,000
- guest→account migration ≤ ◉6,000 coins / 6,000 XP (v36, was 20,000)
- XP/games/correct monotonic with per-sync caps; owned items need a coin
  decrease in the same sync; lifeline gains need a coin decrease.

## Honest remaining limits
- A modified client can still mint up to the hourly cap (◉12,000/hour) via
  fake solo/daily claims. Fully closing this needs server-scored solo
  (question sessions on the server) — a bigger change, not done in v36.
- Guest balances are local-only and unaudited until migration (capped).
- Live entry fee is client-deducted; a modified client can dodge the ◉100
  fee (prize itself is server-credited only to the real winner).
