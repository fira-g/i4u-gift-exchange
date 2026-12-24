import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { io } from "socket.io-client";
import { motion } from "framer-motion";
import { Check, X } from "lucide-react";

// Backend URL from Vercel environment variables
const API_URL = import.meta.env.VITE_SERVER_URL;

// Connect Socket.IO to the Render backend
const socket = io(API_URL, {
  transports: ["websocket", "polling"],
  reconnection: true,
  reconnectionAttempts: 10,
  reconnectionDelay: 1000,
});

// API request helper
export async function api(path: string, key = "", body?: object) {
  const r = await fetch(`${API_URL}/api/${path}`, {
    method: body ? "POST" : "GET",
    headers: {
      "x-key": key,
      "content-type": "application/json",
    },
    body: body && JSON.stringify(body),
  });

  const data = await r.json();

  if (!r.ok) {
    throw Object.assign(new Error(data.error), {
      status: r.status,
    });
  }

  return data;
}

// Send API request and handle errors
export const send = (path: string, key: string, body: object) =>
  api(path, key, body).catch((e) => {
    alert(e.message);
    throw e;
  });

/** Loads a view and reloads it whenever the server says something changed. */
export function useLive(path: string, key = "") {
  const [state, set] = useState<{
    data?: any;
    status?: number;
    ready: boolean;
  }>({ ready: false });

  const latest = useRef(0);

  const load = useCallback(() => {
    const n = ++latest.current;

    api(path, key)
      .then((data) => n === latest.current && set({ data, ready: true }))
      .catch(
        (e) =>
          n === latest.current && set({ status: e.status ?? 0, ready: true }),
      );
  }, [path, key]);

  useEffect(() => {
    set({ ready: false });

    load();

    socket.on("changed", load).on("connect", load);

    return () => {
      socket.off("changed", load).off("connect", load);
    };
  }, [load]);

  return state;
}

const labels: Record<string, string> = {
  ASSIGNMENTS_GENERATED: "Get ready",
  DESCRIPTION_SUBMISSION: "Writing descriptions",
  GUESSING: "Guessing is open",
  GUESSING_CLOSED: "Guessing closed. The reveal is next",
  REVEAL: "The reveal",
  EXCHANGE: "Exchange your gifts",
  COMPLETED: "Round complete",
};

export function status(d: any) {
  if (!d.phase) {
    return d.open === false
      ? "Registration is closed"
      : d.open
        ? "Registration is open"
        : "Waiting for the game to start";
  }

  if (d.round === 2 && d.phase === "COMPLETED") {
    return "The game is complete. Merry Christmas";
  }

  if (d.round === 2 && d.phase === "ASSIGNMENTS_GENERATED") {
    return "Round 2: the roles are reversed";
  }

  return `Round ${d.round}: ${labels[d.phase]}`;
}

export const Shell = ({
  title,
  sub,
  wide,
  hero,
  children,
}: {
  title: string;
  sub: string;
  wide?: boolean;
  hero?: ReactNode;
  children?: ReactNode;
}) => {
  const width = `mx-auto px-6 sm:px-8 ${wide ? "max-w-7xl" : "max-w-2xl"}`;

  return (
    <div className={wide ? "text-2xl" : ""}>
      <header className="bg-forest text-cream">
        <div className={`${width} brand-line py-4`}>
          <b>I4U</b>
          <span>caring hearts sharing hands</span>
        </div>

        <div className={`${width} ${hero ? "py-14" : "pb-10 pt-4"}`}>
          <h1 className="break-words">{title}</h1>
          <p className="mt-4 text-lg">{sub}</p>
          {hero}
        </div>
      </header>

      <main className={`${width} py-8`}>{children}</main>
    </div>
  );
};

export const Results = ({
  rounds,
  wide,
}: {
  rounds: any[];
  wide?: boolean;
}) => (
  <>
    {[...rounds].reverse().map((r) => (
      <section key={r.round}>
        <h2>Round {r.round} reveal</h2>

        <div className={wide ? "gap-10 lg:columns-2" : ""}>
          {r.pairs.map((p: any) => (
            <motion.div
              key={p.giver}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.9 }}
              className="break-inside-avoid border-b border-gold py-3"
            >
              <p>
                <b>{p.giver}</b> gives to <b>{p.receiver}</b>
              </p>

              <p className="font-serif">{p.text}</p>

              <p
                className={`flex items-center gap-1 ${
                  p.correct ? "text-forest" : "text-berry"
                }`}
              >
                {p.correct ? <Check size={18} /> : <X size={18} />}
                {p.correct ? "Guessed correctly" : "Not guessed"}
              </p>
            </motion.div>
          ))}
        </div>
      </section>
    ))}
  </>
);
