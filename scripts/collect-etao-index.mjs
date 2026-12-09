import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

export function validatePage(payload, name, page, start, end, total, seen) {
  const p = payload?.pagination, rows = payload?.data;
  if (!p || !Array.isArray(rows) || p.current_page !== page || !Number.isSafeInteger(p.total_items) || p.total_items < 0 || p.total_items !== (total ?? p.total_items) || p.total_pages > 20 || p.next_page !== (page < p.total_pages ? page + 1 : null)) throw new Error('Invalid or changing allocation pagination');
  for (const r of rows) {
    if (r.pallet !== 'SubtensorModule' || r.name !== name || !Number.isSafeInteger(r.block_number) || r.block_number < start || r.block_number > end || !Number.isSafeInteger(r.index) || r.index < 0 || r.id !== `${r.block_number}-${String(r.index).padStart(4, '0')}` || seen.has(r.id)) throw new Error('Invalid or duplicate allocation event');
    seen.add(r.id);
  }
  return { rows, total: p.total_items, next: p.next_page };
}

async function finalizedBlock() {
  const ws = new WebSocket(process.env.ETAO_RPC_URL || 'wss://archive.chain.opentensor.ai:443');
  return await new Promise((resolve, reject) => {
    const timer = setTimeout(() => { ws.close(); reject(new Error('Finalized cutoff timeout')); }, 20000);
    const fail = () => { clearTimeout(timer); ws.close(); reject(new Error('Finalized cutoff unavailable')); };
    ws.addEventListener('error', fail);
    ws.addEventListener('open', () => ws.send(JSON.stringify({jsonrpc:'2.0',id:1,method:'chain_getFinalizedHead',params:[]})));
    ws.addEventListener('message', event => {
      try {
        const m = JSON.parse(String(event.data));
        if (m.error || !m.result) return fail();
        if (m.id === 1) ws.send(JSON.stringify({jsonrpc:'2.0',id:2,method:'chain_getHeader',params:[m.result]}));
        else if (m.id === 2) { const n = Number.parseInt(m.result.number,16); if (!Number.isSafeInteger(n)) return fail(); clearTimeout(timer); ws.close(); resolve(n); }
      } catch { fail(); }
    });
  });
}

async function main() {
  if (process.env.VERCEL_ENV !== 'production' || !process.env.TAOSTATS_API_KEY) { console.log('Allocation index collection requires authenticated production build'); return; }
  const seed = JSON.parse(await readFile('app/data/etao.json','utf8'));
  const fromBlock = Math.max(seed.eventReview.toBlock, seed.indexedReview?.toBlock || 0) + 1;
  const output = { fromBlock, source:'https://api.taostats.io/v1/events', method:'Paginated TaoStats API discovery only; independent finalized chain verification required', capturedAt:new Date().toISOString(), indexTotals:{}, events:[], streams:[], complete:false, errors:[] };
  try {
    output.toBlock = await finalizedBlock();
    for (const name of ['SubnetEmissionWeightsSet','SubnetGammaEmissionSet']) {
      const stream = {name, rows:[]}; output.streams.push(stream);
      let page=1, total; const seen = new Set();
      while (page) {
        const url = new URL(output.source);
        for (const [k,v] of Object.entries({network:'finney',pallet:'SubtensorModule',name,block_start:fromBlock,block_end:output.toBlock,limit:200,page,order_by:'timestamp',order_dir:'asc'})) url.searchParams.set(k,String(v));
        let response;
        for (let attempt=0;attempt<3;attempt++) {
          response = await fetch(url,{headers:{Authorization:process.env.TAOSTATS_API_KEY},signal:AbortSignal.timeout(20000)});
          if ((response.status===429 || response.status>=500) && attempt<2) {
            const retry=Number(response.headers.get('retry-after'));
            await new Promise(resolve=>setTimeout(resolve,Math.min(60,Math.max(15,Number.isFinite(retry)?retry:30))*1000));
            continue;
          }
          break;
        }
        if (!response.ok) {
          const body=await response.json().catch(()=>({}));
          const code=body.code || body.error?.code;
          const reason=typeof code==='string' && /^[A-Z0-9_]{1,80}$/i.test(code)?` (${code})`:'';
          throw new Error(`Allocation index HTTP ${response.status}${reason}; retry-after ${response.headers.get('retry-after') || 'not supplied'}`);
        }
        const result = validatePage(await response.json(),name,page,fromBlock,output.toBlock,total,seen);
        total=result.total; stream.rows.push(...result.rows); page=result.next;
      }
      if (stream.rows.length !== total) throw new Error('Incomplete allocation index');
      output.indexTotals[name]=total;
      output.events.push(...stream.rows.map(r=>({block:r.block_number,eventIndex:r.index,event:r.name})));
    }
    output.complete=true;
  } catch (error) { output.errors.push(error.message); }
  output.completedAt=new Date().toISOString();
  await writeFile('public/evidence/etao-index-latest.json',JSON.stringify(output,null,2)+'\n');
  console.log(`Allocation discovery complete: ${output.complete}; ${output.events.length} candidates. Reviewed history unchanged.`);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
