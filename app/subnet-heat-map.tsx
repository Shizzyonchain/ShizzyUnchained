"use client";
import Image from "next/image";
import { useState } from "react";
import type { ScreenerRow } from "./dashboard";
import { numberOrNull } from "./lib/market-signals";
import styles from "./subnet-heat-map.module.css";

const periods = { "1H": "change_1h", "1D": "change_24h", "1W": "change_7d" } as const;
type Period = keyof typeof periods;
type Market = { row: ScreenerRow; cap: number; change: number | null };
const percent = (n: number | null) => n === null ? "N/A" : (n > 0 ? "+" : "") + n.toFixed(2) + "%";
const sumCap = (items: Market[]) => items.reduce((sum, item) => sum + item.cap, 0);

function color(change: number | null) {
  if (change === null) return "#21232a";
  if (Math.abs(change) < 0.005) return "#39393c";
  const intensity = Math.abs(change) >= 8 ? 2 : Math.abs(change) >= 3 ? 1 : 0;
  return (change > 0 ? ["#064c46","#00675e","#008175"] : ["#702f29","#943f37","#b24e43"])[intensity];
}

// Bisect along the longer edge, preserving each subnet's share of total area.
function tiles(items: Market[], width: number, height: number, onChart: (id:number)=>void): React.ReactNode {
  if (!items.length) return null;
  if (items.length === 1) {
    const {row,change} = items[0];
    const label = `SN${row.netuid} ${row.name} ${percent(change)}`;
    return <button className={styles.tile} style={{backgroundColor:color(change)}} title={label}
      aria-label={label} onClick={()=>onChart(row.netuid)}>
      {row.logo_url?.startsWith("https://") && <Image unoptimized src={row.logo_url} width={36} height={36} alt="" onError={event=>{event.currentTarget.hidden=true;}} />}
      <strong>SN{row.netuid}</strong><span>{row.name}</span><b>{percent(change)}</b>
    </button>;
  }
  const total = sumCap(items);
  let split = 1;
  let left = items[0].cap;
  while (split < items.length - 1 && left + items[split].cap / 2 < total / 2) {
    left += items[split++].cap;
  }
  const horizontal = width >= height;
  return <div className={styles.branch} style={{flexDirection:horizontal ? "row":"column"}}>
    {[items.slice(0,split),items.slice(split)].map(group=>{
      const share = sumCap(group)/total;
      return <div key={group[0].row.netuid} style={{flex:share * 100}}>
        {tiles(group,horizontal ? width*share : width,horizontal ? height : height*share,onChart)}
      </div>;
    })}
  </div>;
}

export function SubnetHeatMap({rows,currency,onChart}:{rows:ScreenerRow[]; currency:string; onChart:(id:number)=>void}) {
  const [period,setPeriod] = useState<Period>("1D");
  const markets = rows.flatMap(row=>{
    const cap = numberOrNull(row.market_cap_tao);
    return row.netuid > 0 && cap && cap > 0 ? [{row,cap,change:numberOrNull(row[periods[period]])}] : [];
  }).sort((a,b)=>b.cap-a.cap);
  const measured = markets.filter((item): item is Market & {change:number} => item.change !== null);
  const leader = [...measured].sort((a,b)=>b.change-a.change)[0];
  const weighted = measured.length ? measured.reduce((sum,m)=>sum+m.cap*m.change,0)/sumCap(measured) : null;
  return <section className={styles.map} aria-label="Subnet heat map">
    <header><h2>Subnet heat map</h2><div role="group" aria-label="Heat map period">
      {(Object.keys(periods) as Period[]).map(p=><button key={p} aria-pressed={p===period} onClick={()=>setPeriod(p)}>{p}</button>)}
    </div></header>
    <div className={styles.stats}>
      <div>Up {period}<strong>{measured.filter(m=>m.change>0).length} of {measured.length}</strong></div>
      <div>Cap weighted<strong>{percent(weighted)}</strong></div>
      <div>Top mover<strong>{leader ? `SN${leader.row.netuid} ${percent(leader.change)}` : "N/A"}</strong></div>
    </div>
    <p>Area by market cap · {period} change in {currency.toUpperCase()}</p>
    {markets.length ? <div className={styles.plot}>{tiles(markets,3,1,onChart)}</div> : <p>Waiting for market data</p>}
    <footer>{[-8,-3,-1,0,1,3,8].map(n=><span key={n} style={{background:color(n)}}>{n>0?"+":""}{n}%</span>)}</footer>
  </section>;
}
