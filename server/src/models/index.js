import mongoose from "mongoose";
const { Schema, model } = mongoose;
const ref = (name) => ({ type: Schema.Types.ObjectId, ref: name, required: true });

export const Event = model("Event", new Schema({
  name: String, capacity: Number, open: Boolean,
  registrationClosedByOrganizer: { type: Boolean, default: false },
  round: { type: Number, default: 0 }, phase: String,
}, { timestamps: true }));

const participant = new Schema({
  name: String, nameKey: { type: String, unique: true }, codeHash: String, number: Number, bot: Boolean,
}, { timestamps: true });
participant.index({ number: 1 }, { unique: true, partialFilterExpression: { number: { $exists: true } } });
export const Participant = model("Participant", participant);

const assignment = new Schema({
  round: Number, giver: Number, receiver: Number,
  pairKey: { type: String, unique: true }, // no pair repeats, in either direction
  description: String, matchedAt: Date,
});
assignment.index({ round: 1, giver: 1 }, { unique: true });
assignment.index({ round: 1, receiver: 1 }, { unique: true });
export const Assignment = model("Assignment", assignment);

const guess = new Schema({
  round: Number,
  receiver: Number,
  picks: [ref("Assignment")],
  attempts: [new Schema({ picks: [String], correct: Boolean, at: Date }, { _id: false })],
  matchedAssignment: { type: Schema.Types.ObjectId, ref: "Assignment" },
});
guess.index({ round: 1, receiver: 1 }, { unique: true });
export const Guess = model("Guess", guess);
