// A full review can overtake the index. Compare verified block heights only.
export function historyThroughBlockTime(full, indexed) {
  if (indexed?.toBlock > (full?.toBlock ?? 0)) return indexed.throughTime;
  return full?.throughTime ?? full?.checkedAt;
}
