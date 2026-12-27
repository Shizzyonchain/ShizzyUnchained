export function nodeTradingSnapshot(value: unknown, period: '1h'|'24h', now=Date.now()) {
 const row=value as {methodVersion:number;buy:number;sell:number;count:number;asOf:string;windowStart:string;fromBlock:number;toBlock:number;source:string};
 if(!row || row.methodVersion!==2 || ![row.buy,row.sell].every(n=>typeof n==='number'&&Number.isFinite(n)&&n>=0)||row.count!==128||!Number.isSafeInteger(row.fromBlock)||!Number.isSafeInteger(row.toBlock)||row.toBlock<row.fromBlock||Date.parse(row.asOf)-Date.parse(row.windowStart)!==(period==='1h'?3600000:86400000))throw new Error('Incomplete node trade window');
 const age=now-Date.parse(row.asOf);
 if(!Number.isFinite(age)||age < -60000||age>900000)throw new Error('Delayed node trade snapshot');
 return row;
}

type NodeTrades = {
  methodVersion: number; scope: string; netuids: number[];
  buy: number; sell: number; count: number; asOf: string; windowStart: string;
  fromBlock: number; toBlock: number; source: string;
};

export function allSubnetTradingSnapshot(value: unknown, period: '1h'|'24h', now=Date.now()) {
  const row = value as NodeTrades;
  if (!row || row.methodVersion !== 3 || row.scope !== 'all-non-root' ||
      !Array.isArray(row.netuids) || !row.netuids.length || row.count !== row.netuids.length ||
      row.netuids.some((id,i,ids) => !Number.isInteger(id) || id < 1 || id > 65535 || (i > 0 && id <= ids[i-1])) ||
      ![row.buy,row.sell].every(n => Number.isFinite(n) && n >= 0) ||
      !Number.isSafeInteger(row.fromBlock) || !Number.isSafeInteger(row.toBlock) ||
      row.fromBlock <= 0 || row.toBlock <= row.fromBlock ||
      Date.parse(row.asOf)-Date.parse(row.windowStart) !== (period==='1h'?3600000:86400000)) {
    throw new Error('Incomplete node trade window');
  }
  const age = now-Date.parse(row.asOf);
  if (!Number.isFinite(age) || age < -60000 || age > 900000) throw new Error('Delayed node trade snapshot');
  return row;
}
