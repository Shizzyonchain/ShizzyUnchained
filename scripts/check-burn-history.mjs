import fs from 'node:fs/promises';
import {fileURLToPath} from 'node:url';

export function burnHistoryCheck(data, now=Date.now()) {
 const through=Date.parse(data.throughTime ?? '');
 const valid=Number.isFinite(through)&&through<=now&&Number.isSafeInteger(data.toBlock);
 const stale=!valid||now-through>24*3600000;
 return {checkedAt:new Date(now).toISOString(),status:stale?'REPAIR_REQUIRED':'RECENTLY_REVIEWED',
  reviewedThrough:valid?new Date(through).toISOString():null,toBlock:data.toBlock??null,
  nextFullScanBlock:Number.isSafeInteger(data.toBlock)?data.toBlock+1:null,
  ageHours:valid?Math.round((now-through)/3600000*10)/10:null,
  action:'Resume finalized chain review from the earliest uncovered block. Verify successful burns, native amounts and historical identity before merging. Preserve gaps and evidence. Verify production after release.',
  newsIndependent:true};
}
if(process.argv[1]===fileURLToPath(import.meta.url)) {
 const result=burnHistoryCheck(JSON.parse(await fs.readFile('app/data/burns.json','utf8')));
 if(process.argv[2])await fs.writeFile(process.argv[2],JSON.stringify(result,null,2)+'\n');
 console.log(JSON.stringify(result,null,2));
 process.exitCode=result.status==='REPAIR_REQUIRED'?2:0;
}
