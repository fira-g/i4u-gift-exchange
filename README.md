# Christmas Identity

One Node service serves the web app, API and Socket.IO, so there is no CORS or second host to set up.

MERN: React, TypeScript, Vite and Tailwind in `client`; JavaScript with Express, MongoDB and Socket.IO in `server`.

## Run locally
1. Have MongoDB running locally, or put an Atlas connection string in `server/.env` (`MONGODB_URI`). Set `ORGANIZER_KEY` there too.
2. From the project root: `npm run build`, then `npm start`.
3. Open http://localhost:3000 (players), /#admin (organizer), /#projector.

For live UI editing also run `npm run dev --prefix client` (settings in `client/.env`).

## Deploy (Render + Atlas)
Web Service, root directory empty, build `npm run build`, start `npm start`. Add `MONGODB_URI`, `ORGANIZER_KEY` and `NODE_ENV=production` in Render (`.env` files are not committed). Use one instance, and allow Render in Atlas network access.

## Running the event
Sign in at /#admin, create the event, and have players join. "Start game" assigns numbers and Round 1. Then press "Next step" for: descriptions, guessing, close guessing, reveal, exchange, complete, and the same again for Round 2. An odd head count cannot start: remove someone or add someone.

Free hosting can sleep when idle, so open the site a few minutes early. Rehearse with 4 people first.
