"use client";
import { useEffect, useState } from "react";
import type { readShorts } from "./lib/subnet-shorts";
import type { ScreenerRow } from "./dashboard";
import { snapshotIsFresh } from "./lib/market-snapshot";
import styles from "./shorts.module.css";

type Snapshot = Awaited<ReturnType<typeof readShorts>>;
export function SubnetShorts({rows, currency, taoUsd, onChart}:{
  rows:ScreenerRow[]; currency:string; taoUsd:number; onChart:(id:number)=>void;
}) {
  const [data,setData] = useState<Snapshot>();
  const [failed,setFailed] = useState(false);
  const [now,setNow] = useState(0);
  const [search,setSearch] = useState("");
  const [expanded,setExpanded] = useState(false);
  useEffect(()=>{
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function refresh(){
      try {
        const response = await fetch("/api/subnet-shorts",{signal:controller.signal});
        if (!response.ok) throw Error();
        const next:Snapshot = await response.json();
        if (!snapshotIsFresh(next.asOf,Date.now())) throw Error();
        setData(next);
        setFailed(false);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      } finally {
        if (!controller.signal.aborted) {
          setNow(Date.now());
          timer = setTimeout(refresh,45000);
        }
      }
    }
    refresh();
    return ()=>{controller.abort();clearTimeout(timer);};
  },[]);
  const usd = currency==="usd";
  function money(tao:number|null, signed=false){
    if (tao===null || (usd && !taoUsd)) return "Unavailable";
    return (usd ? tao*taoUsd : tao).toLocaleString("en-US",{
      style:usd?"currency":"decimal",currency:"USD",signDisplay:signed?"exceptZero":"auto",
      maximumFractionDigits:usd?2:4
    }) + (usd?"":" τ");
  }
  const snapshot = data && snapshotIsFresh(data.asOf,now) ? data : null;
  const markets = new Map(rows.map(row=>[row.netuid,row]));
  const groups = (snapshot?.groups ?? []).map(group=>{
    const market = markets.get(group.netuid);
    const price = Number(market?.price_tao);
    const value = price>0 && Number.isFinite(price) && snapshotIsFresh(Date.parse(market?.time || ""),now)
      ? group.alpha*price : null;
    return {...group,name:market?.name || "",value};
  }).sort((a,b)=>(b.value??-1)-(a.value??-1));
  const total = groups.every(g=>g.value!==null) ? groups.reduce((sum,g)=>sum+Number(g.value),0) : null;
  const filtered = groups.filter(g=>`SN${g.netuid} ${g.name}`.toLowerCase().includes(search.trim().toLowerCase()));
  const longs=snapshot?.longs?.map(g=>{
    const market=markets.get(g.netuid);
    const price=Number(market?.price_tao);
    const collateral=price>0 && Number.isFinite(price) && snapshotIsFresh(Date.parse(market?.time||""),now) ? price*g.locked : null;
    return {...g,name:market?.name,collateral};
  }).sort((a,b)=>b.borrowed-a.borrowed);
  return <>
  <section className={styles.panel} id="longs" aria-label="Subnet longs">
    <h2>Subnet longs</h2>
    <p>Longs lock subnet tokens (alpha) to borrow TAO. A standard long gives the borrower TAO. A buying long uses it to buy more alpha, which is locked too. If alpha falls, the collateral loses value against the loan.</p>
    {!longs ? <p role="status">{failed || snapshot ? "Long data delayed. Retrying automatically." : "Loading open longs…"}</p> : <>
      <div className={styles.stats}>
        <div>Open longs<strong>{longs.reduce((n,g)=>n+g.count,0)}</strong>{longs.length} subnets · {longs.reduce((n,g)=>n+g.buying,0)} buying longs</div>
        <div>Amount borrowed<strong>{money(longs.reduce((n,g)=>n+g.borrowed,0))}</strong>Loan principal before interest</div>
        <div>Collateral locked<strong>{money(longs.every(g=>g.collateral!==null)?longs.reduce((n,g)=>n+Number(g.collateral),0):null)}</strong>Alpha at current prices</div>
      </div>
      <p>Block {snapshot?.block.toLocaleString("en-US")} · {new Date(snapshot!.asOf).toISOString().slice(11,19)} UTC{failed?" · Refresh delayed":""}</p>
      {longs.length ? <div className={styles.line} aria-hidden="true"><span>Subnet</span><span>Borrowed</span><span>Buying longs</span><span>Collateral</span></div> : <p>No open longs at this block.</p>}
      {longs.map(g=><details key={g.netuid}>
        <summary className={styles.line}>
          <span>SN{g.netuid} {g.name}<small>{g.count} open {g.count===1?"long":"longs"}</small></span>
          <span><small>Borrowed</small>{money(g.borrowed)}</span>
          <span><small>Buying longs</small>{g.buying}</span>
          <span><small>Collateral</small>{money(g.collateral)}</span>
        </summary>
        <p>{g.count-g.buying} standard · {g.buying} buying · {g.locked.toLocaleString("en-US",{maximumFractionDigits:3})} alpha locked. <button onClick={()=>onChart(g.netuid)}>Open SN{g.netuid} chart ↗</button></p>
      </details>)}
    </>}
  </section>
  <section className={styles.panel} id="shorts" aria-label="Subnet shorts">
    <h2>Subnet shorts</h2>
    <p>Short sellers borrow a subnet’s token (alpha) and sell it for TAO. If alpha falls against TAO, buying it back costs less. If it rises, they lose money before fees.</p>
    {!snapshot ? <p role="status">{failed?"Chain data delayed. Retrying automatically.":"Loading open shorts…"}</p> : <>
      <div className={styles.stats}>
        <div>Open shorts<strong>{groups.reduce((n,g)=>n+g.count,0)}</strong>{groups.length} subnets · {snapshot.wallets} wallets</div>
        <div>Value owed today<strong>{money(total)}</strong>Borrowed alpha at current prices</div>
        <div>Collateral locked<strong>{money(groups.reduce((n,g)=>n+g.collateral,0))}</strong>Funds backing these shorts</div>
      </div>
      <p>Block {snapshot.block.toLocaleString("en-US")} · {new Date(snapshot.asOf).toISOString().slice(11,19)} UTC · {taoUsd ? "1 TAO = $"+taoUsd.toFixed(2) : "USD quote unavailable"}{failed?" · Refresh delayed":""}</p>
      <input type="search" aria-label="Find a shorted subnet" placeholder="Search name or SN number" value={search} onChange={event=>setSearch(event.target.value)} />
      <div className={styles.line} aria-hidden="true"><span>Subnet</span><span>Value owed</span><span>Seller gain / loss</span><span>Collateral</span></div>
      {filtered.slice(0,expanded || search ? undefined : 8).map(g=>{
        const result = g.value===null ? null : g.proceeds-g.value;
        return <details key={g.netuid}>
          <summary className={styles.line}>
            <span>SN{g.netuid} {g.name}<small>{g.count} open {g.count===1?"short":"shorts"}</small></span>
            <span><small>Value owed</small>{money(g.value)}</span>
            <span className={!result?"":result>0?"positive":"negative"}><small>Seller gain / loss</small>{money(result,true)}</span>
            <span><small>Collateral</small>{money(g.collateral)}</span>
          </summary>
          <p>Short sellers received {money(g.proceeds)} for {g.alpha.toLocaleString("en-US",{maximumFractionDigits:3})} alpha. {g.value!==null && (!usd || taoUsd) && <>That amount of alpha is now worth {money(g.value)}. </>}
          <button onClick={()=>onChart(g.netuid)}>Open SN{g.netuid} chart ↗</button></p>
        </details>;
      })}
      {!filtered.length && <p>{groups.length?"No matching shorted subnet.":"No open shorts at this block."}</p>}
      {!search && groups.length>8 && <button onClick={()=>setExpanded(!expanded)}>{expanded?"Show fewer":"Show all "+groups.length+" subnets"}</button>}
      <p>Seller gain or loss compares sale proceeds with the current value owed. It excludes interest, fees and the price impact of buying back. USD amounts use today’s TAO price for both sides.</p>
    </>}
  </section></>;
}
