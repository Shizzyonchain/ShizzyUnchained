import { createDecoder, Bytes, decAnyMetadata, unifyMetadata } from "@polkadot-api/substrate-bindings";
import { getDynamicBuilder, getLookupFn } from "@polkadot-api/metadata-builders";
import type { EventRow, Ledger } from "./gamma-ledger";

type Anchor = Omit<Ledger, "days">;
type Reader = {
  hash(n: number): Promise<string>;
  rpc<T>(method: string, params: unknown[]): Promise<T>;
  state(hash: string, keys: string[]): Promise<Map<string, string | null>>;
};
type Runtime = { specName: string; specVersion: number };
type StorageCodec = ReturnType<ReturnType<typeof getDynamicBuilder>["buildStorage"]>;
type Decoded = { event: { type: string; value: { type: string; value: Record<string, unknown> } } };
const clock = "0xf0c365c3cf59d671eb72da0e7a4113c49f1f0515f462cdcf84e0f1d6045dfcbb";
export const maxRecentBlocks = 180;

function amount(n: unknown) {
  if (typeof n !== "bigint" && typeof n !== "number") throw Error("Invalid Gamma amount type");
  const v = Number(n);
  if (!Number.isSafeInteger(v) || v < 0) throw Error("Invalid Gamma amount");
  return v;
}

export function projectEvents(block: number, time: number, records: Decoded[]): EventRow[] {
  const rows: EventRow[] = [];
  for (const [index, {event}] of records.entries()) {
    if (event.type !== "SubtensorModule") continue;
    const {type: name, value: a} = event.value;
    if (name !== "GammaMinted" && name !== "GammaEmissionMinted" && name !== "GammaSpent") continue;
    const args: EventRow["args"] = { netuid: amount(a.netuid) };
    if (name === "GammaSpent") {
      args.amount = amount(a.amount);
    } else {
      if (typeof a.coldkey !== "string") throw Error("Invalid Gamma mint owner");
      args.coldkey = a.coldkey;
      args.gamma = amount(a.gamma);
      if (name === "GammaEmissionMinted") args.target = amount(a.target);
    }
    rows.push({id: block+"-"+index, name, pallet: event.type, block_number: block, index,
      finalized: true, timestamp: new Date(time).toISOString(), args});
  }
  return rows;
}

export function checkBalance(before: number, after: number, rows: EventRow[]) {
  let total = BigInt(amount(before));
  for (const row of rows) {
    total += row.name === "GammaSpent" ? -BigInt(amount(row.args.amount)) : BigInt(amount(row.args.gamma));
  }
  if (total !== BigInt(amount(after))) throw Error("Gamma events do not reconcile with stored credits");
}

// Both endpoints are pinned by checkpoint(). Use the execution runtime (parent state)
// for each block. Only return a complete range with a matching open-credit balance.
export async function recentEvents(reader: Reader, prior: Anchor, head: Anchor): Promise<EventRow[]> {
  if (head.block <= prior.block || head.block - prior.block > maxRecentBlocks ||
      await reader.hash(prior.block) !== prior.hash) throw Error("Invalid recent Gamma range");
  const rows: EventRow[] = [];
  const codecs = new Map<string, StorageCodec>();
  let parent = prior.hash, lastTime = prior.time;
  for (let n = prior.block+1; n <= head.block; n += 12) {
    const blocks = Array.from({length: Math.min(12, head.block-n+1)}, (_, i) => n+i);
    const hashes = await Promise.all(blocks.map(b => reader.hash(b)));
    const parents = [parent,...hashes.slice(0,-1)];
    const versions = await Promise.all(parents.map(h => reader.rpc<Runtime>("state_getRuntimeVersion", [h])));
    const events: StorageCodec[] = [];
    for (const [i, {specName, specVersion}] of versions.entries()) {
      if (!specName || !Number.isInteger(specVersion)) throw Error("Missing Gamma runtime");
      const id = specName + ":" + specVersion;
      let codec = codecs.get(id);
      if (!codec) {
        const raw = await reader.rpc<`0x${string}`>("state_getMetadata", [parents[i]]);
        const builder = getDynamicBuilder(getLookupFn(unifyMetadata(decAnyMetadata(raw))));
        for (const key of ["GammaMinted", "GammaSpent", "GammaEmissionMinted"]) builder.buildEvent("SubtensorModule", key);
        codec = builder.buildStorage("System", "Events");
        codecs.set(id, codec);
      }
      events.push(codec);
    }
    const keys = events.map(e => e.keys.enc());
    const states = await Promise.all(hashes.map((h,i) => reader.state(h, [clock,keys[i]])));
    for (const [i, state] of states.entries()) {
      const ts = state.get(clock), raw = state.get(keys[i]);
      if (!ts || !/^0x[0-9a-f]{16}$/i.test(ts) || !raw || !/^0x(?:[0-9a-f]{2})+$/i.test(raw))
        throw Error("Missing Gamma event state");
      const at = amount(Buffer.from(ts.slice(2),"hex").readBigUInt64LE());
      if (at <= lastTime || at > head.time) throw Error("Invalid Gamma block time");
      const data = Buffer.from(raw.slice(2),"hex");
      // Failed extrinsics may carry padding in their DispatchError. Decoding
      // consumes this padding but re-encoding unrelated failures can omit it.
      const decoded = createDecoder(input => {
        const values = events[i].value.dec(input) as Decoded[];
        if (!Array.isArray(values) || Bytes(Infinity).dec(input).length) throw Error("Invalid event encoding");
        return values;
      })(Uint8Array.from(data));
      rows.push(...projectEvents(blocks[i],at,decoded));
      lastTime = at;
    }
    parent = hashes[hashes.length-1];
  }
  if (lastTime !== head.time || parent !== head.hash) throw Error("Gamma anchor mismatch");
  checkBalance(prior.open, head.open, rows);
  return rows;
}
