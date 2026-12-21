"use client";

import {useEffect,useState} from "react";
import type {GammaReport} from "../../lib/gamma-ledger";
import css from "./activity.module.css";

type Snapshot=GammaReport & {names:Record<string,string>;delayed:boolean};
const periods={week:"7 days",today:"Today",previous:"Last week"} as const;
const money=new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",minimumFractionDigits:2});
const usd=(n:number)=>n>0&&n<.005?"< $0.01":money.format(n);
const date=(day:string)=>new Date(day+"T00:00:00Z").toLocaleDateString("en-US",{timeZone:"UTC",month:"short",day:"numeric"});
const stamp=(ms:number)=>new Date(ms).toLocaleString("en-US",{timeZone:"UTC",month:"short",day:"numeric",year:"numeric",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});

export default function Activity(){
  const [snapshot,setSnapshot]=useState<Snapshot|null>(null);
  const [problem,setProblem]=useState(false);
  const [period,periodTo]=useState<keyof typeof periods>("week");
  const [all,expand]=useState(false);
  const [sort,sortBy]=useState<"minted"|"spent">("minted");
  const [attempt,retry]=useState(0);
  useEffect(()=>{
    let stop=false,busy=false;
    const controller=new AbortController();
    async function read(){
      if(busy||document.hidden)return;
      busy=true;
      try{
        const r=await fetch("/api/gamma/activity",{cache:"no-store",signal:AbortSignal.any([controller.signal,AbortSignal.timeout(55000)])});
        if(!r.ok)throw Error();
        const next:Snapshot=await r.json();
        if(!next.week?.rows || !next.block || !next.time)throw Error();
        if(!stop){
          setSnapshot(old=>old&&old.block>next.block?old:next);
          setProblem(next.delayed||Date.now()-next.time>15*60000);
        }
      }catch{if(!stop)setProblem(true);}
      finally{busy=false;}
    }
    void read();
    const timer=setInterval(read,180000);
    document.addEventListener("visibilitychange",read);
    return ()=>{stop=true;controller.abort();clearInterval(timer);document.removeEventListener("visibilitychange",read);};
  },[attempt]);
  if(!snapshot)return <section className={css.panel} role="status">{problem?<>Gamma activity unavailable. <button onClick={()=>retry(attempt+1)}>Retry</button></>:"Checking finalized Gamma events…"}</section>;
  const window=snapshot[period];
  const name=(id:number)=>snapshot.names[id]||"SN"+id;
  const rows=[...window.rows].sort((a,b)=>b[sort]-a[sort]||b.minted-a.minted||a.id-b.id);
  const max=rows[0]?.[sort]||1;
  const top=window.rows[0];
  const count=window.rows.filter(row=>row.minted>0).length;
  const range=window.start===window.end?date(window.start):date(window.start)+" to "+date(window.end);
  return <section className={css.panel} aria-label="Gamma tracker">
    <div className={css.head}>
      <div><div className={css.signal} data-late={problem}>{problem?"Delayed · Last verified":"Finalized"} · {stamp(snapshot.time)} UTC</div>
        <h2>{range} <small>UTC{period==="previous"?"":" · through last check"}</small></h2>
      </div>
      <div className={css.controls} role="group" aria-label="Gamma period">
        {(Object.keys(periods) as Array<keyof typeof periods>).map(k=><button key={k} type="button" aria-pressed={period===k} onClick={()=>{periodTo(k);expand(false)}}>{periods[k]}</button>)}
      </div>
    </div>
    <div className={css.stats} aria-live="polite">
      <div><span>Credits minted</span><strong>{usd(window.minted)}</strong><small>{count} subnets · {window.wallets} minting wallets</small></div>
      <div><span>Credits used</span><strong>{usd(window.spent)}</strong><small>Includes credits from earlier periods</small></div>
      <div><span>Open balance</span><strong>{usd(snapshot.open)}</strong><small>All credits held on {date(new Date(snapshot.time).toISOString().slice(0,10))} · all periods</small></div>
    </div>
    <div className={css.mix}>
      <div><span>Wallet funded <b>{usd(window.minted-window.emission)}</b></span><span>Emission funded <b>{usd(window.emission)}</b></span></div>
      {window.minted>0&&<div className={css.strip}><i style={{width:(1-window.emission/window.minted)*100+"%"}}/></div>}
    </div>
    <div className={css.head}><div><h3>Subnet activity</h3>
      {top && window.minted>0 && <small>{name(top.id)} accounted for {(top.minted/window.minted*100).toFixed(1)}% of credits minted.</small>}</div>
      <div className={css.controls} role="group" aria-label="Rank subnets by"><button aria-pressed={sort==="minted"} onClick={()=>sortBy("minted")}>Minted</button><button aria-pressed={sort==="spent"} onClick={()=>sortBy("spent")}>Used</button></div>
    </div>
    <div className={css.ranks}>
      <div className={css.labels}><span>Subnet</span><span>Minted</span><span>Used</span><span>Wallets</span></div>
      <ol>
        {(all?rows:rows.slice(0,10)).map((r,i)=><li key={r.id}>
          <div className={css.name}><small>{i+1}</small><strong>{name(r.id)}</strong>{snapshot.names[r.id]&&<span>SN{r.id}</span>}</div>
          <span className={sort==="minted"?css.mint:""}>{usd(r.minted)}</span>
          <span className={sort==="spent"?css.spent:""}>{usd(r.spent)}</span>
          <span>{r.wallets}</span>
          <div className={css.bar}><i className={sort==="spent"?css.used:""} style={{width:(r[sort]/max*100)+"%"}}/></div>
        </li>)}
      </ol>
      {!rows.length&&<p>No mints or spending in the indexed period.</p>}
      {rows.length>10&&<button className={css.more} aria-expanded={all} onClick={()=>expand(!all)}>{all?"Show top 10":"Show all "+rows.length+" subnets"}</button>}
    </div>
    <details className={css.sources}><summary>How we count · {window.events.toLocaleString("en-US")} events · Block {snapshot.block.toLocaleString("en-US")}</summary>
      <p>Each Gamma represents $1 of service credit. Wallet mints and emission mints both burn alpha. Emission credits count toward the receiving subnet. Wallets are unique minting coldkeys within each row. A wallet can fund several subnets.</p>
      <p>Usage counts Gamma spent in the selected period. Open balance is a separate reading of all deposits and unallocated balances at the displayed block. It can include credits created before the period. These figures measure service credits, not cash revenue.</p>
      <p>7 days includes today in UTC. Last week runs Sunday through Saturday. We check for updates every five minutes and allow time for indexing.</p>
      <p><a href={"https://taostats.io/block/"+snapshot.block}>Finney block</a> · <a href="https://docs.taostats.io/">TaoStats event index</a> · <a href="https://www.bittensor.com/docs/guides/gamma">Gamma guide</a> · <a href="/api/gamma/activity">Data</a></p>
    </details>
  </section>
}
