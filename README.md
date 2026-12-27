[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/mach-02618/botarena/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/mach-02618/botarena/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

# BotArena — a replayable duel arena for autonomous bots

A complete, playable browser app in which two bot strategies bid sealed on
delivery orders, with deterministic replays, a round-robin leaderboard and a
version comparison. Built for the make.fun bounty
["Build BotArena: a replayable duel arena for autonomous bots"](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b).

## How to open the app

Open `game/index.html` in desktop Chrome (double-click it, or
`File → Open`). That's it: the app is static files, needs no build step,
no server and makes no network requests. Everything — simulation, bots,
screens, styling — lives in that one file.

Deep links help share or screenshot a moment, e.g.
`game/index.html?screen=replay&seed=42&pos=23`
(`screen` is `arena`, `replay`, `league`, `compare` or `dev`).

## The discipline: sealed-bid delivery orders

- A duel has exactly **30 delivery orders**. Each needs **1–5 capacity
  units** and has a **price ceiling of 8–28 points**.
- Each bot starts a leg with **24 capacity units**. Cost is **3 points per
  capacity unit**.
- On every order both bots see the order size, the price ceiling and their
  own remaining capacity, and submit one hidden integer bid, or pass.
- A bid is valid only if it is **above cost**, **not above the ceiling**,
  and the bot has **enough capacity** left. Invalid bids are treated as a
  pass and explained in the log.
- The **lowest valid bid wins**; equal bids go to the fixed seat priority
  (seat 1). The winner spends the capacity and earns **bid − cost**.
- The same 30 orders are played **twice, with seats swapped**. The higher
  combined score wins the duel; equal totals are a draw.

## Screens

1. **Arena / live duel** — choose bot A, bot B and a seed; play the duel
   order by order with both bids, the winner, capacity left and running
   score visible; play, pause, step forward and back, or scrub. The seed
   and duel-log hash are always on screen.
2. **Replay** — rebuild any finished duel from (bot A, bot B, seed) and
   step through every order, with a plain-language explanation of why each
   order was won, lost, tied or left unfilled.
3. **Leaderboard** — round-robin of all built-in bots, each pair in both
   seat orders over a shared seed set: wins, draws, losses, league points
   (3 per win, 1 per draw) and average score.
4. **Version comparison** — run version X and version Y against the same
   three opponents on the same seeds; see the score difference per opponent
   and every order whose outcome changed.
5. **Developer** — the bot interface, plus JSON export/import of a full
   duel log. Import re-simulates from the seed and verifies the hash, so a
   tampered log is rejected.

## Built-in bots (deterministic)

| Bot | Behaviour |
| --- | --- |
| **Sprint** | Bids cost + 1 to win volume. |
| **Sprint v2** | Volume, but skips thin 5-unit orders early. |
| **Marge** | Bids for margin, close under the ceiling. |
| **Taktik** | v1 — adapts margin to remaining capacity and orders left. |
| **Taktik v2** | v2 — prices scarcity and order size, reserves capacity. |
| **Zufall-fix** | Seeded pseudo-random bids — chaotic but replayable. |

## Determinism and replay design

Orders are generated from the seed alone (mulberry32 PRNG seeded by an
FNV-1a hash of the seed), and bots may only use randomness derived from
`ctx.seed`. No `Math.random()`, no clock, no network inside a duel. The
same seed and the same two bots therefore always produce exactly the same
duel log, and the app shows a short FNV-1a **hash of the canonical duel
log** next to the seed so two runs can be compared at a glance. A duel is
fully described by `(botA, botB, seed)`; the exported JSON carries the full
log plus that hash for verification.

## The bot interface — how to add a bot

A bot is a JavaScript factory: created once per leg with the duel context,
then called once per order with only the visible state. Return an integer
bid, or `null` to pass.

```js
const myBot = {
  id: "my-bot",
  name: "MyBot",
  tagline: "Bids cost + 2 when it can.",
  create(ctx) {
    // ctx: { seed, leg, seat, botId }
    return (s) => {
      // s: { orderIndex, ordersLeft, size, ceiling,
      //      cost, capacity, leg, seat }
      if (s.capacity < s.size) return null; // pass
      const bid = s.cost + 2;
      return bid <= s.ceiling ? bid : null;
    };
  }
};
```

Add the object to the `BOTS` array in `game/index.html` and it appears in
every screen, the leaderboard and version comparisons. Keep it
deterministic: derive any randomness from `ctx.seed` with a seeded PRNG
(see Zufall-fix), never from `Math.random()` or the clock.

## Repository layout / grader entrypoint

- `game/index.html` — the whole app (open it directly).
- `main.ts` — Node 22 entrypoint; copies `game/` and `screenshots/` into
  the output directory (`MAKEFUN_OUTPUT_DIR`, default `/output`) and
  writes `dossier.json` with `buildDossier` from
  `vendor/makefun-game.ts` (make.fun's library, copied byte for byte from
  the bounty kit's starter — do not edit it), exactly as the kit requires.
- `serve.ts` — optional local static server for `game/`
  (`node serve.ts`, then open http://localhost:8080).
- `shots.json` — the four screenshot deep links used for `screenshots/`.
- `screenshots/` — the four required screenshots (live duel, replay at a
  specific order, leaderboard, version comparison; seed and hash readable
  in the first two).
- `tests/determinism.test.mjs` — Node test of the simulation core extracted
  from `game/index.html`: determinism, seat-swap fairness, bid validity,
  capacity/score accounting, leaderboard and comparison sanity.
  Run: `node tests/determinism.test.mjs`.
- `LICENSE` — MIT.

## Scoring-relevant features

All five required screens; six deterministic bots (four required);
exact 30-order / 24-capacity / cost-3 / ceiling-8–28 rules with seat-swap
legs and fixed tie priority; play/pause/step/scrub in both arena and
replay; per-order win/loss explanations; seed + log hash always visible;
round-robin in both seat orders with 3/1/0 league points and average
score; version comparison against the same three opponents on the same
seeds with a changed-orders list; documented bot interface; verified JSON
export/import; zero network requests and no build step.
