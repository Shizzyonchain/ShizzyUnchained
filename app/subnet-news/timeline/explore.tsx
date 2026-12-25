import Link from "next/link";
import { useEffect, useState } from "react";
import { months, stories } from "./milestones.json";
import movers from "./movers.json";

export const percent = (v: number) => (v > 0 ? "+" : "") + v.toFixed(2) + "%";
export const money = (v: number) => "$" + v.toFixed(2);
export function dateLabel(day: string) {
  return months[Number(day.slice(0, 2)) - 1][0] + " " + Number(day.slice(-2));
}

type Entry = { date: string; label: string; headline: string; status: string };
export function Archive({ open }: { open: (index: number) => void }) {
  const [rows, setRows] = useState<Entry[]>([]);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [month, setMonth] = useState(0);
  const [limit, setLimit] = useState(14);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/subnet-news/timeline/archive", { signal: controller.signal })
      .then(res => { if (!res.ok) throw Error(); return res.json(); })
      .then(data => { if (!data.length) throw Error(); setRows(data); })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, []);
  const words = query.trim().toLowerCase().split(/\s+/);
  function matches(day: string, text: string) {
    return (!month || Number(day.slice(0, 2)) === month) &&
      words.every(word => text.toLowerCase().includes(word));
  }
  const hits = stories.map((s, i) => ({ ...s, i })).filter(s =>
    matches(s.day, [s.short, s.title, s.ask, s.body, ...s.topics].join(" ")));
  const editions = rows.filter(r => matches(r.date, r.label + " " + r.headline));
  return <section className="reading">
    <div className="line">
      <h3>Search the year</h3>
      <div className="filters">
        <input type="search" aria-label="Search the year" placeholder="SN3, Gamma, Kraken…" value={query}
          onChange={e => { setQuery(e.target.value); setLimit(14); }} />
        <select aria-label="Archive month" value={month} onChange={e => { setMonth(+e.target.value); setLimit(14); }}>
          <option value={0}>All months</option>
          {months.map(([m], i) => <option key={m} value={i + 1}>{m}</option>)}
        </select>
      </div>
    </div>
    <p className="note">{hits.length} timeline moments · {editions.length.toLocaleString("en-US")} daily headlines. Daily editions begin August 9. Status reflects the original report.</p>
    {hits.length > 0 && <div className="matches">{hits.map(s =>
      <button key={s.short} onClick={() => open(s.i)}><b>{dateLabel(s.day)}</b>{s.title} →</button>)}</div>}
    {failed ? <Link href="/subnet-news/search">Open the full daily archive →</Link> :
      !rows.length ? <p>Loading daily editions…</p> :
      <div className="matches">
        {editions.slice(0, limit).map((r, i) => <Link key={r.date + i} href={"/subnet-news/2026-" + r.date}>
          <b>{dateLabel(r.date)}</b><span>{r.headline}<small>{r.label} · {r.status}</small></span></Link>)}
        {!editions.length && !hits.length && <p>No results. Try a subnet number or another month.</p>}
        {editions.length > limit && <button className="cue" onClick={() => setLimit(limit + 25)}>More daily headlines ↓</button>}
      </div>}
  </section>;
}

export function Movers({ usd, initial }: { usd: boolean; initial: number }) {
  const [period, setPeriod] = useState(initial);
  const board = movers[period];
  const price = (v: number) => usd ? "$" + v.toFixed(4) : v.toFixed(6) + " τ";
  return <section className="reading">
    <div className="line">
      <h3>Biggest moves in {usd ? "USD" : "TAO"}</h3>
      <select aria-label="Movers period" value={period} onChange={e => setPeriod(+e.target.value)}>
        <option value={0}>Year to Dec 24</option>
        {months.map(([m], i) => <option key={m} value={i + 1}>{i === 11 ? "DEC 1 to 24" : m}</option>)}
      </select>
    </div>
    <p className="note">{board.start} to {board.end} UTC · {board.count} comparable subnets · Finney moving prices</p>
    <div className="boards">
      {[board.leaders, board.laggards].map((list, i) => <div key={i}>
        <h4>{i === 0 ? "Biggest gainers" : "Biggest losers"}</h4>
        {list.map(r => {
          const a = r.start * (usd ? board.startUsd : 1);
          const b = r.end * (usd ? board.endUsd : 1);
          const change = 100 * (b / a - 1);
          return <div className="mover" key={r.sn}>
            <div><strong>SN{r.sn} · {r.name}</strong><small>{price(a)} → {price(b)}</small></div>
            <b className={change < 0 ? "down" : "up"}>{percent(change)}</b>
          </div>;
        })}
      </div>)}
    </div>
    <p className="note">We compare the chain’s moving price of one alpha in TAO at the last block of each period. USD uses each date’s Coinbase close. Only positive prices with matching registrations and names count. We exclude placeholder names and require a match at every month end for the year view. Renamed, replaced and newly listed projects may be missing. Rewards and fees are excluded.</p>
    <div className="proof">Finney snapshots {[board.startBlock, board.endBlock].map(block =>
      <a key={block} target="_blank" rel="noreferrer" href={"https://taostats.io/block/" + block}>#{block.toLocaleString("en-US")} ↗</a>)}</div>
  </section>;
}

export const clips = [
  { day: "10-29", id: "RnnWezJOuE8", start: 2407, end: 2470, topic: "conviction", name: "What changed after Covenant left?", note: "Shizzy and TAO Templar separate locking a position from taking control of a subnet.", moment: "Locks" },
  { day: "10-29", id: "RnnWezJOuE8", start: 2611, end: 2678, topic: "economics", name: "Who gets through the emission gate?", note: "The conversation turns to what a market-driven threshold means for smaller subnets.", moment: "Emission gate" },
  { day: "11-19", id: "rGpnTLCsilI", start: 92, end: 143, topic: "markets", name: "Seven weeks into a slide", note: "A look back at how the community portfolio was built and why the timing of each entry mattered.", moment: "SN64 trades" },
  { day: "12-03", id: "nhVgVUoo-e8", start: 108, end: 150, topic: "protocol", name: "The quantum question", note: "Shizzy’s early take on quantum resistance. Two weeks later, the consensus keys changed. Wallet migration was a separate step.", moment: "Consensus" },
  { day: "12-05", id: "faeGIGXdQEE", start: 557, end: 599, topic: "builders", name: "The SayGM call", note: "Shizzy thought SN28 would reach $5 before TAO got back to $180. TAO hit $182.74 on Coinbase on December 19. SN28 was about $2.79 on December 24. We haven’t verified an earlier $5 touch.", moment: "First spend" },
  { day: "12-10", id: "XDiDAzoJRjU", start: 2131, end: 2188, topic: "gamma", name: "Mog Machine on who pays for the GPU", note: "Mog describes how Gamma can fund the compute miners need to test their models.", moment: "SN120 to SN51" },
  { day: "12-14", id: "ILVhd9Kfc_M", start: 70, end: 128, topic: "compute", name: "Why I went TAO only", note: "Shizzy makes the case for Bittensor’s incentives in the debate over who controls AI.", moment: "Private VMs" },
];
export function Clips({ initial, open }: { initial: number; open: (index: number) => void }) {
  const [active, setActive] = useState(initial);
  const clip = clips[active];
  return <section className="reading clips">
    <div>
      <div className="tag">Shizzy’s takes · {dateLabel(clip.day)}</div>
      <h3>{clip.name}</h3>
      <iframe title={clip.name} allowFullScreen referrerPolicy="strict-origin-when-cross-origin"
        src={`https://www.youtube-nocookie.com/embed/${clip.id}?start=${clip.start}&end=${clip.end}&rel=0`} />
      <p className="fact">{clip.note}</p>
      <div className="proof"><a href={`https://www.youtube.com/watch?v=${clip.id}&t=${clip.start}s`} target="_blank" rel="noreferrer">Watch from this timestamp ↗</a>
        <button onClick={() => open(stories.findIndex(s => s.short === clip.moment))}>Related story →</button></div>
    </div>
    <div className="matches">{clips.map((c, i) => <button key={c.start} aria-pressed={active === i} onClick={() => setActive(i)}>
      <b>{dateLabel(c.day)}<small>{Math.floor(c.start / 60)}:{String(c.start % 60).padStart(2, "0")}</small></b>{c.name}</button>)}</div>
  </section>;
}
