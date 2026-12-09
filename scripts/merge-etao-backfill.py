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
  out['eventReview']={**old['eventReview'],'toBlock':scan['toBlock'],'finalizedHash':scan['finalizedHash'],'checkedAt':verified['checkedAt'],'throughTime':scan['chainTime'],'eventCount':sum(1 for r in out['changes'] if r['block']>=old['eventReview']['fromBlock']),'evidence':'/'+a.evidence.removeprefix('public/')}
 save('app/data/etao.json',out);print('Merged',len(verified['changes']),'transactions; total',len(out['changes']),'method',verified['coverageMethod'])

if __name__=='__main__':main()
