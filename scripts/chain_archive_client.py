"""Read-only archive client with bounded backoff and durable SCALE metadata cache."""
import json,time
from pathlib import Path
from substrateinterface import SubstrateInterface
from scalecodec.base import ScaleBytes

class ArchiveClient(SubstrateInterface):
 def __init__(self,*args,metadata_directory=None,**kwargs):
  self.metadata_directory=Path(metadata_directory) if metadata_directory else None
  super().__init__(*args,**kwargs)
 def rpc_request(self,method,params=None,result_handler=None):
  for attempt in range(3):
   try:return super().rpc_request(method,params,result_handler)
   except Exception as error:
    transient=any(s in str(error).lower() for s in ['timeout','timed out','rate limit','budget_exhausted','connection'])
    if not transient or attempt==2:raise
    print('Archive request delayed; retry',attempt+1,flush=True);time.sleep(30*(attempt+1))
 def get_block_metadata(self,block_hash=None,decode=True):
  path=self.metadata_directory/f'metadata-scale-{self.runtime_version}.json' if self.metadata_directory and self.runtime_version else None
  if path and path.exists():response=json.loads(path.read_text())
  else:
   response=super().get_block_metadata(block_hash,decode=False)
   if path and response.get('result'):
    path.parent.mkdir(parents=True,exist_ok=True);path.write_text(json.dumps(response),encoding='utf-8')
  if response.get('result') and decode:
   value=self.runtime_config.create_scale_object('MetadataVersioned',data=ScaleBytes(response['result']));value.decode();return value
  return response
