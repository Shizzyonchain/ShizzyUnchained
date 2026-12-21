"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { BurnSnapshot } from "../../lib/tao-burn";
import { SubnetNewsHeader } from "../subnet-news-header";
import styles from "./page.module.css";

const number = (n:number,digits=0) => n.toLocaleString("en-US",{minimumFractionDigits:digits,maximumFractionDigits:digits});
const utc = (time:number) => new Date(time).toISOString().slice(11,19);
const date = (time:number) => new Date(time).toLocaleDateString("en-US",{month:"short",day:"numeric",timeZone:"UTC"});
const blockUrl = (n:number) => "https://taostats.io/block/"+n+"/extrinsics";

function Flame() {
  return <svg className={styles.flame} viewBox="0 0 200 200" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id="fire" x2="0" y2="1">
        <stop stopColor="#fff5be"/><stop offset=".45" stopColor="#ff9f2e"/><stop offset="1" stopColor="#ef3d12"/>
      </linearGradient>
    </defs>
    <g stroke="#ff9243" strokeOpacity=".32">
      <circle cx="100" cy="100" r="92" strokeDasharray="1 5" strokeWidth="5"/>
      <circle cx="100" cy="100" r="81"/>
      <path d="M19 100H3m178 0h16M100 19V3m0 178v16"/>
    </g>
    <path fill="url(#fire)" d="M97 26c4 34-29 42-23 76-10-6-14-14-15-26-28 32-17 83 36 90-22-20-9-39 5-58 0 16 22 20 12 48 42-22 21-63 21-63s24 37-14 69c38-13 53-50 23-94 1 13-5 23-11 26 0-31-15-52-34-68Z"/>
    <path fill="#fff5cf" d="M101 126c-9 13-15 24 0 39 15-13 7-26 0-39Z"/>
    <g fill="#ffbb5b"><path d="M56 62l9-18 1 14-7 8ZM145 48l-4 12-5-7 1-9ZM156 143l8-8-2 9-7 6Z"/></g>
  </svg>;
}

export function BurnTracker() {
  const [data,setData] = useState<BurnSnapshot|null>(null);
  const [currency,setCurrency] = useState<"tao"|"usd">("tao");
  const [error,setError] = useState(false);
  const [query,setQuery] = useState("");
  const [expanded,setExpanded] = useState(false);
  useEffect(()=>{
    let busy = false;
    const controller = new AbortController();
    async function update() {
      if (busy || document.hidden) return;
      busy = true;
      try {
        const response = await fetch("/api/tao-burn",{signal:AbortSignal.any([controller.signal,AbortSignal.timeout(30000)])});
        if (!response.ok) throw Error("Unavailable");
        const next:BurnSnapshot = await response.json();
        if (!Number.isFinite(next.total) || !Number.isFinite(next.time) || Date.now()-next.time>180000) throw Error("Delayed");
        setData(last=>last && last.block>next.block ? last : next);
        setError(false);
      } catch { if (!controller.signal.aborted) setError(true); }
      finally { busy=false; }
    }
    void update();
    const timer = window.setInterval(update,20000);
    document.addEventListener("visibilitychange",update);
    return ()=>{controller.abort();clearInterval(timer);document.removeEventListener("visibilitychange",update);};
  },[]);
  const usd = currency==="usd" ? data?.usd : null;
  const unit = usd ? "USD" : "TAO";
  const value = (v:number,digits=2) => usd ? "$"+number(v*usd,digits) : number(v,digits)+" τ";
  const today = data?.days.at(-1)?.value;
  const daily = data?.daily;
  const ratio = daily && daily.minted>0 ? daily.burn/daily.minted*100 : null;
  const detail = data?.detail;
  const max = Math.max(1,...(data?.days.map(d=>d.value||0)||[]));
  const search = query.trim().toLowerCase();
  const matches = detail?.items.filter(r=>("sn"+r.id+" "+r.name).toLowerCase().includes(search)) || [];
  return <>
    <SubnetNewsHeader currency={currency} onCurrencyChange={setCurrency}/>
    <main className={styles.page}>
      <div className={styles.title}>
        <h1>TAO Burn Tracker</h1>
        {data && <a href={blockUrl(data.block)} target="_blank" rel="noreferrer" className={styles.stamp}>
          <i data-delayed={error}/>{error?"Last verified":"Finalized"} #{number(data.block)} · {date(data.time)} · {utc(data.time)} UTC ↗
        </a>}
      </div>
      {!data && <div className={styles.wait} role="status"><Flame/>{error?"Finney data delayed. Retrying automatically.":"Checking finalized Finney blocks…"}</div>}
      {error && data && <p role="status">Update delayed. Showing the last verified block while we retry.</p>}
      {currency==="usd" && data && !usd && <p role="status">USD price unavailable. Showing TAO.</p>}
      {data && <>
        <div className={styles.columns}>
          <section className={styles.hero}>
            <div><h2>TAO burned</h2>
              <strong>{number(data.total,4)} <small>τ</small></strong>
              {data.usd && <p>≈ ${number(data.total*data.usd)} at ${number(data.usd,2)} per TAO</p>}
              <span>Since Dec 16, 2026 · 20:41 UTC</span>
            </div><Flame/>
          </section>
          <section className={styles.panel}>
            <h2>Maximum supply after burns</h2>
            <strong className={styles.cap}>{number(data.ceiling,2)} τ</strong>
            <p>21 million TAO less everything permanently burned.</p>
            <div className={styles.track}><i style={{width:data.supply/data.ceiling*100+"%"}}/></div>
            <div className={styles.split}>
              <span>In existence<b>{number(data.supply,2)} τ</b></span>
              <span>Yet to be issued<b>{number(data.remaining,2)} τ</b></span>
            </div>
          </section>
        </div>
        <div className={styles.stats}>
          <div>Today · UTC<b>{today==null?"Unavailable":value(today)}</b></div>
          <div>Burned · 24h<b>{daily?value(daily.burn):"Unavailable"}</b></div>
          <div>Share of new TAO burned · 24h<b>{ratio==null?"Unavailable":number(ratio,2)+"%"}</b></div>
          <div>Net supply change · 24h<b>{daily?(daily.minted>daily.burn?"+":"")+value(daily.minted-daily.burn):"Unavailable"}</b></div>
        </div>
        <div className={styles.columns}>
          <section className={styles.panel}>
            <h2>Burned by day <small>UTC · {unit}</small></h2>
            <div className={styles.days}>
              {data.days.map((d,i)=><div key={d.date} title={d.from ? "Blocks "+number(d.from)+" to "+number(d.to) : "History unavailable"}>
                <span>{date(d.date)}{i===data.days.length-1?"*":""}</span>
                <div>{d.value!=null && <i style={{width:d.value/max*100+"%"}}/>}</div>
                <b>{d.value==null?"N/A":value(d.value)}</b>
              </div>)}
            </div>
            <p>* Today is still in progress.{data.days[0]?.from===9737441?" Dec 16 starts at activation.":""}</p>
          </section>
          <section className={styles.panel}>
            <h2>Latest block <small>#{number(data.block)}</small></h2>
            <strong className={styles.cap}>{value(data.latest,6)}</strong>
            {detail && data.latest>0 ? <>
              <div className={styles.track}><i style={{width:detail.total/data.latest*100+"%"}}/></div>
              <div className={styles.split}>
                <span>Pool tax · {number(detail.total/data.latest*100,1)}%<b>{value(detail.total,6)}</b></span>
                <span>Other burns<b>{value(detail.other,6)}</b></span>
              </div>
            </> : <p>{data.latest===0?"Zero TAO burned in this block.":"Pool breakdown unavailable for this block."}</p>}
            <p>Removal mode · {data.mode}{data.rate!==null && " · Annual pool tax "+number(data.rate,2)+"%"}</p>
          </section>
        </div>
        {detail && <section className={styles.panel}>
          <div className={styles.tableHead}>
            <div><h2>Pool tax by subnet</h2><p>TAO burned in block #{number(data.block)} · {detail.items.length} pools</p></div>
            <input type="search" aria-label="Search by subnet name or number" placeholder="Find a subnet or SN#" value={query} onChange={e=>setQuery(e.target.value)}/>
          </div>
          <table className={styles.table}>
            <thead><tr><th>Subnet</th><th>Pool balance</th><th>Burned · {unit}</th><th>Tax share</th></tr></thead>
            <tbody>{matches.slice(0,expanded||search?matches.length:8).map(r=>
              <tr key={r.id}>
                <td><Link href={"/charts/"+r.id}><b>SN{r.id}</b> {r.name}</Link></td>
                <td>{value(r.reserve,0)}</td><td>{value(r.tax,7)}</td>
                <td>{detail.total>0?<><i style={{width:(r.tax/detail.items[0].tax*100)+"%"}}/>{number(r.tax/detail.total*100,2)}%</>:"N/A"}</td>
              </tr>)}</tbody>
          </table>
          {!matches.length && <p>No matching subnets.</p>}
          {!search && matches.length>8 && <button className={styles.more} aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>{expanded?"Show top 8":"Show all "+matches.length+" pools"}</button>}
        </section>}
        <details className={styles.notes}>
          <summary>How we verify the numbers</summary>
          <p>{data.indexMatched?"The Shizzy indexer and Finney agree on this finalized block and time.":"Using finalized Finney RPC while the indexer catches up."} We cross-check TotalTaoBurned against the gap between Subtensor and Balances issuance. The latest block must also match the change from its parent.</p>
          <p>Each pool’s tax comes from its pending tax counter, accounting for resets. Other burns are the remainder. Pool balances come directly from the same block. {detail && detail.matched===detail.items.length && "Every reserve also matched our indexer."}</p>
          <p>The 24-hour comparison uses actual issuance and burns between finalized blocks. UTC days use the last block before midnight. Dollar equivalents use the current quote. Supply figures stay in TAO.</p>
          <p>Recycled tokens and subnet alpha are excluded. <Link href="/subnet-news/burns">Open the separate transaction archive →</Link></p>
          <p>Block hash · {data.hash}</p>
        </details>
      </>}
    </main>
  </>;
}
