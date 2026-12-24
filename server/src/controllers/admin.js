import { Assignment, Event, Guess, Participant } from "../models/index.js";
import { randomUUID } from "node:crypto";
import * as game from "../utils/game.js";
import { fail, hash, summary } from "../utils/helpers.js";

export function requireOrganizer(req, res, next) {
  if (hash(req.get("x-key") ?? "") === hash(process.env.ORGANIZER_KEY)) return next();
  res.status(401).json({ error: "Wrong organizer key" });
}

export async function dashboard() {
  const event = await Event.findOne();
  if (!event) return null;
  const people = await Participant.find().sort({ number: 1, createdAt: 1 });
  const assignments = await Assignment.find({ round: event.round }).lean();
  const peopleView = people.map((p) => ({ id: p.id, name: p.name, n: p.number, bot: p.bot }));
  const allTakersMatched = assignments.length > 0 && assignments.every((a) => a.matchedAt);
  const matches = allTakersMatched ? assignments.map((a) => ({
    giver: people.find((p) => p.number === a.giver)?.name ?? String(a.giver),
    receiver: people.find((p) => p.number === a.receiver)?.name ?? String(a.receiver),
  })) : [];
  return { ...(await summary(event)), people: peopleView, matches };
}

// Fills in answers for test players only. Real players' work is never touched.
async function botsPlay(event) {
  const bots = new Set((await Participant.find({ bot: true })).map((p) => p.number));
  const all = await Assignment.find({ round: event.round });
  if (event.phase === "DESCRIPTION_SUBMISSION") {
    const lines = ["Always greets people with a warm smile", "Quietly helps before anyone asks",
      "Makes every group laugh", "Listens carefully and remembers details", "Sings with real joy"];
    for (const [i, a] of all.entries())
      if (bots.has(a.giver) && !a.description)
        await a.set({ description: lines[i % lines.length] }).save();
  } else if (event.phase === "GUESSING") {
    for (const a of all.filter((x) => bots.has(x.receiver))) {
      const guess = await Guess.findOne({ round: event.round, receiver: a.receiver });
      if (guess?.matchedAssignment || (guess?.attempts?.length ?? 0) >= 2) continue;
      const correct = Math.random() < 0.5;
      const target = correct ? a : all.find((x) => String(x._id) !== String(a._id));
      const attempt = { picks: [String(target._id)], correct, at: new Date() };
      await Guess.updateOne(
        { round: event.round, receiver: a.receiver },
        { $push: { attempts: attempt }, $addToSet: { picks: target._id } },
        { upsert: true },
      );
      if (correct) {
        await Assignment.updateOne({ _id: a._id, matchedAt: { $exists: false } }, { $set: { matchedAt: new Date() } });
        await Guess.updateOne({ round: event.round, receiver: a.receiver }, { $set: { matchedAssignment: a._id } });
      }
    }
  } else fail("Test players only act while descriptions or guessing are open");
}

async function newRound(round, count) {
  await Assignment.deleteMany({ round });
  const previous = await Assignment.find({ round: { $lt: round } }).lean();
  const pairs = game.generateAssignments(count, round, previous);
  await Assignment.insertMany(pairs.map((p) => ({ ...p, round, pairKey: game.pairKey(p.giver, p.receiver) })));
}

export async function action(req) {
  const { action, name, capacity, id } = req.body ?? {};
  if (action === "terminate") {
    await Promise.all([Event, Participant, Assignment, Guess].map((m) => m.deleteMany()));
    return;
  }
  if (action === "create") {
    game.assertCapacity(capacity);
    if (capacity < 4) fail("Capacity must be at least 4");
    await Promise.all([Event, Participant, Assignment, Guess].map((m) => m.deleteMany()));
    await Event.create({ name: String(name || "Christmas Identity"), capacity, open: true });
    return;
  }
  const event = (await Event.findOne()) ?? fail("Create an event first");
  if (action === "next") {
    if (!event.phase || event.phase === "COMPLETED") {
      if (event.round === 2) fail("The event is complete");
      const people = await Participant.find();
      if (!event.round) {
        const numbers = game.allocateNumbers(people.length);
        await Participant.updateMany({}, { $unset: { number: 1 } });
        await Participant.bulkWrite(people.map((p, i) =>
          ({ updateOne: { filter: { _id: p._id }, update: { number: numbers[i] } } })));
      }
      await newRound(event.round + 1, people.length);
      event.set({ round: event.round + 1, phase: "ASSIGNMENTS_GENERATED", open: false });
    } else {
      const { total, described } = await summary(event);
      const to = game.PHASES[game.PHASES.indexOf(event.phase) + 1];
      game.assertTransition(event.phase, to,
        { assignments: total, descriptions: described, previousRoundCompleted: true });
      event.phase = to;
    }
    await event.save();
    return;
  }
  if (action === "botsPlay") return botsPlay(event);
  if (event.phase) fail("The game has already started");
  const count = await Participant.countDocuments();
  if (action === "toggle") {
    const closing = event.open;
    await event.set({
      open: closing ? false : count < event.capacity,
      registrationClosedByOrganizer: closing,
    }).save();
  }
  else if (action === "addBots") {
    const add = Math.min(Number(req.body.number) || 0, event.capacity - count);
    if (add < 1) fail("Enter a number. There must also be free places.");
    const used = new Set((await Participant.find()).map((p) => p.nameKey));
    const bots = [];
    for (let i = 1; bots.length < add; i++)
      if (!used.has(`test player ${i}`))
        bots.push({ name: `Test Player ${i}`, nameKey: `test player ${i}`, codeHash: hash(randomUUID()), bot: true });
    await Participant.insertMany(bots);
    if (count + add >= event.capacity)
      await event.set({ open: false, registrationClosedByOrganizer: false }).save();
  }
  else if (action === "remove") {
    await Participant.findByIdAndDelete(id);
    if (count >= event.capacity && !event.registrationClosedByOrganizer)
      await event.set({ open: true }).save();
  }
  else fail("Unknown action");
}
