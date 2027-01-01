import "server-only";
import { getCache } from "@vercel/functions";
import { historyThroughBlockTime } from "./etao-history.mjs";
import seed from "../data/etao.json";
import { ss58 } from "./child-hotkey-storage";
import { decodeEmission, decodeGammaEmission, gammaEmissionPrefix, type GammaAllocation, emissionPrefix, observationIsResolved, type EmissionObservation } from "./etao";
import { emissionHistoryIsStale, mergeEmissionChanges, type EmissionChange, type IndexedEmissionReview } from "./etao";
export type EtaoSnapshot = Omit<typeof seed, "weights" | "observations" | "names" | "ownerSnapshot" | "changes" | "gamma" | "indexedReview"> & { indexedReview?: IndexedEmissionReview; changes: EmissionChange[]; ownerSnapshot: { block: number; hash: string; checkedAt: string; owners: Record<string, string> }; weights: Record<string, string[]>; gamma?: Record<string, GammaAllocation[]>; names: Record<string, string>; observations: EmissionObservation[] };
const cache = () => getCache({ namespace: "shizzy-etao-v1" });
export async function getEtaoSnapshot(): Promise<EtaoSnapshot> {
  try {
    const cached = await cache().get("snapshot") as EtaoSnapshot | null;
    if (!cached) return seed;
    const latest = cached.block > seed.block ? cached : seed;
    const changes = mergeEmissionChanges(cached.changes, seed.changes);
    // Daily reviewed history takes precedence over an older cached manifest.
    const ownerSnapshot = cached.ownerSnapshot?.block > seed.ownerSnapshot.block ? cached.ownerSnapshot : seed.ownerSnapshot;
    const reviewed: EtaoSnapshot = seed;
    return { ...latest, eventReview: seed.eventReview, indexedReview: reviewed.indexedReview, targetedReview: seed.targetedReview, ownerSnapshot, changes, names: { ...cached.names, ...seed.names }, observations: cached.observations.filter(row => !observationIsResolved(row, [...seed.changes, ...seed.lifecycleResets])) };
  }
  catch { return seed; }
}
export async function getEtaoPageData() {
  const data = await getEtaoSnapshot();
  const historyThrough = historyThroughBlockTime(data.eventReview, data.indexedReview);
  return {
    data, historyThrough,
    stale: Date.now() - Date.parse(data.checkedAt) > 30 * 60_000,
    historyStale: emissionHistoryIsStale(historyThrough),
  };
}
export async function refreshEtao() {
  const previous = await getEtaoSnapshot();
  const endpoint = process.env.ETAO_RPC_URL || "wss://archive.chain.opentensor.ai:443";
  // One read-only connection; no signer or wallet access.
  const socket = new WebSocket(endpoint);
  const pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();
  let id = 0;
  const fail = () => { for (const request of pending.values()) request.reject(new Error("Chain connection unavailable")); pending.clear(); };
  socket.addEventListener("message", event => {
    const message = JSON.parse(String(event.data)); const request = pending.get(message.id);
    if (!request) return; pending.delete(message.id);
    if (message.error) request.reject(new Error("Chain read rejected")); else request.resolve(message.result);
  });
  socket.addEventListener("error", fail); socket.addEventListener("close", fail);
  const timeout = setTimeout(() => { fail(); socket.close(); }, 45_000);
  try {
    await new Promise<void>((resolve, reject) => { socket.addEventListener("open", () => resolve(), { once: true }); socket.addEventListener("error", () => reject(new Error("Chain connection failed")), { once: true }); socket.addEventListener("close", () => reject(new Error("Chain connection closed")), { once: true }); });
    const rpc = <T,>(method: string, params: unknown[]) => new Promise<T>((resolve, reject) => { const key = ++id; pending.set(key, { resolve: value => resolve(value as T), reject }); socket.send(JSON.stringify({ jsonrpc: "2.0", id: key, method, params })); });
    const hash = await rpc<string>("chain_getFinalizedHead", []);
    const [header, runtime] = await Promise.all([rpc<{ number: string }>("chain_getHeader", [hash]), rpc<{ specVersion: number }>("state_getRuntimeVersion", [hash])]);
    const block = parseInt(header.number, 16);
    if (block < previous.block || runtime.specVersion < 481) throw new Error("Chain snapshot is behind the verified baseline");
    let start = emissionPrefix; const keys: string[] = [];
    for (;;) {
      const page = await rpc<string[]>("state_getKeysPaged", [emissionPrefix, 256, start, hash]);
      keys.push(...page); if (page.length < 256) break; start = page.at(-1)!;
      if (keys.length > 65536) throw new Error("Invalid subnet count");
    }
    if (!keys.length) throw new Error("Missing emission storage");
    const groups = await rpc<{ changes: [string, string | null][] }[]>("state_queryStorageAt", [keys, hash]);
    const gammaKeys = keys.map(key => gammaEmissionPrefix + key.slice(emissionPrefix.length));
    const gammaGroups = await rpc<{ changes: [string, string | null][] }[]>("state_queryStorageAt", [gammaKeys, hash]);
    const gamma: Record<string, GammaAllocation[]> = {};
    for (const [key, value] of gammaGroups.flatMap(group => group.changes)) {
      if (!gammaKeys.includes(key)) throw new Error("Unexpected Gamma storage");
      const netuid = String(Buffer.from(key.slice(gammaEmissionPrefix.length), "hex").readUInt16LE());
      if (gamma[netuid]) throw new Error("Duplicate Gamma storage");
      gamma[netuid] = decodeGammaEmission(value ?? "0x00");
    }
    if (Object.keys(gamma).length !== keys.length) throw new Error("Incomplete Gamma snapshot");
    const weights: Record<string, string[]> = {};
    for (const [key, value] of groups.flatMap(group => group.changes)) {
      if (!value || !key.startsWith(emissionPrefix) || key.length !== emissionPrefix.length + 4) throw new Error("Incomplete emission snapshot");
      const netuid = String(Buffer.from(key.slice(emissionPrefix.length), "hex").readUInt16LE());
      weights[netuid] = decodeEmission(value, gamma[netuid]);
    }
    if (Object.keys(weights).length !== keys.length) throw new Error("Incomplete emission snapshot");
    const checkedAt = new Date().toISOString();
    let ownerSnapshot = previous.ownerSnapshot;
    try {
    const ownerPrefix = "0x658faa385070e074c85bf6b568cf055536e3e82152c8758267395fe524fbbd16";
    const ownerKeys = Object.keys(weights).map(netuid => {
      const suffix = Buffer.alloc(2); suffix.writeUInt16LE(Number(netuid));
      return ownerPrefix + suffix.toString("hex");
    });
    const ownerGroups = await rpc<{ changes: [string, string | null][] }[]>("state_queryStorageAt", [ownerKeys, hash]);
    const owners: Record<string, string> = {};
    for (const [key, value] of ownerGroups.flatMap(group => group.changes)) {
      if (!ownerKeys.includes(key) || !value || !/^0x[\da-f]{64}$/i.test(value)) throw new Error("Incomplete subnet owner snapshot");
      const netuid = String(Buffer.from(key.slice(ownerPrefix.length), "hex").readUInt16LE());
      if (owners[netuid]) throw new Error("Duplicate subnet owner");
      owners[netuid] = ss58(Buffer.from(value.slice(2), "hex"));
    }
    if (Object.keys(owners).length !== ownerKeys.length) throw new Error("Incomplete subnet owner snapshot");
      ownerSnapshot = { block, hash, checkedAt, owners };
    } catch { console.warn("Subnet owner refresh failed; retaining its last verified snapshot"); }
    const observations = [...previous.observations];
    for (const netuid of new Set([...Object.keys(previous.weights), ...Object.keys(weights)])) {
      if (JSON.stringify(previous.weights[netuid]) !== JSON.stringify(weights[netuid]) || JSON.stringify(previous.gamma?.[netuid] ?? []) !== JSON.stringify(gamma[netuid] ?? [])) observations.push({ netuid: Number(netuid), before: previous.weights[netuid] || null, after: weights[netuid] || null, beforeGamma: previous.gamma?.[netuid] ?? [], afterGamma: gamma[netuid] ?? [], fromBlock: previous.block, toBlock: block, detectedAt: checkedAt });
    }
    // This cache supplements the checked-in audit; it is not a permanent event archive.
    const snapshot: EtaoSnapshot = { ...previous, block, hash, runtime: runtime.specVersion, checkedAt, weights, gamma, ownerSnapshot, observations: observations.slice(-1000), source: process.env.ETAO_RPC_URL ? "Configured chain RPC" : "Opentensor archive RPC" };
    await cache().set("snapshot", snapshot, { ttl: 30 * 86400 });
    return { block, subnets: keys.length, observations: observations.length, checkedAt };
  } finally { clearTimeout(timeout); socket.close(); }
}
