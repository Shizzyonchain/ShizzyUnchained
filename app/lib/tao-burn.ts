// Finney storage, verified against runtime metadata. All monetary arithmetic
// stays in integer rao until the final conversion for presentation.
const pallet = "0x658faa385070e074c85bf6b568cf0555";
const clock = "0xf0c365c3cf59d671eb72da0e7a4113c49f1f0515f462cdcf84e0f1d6045dfcbb";
const burned = pallet + "4c64018ba8475248d0e12a4c69d89bac";
const issuance = pallet + "57c875e4cff74148e4628f264b974c80";
const balances = "0xc2261276cc9d1f8598ea4b6a74b15c2f57c875e4cff74148e4628f264b974c80";
const mode = pallet + "c85fdcb5bca625dcbfbc4618b50fd8cd";
const taxBps = pallet + "4df25233a2007b4979f87ea9f5743bd7";
const thisBlock = pallet + "e24ceb4863c613ce8f3a8452e52b1029";
const reserves = pallet + "7a57dce016211512d1700561066b85a3";
const pending = pallet + "0600f524fd5f543c88470e23c93948a9";
const genesis = "0x2f0555cc76fc2840a25a6ea3b9637146806f1f44b090c175ffde2a7e5ab36c03";
const cap = BigInt("21000000000000000");
const start = 9737441;
const firstDay = Date.UTC(2026, 11, 16);
const day = 86400000;
const tao = (n: bigint) => Number(n) / 1e9;
const archive = "https://archive.chain.opentensor.ai";
const primary = "https://entrypoint-finney.opentensor.ai";

type Row = { netuid:number; block_number?:number; time?:string; name?:string; tao_reserve?:string };
type Header = { number:string; parentHash:string };
type Anchor = { block:number; time:number; amount:string; issued:string };
type CacheDay = (midnight:number, load:()=>Promise<Anchor>)=>Promise<Anchor>;
type State = Map<string,string|null>;

function decode(raw:string | null | undefined, bytes = 8) {
  if (!raw || raw.length !== 2 + bytes * 2 || !/^0x[\da-f]+$/i.test(raw)) throw Error("Invalid SCALE value");
  return Buffer.from(raw.slice(2), "hex");
}
const u64 = (state:State,key:string) => decode(state.get(key)).readBigUInt64LE();

export function client(endpoint:string, signal:AbortSignal) {
  // Batch independent reads, especially the UTC boundary lookups on cold starts.
  const queue: {method:string;params:unknown[];resolve:(v:unknown)=>void;reject:(e:unknown)=>void}[] = [];
  async function flush() {
    const jobs = queue.splice(0);
    try {
      const body = jobs.map(({method,params},id)=>({jsonrpc:"2.0",id,method,params}));
      const r = await fetch(endpoint, {method:"POST",cache:"no-store",signal,
        headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
      if (!r.ok) throw Error("Finney RPC unavailable");
      const batch: {id:number;result?:unknown;error?:unknown}[] = await r.json();
      const results = new Map(batch.map(row=>[row.id,row]));
      jobs.forEach(({resolve,reject},id)=>{
        const data = results.get(id);
        if (data?.error || data?.result == null) reject(Error("Missing Finney state"));
        else resolve(data.result);
      });
    } catch(error) { jobs.forEach(job=>job.reject(error)); }
  }
  function rpc<T>(method:string,params:unknown[]):Promise<T> {
    return new Promise<T>((resolve,reject)=>{
      queue.push({method,params,resolve:v=>resolve(v as T),reject});
      if (queue.length===1) queueMicrotask(flush);
    });
  }
  async function state(hash:string,keys:string[]) {
    const rows = await rpc<{block:string; changes:[string,string|null][]}[]>("state_queryStorageAt",[keys,hash]);
    const values = new Map(rows[0]?.changes);
    if (rows.length !== 1 || rows[0].block !== hash || values.size !== keys.length || keys.some(k=>!values.has(k)))
      throw Error("Incomplete pinned state");
    return values;
  }
  return {rpc,state,hash:(n:number)=>rpc<string>("chain_getBlockHash",[n])};
}
type Reader = ReturnType<typeof client>;

export function supplyStats(issued:bigint, supply:bigint, total:bigint) {
  if (issued !== supply + total || issued > cap) throw Error("Supply does not reconcile");
  return {total:tao(total), supply:tao(supply), remaining:tao(cap-issued), ceiling:tao(cap-total)};
}

// The first block of a new accrual period starts a fresh pending counter.
// Alpha recycled is the third u64 in this tuple and is never a TAO burn.
export function poolDelta(now:string | null, before:string | null, block:number) {
  const current = decode(now,24);
  const begin = Number(current.readBigUInt64LE());
  const tax = current.readBigUInt64LE(8);
  if (begin === block) return tax;
  const previous = decode(before,24);
  if (begin > block || previous.readBigUInt64LE() !== current.readBigUInt64LE() || tax < previous.readBigUInt64LE(8))
    throw Error("Unexpected pool tax boundary");
  return tax - previous.readBigUInt64LE(8);
}

async function pools(node:Reader, rows:Row[], hash:string, parent:string, block:number, amount:bigint, time:number) {
  const keys = await node.rpc<string[]>("state_getKeysPaged",[reserves,512,null,hash]);
  if (!keys.length || keys.length === 512) throw Error("Incomplete subnet list");
  const grid = keys.map(key=>{
    if (!key.startsWith(reserves)) throw Error("Unexpected reserve key");
    const suffix = key.slice(reserves.length);
    return {id:decode("0x"+suffix,2).readUInt16LE(),key,tax:pending+suffix};
  }).filter(r=>r.id>0);
  const list = grid.map(r=>r.tax);
  const [current,previous] = await Promise.all([node.state(hash,[...grid.map(r=>r.key),...list]),node.state(parent,list)]);
  const indexed = new Map(rows.map(r=>[r.netuid,r]));
  let matched = 0, sum = BigInt(0);
  const items = grid.map(({id,key,tax})=>{
    const reserve = u64(current,key);
    const market = indexed.get(id);
    if (market?.block_number === block && Date.parse(market.time || "") === time) {
      // Price-only indexer frames carry the last reserve forward. Only the
      // block-pinned storage value is used for the displayed pool balance.
      if (market.tao_reserve != null && Math.abs(Number(market.tao_reserve) - tao(reserve)) <= 0.0000000005) matched++;
    }
    const delta = poolDelta(current.get(tax) ?? null,previous.get(tax) ?? null,block);
    sum += delta;
    return {id,name:market?.name || "",tax:tao(delta),reserve:tao(reserve)};
  }).sort((a,b)=>b.tax-a.tax);
  if (sum > amount || !items.length) throw Error("Pool burns exceed total");
  return {items,matched,total:tao(sum),other:tao(amount-sum)};
}

// Locate the last block at or before a UTC cut. Twelve seconds is only an
// initial estimate. Require timestamps on both sides, including skipped slots.
async function anchor(reader:Reader, block:number, time:number, cut:number):Promise<Anchor> {
  let n = block - Math.ceil((time-cut)/12000);
  for (let attempt=0; attempt<7; attempt++) {
    if (n < 1 || n >= block) throw Error("Invalid history bounds");
    const [hash,next] = await Promise.all([reader.hash(n),reader.hash(n+1)]);
    const [data,after] = await Promise.all([reader.state(hash,[clock,burned,issuance]),reader.state(next,[clock])]);
    const at = Number(u64(data,clock)), later = Number(u64(after,clock));
    if (at<=cut && later>cut) return {block:n,time:at,amount:u64(data,burned).toString(),issued:u64(data,issuance).toString()};
    n += at > cut ? -Math.ceil((at-cut)/12000) : Math.max(1,Math.floor((cut-at)/12000));
  }
  throw Error("Unverified UTC boundary");
}

async function history(block:number,time:number,amount:bigint,issued:bigint,cacheDay:CacheDay) {
  const reader = client(archive,AbortSignal.timeout(11000));
  const today = Math.floor(time/day)*day;
  const dates = Array.from({length:7},(_,i)=>today-(6-i)*day).filter(d=>d>=firstDay);
  const [past, ...starts] = await Promise.all([
    anchor(reader,block,time,time-day).catch(()=>null),
    ...dates.map(d=> d === firstDay ? Promise.resolve({block:start-1,amount:"0"}) :
      cacheDay(d,()=>anchor(reader,block,time,d-1)).catch(()=>null))
  ]);
  const days = dates.map((date,i)=>{
    const a = starts[i], b = i+1===dates.length ? {block,amount:amount.toString()} : starts[i+1];
    if (!a || !b || b.block<a.block || BigInt(b.amount)<BigInt(a.amount)) return {date,value:null};
    return {date,value:tao(BigInt(b.amount)-BigInt(a.amount)),from:a.block+1,to:b.block};
  });
  const daily = past && amount>=BigInt(past.amount) && issued>=BigInt(past.issued) ?
    {burn:tao(amount-BigInt(past.amount)),minted:tao(issued-BigInt(past.issued)),from:past.block+1} : null;
  return {days,daily};
}

async function snapshot(node:Reader,rows:Row[],cacheDay:CacheDay) {
  const [chain,final] = await Promise.all([node.hash(0),node.rpc<string>("chain_getFinalizedHead",[])]);
  if (chain!==genesis) throw Error("Wrong network");
  const head = parseInt((await node.rpc<Header>("chain_getHeader",[final])).number,16);
  const indexed = Math.max(0,...rows.map(r=>Number(r.block_number)||0));
  const block = indexed<=head && indexed>=head-7 ? indexed : head;
  const hash = block===head ? final : await node.hash(block);
  const [header,state] = await Promise.all([node.rpc<Header>("chain_getHeader",[hash]),
    node.state(hash,[clock,burned,issuance,balances,mode,taxBps,thisBlock])]);
  const time = Number(u64(state,clock));
  if (parseInt(header.number,16)!==block || !Number.isFinite(head) || Math.abs(time-Date.now())>180000)
    throw Error("Stale or invalid finalized block");
  const total = u64(state,burned), issued = u64(state,issuance), latest = u64(state,thisBlock);
  const supply = supplyStats(issued,u64(state,balances),total);
  const [prev,detail,trend] = await Promise.all([
    node.state(header.parentHash,[burned]),
    pools(node,rows,hash,header.parentHash,block,latest,time).catch(()=>null),
    history(block,time,total,issued,cacheDay)
  ]);
  if (total-u64(prev,burned)!==latest) throw Error("Block burn does not reconcile");
  const indexMatched = rows.some(row=>row.block_number===block && Date.parse(row.time || "")===time);
  return {...supply,...trend,block,hash,time,indexMatched,latest:tao(latest),burnRao:total.toString(),
    mode:state.get(mode)==="0x00" ? "Burn" : state.get(mode)==="0x01" ? "Recycle" : "Unknown",
    rate:state.get(taxBps) ? decode(state.get(taxBps),2).readUInt16LE()/100 : null,detail};
}

export function readBurn(rows:Row[],cacheDay:CacheDay=(_,load)=>load()) {
  return snapshot(client(primary,AbortSignal.timeout(14000)),rows,cacheDay)
    .catch(()=>snapshot(client(archive,AbortSignal.timeout(14000)),rows,cacheDay));
}

export type BurnSnapshot = Awaited<ReturnType<typeof readBurn>> & { usd:number|null };
