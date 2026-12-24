import mongoose from "mongoose";
import * as models from "../models/index.js";

export async function connect(uri) {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 8000 });
  await Promise.all(Object.values(models).map((m) => m.init()));
}
