// Node test for the BotArena simulation core, extracted verbatim from
// game/index.html so the tested code is exactly what ships.
// Run: node tests/determinism.test.mjs
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert";

const here = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(here, "..", "game", "index.html"), "utf8");
assert.ok(!/https?:\/\//.test(html.replace(/<!--[\s\S]*?-->/g, "")), "app must make no network references");
const core = html.split("/*CORE-START*/")[1].split("/*CORE-END*/")[0];
const { BOTS, generateOrders, simulateDuel, duelHash, roundRobin, compareVersions, validateBid } =
  new Function(core + "\nreturn { BOTS, generateOrders, simulateDuel, duelHash, roundRobin, compareVersions, validateBid };")();

assert.ok(BOTS.length >= 4, "at least four built-in bots");
for (const name of ["Sprint", "Marge", "Taktik", "Zufall-fix"])
  assert.ok(BOTS.some(b => b.name === name), "missing bot " + name);

// Order generation: exactly 30, size 1-5, ceiling 8-28, deterministic.
for (const seed of [0, 1, 42, 7000, -5, 999999]) {
  const o1 = generateOrders(seed), o2 = generateOrders(seed);
  assert.deepEqual(o1, o2);
  assert.equal(o1.length, 30);
  for (const o of o1) {
    assert.ok(o.size >= 1 && o.size <= 5 && Number.isInteger(o.size));
    assert.ok(o.ceiling >= 8 && o.ceiling <= 28 && Number.isInteger(o.ceiling));
  }
}
assert.notDeepEqual(generateOrders(1), generateOrders(2));

// Determinism + hash stability for every pairing on several seeds.
for (const a of BOTS) for (const b of BOTS) for (const seed of [42, 1000, 7000]) {
  const d1 = simulateDuel(a.id, b.id, seed), d2 = simulateDuel(a.id, b.id, seed);
  assert.deepEqual(d1, d2, `nondeterministic duel ${a.id} vs ${b.id} seed ${seed}`);
  assert.equal(d1.hash, duelHash(d1));
  assert.match(d1.hash, /^[0-9a-f]{8}$/);
  assert.equal(d1.rounds.length, 60, "30 orders x 2 legs");
  // Leg 2 is the identical order sequence with seats swapped.
  for (let i = 0; i < 30; i++) {
    assert.equal(d1.rounds[i].size, d1.rounds[i + 30].size);
    assert.equal(d1.rounds[i].ceiling, d1.rounds[i + 30].ceiling);
    assert.equal(d1.rounds[i].seatOfA, 1);
    assert.equal(d1.rounds[i + 30].seatOfA, 2);
  }
  // Accounting: totals, profit, capacity, validity, tie priority.
  let sumA = 0, sumB = 0;
  for (const r of d1.rounds) {
    assert.equal(r.cost, r.size * 3);
    if (r.winner === "A") { sumA += r.profit; assert.equal(r.profit, r.bidA - r.cost); assert.ok(r.validA); }
    if (r.winner === "B") { sumB += r.profit; assert.equal(r.profit, r.bidB - r.cost); assert.ok(r.validB); }
    if (!r.winner) assert.equal(r.profit, 0);
    if (r.validA && r.validB) {
      if (r.bidA < r.bidB) assert.equal(r.winner, "A");
      else if (r.bidB < r.bidA) assert.equal(r.winner, "B");
      else assert.equal(r.winner, r.seatOfA === 1 ? "A" : "B", "tie must go to seat 1");
    }
    assert.ok(r.capA >= 0 && r.capA <= 24 && r.capB >= 0 && r.capB <= 24);
    assert.ok(typeof r.why === "string" && r.why.length > 10, "every order explains itself");
  }
  assert.equal(sumA, d1.totalA); assert.equal(sumB, d1.totalB);
  assert.equal(d1.result, d1.totalA > d1.totalB ? "A" : d1.totalB > d1.totalA ? "B" : "draw");
  // Capacity resets each leg: final capacity = 24 - units won in that leg.
  for (const leg of [1, 2]) {
    const rs = d1.rounds.filter(r => r.leg === leg);
    assert.equal(rs[29].capA, 24 - rs.filter(r => r.winner === "A").reduce((s, r) => s + r.size, 0));
    assert.equal(rs[29].capB, 24 - rs.filter(r => r.winner === "B").reduce((s, r) => s + r.size, 0));
  }
}

// Bid validation rules.
const st = { capacity: 10, size: 2, cost: 6, ceiling: 20 };
assert.equal(validateBid(null, st).valid, false);
assert.equal(validateBid(6, st).valid, false, "bid must be above cost");
assert.equal(validateBid(21, st).valid, false, "bid must not exceed ceiling");
assert.equal(validateBid(7.5, st).valid, false, "bid must be an integer");
assert.equal(validateBid(7, { ...st, capacity: 1 }).valid, false, "needs capacity");
assert.equal(validateBid(7, st).valid, true);

// Export/import round-trip: hash verifies, tampering is detected.
const duel = simulateDuel("taktik", "zufall-fix", 42);
const roundTripped = JSON.parse(JSON.stringify(duel));
assert.equal(duelHash(roundTripped), duel.hash);
roundTripped.rounds[0].bidA = 999;
assert.notEqual(duelHash(roundTripped), duel.hash);

// Leaderboard: both seat orders, 3/1/0 points, sorted.
const seeds = Array.from({ length: 8 }, (_, i) => 1000 + i);
const table = roundRobin(seeds);
assert.equal(table.length, BOTS.length);
for (const row of table) {
  assert.equal(row.games, (BOTS.length - 1) * 2 * seeds.length);
  assert.equal(row.w + row.d + row.l, row.games);
  assert.equal(row.pts, row.w * 3 + row.d);
  assert.ok(row.avg > 0);
}
for (let i = 1; i < table.length; i++) assert.ok(table[i - 1].pts >= table[i].pts);

// Version comparison: same 3 opponents, same seeds, changed orders listed.
const cmp = compareVersions("taktik", "taktik-v2", [7000, 7001, 7002, 7003]);
assert.equal(cmp.opponents.length, 3);
assert.equal(cmp.rows.length, 3);
assert.ok(cmp.changed.length > 0, "v1 vs v2 should change some orders");
for (const c of cmp.changed) assert.equal(c.delta, c.yProfit - c.xProfit);

console.log("All BotArena tests passed.");
console.log("Sample: taktik vs sprint seed 42 =", simulateDuel("taktik", "sprint", 42).totalA,
  "-", simulateDuel("taktik", "sprint", 42).totalB,
  "hash", simulateDuel("taktik", "sprint", 42).hash);
console.log("League (8 seeds):", table.map(r => `${r.name} ${r.pts}pts avg ${r.avg.toFixed(1)}`).join(" | "));
