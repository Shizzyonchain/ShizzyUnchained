"""Resumable finalized eTAO/burn scan using each block's execution runtime.

No visitor RPC. Unknown target schemas fail closed; runtime changes alone do not.
"""
import argparse, json, os
from datetime import datetime, timezone
from pathlib import Path
import websocket
from scalecodec.base import ScaleBytes
from substrateinterface import SubstrateInterface
from chain_runtime_layout import layout, signature, validate_layout, digest

TARGETS={('SubtensorModule',n) for n in ['SubnetEmissionWeightsSet','SubnetGammaEmissionSet','AlphaBurned','AddStakeBurn','AlphaRecycled','GammaMinted','NetworkAdded','NetworkDissolveCleanupCompleted']}
TARGETS.add(('Balances','Burned'))
EVENT_KEY='0x26aa394eea5630e07c48ae0c9558cef780d41e5e16056765bc8461851072c9d7'

def rpc_batch(socket,method,params):
    socket.send(json.dumps([dict(jsonrpc='2.0',id=i,method=method,params=p) for i,p in enumerate(params)]))
    rows=json.loads(socket.recv())
    if not isinstance(rows,list) or len(rows)!=len(params) or {x.get('id') for x in rows}!=set(range(len(params))) or any('error' in x or 'result' not in x for x in rows):
        raise ValueError('Incomplete or failed RPC batch')
    return [x['result'] for x in sorted(rows,key=lambda x:x['id'])]

def save(path,data):
    tmp=path.with_suffix('.tmp');tmp.write_text(json.dumps(data,indent=2,default=str),encoding='utf-8');tmp.replace(path)

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--from-block',type=int,required=True);p.add_argument('--to-block',type=int)
    p.add_argument('--output',required=True);p.add_argument('--batch-size',type=int,default=40)
    args=p.parse_args()
    if not 1<=args.batch_size<=99:raise ValueError('Batch size must leave room for the parent hash within the 100-call RPC limit')
    if Path('.env.local').exists():
        for line in Path('.env.local').read_text(encoding='utf-8-sig').splitlines():
            if line.startswith('ETAO_RPC_URL='):os.environ.setdefault('ETAO_RPC_URL',line.split('=',1)[1].strip().strip('"\''))
    endpoint=os.environ.get('ETAO_RPC_URL') or 'wss://archive.chain.opentensor.ai:443'
    chain=SubstrateInterface(url=endpoint,ws_options={'timeout':60})
    output=Path(args.output);output.parent.mkdir(parents=True,exist_ok=True)
    approved=json.loads(Path(__file__).with_name('chain-event-schema.json').read_text())
    final=chain.get_chain_finalised_head();finalized=chain.get_block_number(final)
    out=json.loads(output.read_text()) if output.exists() else None
    end=out['toBlock'] if out else (args.to_block or finalized)
    if args.from_block<2 or not args.from_block<=end<=finalized:raise ValueError('Invalid finalized range')
    head=chain.get_block_hash(end)
    if out:
        if out['fromBlock']!=args.from_block or out['finalizedHash']!=head or (args.to_block and end!=args.to_block) or out.get('schemaSha256')!=digest(approved):raise ValueError('Resume range/schema mismatch')
        if out.get('complete'):print('Already complete',end);return
        out.setdefault('priorErrors',[]).extend(out.get('errors',[]));out['errors']=[]
    else:
        out=dict(checkedAt=datetime.now(timezone.utc).isoformat(),fromBlock=args.from_block,toBlock=end,finalizedHash=head,scannedThrough=args.from_block-1,events=[],errors=[],runtimeLayouts=[],schemaSha256=digest(approved),source='Configured chain RPC' if os.environ.get('ETAO_RPC_URL') else 'Opentensor archive RPC',metadataReview='Every block execution runtime read at parent hash. Per-runtime portable metadata used for decoding; target field schemas validated against reviewed baseline. Raw event storage hashed per batch. No snapshot-only zero-event claims.')
    contexts={}
    def context(h,version):
        if version not in contexts:
            q=SubstrateInterface(url=endpoint,ws_options={'timeout':60});q.init_runtime(block_hash=h)
            if q.runtime_version!=version:raise ValueError('Execution runtime mismatch')
            m=q.metadata.value[1]['V14'];defs,event_type=layout(m,TARGETS);validate_layout(defs,approved)
            needles=[bytes([d['palletIndex'],d['event']['index']]) for d in defs]
            contexts[version]=(q,needles,event_type)
            record=dict(runtime=version,metadataSha256=digest(m),firstExecutionHash=h,definitions=defs)
            if not any(r['runtime']==version and r['metadataSha256']==record['metadataSha256'] for r in out['runtimeLayouts']):out['runtimeLayouts'].append(record)
            save(output.with_name(f'metadata-{version}.json'),m)
            print('VALIDATED RUNTIME',version,flush=True)
        return contexts[version]
    for number,expected in [(9505951,'SubnetEmissionWeightsSet'),(9354416,'AlphaBurned')]:
        values=[x.value.get('event',x.value) for x in chain.get_events(block_hash=chain.get_block_hash(number))]
        if not any(x['event_id']==expected for x in values):raise ValueError('Historical decoding control failed')
    socket=websocket.create_connection(endpoint,timeout=60)
    start_at=out['scannedThrough']+1
    try:
        for start in range(start_at,end+1,args.batch_size):
            numbers=list(range(start,min(start+args.batch_size,end+1)));batch_events=[]
            try:
                all_hashes=rpc_batch(socket,'chain_getBlockHash',[[n] for n in [start-1,*numbers]])
                hashes=all_hashes[1:];versions=rpc_batch(socket,'state_getRuntimeVersion',[[h] for h in all_hashes[:-1]])
                raw=rpc_batch(socket,'state_getStorage',[[EVENT_KEY,h] for h in hashes])
                for number,h,encoded,v in zip(numbers,hashes,raw,versions):
                    q,needles,event_type=context(h,v['specVersion'])
                    if not encoded:raise ValueError('Missing event storage')
                    if not any(needle in bytes.fromhex(encoded[2:]) for needle in needles):continue
                    rows=q.runtime_config.create_scale_object(f'scale_info::{event_type}',data=ScaleBytes(encoded),metadata=q.metadata).decode()
                    targets=[(i,e) for i,e in enumerate(rows) if (e['module_id'],e['event_id']) in TARGETS]
                    if targets:
                        stamp=chain.query('Timestamp','Now',block_hash=h).value
                        for index,e in targets:batch_events.append(dict(block=number,hash=h,runtime=v['specVersion'],timestamp=stamp,eventIndex=index,event=e,sameExtrinsicEvents=[x for x in rows if x['extrinsic_idx']==e['extrinsic_idx']]))
                out['events'].extend(batch_events);out['scannedThrough']=numbers[-1]
                out.setdefault('batches',[]).append(dict(fromBlock=start,toBlock=numbers[-1],eventStorageSha256=digest(raw)))
                save(output,out)
                print('SCANNED',out['scannedThrough'],'OF',end,'TARGET EVENTS',len(out['events']),flush=True)
            except Exception as error:
                out['errors'].append(dict(start=start,end=numbers[-1],error=type(error).__name__,reason=str(error) if isinstance(error,ValueError) else 'RPC or decoding failure; endpoint omitted'))
                save(output,out);raise
        chain.init_runtime(block_hash=head)
        out.update(runtime=chain.runtime_version,chainTime=chain.query('Timestamp','Now',block_hash=head).value,
            weights={str(k.value):[str(n) for n in v.value] for k,v in chain.query_map('SubtensorModule','SubnetEmissionWeights',block_hash=head,page_size=256)},
            gammaShares={str(k.value):v.value for k,v in chain.query_map('SubtensorModule','SubnetGammaEmission',block_hash=head,page_size=256)},
            completedAt=datetime.now(timezone.utc).isoformat(),complete=True)
        save(output,out);print('DONE',end,len(out['events']),flush=True)
    finally:
        socket.close();chain.close()
        for q,_,_ in contexts.values():q.close()

if __name__=='__main__':main()
