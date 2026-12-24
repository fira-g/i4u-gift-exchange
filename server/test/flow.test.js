// Needs a throwaway database: TEST_MONGODB_URI=mongodb://127.0.0.1:27017/ci-test npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { connect } from "../src/config/db.js";
import { createApp } from "../src/app.js";

test("full two-round game", { skip: !process.env.TEST_MONGODB_URI }, async () => {
  process.env.ORGANIZER_KEY = "test";
  await connect(process.env.TEST_MONGODB_URI);
  await mongoose.connection.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes()));
  const server = createApp().listen(3456);
  const api = async (path, key = "", body) => {
    const r = await fetch("http://localhost:3456/api/" + path, { method: body ? "POST" : "GET",
      headers: { "x-key": key, "content-type": "application/json" }, body: body && JSON.stringify(body) });
    return { status: r.status, data: await r.json() };
  };
  const admin = (action) => api("admin", "test", { action, capacity: 60 });
  try {
    await admin("create");
    const joined = await Promise.all(Array.from({ length: 60 }, (_, i) => api("join", "", { name: `Person${i} Test` })));
    const keys = joined.map((r) => r.data.key);
    for (const round of [1, 2]) {
      await admin("next");
      await admin("next");
      assert.equal((await admin("next")).status, 409);
      await Promise.all(keys.map(async (k) => {
        if ((await api("me", k)).data.recipient)
          assert.equal((await api("play", k, { text: "A kind and joyful friend" })).status, 200);
      }));
      await admin("next");
      assert.equal((await api("public")).data.results.length, round - 1);
      await Promise.all(keys.map(async (k) => {
        const list = (await api("me", k)).data.descriptions;
        if (list) assert.equal((await api("play", k, { picks: [list[0].id] })).status, 200);
      }));
      for (let i = 0; i < 4; i++) assert.equal((await admin("next")).status, 200);
    }
    assert.equal((await api("public")).data.results.length, 2);
  } finally {
    server.close();
    server.closeAllConnections();
    void mongoose.disconnect(); // --test-force-exit ends the run
  }
});
