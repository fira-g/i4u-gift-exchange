import { test } from "node:test";
import assert from "node:assert/strict";
import * as g from "../src/utils/game.js";
test("capacity and numbers", () => {
  for (const bad of [0, -2, 31, 2.5]) assert.throws(() => g.assertCapacity(bad));
  const ids = g.allocateNumbers(54);
  assert.equal(new Set(ids).size, 54);
  assert.equal(Math.max(...ids), 54);
  assert.throws(() => g.allocateNumbers(2));
});
test("both rounds are complete matchings with no repeated pair", () => {
  for (const n of [4, 6, 54, 60, 100]) for (let run = 0; run < 200; run++) {
    const one = g.generateAssignments(n, 1);
    const two = g.generateAssignments(n, 2, one);
    for (const [pairs, parity] of [[one, 1], [two, 0]]) {
      assert.equal(new Set(pairs.map((p) => p.giver)).size, n / 2);
      assert.equal(new Set(pairs.map((p) => p.receiver)).size, n / 2);
      assert.ok(pairs.every((p) => p.giver % 2 === parity && p.receiver % 2 !== parity));
    }
    const keys = [...one, ...two].map((p) => g.pairKey(p.giver, p.receiver));
    assert.equal(new Set(keys).size, n);
  }
});
test("phase guards and privacy", () => {
  const facts = { assignments: 27, descriptions: 24, previousRoundCompleted: true };
  assert.throws(() => g.assertTransition("DESCRIPTION_SUBMISSION", "GUESSING", facts));
  assert.throws(() => g.assertTransition("GUESSING", "REVEAL", facts));
  const entries = [{ id: "a", giver: 3, receiver: 8, description: "kind" }];
  assert.deepEqual(g.viewFor(8, "DESCRIPTION_SUBMISSION", entries), {});
  assert.deepEqual(g.viewFor(8, "GUESSING", entries), { descriptions: [{ id: "a", text: "kind" }] });
  assert.ok(g.isCorrect(entries[0], ["a"]));
  assert.ok(!g.isCorrect(entries[0], ["b"]));
});
