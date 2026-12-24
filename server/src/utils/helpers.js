import { createHash } from "node:crypto";
import { Assignment, Guess, Participant } from "../models/index.js";

export const hash = (text) => createHash("sha256").update(text).digest("hex");
export const fail = (message, status = 409) => { throw Object.assign(new Error(message), { status }); };
const REVEALED = ["REVEAL", "EXCHANGE", "COMPLETED"];

export async function results(event) {
  const last = REVEALED.includes(event.phase) ? event.round : event.round - 1;
  if (last < 1) return [];
  const [people, pairs, guesses] = await Promise.all([Participant.find().lean(),
    Assignment.find({ round: { $lte: last } }).lean(), Guess.find().lean()]);
  const who = (n) => `${n}. ${people.find((p) => p.number === n).name}`;
  return Array.from({ length: last }, (_, i) => ({ round: i + 1,
    pairs: pairs.filter((a) => a.round === i + 1).map((a) => ({
      giver: who(a.giver), receiver: who(a.receiver), text: a.description,
      correct: !!guesses.find((x) => x.round === a.round && x.receiver === a.receiver)
        ?.picks.some((id) => id.equals(a._id)),
    })) }));
}

export async function summary(event) {
  const [count, total, described, guessed] = await Promise.all([Participant.countDocuments(),
    Assignment.countDocuments({ round: event.round }),
    Assignment.countDocuments({ round: event.round, description: { $exists: true } }),
    Guess.countDocuments({ round: event.round, "picks.0": { $exists: true } })]);
  const { name, capacity, open, round, phase } = event;
  return { name, capacity, open, round, phase, count, total, described, guessed };
}
