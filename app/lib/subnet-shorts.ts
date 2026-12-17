// Finney Lending.Positions is keyed by Identity(u16) and Blake2_128Concat(coldkey).
const prefix = "0xdd16f7b10cde22d7f3f35de6fcd954eb9a4ea0593d7f97323d947a42bc6c2639";
const clockKey = "0xf0c365c3cf59d671eb72da0e7a4113c49f1f0515f462cdcf84e0f1d6045dfcbb";

// Lending.Positions ends with interest_base: Option<u64>. Runtime 508
// shortened the preceding fields by one byte. The first three u64s are unchanged.
export function validPosition(value: Buffer, runtime: number) {
  const offset = runtime === 507 ? 162 : runtime === 508 ? 161 : -1;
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
  const groups = new Map<number,{netuid:number;count:number;alpha:number;proceeds:number;collateral:number}>();
  const wallets = new Set<string>();
  let cursor: string | null = null;
  for (;;) {
    const keys: string[] = await rpc<string[]>("state_getKeysPaged",[prefix,256,cursor,hash]);
    if (!keys.length) break;
    if (keys[0] === cursor) throw Error("Repeated page");
    const [page] = await rpc<{changes:[string,string][]}[]>("state_queryStorageAt",[keys,hash]);
    const values = new Map(page.changes);
    for (const key of keys) {
      const value = Buffer.from(values.get(key)!.slice(2),"hex");
      if (key.length!==166 || !key.startsWith(prefix) || !validPosition(value, version.specVersion)) throw Error("Unexpected position layout: "+value.length);
      const netuid = Buffer.from(key.slice(66,70),"hex").readUInt16LE();
      const group = groups.get(netuid) ?? {netuid,count:0,alpha:0,proceeds:0,collateral:0};
      group.count++;
      group.alpha += Number(value.readBigUInt64LE(0))/1e9;
      group.proceeds += Number(value.readBigUInt64LE(8))/1e9;
      group.collateral += Number(value.readBigUInt64LE(16))/1e9;
      groups.set(netuid,group);
      wallets.add(key.slice(-64));
    }
    if (keys.length<256) break;
    cursor = keys[keys.length-1];
  }
  if (!groups.size && ![507,508].includes(version.specVersion)) throw Error("Check lending storage");
  return {asOf,block:Number(header.number),wallets:wallets.size,groups:[...groups.values()]};
}

