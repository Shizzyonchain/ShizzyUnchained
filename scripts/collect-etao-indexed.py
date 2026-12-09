"""Independently decode candidate allocation blocks discovered in the explorer.

This is indexed discovery, never a substitute for a complete block event scan.
"""
import argparse,json,os
from pathlib import Path
from datetime import datetime,timezone
from chain_archive_client import ArchiveClient

def save(p,v):
 t=Path(p).with_suffix('.tmp');t.write_text(json.dumps(v,indent=2,default=str),encoding='utf-8');t.replace(p)

def main():
 p=argparse.ArgumentParser();p.add_argument('inventory');p.add_argument('--output',required=True);p.add_argument('--targeted',action='store_true');a=p.parse_args()
 inventory=json.loads(Path(a.inventory).read_text(encoding='utf-8-sig'))
 if inventory.get('complete') is False and not a.targeted:raise ValueError('Incomplete discovery requires targeted mode; no coverage advancement')
 keys=[(r['block'],r['eventIndex']) for r in inventory['events']]
 if len(set(keys))!=len(keys) or any(not inventory['fromBlock']<=r['block']<=inventory['toBlock'] or r['eventIndex']<0 or r['event'] not in ['SubnetEmissionWeightsSet','SubnetGammaEmissionSet'] for r in inventory['events']):raise ValueError('Invalid indexed event inventory')
 c=ArchiveClient(url=os.environ.get('ETAO_RPC_URL','wss://archive.chain.opentensor.ai:443'),ws_options={'timeout':60},metadata_directory=Path(a.output).parent)
 out=json.loads(Path(a.output).read_text()) if Path(a.output).exists() else dict(fromBlock=inventory['fromBlock'],toBlock=inventory['toBlock'],finalizedHash=c.get_block_hash(inventory['toBlock']),events=[],errors=[],verifiedBlocks=[],coverageMethod='indexed-discovery-chain-verified',discovery=inventory)
 if out['discovery']!=inventory:raise ValueError('Resume inventory changed')
 if a.targeted:out['coverageMethod']='targeted-discovery-chain-verified'
 if c.get_block_number(c.get_chain_finalised_head())<out['toBlock']:raise ValueError('Unfinalized cutoff')
 for n in sorted({r['block'] for r in inventory['events']}):
  if n in out['verifiedBlocks']:continue
  h=c.get_block_hash(n);rows=[x.value for x in c.get_events(block_hash=h)]
  evs=[dict(r.get('event',r),extrinsic_idx=r.get('extrinsic_idx')) for r in rows]
  actual=[(i,e) for i,e in enumerate(evs) if e['module_id']=='SubtensorModule' and e['event_id'] in ['SubnetEmissionWeightsSet','SubnetGammaEmissionSet']]
  expected={(r['eventIndex'],r['event']) for r in inventory['events'] if r['block']==n}
  if {(i,e['event_id']) for i,e in actual}!=expected:raise ValueError('Index and chain allocation inventory mismatch')
  stamp=c.query('Timestamp','Now',block_hash=h).value
  for i,e in actual:out['events'].append(dict(block=n,hash=h,timestamp=stamp,eventIndex=i,event=e,sameExtrinsicEvents=[r for r in evs if r['extrinsic_idx']==e['extrinsic_idx']]))
  out['verifiedBlocks'].append(n);save(a.output,out);print('DECODED',n,flush=True)
 h=out['finalizedHash'];c.init_runtime(block_hash=h)
 out.update(runtime=c.runtime_version,chainTime=c.query('Timestamp','Now',block_hash=h).value,
  weights={str(k.value):list(map(str,v.value)) for k,v in c.query_map('SubtensorModule','SubnetEmissionWeights',block_hash=h,page_size=256)},
  gammaShares={str(k.value):v.value for k,v in c.query_map('SubtensorModule','SubnetGammaEmission',block_hash=h,page_size=256)},
  completedAt=datetime.now(timezone.utc).isoformat(),complete=True)
 save(a.output,out);c.close()

if __name__=='__main__':main()
