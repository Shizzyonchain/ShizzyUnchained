const total = BigInt("18446744073709551615");
export const splitLabels = ["Burn allocation", "Recycle allocation", "Owner", "Validators, including Root", "Miners"];
type Gamma = { netuid: number; weight: string }[];
export function validSplit(values: string[] | undefined, gamma: Gamma = []) {
  if (!values || values.length !== 5 || values.some(v => !/^\d+$/.test(v))) return false;
  if (gamma.some(g => !Number.isInteger(g.netuid) || g.netuid < 1 || !/^\d+$/.test(g.weight)) || new Set(gamma.map(g => g.netuid)).size !== gamma.length) return false;
  return values.reduce((sum, v) => sum + BigInt(v), BigInt(0)) + gamma.reduce((sum,g)=>sum+BigInt(g.weight),BigInt(0)) === total;
}
export function compareSplits(left: string[] | undefined, right: string[] | undefined, leftGamma: Gamma = [], rightGamma: Gamma = []) {
  if (!validSplit(left,leftGamma) || !validSplit(right,rightGamma)) return null;
  const rows = splitLabels.map((label, i) => ({ label, left: Number(left![i]) / Number(total) * 100,
    right: Number(right![i]) / Number(total) * 100,
    difference: Number(BigInt(right![i]) - BigInt(left![i])) / Number(total) * 100 }));
  for (const netuid of new Set([...leftGamma,...rightGamma].map(g=>g.netuid))) {
    const a=BigInt(leftGamma.find(g=>g.netuid===netuid)?.weight??"0"),b=BigInt(rightGamma.find(g=>g.netuid===netuid)?.weight??"0");
    rows.push({label:`Gamma to SN${netuid}`,left:Number(a)/Number(total)*100,right:Number(b)/Number(total)*100,difference:Number(b-a)/Number(total)*100});
  }
  return rows;
}
