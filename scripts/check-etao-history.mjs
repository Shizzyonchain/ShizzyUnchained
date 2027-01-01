import fs from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {historyThroughBlockTime} from '../app/lib/etao-history.mjs';

export function historyCheck(data, now=Date.now()) {
 const full=data.eventReview;
 const indexed=data.indexedReview;
 const reviewedThrough=historyThroughBlockTime(full,indexed);
 const time=typeof reviewedThrough==='number'?reviewedThrough:Date.parse(reviewedThrough??'');
 const stale=!Number.isFinite(time)||time>now||now-time>24*3600000;
 return {checkedAt:new Date(now).toISOString(),status:stale?'REPAIR_REQUIRED':'RECENTLY_REVIEWED',
  reviewedThrough:Number.isFinite(time)?new Date(time).toISOString():null,
  fullScanThrough:full?.toBlock??null,indexedThrough:indexed?.toBlock??null,
  nextFullScanBlock:full?.toBlock+1,
  nextIndexedReviewBlock:Math.max(full?.toBlock??0,indexed?.toBlock??0)+1,
  action:stale?'Resume canonical collector. If the archive is rate-limited, enumerate both allocation event filters in TaoStats, independently verify and merge recovered transactions. Keep full-scan gaps explicit. Publish and verify the repair; a BLOCKED row is not a finished repair.':'Check new allocation events through today\'s finalized cutoff; recent does not mean no changes.',
  newsIndependent:true};
}
if(process.argv[1]===fileURLToPath(import.meta.url)) {
 const data=JSON.parse(await fs.readFile('app/data/etao.json','utf8'));
 const result=historyCheck(data);const output=process.argv[2];
 if(output)await fs.writeFile(output,JSON.stringify(result,null,2)+'\n');
 console.log(JSON.stringify(result,null,2));
 process.exitCode=result.status==='REPAIR_REQUIRED'?2:0;
}
