import { randomBytes } from "node:crypto";
import { Assignment, Event, Guess, Participant } from "../models/index.js";
import { fail, hash, results, summary } from "../utils/helpers.js";

const MAX_PICKS = 2;
const WRONG_BATCH_LIMIT = 2;
const WRONG_COOLDOWN_MS = 10000;
function guessBatch(attempts) {
  let wrong = 0, cooldownUntil = 0;
  for (const attempt of attempts ?? []) {
    if (attempt.correct) {
      wrong = 0;
      continue;
    }
    wrong++;
    if (wrong >= WRONG_BATCH_LIMIT) {
      cooldownUntil = new Date(attempt.at).getTime() + WRONG_COOLDOWN_MS;
      wrong = 0;
    }
  }
  if (cooldownUntil && Date.now() < cooldownUntil) return { wrong: WRONG_BATCH_LIMIT, cooldownUntil };
  return { wrong, cooldownUntil: 0 };
}
const current = async (req) => {
  const person = await Participant.findOne({ codeHash: hash(req.get("x-key") ?? "") });
  return person ?? fail("Code not recognised", 401);
};

export async function publicView() {
  const event = await Event.findOne();
  return event ? { ...(await summary(event)), results: await results(event) } : null;
}

export async function me(req) {
  const person = await current(req), event = await Event.findOne();
  const view = { name: person.name, number: person.number, event: event.name, round: event.round,
    phase: event.phase, picks: [], max: MAX_PICKS, results: await results(event) };
  if (!event.phase || ["REVEAL", "EXCHANGE", "COMPLETED"].includes(event.phase)) return view;
  const mine = await Assignment.findOne({ round: event.round, giver: person.number });
  if (mine) {
    const target = await Participant.findOne({ number: mine.receiver });
    return { ...view, recipient: mine.receiver, recipientName: target.name, myDescription: mine.description,
      matched: !!mine.matchedAt };
  }
  if (!event.phase.startsWith("GUESSING")) return view;
  // Sorted by text so the order says nothing about the author.
  const all = await Assignment.find({ round: event.round, matchedAt: { $exists: false } }).sort({ description: 1 });
  const guess = await Guess.findOne({ round: event.round, receiver: person.number });
  const attempts = guess?.attempts ?? [];
  const batch = guessBatch(attempts);
  const matched = !!guess?.matchedAssignment;
  return { ...view, picks: [], descriptions: matched ? [] : all.map((a) => ({ id: String(a._id), text: a.description })),
    attemptsUsed: batch.wrong, maxAttempts: WRONG_BATCH_LIMIT, matched,
    feedback: matched ? "correct" : attempts.at(-1) && !attempts.at(-1).correct ? "wrong" : undefined,
    cooldownUntil: batch.cooldownUntil };
}

export async function join(req) {
  const name = String(req.body?.name ?? "").trim().replace(/\s+/g, " ").slice(0, 40);
  const event = await Event.findOne();
  if (!event?.open) fail("Registration is closed");
  if (name.length < 2) fail("Enter your name");
  if (await Participant.exists({ nameKey: name.toLowerCase() })) fail("That name is taken. Add a surname.");
  const key = randomBytes(6).toString("hex");
  await Participant.create({ name, nameKey: name.toLowerCase(), codeHash: hash(key) });
  if ((await Participant.countDocuments()) >= event.capacity)
    await event.set({ open: false, registrationClosedByOrganizer: false }).save();
  return { key };
}

export async function play(req) {
  const person = await current(req), event = await Event.findOne();
  if (!event.phase) fail("The game has not started");
  const mine = await Assignment.findOne({ round: event.round, giver: person.number });
  if (mine) {
    if (event.phase !== "DESCRIPTION_SUBMISSION") fail("Descriptions are closed");
    const text = String(req.body?.text ?? "").trim().slice(0, 600);
    if (text.length < 10) fail("Write at least 10 characters");
    const target = await Participant.findOne({ number: mine.receiver });
    const banned = [...target.name.toLowerCase().split(" ").filter((w) => w.length > 2), String(mine.receiver)];
    const words = text.toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u);
    if (banned.some((w) => words.includes(w))) fail("Do not include their name or number");
    await mine.set({ description: text }).save();
    return;
  }
  if (event.phase !== "GUESSING") fail("Guessing is closed");
  let guess = await Guess.findOne({ round: event.round, receiver: person.number });
  const attempts = guess?.attempts ?? [];
  const batch = guessBatch(attempts);
  if (batch.cooldownUntil) fail(`Wait ${Math.ceil((batch.cooldownUntil - Date.now()) / 1000)} seconds`, 429);
  if (guess?.matchedAssignment) fail("This description is already matched");
  const picks = [...new Set(Array.isArray(req.body?.picks) ? req.body.picks.map(String) : [])];
  if (!picks.length || picks.length > MAX_PICKS) fail("Pick 1 or 2 descriptions");
  const valid = await Assignment.find({ round: event.round, matchedAt: { $exists: false } });
  if (picks.some((id) => !valid.some((a) => String(a._id) === id))) fail("One of those descriptions is no longer available");
  const target = await Assignment.findOne({ round: event.round, receiver: person.number });
  const correct = !!target && picks.includes(String(target._id)) && !target.matchedAt;
  if (!guess) guess = new Guess({ round: event.round, receiver: person.number });
  guess.attempts.push({ picks, correct, at: new Date() });
  guess.picks = [...new Set([...(guess.picks ?? []).map(String), ...picks])];
  if (correct) {
    target.matchedAt = new Date();
    await target.save();
    guess.matchedAssignment = target._id;
  }
  await guess.save();
}
