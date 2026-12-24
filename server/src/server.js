import "dotenv/config";
import { connect } from "./config/db.js";
import { createApp } from "./app.js";

const { PORT = 3000, MONGODB_URI, ORGANIZER_KEY } = process.env;
if (!MONGODB_URI || !ORGANIZER_KEY) {
  console.error("Set MONGODB_URI and ORGANIZER_KEY in server/.env");
  process.exit(1);
}
try {
  await connect(MONGODB_URI);
} catch (error) {
  console.error("Cannot connect to MongoDB. Check MONGODB_URI in server/.env.\n" + error.message);
  process.exit(1);
}
createApp().listen(PORT, () => console.log(`Ready: http://localhost:${PORT}  (organizer: /#admin)`));
