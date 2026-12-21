// Finney metadata: netuid (u16 LE) then Blake2_128Concat(account).
// A GammaDeposit contains the coldkey, balance (u64 LE), and optional daily cap.
// GammaBalances stores the separate unallocated coldkey balances.
const deposits = "0x658faa385070e074c85bf6b568cf0555f7fe2bf2b19494ed43d9fc0fe2283c37";
const balances = "0x658faa385070e074c85bf6b568cf055542c19b3684acde3391c5cce19fae98e3";
const clock = "0xf0c365c3cf59d671eb72da0e7a4113c49f1f0515f462cdcf84e0f1d6045dfcbb";
const genesis="0x2f0555cc76fc2840a25a6ea3b9637146806f1f44b090c175ffde2a7e5ab36c03";
type Reader = {hash:(height:number)=>Promise<string>; rpc:<T>(method:string,params:unknown[])=>Promise<T>;
  state:(hash:string,keys:string[])=>Promise<Map<string,string|null>>};

function parse(value:string|null|undefined){
  if(!value || !/^0x(?:[0-9a-f]{2})+$/i.test(value)) throw Error("Missing Gamma storage");
  return Buffer.from(value.slice(2),"hex");
}

export function gammaBalance(value:string|null,deposit:boolean){
  const raw=parse(value);
  if(!deposit && raw.length===8) return raw.readBigUInt64LE();
  if(deposit && ((raw.length===41 && raw[40]===0)||(raw.length===65 && raw[40]===1)))return raw.readBigUInt64LE(32);
  throw Error("Review new Gamma layout");
}

async function outstanding(reader:Reader,hash:string,prefix:string){
  let cursor:string|null=null, total=BigInt(0);
  for(let page=0;page<50;page++){
    const keys:string[]=await reader.rpc("state_getKeysPaged",[prefix,1000,cursor,hash]);
    for(const key of keys){
      if(!key.startsWith(prefix)||key.length!==166||(cursor && key<=cursor))throw Error("Invalid Gamma key");
      cursor=key;
    }
    for(let i=0;i<keys.length;i+=350){
      const data=await reader.state(hash,keys.slice(i,i+350));
      for(const value of data.values())total+=gammaBalance(value,prefix===deposits);
    }
    if(keys.length<1000)return total;
  }
  throw Error("Incomplete Gamma storage scan");
}

export async function checkpoint(reader:Reader, height?:number){
  const [chain,final]=await Promise.all([reader.hash(0),reader.rpc<string>("chain_getFinalizedHead",[])]);
  if(chain!==genesis)throw Error("Wrong chain");
  const head=parseInt((await reader.rpc<{number:string}>("chain_getHeader",[final])).number,16);
  // Leave an indexing buffer and share a reproducible checkpoint across visitors.
  const block=height??Math.floor((head-12)/15)*15;
  if(!Number.isSafeInteger(block)||block>head)throw Error("Unfinalized Gamma checkpoint");
  const hash=await reader.hash(block);
  const [at,deposited,free]=await Promise.all([reader.state(hash,[clock]),outstanding(reader,hash,deposits),outstanding(reader,hash,balances)]);
  const time=Number(parse(at.get(clock)).readBigUInt64LE()), open=Number(deposited+free);
  if(!Number.isSafeInteger(open) || !deposited || (!height && (time>Date.now() || Date.now()-time>720000)))
    throw Error("Incomplete or delayed Finney balances");
  return {block,hash,time,open};
}
