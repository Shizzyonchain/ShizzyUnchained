import { createHash } from "node:crypto";

export const families = ["GammaMinted","GammaEmissionMinted","GammaSpent"] as const;
export type Family = typeof families[number];
export type EventRow = {
  id:string; name:Family; pallet:string; block_number:number; index:number; finalized:boolean;
  timestamp:string; args:{ netuid:number; target?:number; coldkey?:string; gamma?:number; amount?:number };
};
export type Page = {data:EventRow[];pagination:{current_page:number;next_page:number|null;total_items:number}};
type Bucket = {wallet:number; emission:number; spent:number; keys:string[]; count:number};
export type Series = Record<string,Record<string,Bucket>>;
export type Ledger = {block:number; time:number; hash:string; open:number; days:Series};
export const DAY = 86400000;
export const utcDay = (ms:number) => new Date(ms).toISOString().slice(0,10);

function valid(n:number) {
  if (!Number.isSafeInteger(n) || n<0) throw Error("Invalid Gamma amount");
  return n;
}
function bucket() {return {wallet:0,emission:0,spent:0,keys:[] as string[],count:0};}
function merge(to:Bucket,from:Bucket) {
  for (const field of ["wallet","emission","spent","count"] as const)
    to[field]=valid(to[field]+valid(from[field]));
  to.keys=[...new Set([...to.keys,...from.keys])];
}

// Only fold complete, disjoint ranges. A bad page leaves the entire previous snapshot intact.
export async function collect(from:number,to:number,load:(name:Family,page:number)=>Promise<Page>) {
  const rows:EventRow[]=[], seen=new Set<string>();
  for (const name of families) {
    let total:number|undefined, received=0;
    for(let page=1;;page++){
      const {data,pagination:p}=await load(name,page);
      total??=valid(p.total_items);
      if (!Array.isArray(data) || p.current_page!==page || p.total_items!==total ||
          (p.next_page!=null && (!data.length || p.next_page!==page+1 || page>=100)))
        throw Error("Inconsistent Gamma pages");
      for (const event of data) {
        const k=valid(event.block_number)+"-"+valid(event.index);
        if(event.block_number<from || event.block_number>to || event.name!==name ||
            event.pallet!=="SubtensorModule" || event.finalized!==true || seen.has(k))
          throw Error("Invalid Gamma event range");
        seen.add(k); rows.push(event);
      }
      received+=data.length;
      if(p.next_page===null)break;
    }
    if(received!==total)throw Error("Incomplete Gamma review");
  }
  return rows;
}

export function advance(previous:Ledger, anchor:Omit<Ledger,"days">, events:EventRow[]):Ledger {
  if(!(anchor.block>previous.block && anchor.time>previous.time))throw Error("Gamma clock regressed");
  const days=structuredClone(previous.days);
  for(const event of events){
    const at=Date.parse(event.timestamp);
    if(!(at>previous.time && at<=anchor.time && event.block_number>previous.block && event.block_number<=anchor.block))
      throw Error("Event outside Gamma checkpoint");
    const a=event.args;
    const id=event.name==="GammaEmissionMinted"?a.target:a.netuid;
    if(!id || !Number.isSafeInteger(id) || id<1 || id>65535)throw Error("Invalid Gamma recipient");
    const group=(days[utcDay(at)]??={});
    const b=(group[id]??=bucket());
    b.count++;
    if(event.name==="GammaSpent"){b.spent=valid(b.spent+valid(a.amount!));continue;}
    if(!a.coldkey || !/^5[1-9A-HJ-NP-Za-km-z]{47}$/.test(a.coldkey))throw Error("Missing mint owner");
    // Only a one-way identifier is retained for de-duplication. No wallet IDs in the public API.
    const key=createHash("sha256").update(a.coldkey).digest("hex").slice(0,24);
    if(!b.keys.includes(key))b.keys.push(key);
    const type=event.name==="GammaEmissionMinted"?"emission":"wallet";
    b[type]=valid(b[type]+valid(a.gamma!));
  }
  for(const d of Object.keys(days))if(d<utcDay(anchor.time-14*DAY))delete days[d];
  return {...anchor,days};
}

const units=(n:number)=>valid(n)/1e9;
export function rollup(ledger:Ledger, start:number,end:number) {
  const bySubnet:Record<string,Bucket>={}, all=bucket();
  const daily:{date:string;minted:number;spent:number}[]=[];
  for(let time=start;time<=end;time+=DAY){
    const date=utcDay(time), day=bucket();
    for(const [id,b] of Object.entries(ledger.days[date]??{})){
      merge(bySubnet[id]??=bucket(),b);
      merge(day,b);
    }
    merge(all,day);
    daily.push({date,minted:units(day.wallet+day.emission),spent:units(day.spent)});
  }
  const rows=Object.entries(bySubnet).map(([id,b])=>({
    id:Number(id),minted:units(b.wallet+b.emission),emission:units(b.emission),spent:units(b.spent),wallets:b.keys.length
  })).sort((a,b)=>b.minted-a.minted || a.id-b.id);
  return {start:utcDay(start),end:utcDay(end),minted:units(all.wallet+all.emission),spent:units(all.spent),
    emission:units(all.emission),wallets:all.keys.length,events:all.count,rows,daily};
}
export function report(ledger:Ledger){
  const {block,time,hash,open}=ledger;
  const today=Math.floor(time/DAY)*DAY, sunday=today-new Date(today).getUTCDay()*DAY;
  return {block,time,hash,open:units(open),week:rollup(ledger,today-6*DAY,today),
    today:rollup(ledger,today,today),previous:rollup(ledger,sunday-7*DAY,sunday-DAY)};
}
export type GammaReport=ReturnType<typeof report>;
