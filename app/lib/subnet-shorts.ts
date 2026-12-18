// Finney Lending.Positions is keyed by Identity(u16) and Blake2_128Concat(coldkey).
const prefix = "0xdd16f7b10cde22d7f3f35de6fcd954eb9a4ea0593d7f97323d947a42bc6c2639";
const clockKey = "0xf0c365c3cf59d671eb72da0e7a4113c49f1f0515f462cdcf84e0f1d6045dfcbb";

// Lending.Positions ends with interest_base: Option<u64>. Runtime 508
// shortened the preceding fields by one byte. The first three u64s are unchanged.
// For newer runtimes confirm the exact leading SCALE fields before decoding.
// Metadata type IDs can change across upgrades. Each field must still be u64.
export function compatibleLending(metadata:Buffer) {
  const raw=metadata.toString("latin1");
  const id="(?:[\\x00-\\xff]{1,2}|[\\x00-\\xff]{4})";
  const field=(name:string)=>"\\x01"+String.fromCharCode(name.length*4).replace(/[($]/g,"\\$&")+name+id+"\\x01\\x0cu64\\x00";
  const matches=(type:string,names:string[])=>new RegExp("pallet_lending\\x14types"+type+"[\\s\\S]{1,48}?"+names.map(field).join("")).test(raw);
  return matches(" Position",["q","proceeds","collateral"]) &&
    matches("0LongPosition",["lifted_tao","lifted_alpha","collateral"]);
}

export function validPosition(value: Buffer, runtime: number) {
  const offset = runtime === 507 ? 162 : runtime === 508 || runtime === 509 ? 161 : -1;
  return offset >= 0 && ((value.length === offset + 1 && value[offset] === 0) ||
    (value.length === offset + 9 && value[offset] === 1));
}

export async function readShorts(endpoint: string) {
  const signal = AbortSignal.timeout(8500);
  async function rpc<T>(method: string, params: unknown[]): Promise<T> {
    const response = await fetch(endpoint, {
      method: "POST", signal, cache: "no-store", headers: {"Content-Type":"application/json"},
      body: JSON.stringify({jsonrpc:"2.0",id:1,method,params})
    });
    if (!response.ok) throw Error("Node unavailable");
    const data = await response.json();
    if (data.error || data.result == null) throw Error("Missing chain response");
    return data.result;
  }
  const hash = await rpc<string>("chain_getFinalizedHead", []);
  const [header, stamp, version] = await Promise.all([
    rpc<{number:string}>("chain_getHeader",[hash]),
    rpc<string>("state_getStorage",[clockKey,hash]),
    rpc<{specVersion:number}>("state_getRuntimeVersion",[hash])
  ]);
  const asOf = Number(Buffer.from(stamp.slice(2),"hex").readBigUInt64LE());
  if (Math.abs(Date.now()-asOf)>180000) throw Error("Old block");
  let layout=version.specVersion;
  if(layout>509){
    const metadata=await rpc<string>("state_getMetadata",[hash]);
    if(!compatibleLending(Buffer.from(metadata.slice(2),"hex"))) throw Error("Unknown lending fields");
    layout=509;
  }
  const groups = new Map<number,{netuid:number;count:number;alpha:number;proceeds:number;collateral:number}>();
  const wallets = new Set<string>();
  async function scan(prefix:string, visit:(netuid:number,key:string,value:Buffer)=>void) {
    let cursor: string | null = null;
    for (;;) {
      const keys: string[] = await rpc<string[]>("state_getKeysPaged",[prefix,256,cursor,hash]);
      if (!keys.length) break;
      if (keys[0] === cursor) throw Error("Repeated page");
      const [page] = await rpc<{changes:[string,string][]}[]>("state_queryStorageAt",[keys,hash]);
      const values = new Map(page.changes);
      for (const key of keys) {
        const value = Buffer.from(values.get(key)!.slice(2),"hex");
        if (key.length!==166 || !key.startsWith(prefix)) throw Error("Unexpected position layout: "+value.length);
        const netuid = Buffer.from(key.slice(66,70),"hex").readUInt16LE();
        visit(netuid,key,value);
      }
      if (keys.length<256) break;
      cursor = keys[keys.length-1];
    }
  }
  const bySubnet = new Map<number,{netuid:number;count:number;buying:number;borrowed:number;locked:number}>();
  const readLong = (buying:boolean) => (netuid:number,_key:string,value:Buffer) => {
    const {borrowed,locked}=decodeLong(value,layout);
    const group=bySubnet.get(netuid) ?? {netuid,count:0,buying:0,borrowed:0,locked:0};
    group.count++;
    if(buying) group.buying++;
    group.borrowed+=borrowed;
    group.locked+=locked;
    bySubnet.set(netuid,group);
  };
  // Lending.LongPositions and Lending.BuyLongPositions share the same SCALE layout.
  const pallet=prefix.slice(0,34);
  const longData=Promise.all([
    scan(pallet+"24bb891857121520c825e2d872f71c52",readLong(false)),
    scan(pallet+"d4c42a8629f49b7a97279ed1f38dcd3c",readLong(true))
  ]).then(()=>layout===508 || layout===509 ? [...bySubnet.values()] : null).catch(()=>null);
  await scan(prefix,(netuid,key,value)=>{
      if (!validPosition(value,layout)) throw Error("Unexpected short layout");
      const group = groups.get(netuid) ?? {netuid,count:0,alpha:0,proceeds:0,collateral:0};
      group.count++;
      group.alpha += Number(value.readBigUInt64LE(0))/1e9;
      group.proceeds += Number(value.readBigUInt64LE(8))/1e9;
      group.collateral += Number(value.readBigUInt64LE(16))/1e9;
      groups.set(netuid,group);
      wallets.add(key.slice(-64));
  });
  const longs=await longData;
  if (!groups.size && ![507,508,509].includes(layout)) throw Error("Check lending storage");
  return {asOf,longs,block:Number(header.number),wallets:wallets.size,groups:[...groups.values()]};
}


export function decodeLong(value:Buffer,runtime:number) {
  if((runtime!==508 && runtime!==509) || value.length!==112) throw Error("Unexpected long layout");
  return {borrowed:Number(value.readBigUInt64LE(0))/1e9,locked:Number(value.readBigUInt64LE(16))/1e9};
}
