import {getCache} from "@vercel/functions";
import seed from "../../../data/gamma-current.json";
import directory from "../../../../public/evidence/gamma-enabled-9856694.json";
import {getInitialMarkets} from "../../../lib/market-data";
import {responseCoalescer} from "../../../lib/request-protection";
import {client} from "../../../lib/tao-burn";
import {checkpoint} from "../../../lib/gamma-chain";
import {maxRecentBlocks,recentEvents} from "../../../lib/gamma-recent";
import {advance,collect,report,type Ledger,type Page} from "../../../lib/gamma-ledger";

export const maxDuration=60;
const cache=()=>getCache({namespace:"gamma-week-v1"});
const shared=responseCoalescer(1,1);
let last:Ledger=seed;
const archive="https://archive.chain.opentensor.ai";
const stride=7200;
const ttl=30*86400;

async function indexed(from:number,to:number,name:string,page:number,signal:AbortSignal):Promise<Page>{
  const key=process.env.TAOSTATS_API_KEY;
  if(!key)throw Error("Missing index configuration");
  const url=new URL("https://api.taostats.io/v1/events");
  url.searchParams.set("network","finney");
  url.searchParams.set("pallet","SubtensorModule");
  if(name)url.searchParams.set("name",name);
  url.searchParams.set("block_start",String(from));
  url.searchParams.set("block_end",String(to));
  url.searchParams.set("limit",name?"200":"5");
  url.searchParams.set("page",String(page));
  const res=await fetch(url,{headers:{Authorization:key},cache:"no-store",signal});
  if(!res.ok)throw Error("Event index HTTP "+res.status);
  return res.json();
}

async function read(){
  const saved=await cache().get("latest").catch(()=>null) as Ledger|null;
  if(saved && saved.block>last.block && saved.time<=Date.now() && saved.days) last=saved;
  if(Date.now()-last.time<200000)return last;
  const signal=AbortSignal.timeout(48000);
  const reader=client(archive,signal);
  const head=await checkpoint(reader);
  if(head.block===last.block && head.hash===last.hash)return last;
  // A short finalized interval can be verified from Finney itself even when
  // the external event index is throttled. Never persist a partial scan.
  const base=last;
  if(head.block>base.block && head.block-base.block<=maxRecentBlocks){
    try {
      const live=client(process.env.SUBTENSOR_HTTP_URL || "https://entrypoint-finney.opentensor.ai",signal);
      const next=advance(base,head,await recentEvents(live,base,head));
      if(next.block>last.block){
        last=next;
        await cache().set("latest",next,{ttl}).catch(()=>undefined);
      }
      return last;
    } catch {
      console.warn("Gamma direct check incomplete. Trying the finalized event index.");
    }
  }
  // Require evidence that the event index has finalized later blocks before closing this range.
  const witness=(await indexed(head.block+1,head.block+10,"",1,signal)).data[0];
  if(witness?.finalized!==true || !(witness.block_number>head.block && witness.block_number<=head.block+10))
    throw Error("Index still catching up");
  let prior=last;
  if(head.block-prior.block>14*stride){
    // Finney slots are at least twelve seconds. Fifteen days covers the prior full UTC week.
    prior={time:0,block:Math.floor(head.block/stride)*stride-15*stride,open:0,days:{},hash:""};
  }
  // Cache closed segments separately so a cold rebuild can resume without repeating work.
  let next=prior;
  while(next.block<head.block){
    const from=next.block+1,to=Math.min(head.block,from+stride-1);
    const key="range-"+from+"-"+to;
    const saved=to<head.block?await cache().get(key).catch(()=>null) as Ledger|null:null;
    if(saved && saved.block===to && saved.time>next.time && saved.hash===next.hash){
      next=saved;
      continue;
    }
    const rows=await collect(from,to,(name,page)=>indexed(from,to,name,page,signal));
    if(to===head.block){
      next=advance(next,head,rows);
    }else{
      const time=Math.max(next.time+1,...rows.map(event=>Date.parse(event.timestamp)));
      next=advance(next,{block:to,time,open:0,hash:next.hash},rows);
      await cache().set(key,next,{ttl}).catch(()=>undefined);
    }
  }
  if(next.block>last.block){
    last=next;
    await cache().set("latest",next,{ttl}).catch(()=>undefined);
  }
  return last;
}

export async function GET(){
  return shared("activity",async()=>{
    let delayed=false;
    const [ledger,markets]=await Promise.all([read().catch(err=>{
      console.warn("Gamma refresh incomplete",err instanceof Error?err.message:"unknown error");
      delayed=true;
      return last;
    }),getInitialMarkets().catch(()=>[])]);
    const names:Record<string,string>=Object.fromEntries(directory.rows.map(s=>[s.netuid,s.name]));
    for(const market of markets)if(market.name)names[market.netuid]=market.name;
    return Response.json({...report(ledger),names,delayed},{
      headers:{"Cache-Control":delayed?"public, s-maxage=30":"public, s-maxage=120, stale-while-revalidate=30"},
    });
  },30000);
}
