"""Verify allocation execution and historical state, then prepare an archive merge.

Run after review-chain-news.py. Never advances coverage from an incomplete scan.
"""
import argparse,json,os
from pathlib import Path
from datetime import datetime,timezone
from chain_archive_client import ArchiveClient
from chain_runtime_layout import review_start

def read(p):return json.loads(Path(p).read_text(encoding='utf-8-sig'))
def write(p,x):Path(p).write_text(json.dumps(x,indent=2,ensure_ascii=False,default=str)+'\n',encoding='utf-8')
def gamma(v):return [{'netuid':int(a),'weight':str(b)} for a,b in v]

def main():
 p=argparse.ArgumentParser();p.add_argument('scan');p.add_argument('--output',required=True);a=p.parse_args()
 scan=read(a.scan)
 indexed=scan.get('coverageMethod') in ['indexed-discovery-chain-verified','targeted-discovery-chain-verified']
 if not scan.get('complete') or scan['errors'] or (not indexed and scan['scannedThrough']!=scan['toBlock']):raise ValueError('Incomplete scan')
 old=read('app/data/etao.json')
 if review_start(old,indexed)!=scan['fromBlock']:raise ValueError('Noncontiguous archive')
 if Path('.env.local').exists():
  for line in Path('.env.local').read_text(encoding='utf-8-sig').splitlines():
   if line.startswith('ETAO_RPC_URL='):os.environ.setdefault('ETAO_RPC_URL',line.split('=',1)[1].strip().strip('"\''))
 c=ArchiveClient(url=os.environ.get('ETAO_RPC_URL','wss://archive.chain.opentensor.ai:443'),ws_options={'timeout':60},metadata_directory=Path(a.output).parent)
 out=read(a.output) if Path(a.output).exists() else {'fromBlock':scan['fromBlock'],'toBlock':scan['toBlock'],'hash':scan['finalizedHash'],'changes':[],'proofs':[]}
 if out['hash']!=scan['finalizedHash']:raise ValueError('Verification cutoff changed')
 done={(r['block'],r['extrinsic'],r['netuid']) for r in out['changes']}
 selected=[r for r in scan['events'] if r['event']['event_id'] in ['SubnetEmissionWeightsSet','SubnetGammaEmissionSet']]
 blocks=sorted({r['block'] for r in selected})
 for number in blocks:
  items=[r for r in selected if r['block']==number]
  if all((number,r['event']['extrinsic_idx'],r['event']['attributes']['netuid']) in done for r in items):continue
  h=items[0]['hash'];ph=c.get_block_hash(number-1)
  rows=[r.value for r in c.get_events(block_hash=h)]
  evs=[dict(r.get('event',r),extrinsic_idx=r.get('extrinsic_idx')) for r in rows]
  states={};starts={};groups={}
  for item in items:
   e=item['event'];idx=e['extrinsic_idx'];n=e['attributes']['netuid'];key=(number,idx,n)
   if idx is None:raise ValueError('Unexpected allocation hook')
   actual=evs[item['eventIndex']]
   if actual['event_id']!=e['event_id'] or json.loads(json.dumps(actual['attributes']))!=e['attributes']:raise ValueError('Independent event decode mismatch')
   peers=[r for r in evs if r['extrinsic_idx']==idx]
   if not any(r['module_id']=='System' and r['event_id']=='ExtrinsicSuccess' for r in peers):raise ValueError('Execution unsuccessful')
   if any(r['event_id'] in ['ExtrinsicFailed','BatchInterrupted','ItemFailed','BatchCompletedWithErrors'] for r in peers):raise ValueError('Partial batch requires item execution review')
   for r in peers:
    if r['event_id'] in ['ProxyExecuted','MultisigExecuted','Sudid','DispatchedAs'] and 'Err' in json.dumps(r['attributes']):raise ValueError('Inner dispatch failed')
   if n not in states:
    def state(bh):return {'weights':c.query('SubtensorModule','SubnetEmissionWeights',[n],block_hash=bh).value,'gamma':c.query('SubtensorModule','SubnetGammaEmission',[n],block_hash=bh).value,'registration':c.query('SubtensorModule','NetworkRegisteredAt',[n],block_hash=bh).value,'identity':c.query('SubtensorModule','SubnetIdentitiesV3',[n],block_hash=bh).value}
    before=state(ph);after=state(h)
    if before['registration']!=after['registration']:raise ValueError('Allocation shares block with registration transition')
    starts[n]=(before,after);states[n]={'weights':before['weights'],'gamma':before['gamma']}
   if key not in groups:groups[key]={'before':json.loads(json.dumps(states[n])),'items':[]}
   states[n]['weights' if e['event_id']=='SubnetEmissionWeightsSet' else 'gamma']=e['attributes']['weights' if e['event_id']=='SubnetEmissionWeightsSet' else 'shares']
   groups[key]['after']=json.loads(json.dumps(states[n]));groups[key]['items'].append(item)
  for n,state in states.items():
   after=starts[n][1]
   if state['weights']!=after['weights'] or json.loads(json.dumps(state['gamma']))!=json.loads(json.dumps(after['gamma'])):raise ValueError('Events do not reconcile final storage')
  for key,g in groups.items():
   if key in done:continue
   number,idx,n=key
   for s in [g['before'],g['after']]:
    if len(s['weights'])!=5 or sum(s['weights'])+sum(x[1] for x in s['gamma'])!=2**64-1:raise ValueError('Allocation total invalid')
   identity=starts[n][1]['identity'] or {};name=identity.get('subnet_name') or 'Unknown at execution'
   if not isinstance(name,str):raise ValueError('Historical name decoding requires review')
   row=dict(netuid=n,block=number,hash=h,timestamp=g['items'][0]['timestamp'],extrinsic=idx,eventIndex=g['items'][0]['eventIndex'],name=name,registrationBlock=starts[n][1]['registration'],before=list(map(str,g['before']['weights'])),after=list(map(str,g['after']['weights'])),beforeGamma=gamma(g['before']['gamma']),afterGamma=gamma(g['after']['gamma']),evidence='/evidence/2026-12-01-etao-backfill-verified.json')
   out['changes'].append(row);out['proofs'].append({'key':list(key),'events':g['items'],'blockStart':starts[n][0],'blockEnd':starts[n][1]});done.add(key)
   write(a.output,out);print('VERIFIED',number,idx,'SN',n,flush=True)
 # Preserve snapshot and per-slot registration so reset gaps cannot masquerade as changes.
 h=scan['finalizedHash'];out['names']={};out['registrations']={}
 for k,v in c.query_map('SubtensorModule','SubnetIdentitiesV3',block_hash=h,page_size=256):
  if v.value:out['names'][str(k.value)]=v.value.get('subnet_name') or 'Unknown'
 for k,v in c.query_map('SubtensorModule','NetworkRegisteredAt',block_hash=h,page_size=256):out['registrations'][str(k.value)]=v.value
 out.update(complete=True,coverageMethod=scan.get('coverageMethod','all-block-events'),checkedAt=datetime.now(timezone.utc).isoformat());write(a.output,out);c.close()
 print('VERIFIED ALLOCATION TRANSACTIONS',len(out['changes']),flush=True)

if __name__=='__main__':main()
