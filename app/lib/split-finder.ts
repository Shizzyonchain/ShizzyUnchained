
const total = BigInt("18446744073709551615");
type Gamma = {netuid:number;weight:string}[];
const validSplit = (values: string[], gamma: Gamma) => values.length === 5 && values.every(v => /^\d+$/.test(v)) && gamma.every(g=>Number.isInteger(g.netuid)&&g.netuid>0&&/^\d+$/.test(g.weight)) && new Set(gamma.map(g=>g.netuid)).size===gamma.length && values.reduce((sum, v) => sum + BigInt(v), BigInt(0))+gamma.reduce((sum,g)=>sum+BigInt(g.weight),BigInt(0)) === total;
export function findSplits(weights: Record<string, string[]>, names: Record<string, string>, slot: number, minimum: number, maximum: number, query = "", ascending = false, gamma: Record<string,Gamma> = {}) {
  if (!Number.isInteger(slot) || slot < 0 || slot > 4 || !Number.isInteger(minimum) || !Number.isInteger(maximum) || minimum < 0 || maximum > 100 || minimum > maximum) return [];
  return Object.entries(weights).filter(([id, values]) => validSplit(values,gamma[id]??[]) && `${id} SN${id} ${names[id] || ""}`.toLowerCase().includes(query.trim().toLowerCase()) && BigInt(values[slot]) * BigInt(100) >= BigInt(minimum) * total && BigInt(values[slot]) * BigInt(100) <= BigInt(maximum) * total).map(([id, values]) => ({ id: Number(id), name: names[id] || "Name not confirmed", values, gamma:gamma[id]??[], percentages: values.map(v => Number(v) / Number(total) * 100) })).sort((a, b) => {
    const left = BigInt(a.values[slot]), right = BigInt(b.values[slot]);
    return left === right ? a.id - b.id : (left < right ? -1 : 1) * (ascending ? 1 : -1);
  });
}

