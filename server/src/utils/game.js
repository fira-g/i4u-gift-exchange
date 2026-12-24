import { randomInt } from "node:crypto";
const PHASES = [
  "NOT_STARTED",
  "ASSIGNMENTS_GENERATED",
  "DESCRIPTION_SUBMISSION",
  "GUESSING",
  "GUESSING_CLOSED",
  "REVEAL",
  "EXCHANGE",
  "COMPLETED"
];
function shuffle(items) {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const pairKey = (a, b) => `${Math.min(a, b)}_${Math.max(a, b)}`;
function assertCapacity(n) {
  if (!Number.isInteger(n) || n <= 0 || n % 2 !== 0)
    throw new Error("Capacity must be a positive even number, so both groups are equal.");
}
function allocateNumbers(count) {
  assertCapacity(count);
  if (count < 4) throw new Error("At least 4 participants are needed for two rounds without repeats.");
  return shuffle(Array.from({ length: count }, (_, i) => i + 1));
}
function generateAssignments(count, round, previous = []) {
  const all = Array.from({ length: count }, (_, i) => i + 1);
  const odd = all.filter((n) => n % 2 === 1);
  const even = all.filter((n) => n % 2 === 0);
  const [givers, receivers] = round === 1 ? [odd, even] : [even, odd];
  if (round === 2 && previous.length !== count / 2)
    throw new Error("Round 1 assignments are incomplete.");
  const used = new Set(previous.map((p) => pairKey(p.giver, p.receiver)));
  const options = new Map(givers.map((g) => [g, shuffle(receivers.filter((r) => !used.has(pairKey(g, r))))]));
  const takenBy = /* @__PURE__ */ new Map();
  const place = (g, seen) => {
    for (const r of options.get(g)) {
      if (seen.has(r)) continue;
      seen.add(r);
      const holder = takenBy.get(r);
      if (holder === void 0 || place(holder, seen)) {
        takenBy.set(r, g);
        return true;
      }
    }
    return false;
  };
  for (const g of shuffle(givers))
    if (!place(g, /* @__PURE__ */ new Set())) throw new Error("No valid matching exists. Nothing was saved.");
  return [...takenBy].map(([receiver, giver]) => ({ giver, receiver }));
}
function assertTransition(from, to, f) {
  if (PHASES.indexOf(to) !== PHASES.indexOf(from) + 1)
    throw new Error(`Cannot move from ${from} to ${to}.`);
  if (to === "ASSIGNMENTS_GENERATED" && !f.previousRoundCompleted)
    throw new Error("Complete the previous round first.");
  if (to === "GUESSING" && (f.assignments === 0 || f.descriptions !== f.assignments))
    throw new Error(`Descriptions: ${f.descriptions} / ${f.assignments}. All are required.`);
}
const revealed = (p) => PHASES.indexOf(p) >= PHASES.indexOf("REVEAL");
const isCorrect = (e, selected) => selected.includes(e.id);
function viewFor(me, phase, entries) {
  if (revealed(phase)) return { results: entries };
  const mine = entries.find((e) => e.giver === me);
  if (mine) return phase === "NOT_STARTED" ? {} : { recipient: mine.receiver, descriptionId: mine.id, myDescription: mine.description };
  if (phase !== "GUESSING" && phase !== "GUESSING_CLOSED") return {};
  return { descriptions: shuffle(entries.map((e) => ({ id: e.id, text: e.description }))) };
}
export {
  PHASES,
  allocateNumbers,
  assertCapacity,
  assertTransition,
  generateAssignments,
  isCorrect,
  pairKey,
  shuffle,
  viewFor
};
