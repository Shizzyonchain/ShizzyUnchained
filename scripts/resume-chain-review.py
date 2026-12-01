"""Resume a pinned chain scan with bounded transport retries, never skip a range.

Run separately from news production. Unknown schema failures need review, not retry.
"""
import argparse,json,subprocess,sys,time
from pathlib import Path

def main():
 p=argparse.ArgumentParser();p.add_argument('--output',required=True);p.add_argument('--from-block',type=int,required=True);p.add_argument('--to-block',type=int);a=p.parse_args()
 command=[sys.executable,str(Path(__file__).with_name('review-chain-news.py')),'--from-block',str(a.from_block),'--output',a.output]
 if a.to_block:command+=['--to-block',str(a.to_block)]
 for attempt in range(3):
  result=subprocess.run(command)
  if result.returncode==0:return
  state=json.loads(Path(a.output).read_text()) if Path(a.output).exists() else {}
  errors=state.get('errors',[])
  if any('schema' in e.get('reason','').lower() or 'Execution runtime mismatch' in e.get('reason','') for e in errors):
   raise SystemExit('Schema review required. Preserve checkpoint and use independently verified indexed recovery; do not mark the repair complete.')
  if attempt<2:time.sleep(60)
 raise SystemExit('Archive still unavailable after bounded retries. Preserve checkpoint, execute indexed recovery and retain a dated open repair receipt. News must continue independently.')

if __name__=='__main__':main()
