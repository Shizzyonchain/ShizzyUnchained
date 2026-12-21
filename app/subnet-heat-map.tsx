"use client";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { heatMapLayout } from "./lib/heat-map-layout";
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

export function SubnetHeatMap({rows,currency,onChart}:{rows:ScreenerRow[]; currency:string; onChart:(id:number)=>void}) {
  const [period,setPeriod] = useState<Period>("1D");
  const plot = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    if (plot.current) observer.observe(plot.current);
    return () => observer.disconnect();
  }, []);
  const markets = rows.flatMap(row=>{
    const cap = numberOrNull(row.market_cap_tao);
    return row.netuid > 0 && cap && cap > 0 ? [{row,cap,change:numberOrNull(row[periods[period]])}] : [];
  }).sort((a,b)=>b.cap-a.cap);
  const { boxes, height } = heatMapLayout(width ? markets.map(m => m.cap) : [], width);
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
    <p>Sized by market cap with a minimum tile size · {period} change in {currency.toUpperCase()}</p>
    <div ref={plot} className={styles.plot} style={{height: markets.length ? height : "auto"}}>
      {!markets.length && <p>Waiting for market data</p>}
      {boxes.map((box, i) => {
        const {row, change} = markets[i];
        const move = percent(change);
        const label = `SN${row.netuid} ${row.name || ""} ${move}`;
        return <div key={row.netuid} className={styles.box} style={box}>
          <button className={styles.tile} style={{backgroundColor: color(change)}} title={label}
            aria-label={label} onClick={() => onChart(row.netuid)}>
            {box.width >= 100 && box.height >= 125 && row.logo_url?.startsWith("https://") &&
              <Image unoptimized src={row.logo_url} width={36} height={36} alt="" onError={event => {event.currentTarget.hidden = true;}} />}
            <strong>SN{row.netuid}</strong><span>{row.name}</span>
            <b style={{fontSize: `min(1em, ${Math.floor((box.width - 6) / (move.length * 0.65))}px)`}}>{move}</b>
          </button>
        </div>;
      })}
    </div>
    <footer>{[-8,-3,-1,0,1,3,8].map(n=><span key={n} style={{background:color(n)}}>{n>0?"+":""}{n}%</span>)}</footer>
  </section>;
}
