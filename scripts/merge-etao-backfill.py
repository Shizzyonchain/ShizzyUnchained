"""Merge independently verified allocation history without overstating scan coverage."""
import argparse,json
from pathlib import Path
from chain_runtime_layout import review_start

def read(p):return json.loads(Path(p).read_text(encoding='utf-8-sig'))
def save(p,v):
 p=Path(p);p.parent.mkdir(parents=True,exist_ok=True);t=p.with_suffix('.tmp');t.write_text(json.dumps(v,indent=2,ensure_ascii=False)+'\n',encoding='utf-8');t.replace(p)
def main():
 p=argparse.ArgumentParser();p.add_argument('scan');p.add_argument('verified');p.add_argument('--evidence',required=True);a=p.parse_args()
 scan=read(a.scan);verified=read(a.verified);old=read('app/data/etao.json')
 if not scan.get('complete') or scan.get('errors') or not verified.get('complete') or verified['hash']!=scan['finalizedHash']:raise ValueError('Verification incomplete or cutoff mismatch')
 if verified['fromBlock']!=review_start(old,verified['coverageMethod'] in ['indexed-discovery-chain-verified','targeted-discovery-chain-verified']):raise ValueError('Unexpected archive baseline')
 expected={(r['block'],r['event']['extrinsic_idx'],r['event']['attributes']['netuid']) for r in scan['events'] if r['event']['event_id'] in ['SubnetEmissionWeightsSet','SubnetGammaEmissionSet']}
 actual={(r['block'],r['extrinsic'],r['netuid']) for r in verified['changes']}
 if actual!=expected:raise ValueError('Missing verified transactions')
 for row in verified['changes']:
  row['evidence']='/'+a.evidence.removeprefix('public/')
  for side in ['before','after']:
   if sum(map(int,row[side]))+sum(int(g['weight']) for g in row.get(side+'Gamma',[]))!=2**64-1:raise ValueError('Invalid history total')
 changes={(r['block'],r['extrinsic'],r['netuid']):r for r in old['changes']}
 changes.update({(r['block'],r['extrinsic'],r['netuid']):r for r in verified['changes']})
 gamma={k:[{'netuid':n,'weight':str(w)} for n,w in rows] for k,rows in scan['gammaShares'].items()}
 for n,w in scan['weights'].items():
  if sum(map(int,w))+sum(int(g['weight']) for g in gamma.get(n,[]))!=2**64-1:raise ValueError('Invalid current total')
 # Check every changed subnet's final event against current storage when registration is unchanged.
 last={}
 for r in sorted(verified['changes'],key=lambda x:(x['block'],x['extrinsic'])):last[str(r['netuid'])]=r
 for n,r in last.items():
  if verified['registrations'].get(n)==r['registrationBlock'] and (r['after']!=scan['weights'].get(n) or r['afterGamma']!=gamma.get(n,[])):raise ValueError('Latest transaction does not reconcile current storage')
 publicEvidence={**verified,'discovery':scan.get('discovery'),'runtime':scan['runtime'],'throughTime':scan['chainTime'],'source':'TaoStats event discovery, independently decoded and verified with finalized Opentensor archive events and storage'}
 if verified['coverageMethod']=='targeted-discovery-chain-verified':publicEvidence['source']='Targeted finalized storage-transition discovery and saved TaoStats references, independently decoded and verified against execution events and before/after storage. Not an exhaustive interval scan.'
 if verified['coverageMethod']=='all-block-events':
  if scan['scannedThrough']!=scan['toBlock']:raise ValueError('Full scan incomplete')
  publicEvidence.update(source='All finalized blocks scanned using execution runtime metadata. Allocation events independently checked against execution and before/after storage.',previousEvidence=old['eventReview'].get('evidence'))
  if scan.get('batches'):
   import hashlib
   next_block=scan['fromBlock']
   for segment in scan['batches']:
    if segment['fromBlock']!=next_block or segment['toBlock']<next_block or len(bytes.fromhex(segment['eventStorageSha256']))!=32:raise ValueError('Noncontiguous event batches')
    next_block=segment['toBlock']+1
   if next_block!=scan['toBlock']+1:raise ValueError('Last event batch does not match cutoff')
   publicEvidence['batchManifestSha256']=hashlib.sha256(json.dumps(scan['batches'],sort_keys=True,separators=(',',':')).encode()).hexdigest()
 save(a.evidence,publicEvidence)
 out={**old,'checkedAt':verified['checkedAt'],'block':scan['toBlock'],'hash':scan['finalizedHash'],'chainTime':scan['chainTime'],'runtime':scan['runtime'],'weights':scan['weights'],'gamma':gamma,'names':{**old['names'],**verified['names']},'changes':sorted(changes.values(),key=lambda x:(x['block'],x['extrinsic'],x['netuid']))}
 if verified['coverageMethod']=='indexed-discovery-chain-verified':
  out['indexedReview']={'checkedAt':verified['checkedAt'],'throughTime':scan['chainTime'],'fromBlock':scan['fromBlock'],'toBlock':scan['toBlock'],'eventCount':len(scan['events']),'transactionCount':len(verified['changes']),'evidence':'/'+a.evidence.removeprefix('public/')}
 elif verified['coverageMethod']=='targeted-discovery-chain-verified':
  # Exact transactions are verified, but endpoint differences cannot exclude reversed changes.
  # Preserve both existing coverage cursors and never report this as a complete index scan.
  out['targetedReview']={'checkedAt':verified['checkedAt'],'snapshotBlock':scan['toBlock'],'transactionCount':len(verified['changes']),'evidence':'/'+a.evidence.removeprefix('public/'),'coverage':'Exact listed transactions only. Intervening or reversed changes may remain undiscovered.'}
 else:
  if scan['scannedThrough']!=scan['toBlock']:raise ValueError('Full scan incomplete')
  included=[r for r in out['changes'] if scan['fromBlock']<=r['block']<=scan['toBlock']]
  if len(included)!=len(actual):raise ValueError('Full review and prior allocation history disagree')
  out['eventReview']={**old['eventReview'],'toBlock':scan['toBlock'],'finalizedHash':scan['finalizedHash'],'checkedAt':verified['checkedAt'],'throughTime':scan['chainTime'],'eventCount':sum(1 for r in out['changes'] if old['eventReview']['fromBlock']<=r['block']<=scan['toBlock']),'evidence':'/'+a.evidence.removeprefix('public/')}
  # The contiguous review can lag indexed discovery. Keep the newer snapshot and row evidence.
  if scan['toBlock']<old['block']:
   for key in ('block','hash','chainTime','runtime','checkedAt','weights','gamma','names'):out[key]=old[key]
   prior={(r['block'],r['extrinsic'],r['netuid']):r for r in old['changes']}
   for row in included:
    prev=prior.get((row['block'],row['extrinsic'],row['netuid']))
    if prev:
     if any(row.get(k)!=prev.get(k) for k in ('hash','name','registrationBlock','before','after','beforeGamma','afterGamma')):raise ValueError('Conflicting indexed evidence')
     if prev.get('evidence'):row['evidence']=prev['evidence']
 save('app/data/etao.json',out);print('Merged',len(verified['changes']),'transactions; total',len(out['changes']),'method',verified['coverageMethod'])

if __name__=='__main__':main()
