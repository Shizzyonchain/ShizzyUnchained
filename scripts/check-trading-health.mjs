import fs from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {nodeTradingSnapshot} from '../app/lib/node-trading.ts';

export function inspectTrading(body, period, now=Date.now(), roster) {
  try {
    const row=nodeTradingSnapshot(body.buying,period,now);
    if(roster!==undefined) {
      const ids=roster.map(item=>item.netuid).filter(id=>id!==0).sort((a,b)=>a-b);
      if(ids.length!==row.count || ids.some((id,i)=>id!==row.netuids[i]))throw new Error('Trade coverage differs from the active subnet roster');
    }
    if(body.delayed===true || row.delayed===true)throw new Error('Feed explicitly delayed');
    return {status:'PASS',count:row.count,netuids:row.netuids,scope:row.scope,asOf:row.asOf,fromBlock:row.fromBlock,toBlock:row.toBlock,totalTao:row.buy+row.sell};
  } catch(error) {
    return {status:'REPAIR_REQUIRED',error:body?.error||error.message};
  }
}

if(process.argv[1]===fileURLToPath(import.meta.url)) {
  const checks={};
  let roster=[], rosterError;
  try {
    const response=await fetch('https://shizzyunchained.com/api/backend/v1/screener',{signal:AbortSignal.timeout(20000)});
    if(!response.ok)throw new Error('Screener HTTP '+response.status);
    roster=(await response.json()).data;
    if(!Array.isArray(roster)||!roster.length)throw new Error('Missing screener rows');
  }catch(error){rosterError=error.message;roster=[];}
  for(const period of ['1h','24h']) {
    try {
      const response=await fetch(`https://shizzyunchained.com/api/market-signals?source=node&period=${period}`,{signal:AbortSignal.timeout(20000)});
      const body=await response.json();
      checks[period]={httpStatus:response.status,...inspectTrading(body,period,Date.now(),roster)};
      if(!response.ok)checks[period].status='REPAIR_REQUIRED';
    } catch(error) {checks[period]={status:'REPAIR_REQUIRED',error:error.message};}
  }
  const result={checkedAt:new Date().toISOString(),rosterError,status:Object.values(checks).every(c=>c.status==='PASS')?'PASS':'REPAIR_REQUIRED',checks,
    nextStep:'On failure inspect collector runtime errors, review upstream event semantics, test and deploy the repair, then verify complete history and rendered USD/TAO totals. A successful price feed or HTTP 200 is not closure.'};
  if(process.argv[2])await fs.writeFile(process.argv[2],JSON.stringify(result,null,2)+'\n');
  console.log(JSON.stringify(result,null,2));
  process.exitCode=result.status==='PASS'?0:2;
}
