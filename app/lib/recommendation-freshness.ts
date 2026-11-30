// Preparation age is separate from evidence age: fetching again never makes old evidence fresh.
export function recommendationNeedsRefresh(snapshot: { preparedAt: string; candidates: { operation?: string; operatorIdentities?: unknown[]; active?: boolean; permit?: boolean; timestamps?: string[] }[] }, now: number) {
  const prepared = Date.parse(snapshot.preparedAt);
  if (!Number.isFinite(prepared) || prepared > now + 60000 || now - prepared >= 900000 || snapshot.candidates.some(row => row.operation === "delegated" && !row.operatorIdentities)) return true;
  // A newly assembled result can still contain old provider evidence. Retry at
  // the shared source cache interval instead of treating assembly as freshness.
  // Missing histories alone cannot be repaired by repeatedly querying providers.
  return now - prepared >= 300000 && snapshot.candidates.some(row => {
    if (!row.active || !row.permit || !row.timestamps || row.timestamps.length < 4) return false;
    const times = row.timestamps.map(time => Date.parse(time));
    if (times.some(time => !Number.isFinite(time))) return false;
    return times.some(time => now - time > 7200000 || time > now + 60000)
      || Math.max(...times.slice(1)) - Math.min(...times.slice(1)) > 3600000;
  });
}
