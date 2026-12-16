"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { numberOrNull, freshSignalRows, sectorHeat, volumeAlerts, type SignalRow } from "./lib/market-signals";
import { sectorPriceRows } from "./lib/currency-returns";
import { type TradingVolumeSnapshot } from "./lib/market-volume";
import registrations from "./data/market-registrations.json";
import styles from "./market-signals.module.css";
type Buying={buy:number;sell:number;asOf:string;count:number;trades?:number;windowStart?:string;delayed?:boolean;source?:string};
type Payload={buying:Buying|null;sectors:{id:string;name:string}[];tags:{netuid:number;sectors:string[]}[]};
const amount=(n:number)=>n.toLocaleString("en-US",{maximumFractionDigits:0});
const percent=(n:number)=>Math.abs(n)>0&&Math.abs(n)<0.01?`${n>0?"+":"−"}${Math.abs(n).toPrecision(2)}%`:`${n>0?"+":""}${n.toFixed(2)}%`;
function TradeComparison({alert,period}:{alert:{netuid:number;name:string;volume:number;ratio:number};period:"1h"|"24h"}) {
 const previous=alert.volume/alert.ratio;
 return <Link prefetch={false} href={`/charts/${alert.netuid}`} className={styles.tradeComparison}>
 <div className={styles.tradeHeading}><span><b>{alert.name}</b><small>SN{alert.netuid}</small></span><strong>{amount(alert.volume)} TAO</strong></div>
 <div className={styles.tradeCaption}><span>{period==="1h"?"Latest hour":"Latest 24 hours"}</span><span>Previous: ≈ {amount(previous)} TAO</span></div>
 <div className={styles.comparisonBars} aria-hidden="true"><span>Before</span><div><i style={{width:`${100/alert.ratio}%`}}/></div><span>Now</span><div><i style={{width:"100%"}}/></div></div>
 </Link>;
}

function PoolFlows({ rows }: { rows: SignalRow[] }) {
  const [period, setPeriod] = useState<"1h" | "24h">("24h");
  const history: Record<string, {time:string}> = registrations;
  const ranked = rows.flatMap(row => {
    const reserve = numberOrNull(row.tao_reserve);
    const change = numberOrNull(row[period === "1h" ? "liquidity_change_1h" : "liquidity_change_24h"]);
    if (reserve === null || reserve <= 0 || change === null || change <= -100) return [];
    const start = Date.parse((period === "1h" ? row.time_1h : row.time_24h) || "");
    const duration = period === "1h" ? 3600000 : 86400000;
    if (!Number.isFinite(start) || Math.abs(Date.parse(row.time!) - start - duration) > 600000) return [];
    const registration = history[row.netuid];
    if (registration && Date.parse(registration.time) > start) return [];
    return [{ ...row, net: reserve * change / (100 + change) }];
  }).sort((a,b) => b.net - a.net);

  return <article className={styles.card}>
    <header>
      <h2>Subnet TAO flows</h2>
      <div className={styles.periods} role="group" aria-label="TAO flow period">
        {(["1h","24h"] as const).map(p =>
          <button type="button" key={p} aria-pressed={period === p} onClick={() => setPeriod(p)}>{p.toUpperCase()}</button>
        )}
      </div>
    </header>
    <p className={styles.note}>Net change in pool reserves, including emissions · {ranked.length} subnets with recent data</p>
    <div className={styles.flowColumns}>
      {["Inflows", "Outflows"].map((label,index) => {
        const leaders = index === 0 ? ranked.filter(r => r.net > 0) : ranked.filter(r => r.net < 0).reverse();
        return <div key={label}>
          <strong>{label}</strong>
          {leaders.slice(0,5).map(row =>
            <Link key={row.netuid} href={"/charts/" + row.netuid} prefetch={false}>
              <span>SN{row.netuid} {row.name}</span>
              <b className={index === 0 ? "positive" : "negative"}>
                {index === 0 ? "+" : "−"}{Math.abs(row.net) < 0.01 ? "<0.01" : Math.abs(row.net).toLocaleString("en-US",{maximumFractionDigits:2})} TAO
              </b>
            </Link>
          )}
          {!leaders.length && <p>{ranked.length ? "None in this period" : "Waiting for reserve history"}</p>}
        </div>;
      })}
    </div>
  </article>;
}

export function MarketSignals({rows,initialNow=0,onDailyTrading}:{rows:SignalRow[];initialNow?:number;onDailyTrading?:(snapshot:TradingVolumeSnapshot|null)=>void}){
 const [surgePeriod,setSurgePeriod]=useState<"1h"|"24h">("1h");
 const [buyPeriod,setBuyPeriod]=useState<"1h"|"24h">("24h");
 const [hourly,setHourly]=useState<Buying|null>(null);
 const [hourLoaded,setHourLoaded]=useState(false);
 const [dayLoaded,setDayLoaded]=useState(false);
 const [dayError,setDayError]=useState(false),[hourError,setHourError]=useState(false);
 const [payload,setPayload]=useState<Payload|null>(null),[now,setNow]=useState(initialNow);
 useEffect(()=>{
  const controller=new AbortController();let timer:ReturnType<typeof setTimeout>,running=false;
  function schedule(delay:number){timer=setTimeout(()=>{if(document.hidden)schedule(delay);else void refresh();},delay);}
  async function refresh(){if(running||controller.signal.aborted)return;running=true;clearTimeout(timer);let failed=true;setNow(Date.now());try{const r=await fetch("/api/market-signals",{signal:controller.signal});if(!r.ok)throw new Error("Trading source unavailable");const d:Payload=await r.json();if(controller.signal.aborted)return;failed=!d.buying||Boolean(d.buying.delayed);setPayload(previous=>({...d,buying:d.buying??previous?.buying??null}));setDayError(failed);}catch{if(!controller.signal.aborted)setDayError(true);}finally{running=false;if(!controller.signal.aborted){setDayLoaded(true);schedule(failed?15000:60000);}}}
  const resume=()=>{if(!document.hidden)void refresh();};document.addEventListener("visibilitychange",resume);
  void refresh();return()=>{controller.abort();clearTimeout(timer);document.removeEventListener("visibilitychange",resume);};
 },[]);
 useEffect(()=>{
  if(buyPeriod!=="1h")return;const controller=new AbortController();let timer:ReturnType<typeof setTimeout>,running=false;
  function schedule(delay:number){timer=setTimeout(()=>{if(document.hidden)schedule(delay);else void refresh();},delay);}
  async function refresh(){if(running||controller.signal.aborted)return;running=true;clearTimeout(timer);let failed=true;try{const r=await fetch("/api/market-signals?period=1h",{signal:controller.signal});const d=await r.json();if(controller.signal.aborted)return;if(r.ok&&d.buying){setHourly(d.buying);failed=Boolean(d.buying.delayed);}setHourError(failed);setNow(Date.now());}catch{if(!controller.signal.aborted)setHourError(true);}finally{running=false;if(!controller.signal.aborted){setHourLoaded(true);schedule(failed?15000:60000);}}}
  const resume=()=>{if(!document.hidden)void refresh();};document.addEventListener("visibilitychange",resume);
  void refresh();return()=>{controller.abort();clearTimeout(timer);document.removeEventListener("visibilitychange",resume);};
 },[buyPeriod]);
 useEffect(()=>{onDailyTrading?.(payload?.buying??null);},[payload?.buying,onDailyTrading]);
 const dialog=useRef<HTMLDialogElement>(null);
 const [detail,setDetail]=useState<"buyers"|"sectors"|"volume">("buyers");
 const open=(kind:typeof detail)=>{setDetail(kind);dialog.current?.showModal();};
 const fresh=useMemo(()=>freshSignalRows(rows,now),[rows,now]);
 const sectorRows=useMemo(()=>sectorPriceRows(fresh),[fresh]);
 const period="24h" as const;
 const heat=useMemo(()=>sectorHeat(sectorRows,payload?.sectors||[],payload?.tags||[],"24h",registrations,now),[sectorRows,payload,now]);
 const alerts=useMemo(()=>volumeAlerts(fresh,surgePeriod),[fresh,surgePeriod]);
 const selectedBuying=buyPeriod==="1h"?hourly:payload?.buying;
 const buying=selectedBuying&&now-Date.parse(selectedBuying.asOf)<=21600000&&Date.parse(selectedBuying.asOf)<=now+60000?selectedBuying:null;
 const tradingLoading=buyPeriod==="1h"?!hourLoaded:!dayLoaded;
 const tradingError=(buyPeriod==="1h"?hourError:dayError)||Boolean(buying&&(buying.delayed||now-Date.parse(buying.asOf)>900000));
 const total=buying?buying.buy+buying.sell:0,share=buying&&total>0?buying.buy/total*100:null;
 const allAlerts=useMemo(()=>volumeAlerts(fresh,surgePeriod,128),[fresh,surgePeriod]);
 const warm=heat.slice(0,3),cool=heat.slice(Math.max(3,heat.length-3)).reverse();
 return <><section className={styles.grid} aria-label="Market signals">
 <article className={styles.card}><button type="button" className={styles.cardTrigger} aria-label="Buyers vs Sellers details" aria-haspopup="dialog" onClick={()=>open("buyers")}/><header><h2>Buyers vs Sellers <span aria-hidden="true">ⓘ</span></h2><div className={styles.periods} role="group" aria-label="Buyers and Sellers period">{(["1h","24h"] as const).map(p=><button type="button" key={p} aria-pressed={buyPeriod===p} onClick={()=>setBuyPeriod(p)}>{p.toUpperCase()}</button>)}</div></header><p className={styles.lead}>{share===null?(buying?"No recorded trades":tradingLoading?(buyPeriod==="1h"?"Loading hourly trades…":"Loading trading data…"):"Trading data unavailable"):`${share.toFixed(0)}% buy volume`}</p>
 {buying&&share!==null&&<><div className={styles.bar} role="img" aria-label={`${share.toFixed(1)} percent buy volume, ${(100-share).toFixed(1)} percent sell volume`}><i style={{width:`${share}%`}}/></div><div className={styles.totals}><span>Buys <b className={styles.up}>{amount(buying.buy)} TAO</b></span><span>Sells <b className={styles.down}>{amount(buying.sell)} TAO</b></span></div><p className={styles.note}>Net {buying.buy>=buying.sell?"+":""}{amount(buying.buy-buying.sell)} TAO · {buying.count} subnets</p></>}
 {buying&&<p className={styles.note}>Snapshot {new Date(buying.asOf).toLocaleTimeString("en-US",{hour:"2-digit",minute:"2-digit",timeZone:"UTC"})} UTC{tradingError?" · delayed, not live":""}</p>}
 {tradingError&&<p className={styles.note} role="status">{buying?"Refresh delayed · showing the latest verified snapshot. Retrying automatically.":"Trading feed delayed · retrying automatically."}</p>}
 </article>
 <article className={styles.card}><button type="button" className={styles.cardTrigger} aria-label="Sector Heat details" aria-haspopup="dialog" onClick={()=>open("sectors")}/><header><h2>Sector Heat <span aria-hidden="true">ⓘ</span></h2></header><p className={styles.note}>Average move against TAO · {period.toUpperCase()}</p>
 <div className={styles.heat}>{[["Strongest",warm],["Weakest",cool]].map(([label,items])=><div key={label as string}><h3>{label as string}</h3>{(items as typeof heat).length?(items as typeof heat).map(s=><Link prefetch={false} key={s.id} href={`/sectors?sector=${s.id}`}><span>{s.name}</span><b className={s.value>0?styles.up:s.value<0?styles.down:undefined}>{percent(s.value)}</b></Link>):<p className={styles.note}>{heat.length?"No additional covered sectors":"Waiting for sector coverage"}</p>}</div>)}</div>
 <p className={styles.sectorBreadth}>{heat.length?<>{heat.filter(s=>s.value>0).length} rising · {heat.filter(s=>s.value<0).length} falling{heat.some(s=>s.value===0)?` · ${heat.filter(s=>s.value===0).length} unchanged`:""} against TAO</>:"Waiting for enough fresh returns"}</p>
 </article>
 <article className={styles.card}><button type="button" className={styles.cardTrigger} aria-label="Trading Surge details" aria-haspopup="dialog" onClick={()=>open("volume")}/><header><h2>Trading Surge <span aria-hidden="true">ⓘ</span></h2><div className={styles.periods} role="group" aria-label="Trading Surge period">{(["1h","24h"] as const).map(p=><button type="button" key={p} aria-pressed={surgePeriod===p} onClick={()=>setSurgePeriod(p)}>{p.toUpperCase()}</button>)}</div></header><p className={styles.note}>Unusually busy trading · includes buys and sells</p><div className={styles.alerts}>{alerts.length?alerts.map(a=><TradeComparison alert={a} period={surgePeriod} key={a.netuid}/>):<p>{fresh.length?"No unusual volume right now":"Waiting for fresh data"}</p>}</div></article>
 </section>
 <PoolFlows rows={fresh} />
 <dialog ref={dialog} className={`sentiment-dialog ${styles.modal}`} aria-labelledby="signal-detail-title" onClick={event=>{if(event.target===event.currentTarget)dialog.current?.close();}}>
 <div className={styles.modalHead}><div><span className={styles.eyebrow}>Subnet market signals</span><h2 id="signal-detail-title">{detail==="buyers"?"Buyers vs Sellers":detail==="sectors"?"Sector Heat":"Trading Surge"}</h2></div><button type="button" onClick={()=>dialog.current?.close()} aria-label="Close market signal details">✕</button></div>
 {detail==="buyers"?<>
 <p className={styles.intro}>Is more TAO being spent buying alpha or received from selling it? A rolling {buyPeriod==="1h"?"one-hour":"24-hour"} view of indexed subnet trades.</p>
 <div className={styles.periods} role="group" aria-label="Buyers and Sellers detail period">{(["1h","24h"] as const).map(p=><button type="button" key={p} aria-pressed={buyPeriod===p} onClick={()=>setBuyPeriod(p)}>{p.toUpperCase()}</button>)}</div>
 <div className={styles.detailMetrics}><div><small>Buy volume</small><strong className={styles.up}>{buying?`${amount(buying.buy)} TAO`:"Unavailable"}</strong><span>{share!==null?`${share.toFixed(1)}% of recorded volume`:"Waiting for complete coverage"}</span></div><div><small>Sell volume</small><strong className={styles.down}>{buying?`${amount(buying.sell)} TAO`:"Unavailable"}</strong><span>{share!==null?`${(100-share).toFixed(1)}% of recorded volume`:"No estimated totals"}</span></div><div><small>Net buying − selling</small><strong>{buying?`${buying.buy>=buying.sell?"+":""}${amount(buying.buy-buying.sell)} TAO`:"—"}</strong><span>Trade-volume difference</span></div><div><small>Total activity</small><strong>{buying?`${amount(total)} TAO`:"—"}</strong><span>Buy volume + sell volume</span></div></div>
 <h3>What it means</h3><p>A larger green share means more recorded buy volume. A larger red share means more sell volume. These are TAO amounts, not the number of traders. One large trade can outweigh many small ones.</p><div className={styles.example}><b>Example</b><p>60 TAO of buys + 40 TAO of sells = 60% buy volume, 100 TAO total activity and +20 TAO net buying.</p></div>
 <h3>Source &amp; coverage</h3><p>{buying?.source==="Shizzy finalized chain index"?"Shizzy finalized chain index · complete contiguous block coverage · TAO-to-alpha buys and alpha-to-TAO sells across SN1–SN128. Cross-subnet swap, move and transfer routes and explicit alpha fee conversions are excluded. Executed basket trades between TAO and alpha are included.":buyPeriod==="24h"?"TaoStats indexed pool aggregates · rolling 24 hours · all 128 alpha subnet slots required.":"TaoStats indexed trades · rolling one hour · complete pagination required. TAO-to-alpha buys and alpha-to-TAO sells are summed across SN1–SN128. Direct alpha-to-alpha moves are excluded."} SN0 staking is excluded. Raw amounts are converted from rao to TAO once. This is not calculated from reserve changes, so emission moving a reserve is not automatically labelled a buy.</p><p>{buying?`Source snapshot: ${new Date(buying.asOf).toISOString().replace("T"," ").replace(".000Z"," UTC")}.`:"A complete recent trading snapshot is unavailable. Missing values are not shown as zero."} {buying?.windowStart?`Window starts ${new Date(buying.windowStart).toISOString().replace("T"," ").replace(".000Z"," UTC")}; ${buying.trades} qualifying trades.`:""} Snapshots over 15 minutes old are marked delayed and retained for at most six hours. The node is the primary source; indexed backup requests have a shared cooldown. Results use the shared cache; opening this panel makes no extra request.</p><p className={styles.disclaimer}>Indexed trades can lag the chain. This is not a unique-trader count, a measure of external capital entering Bittensor, or a prediction of price.</p>
 </>:detail==="sectors"?<>
 <p className={styles.intro}>See which groups of subnet tokens are gaining or losing against TAO. Each subnet has equal weight within its sector.</p>
 
 <div className={styles.detailMetrics}><div><small>Rising sectors</small><strong className={styles.up}>{heat.filter(s=>s.value>0).length}</strong><span>Of {heat.length} with enough coverage</span></div><div><small>Falling sectors</small><strong className={styles.down}>{heat.filter(s=>s.value<0).length}</strong><span>{heat.filter(s=>s.value===0).length} unchanged</span></div></div>
 <h3>All covered sectors · {period.toUpperCase()}</h3><div className={styles.detailList}>{heat.map(s=><Link prefetch={false} href={`/sectors?sector=${s.id}`} key={s.id}><span><b>{s.name}</b><small>{s.count}/{s.total} eligible members with fresh returns</small></span><strong className={s.value>0?styles.up:s.value<0?styles.down:undefined}>{percent(s.value)} ↗</strong></Link>)}</div>{!heat.length&&<p>Waiting for enough fresh sector data.</p>}
 <h3>How it is calculated</h3><p>The average adds the available subnet returns and divides by the number of members with valid returns. Each subnet has equal weight, regardless of market cap. Returns are recalculated from current and historical alpha/TAO prices, rather than using older cached percentage fields. Newly registered and re-registered subnets are excluded for the first 72 hours after their latest registration. They do not count toward the average or the coverage requirement during that time. A sector needs at least two eligible members and returns for 80% of its eligible tagged members. Rows over three minutes old or more than one minute in the future are excluded. Comparison prices must be within four minutes before or two minutes after the requested 24-hour lookback.</p><div className={styles.example}><b>Example</b><p>Three subnets moving −2%, +1% and +8% give an average sector move of +2.33%. Large moves can pull the average up or down, including moves in smaller subnets.</p></div><p>{(payload?.sectors.length||0)-heat.length} sectors currently lack enough coverage. Tags come from our reviewed sector map and can overlap. USD/TAO switching does not change this alpha/TAO calculation. The homepage shows the three strongest and three weakest covered sectors. Strongest means the highest average return, even if all sectors are falling; weakest means the lowest, even if all are rising. Negative returns stay red. Each sector appears at most once; with fewer than six covered sectors, the weakest column may contain fewer entries. Rising, falling and unchanged counts include only sectors meeting the coverage threshold.</p><p className={styles.disclaimer}>Token-price strength is not proof of adoption, revenue or sector quality. Different sectors are not independent because tags overlap.</p>
 </>:<>
 <p className={styles.intro}>Find subnets trading unusually heavily compared with their preceding equal-length period. More activity can mean both buying and selling.</p>
 <div className={styles.periods} role="group" aria-label="Volume detail period">{(["1h","24h"] as const).map(p=><button key={p} type="button" aria-pressed={surgePeriod===p} onClick={()=>setSurgePeriod(p)}>{p.toUpperCase()}</button>)}</div>
 <div className={styles.detailMetrics}><div><small>Qualifying alerts</small><strong>{allAlerts.length}</strong><span>At least double the prior period</span></div><div><small>Minimum activity</small><strong>10 TAO</strong><span>Required in both periods</span></div></div>
 <h3>Current alerts · {surgePeriod.toUpperCase()}</h3><div className={styles.detailList}>{allAlerts.map(a=><TradeComparison alert={a} period={surgePeriod} key={a.netuid}/>)}</div>{!allAlerts.length&&<p>No qualifying alerts in the fresh data. Missing comparisons do not count as quiet trading.</p>}
 <h3>What triggers an alert?</h3><p>The current rolling period must have at least twice the TAO trading volume of the preceding period. Both must have at least 10 TAO of activity, preventing tiny baselines from creating misleading alerts. Alerts rank by relative increase, then current volume. The homepage shows the top three. Before/Now bars compare the two periods within each subnet; each pair uses its own scale. Previous amounts are derived from the feed’s volume comparison and rounded.</p><div className={styles.example}><b>Example</b><p>30 TAO traded in the latest hour, compared with 10 TAO in the previous hour. The 24H view compares the latest 24 hours with the preceding 24 hours; it needs 48 hours of history.</p></div><p>Uses our existing Finney market feed. Missing, invalid or delayed comparisons are excluded. {fresh.length} subnet rows are within the three-minute freshness limit. Opening this panel makes no extra data request.</p><p className={styles.disclaimer}>A volume spike does not establish buying pressure, a new partnership or an expected price increase.</p>
 </>}
 </dialog></>;
}
