"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { SubnetNewsHeader } from "../subnet-news-header";
import { featured, months, stories } from "./milestones.json";
import { Archive, Clips, Movers, clips, dateLabel, money, percent } from "./explore";
import movers from "./movers.json";

const views = ["Year map", "Show", "Movers", "Shizzy’s takes", "Archive"] as const;
type View = typeof views[number];
const routes: Record<string, string> = {
  all: "Full year", highlights: "12 highlights", sn3: "Templar & SN3", conviction: "Conviction",
  gamma: "Gamma", economics: "Emissions & burns", markets: "Markets & lending",
  funds: "Funds & filings", protocol: "Protocol upgrades", training: "AI training",
  chutes: "Chutes", compute: "Private compute", quasar: "Quasar", builders: "Products & builders",
};
const threads = [
  ["Pretraining", "72B results", "All-In", "Templar exit", "The response", "SN3 returns", "SN3 key"],
  ["The proposal", "Open debate", "Locks", "Tracking locks", "Lock design", "Ownership", "Spec 447", "The threshold"],
  ["The pitch", "The target", "Activation", "First opt-in", "Terza opts in", "First mint", "First spend", "SN120 to SN51", "Agents"],
  ["Lium burns", "TAO burns"], ["TaoFlow", "Chain buys", "Emission gate", "Root Reborn", "19 slots", "eTAO live", "SN122 split"],
  ["Integration", "SN64 trades", "SN8 trades", "SN62 trades"], ["Shorts", "Longs"],
  ["SN24 raise", "Model release", "Quasar dispute", "SN24 control"],
  ["GTAO shares", "ETF filing", "Custody", "GTAO filing", "GTAO issuance"],
  ["Orion", "Orion live", "Spot GPUs"], ["TargonOS", "Private VMs", "Agents"],
  ["176B demo", "Parallax"], ["SN103 raise", "Terza opts in"], ["SN39 × SN56", "Templar exit"],
  ["Global hackathon", "Hackathon"], ["AIxCrypto", "SN64 trades"],
];
const indexes = stories.map((_, i) => i);
const paths = new Map(threads.flatMap(thread => thread.slice(1).map((next, i) =>
  [thread[i], stories.findIndex(s => s.short === next)] as const)));
const monthOf = (index: number) => Number(stories[index].day.slice(0, 2)) - 1;
const color = (i: number) => ({ "--c": months[i][2] } as CSSProperties);

function useTao() {
  const [quote, setQuote] = useState<number | null>(null);
  useEffect(() => {
    let mounted = true;
    async function tick() {
      try {
        const response = await fetch("/api/tao-price", { signal: AbortSignal.timeout(9000) });
        const q = await response.json();
        const age = Date.now() - q.updatedAt * 1000;
        if (mounted) setQuote(response.ok && !q.stale && Number.isFinite(q.usd) && q.usd > 0 && age >= -30000 && age < 180000 ? q.usd : null);
      } catch { if (mounted) setQuote(null); }
    }
    void tick();
    const timer = setInterval(tick, 60000);
    return () => { mounted = false; clearInterval(timer); };
  }, []);
  return quote;
}

export function Timeline() {
  const [view, setView] = useState<View>("Year map");
  const [route, setRoute] = useState("all");
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [currency, setCurrency] = useState<"usd" | "tao">("usd");
  const [clipIndex, setClipIndex] = useState(0);
  const [period, setPeriod] = useState(0);
  const stage = useRef<HTMLElement>(null);
  const panel = useRef<HTMLElement>(null);
  const now = useTao();
  const delta = 100 * ((now ?? movers[0].endUsd) / stories[index].close - 1);
  const current = stories[index];
  const month = monthOf(index);
  const deck = route === "all" ? indexes : route === "highlights" ? featured : indexes.filter(i => stories[i].topics.includes(route));
  const position = deck.indexOf(index);
  const show = view === "Show";
  const hidden = show && !revealed;
  const follow = paths.get(current.short);
  const clip = clips.findIndex(c => c.moment === current.short || current.topics.includes(c.topic));
  const edition = view === "Year map";
  function select(next: number, track = route, scroll = false) {
    if (!stories[next]) return;
    setIndex(next);
    setRoute(track);
    setRevealed(false);
    if (scroll) requestAnimationFrame(() => panel.current?.scrollIntoView({ block: window.innerWidth <= 720 ? "start" : "nearest" }));
  }
  function openStory(next: number) {
    setView("Year map");
    select(next, "all", true);
  }
  function chooseRoute(key: string) {
    select(key === "all" ? 0 : key === "highlights" ? featured[0] : stories.findIndex(s => s.topics.includes(key)), key);
  }
  useEffect(() => {
    if (!show) return;
    function handle(e: KeyboardEvent) {
      if (e.altKey || e.ctrlKey || e.metaKey || (e.target as HTMLElement)?.matches("input,select,textarea")) return;
      if (e.key.toLowerCase() === "r") setRevealed(v => !v);
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      e.preventDefault();
      const next = deck[position + (e.key === "ArrowLeft" ? -1 : 1)];
      if (next !== undefined) { setIndex(next); setRevealed(false); }
    }
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  }, [show, deck, position]);
  return <>
    <SubnetNewsHeader currency={currency} onCurrencyChange={setCurrency} />
    <main className="rewind26" ref={stage}>
      <div className="deck">
        <div className="head">
          <div><div className="eyebrow">New Year’s special · {stories.length} moments</div>
            <h1>Bittensor Rewind <span>2026</span></h1></div>
          <div className="tabs" role="group" aria-label="Rewind view">
            {views.map(v => <button key={v} aria-pressed={view === v} onClick={() => {
              setView(v); setRevealed(false);
              if (v === "Movers") setPeriod(0);
              if (v === "Shizzy’s takes") setClipIndex(0);
            }}>{v}</button>)}
          </div>
        </div>
        {edition && <div id="br26-map" role="group" aria-label="Explore 2026 by month">
          {months.map(([name, title, , path], i) => <button key={name} className="month" style={color(i)}
            data-peak={[0, 3, 4, 8, 10, 11].includes(i) || undefined} aria-pressed={month === i}
            onClick={() => select(featured[i], "all", true)}>
            <span className="orbslot"><span className="orb">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d={path} /></svg>
            </span></span>
            <small>{name}</small><strong>{title}</strong>
          </button>)}
        </div>}
        {(edition || show) && <>
          <section ref={panel} className={"reading" + (show ? " onair" : "")} style={color(month)} aria-live="polite">
            {show && <div className="counter" aria-hidden="true">{deck.map((n, i) =>
              <b key={n} className={i <= position ? "past" : ""} />)}</div>}
            <div className="line">
              <span className="tag">{dateLabel(current.day)}, 2026</span>
              <span className="count">{routes[route]} · {position + 1} / {deck.length}</span>
            </div>
            {hidden ? <h2>{current.ask}</h2> : <>
              <h2>{current.title}</h2>
              <p className="fact">{current.body}</p>
              <div className="price">
                <span>TAO close <b>{money(current.close)}</b></span>
                <span>{now ? "TAO now" : "Dec 24 close"} <b>{money(now ?? movers[0].endUsd)}</b></span>
                <span>Since then <b className={delta < 0 ? "down" : "up"}>{percent(delta)}</b></span>
              </div>
              <div className="proof">{current.proof.map(([label, href]) =>
                <a key={href} href={href} target="_blank" rel="noreferrer">{label} ↗</a>)}</div>
              <div className="proof tools">
                {follow !== undefined && follow > index && <button onClick={() => select(follow, deck.includes(follow) ? route : "all", true)}>
                  What happened next? {dateLabel(stories[follow].day)} →</button>}
                {clip >= 0 && <button onClick={() => { setClipIndex(clip); setView("Shizzy’s takes"); }}>▶ Shizzy’s take</button>}
                <button onClick={() => { setPeriod(month + 1); setView("Movers"); }}>{months[month][0]} movers →</button>
              </div>
            </>}
            {show && <button className="cue" onClick={() => setRevealed(!revealed)}>{hidden ? "Reveal answer" : "Show question"} · R</button>}
            {edition && <div className="related" role="group" aria-label="Chapter list">
              {deck.filter(i => route !== "all" || monthOf(i) === month).map(i =>
                <button key={i} aria-pressed={i === index} onClick={() => select(i, route, true)}>
                  {route === "all" ? Number(stories[i].day.slice(-2)) : dateLabel(stories[i].day)} · {stories[i].short}
                </button>)}
            </div>}
          </section>
          <div className="actions">
            <label className="route">Story <select value={route} onChange={e => chooseRoute(e.target.value)}>
              {Object.entries(routes).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
            </select></label>
            {show && <button onClick={() => {
              if (document.fullscreenElement) void document.exitFullscreen();
              else if (stage.current?.requestFullscreen) void stage.current.requestFullscreen().catch(() => stage.current?.scrollIntoView());
              else stage.current?.scrollIntoView();
            }}>Full screen</button>}
            <span className="space" />
            <button disabled={position === 0} onClick={() => select(deck[position - 1], route, true)}>← Back</button>
            <button className="next" onClick={() => select(deck[(position + 1) % deck.length], route, true)}>
              {position === deck.length - 1 ? "Restart" : "Next →"}</button>
          </div>
          <p className="note">{show ? "Use the arrow keys to move through the show. Press R to reveal the answer." :
            "Pick a month for its featured story or select a date below it. Choose a story to follow one topic across the year."}</p>
        </>}
        {view === "Movers" && <Movers usd={currency === "usd"} initial={period} />}
        {view === "Shizzy’s takes" && <Clips initial={clipIndex} open={openStory} />}
        {view === "Archive" && <Archive open={openStory} />}
        <details>
          <summary>Dates, sources and prices · Through December 24, 2026</summary>
          <p>Dates mark an event, public announcement or dated report. For ongoing stories, each step uses the evidence available at that point. A release announcement can precede chain activation.</p>
          <p>TAO prices use the <a href="https://api.exchange.coinbase.com/products/TAO-USD/candles?granularity=86400" target="_blank" rel="noreferrer">Coinbase TAO/USD</a> UTC daily close, not the execution price. The change compares that close to the site’s latest USD quote, refreshed every minute. If unavailable, we use the labeled December 24 close.</p>
          <p>The Show view opens each stop with a question. Select 12 highlights for one stop per month. The archive includes dated editions from August 9 onward plus earlier milestones researched for this timeline.</p>
        </details>
      </div>
    </main>
  </>;
}
