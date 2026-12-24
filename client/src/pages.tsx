import { useEffect, useState } from "react";
import { api, send, useLive, status, Shell, Results } from "./lib";

function useKey(name: string) {
  const [key, set] = useState(() => localStorage.getItem(name) ?? "");
  return [key, (k: string) => { localStorage.setItem(name, k.trim()); set(k.trim()); }] as const;
}

export function Player() {
  const [key, setKey] = useKey("playerKey");
  const [name, setName] = useState(""), [code, setCode] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, []);
  const { data: d, ready, status: failed } = useLive("me", key);
  if (!ready) return <Shell title="Christmas Identity" sub="Loading" />;
  if (failed !== undefined && failed !== 401) return <Shell title="Christmas Identity" sub="Cannot reach the server. Check that it is running, then reload." />;
  if (!d) return (
    <Shell title="This Christmas, discover how others see you." sub="A two-round anonymous gift exchange. Describe someone, then find the words written about you."
      hero={<form className="mt-8" onSubmit={e => { e.preventDefault(); send("join", "", { name }).then(r => setKey(r.key)); }}>
        <input aria-label="Your full name" placeholder="Your full name" value={name} onChange={e => setName(e.target.value)} required />
        <button>Join</button>
      </form>}>
      <h2 className="!mt-2">How it works</h2>
      <ol className="list-decimal pl-5">
        <li>Join with your name and receive a number.</li>
        <li>Describe the person you are giving to.</li>
        <li>Pick the descriptions you think are about you.</li>
        <li>See the reveal, exchange gifts, then swap roles.</li>
      </ol>
      <h2>Already joined?</h2>
      <input aria-label="Recovery code" placeholder="Recovery code" value={code} onChange={e => setCode(e.target.value)} />
      <button className="outline-btn" onClick={() => api("me", code.trim()).then(() => setKey(code), e => alert(e.message))}>Restore</button>
    </Shell>
  );
  const remaining = d?.cooldownUntil ? Math.max(0, Math.ceil((d.cooldownUntil - now) / 1000)) : 0;
  const submitGuesses = () => {
    if (!selected.length || selected.length > d.max || d.attemptsUsed >= d.maxAttempts || remaining) return;
    send("play", key, { picks: selected }).then(() => setSelected([]));
  };
  return (
    <Shell title={d.event} sub={status(d)}>
      <p className="break-words">{d.name}. Recovery code: <b>{key}</b></p>
      <button className="outline-btn" onClick={() => confirm("Leave on this device? Note your recovery code first.") && setKey("")}>Sign out</button>
      {d.number ? <><h2>Your number</h2><div className="tag">{d.number}</div></> : <p>Wait for the organizer to start.</p>}
      {d.recipient && <>
        <h2>You are giving to {d.recipient}. {d.recipientName}</h2>
        {d.phase === "DESCRIPTION_SUBMISSION" && <Writer key={d.round} saved={d.myDescription} token={key} />}
        {d.myDescription && <p className="text-forest"><b>Saved:</b> {d.myDescription}</p>}
        {d.matched && <p className="text-forest"><b>Matched!</b> Your description was guessed correctly.</p>}
      </>}
      {d.descriptions && <>
        <h2>Which {d.max === 2 ? "1 or 2 descriptions" : "description"} are about you?</h2>
        <p>Choose 1–{d.max} options. Wrong guesses in this batch: {d.attemptsUsed} of {d.maxAttempts}. The batch resets after the penalty.</p>
        {d.feedback === "wrong" && <p className="text-berry">That guess was wrong.</p>}
        {d.feedback === "correct" && <p className="text-forest">Correct match found!</p>}
        {remaining > 0 && <p className="text-berry">You can guess again in {remaining}s.</p>}
        {d.descriptions.map((x: any) => (
          <label key={x.id} className="flex gap-3 border-b-2 border-gold py-3">
            <input type="checkbox" className="!w-5 shrink-0 accent-forest"
              checked={selected.includes(x.id)} disabled={d.phase !== "GUESSING" || remaining > 0 || d.attemptsUsed >= d.maxAttempts || d.matched}
              onChange={e => setSelected(current => e.target.checked
                ? current.length < d.max ? [...current, x.id] : current
                : current.filter((id: string) => id !== x.id))} />
            <span>{x.text}</span>
          </label>
        ))}
        {!d.matched && d.phase === "GUESSING" && d.attemptsUsed < d.maxAttempts &&
          <button disabled={!selected.length || remaining > 0} onClick={submitGuesses}>Submit guess</button>}
      </>}
      <Results rounds={d.results} />
    </Shell>
  );
}

function Writer({ saved, token }: { saved?: string; token: string }) {
  const [text, setText] = useState(saved ?? "");
  return <>
    <p>What makes them special? Do not use their name or number.</p>
    <textarea rows={6} maxLength={600} value={text} onChange={e => setText(e.target.value)} />
    <button onClick={() => send("play", token, { text })}>Save description</button>
  </>;
}

export function Admin() {
  const [key, setKey] = useKey("adminKey");
  const [typed, setTyped] = useState(""), [event, setEvent] = useState(""), [capacity, setCapacity] = useState("");
  const [fake, setFake] = useState("9");
  const { data: d, status: code, ready } = useLive("admin", key);
  if (!ready) return <Shell title="Organizer" sub="Loading" />;
  if (code !== undefined && code !== 401) return <Shell title="Organizer" sub="Cannot reach the server. Check that it is running, then reload." />;
  if (code === 401) return (
    <Shell title="Organizer" sub="Sign in">
      <input type="password" placeholder="Organizer key" value={typed} onChange={e => setTyped(e.target.value)} />
      <button onClick={() => setKey(typed)}>Sign in</button>
    </Shell>
  );
  const act = (body: object, question?: string) => (!question || confirm(question)) && send("admin", key, body);
  const create = <>
    <h2>New event</h2>
    <input placeholder="Event name" value={event} onChange={e => setEvent(e.target.value)} />
    <input type="number" min={4} step={2} placeholder="Capacity (even number)" value={capacity} onChange={e => setCapacity(e.target.value)} />
    <button onClick={() => act({ action: "create", name: event, capacity: Number(capacity) }, "Replace the current event?")}>Create event</button>
  </>;
  if (!d) return <Shell title="Organizer" sub="No event yet">{create}</Shell>;
  return (
    <Shell title={d.name} sub={status(d)}>
      <p>{d.count}/{d.capacity} joined · {d.capacity - d.count} spots left</p>
      <p>Descriptions {d.described}/{d.total} · Guesses {d.guessed}/{d.total}</p>
      <button onClick={() => act({ action: "next" }, "Advance to the next step?")}>{d.phase ? "Next step" : "Start game"}</button>
      {!d.phase && <button className="outline-btn" onClick={() => act({ action: "toggle" })}>{d.open ? "Close" : "Open"} registration</button>}
      <p><a className="underline" href="/">Player page</a> or <a className="underline" href="/#projector" target="_blank">projector</a></p>
      <h2>Test on your own</h2>
      {!d.phase && <>
        <p>Add test players, then join from the player page.</p>
        <input type="number" min={1} aria-label="Number of test players" value={fake} onChange={e => setFake(e.target.value)} />
        <button onClick={() => act({ action: "addBots", number: Number(fake) })}>Add test players</button>
      </>}
      {d.people.some((p: any) => p.bot) && ["DESCRIPTION_SUBMISSION", "GUESSING"].includes(d.phase) &&
        <button onClick={() => act({ action: "botsPlay" })}>Let test players answer</button>}
      <h2>Participants</h2>
      {d.people.map((p: any) => (
        <div key={p.id} className="flex items-center justify-between border-b-2 border-gold py-2">
          <span>{p.n} {p.name}</span>
          {!d.phase && <button className="outline-btn" onClick={() => act({ action: "remove", id: p.id }, `Remove ${p.name}?`)}>Remove</button>}
        </div>
      ))}
      {d.matches.length > 0 && <>
        <h2>Confirmed matches</h2>
        {d.matches.map((m: any) => <p key={`${m.giver}-${m.receiver}`}><b>{m.giver}</b> gives to <b>{m.receiver}</b></p>)}
      </>}
      <details className="mt-8">
        <summary>Create/replace event</summary>
        {create}
      </details>
      <div className="mt-8 border-t-2 border-gold pt-6">
        <h2>Terminate exchange</h2>
        <p>This permanently deletes the exchange and its data.</p>
        <button className="!bg-berry" onClick={() => act({ action: "terminate" }, `Terminate ${d.name}?`)}>Terminate exchange</button>
      </div>
    </Shell>
  );
}

export function Projector() {
  const { data: d } = useLive("public");
  if (!d) return <Shell wide title="Christmas Identity" sub="Coming soon" />;
  const count = !d.phase ? `${d.count} / ${d.capacity}` : d.phase === "DESCRIPTION_SUBMISSION" ? `${d.described} / ${d.total}`
    : d.phase.startsWith("GUESSING") ? `${d.guessed} / ${d.total}` : "";
  return (
    <Shell wide title={d.name} sub={status(d)}>
      <p className="font-serif text-9xl text-berry">{count}</p>
      {!d.phase && <p>Join at {location.origin}</p>}
      {d.phase === "GUESSING" && <p>Receivers: pick the descriptions you think are about you.</p>}
      <Results wide rounds={d.results.filter((r: any) => r.round === d.round)} />
    </Shell>
  );
}
