import sys,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from chain_runtime_layout import normalized_type,signature,validate_layout,review_start

class RuntimeLayoutTests(unittest.TestCase):
 def test_indexed_recovery_resumes_without_skipping_full_scan_gap(self):
  a={'eventReview':{'toBlock':100},'indexedReview':{'toBlock':200}}
  self.assertEqual(review_start(a,True),201);self.assertEqual(review_start(a),101)
  self.assertEqual(review_start({'eventReview':{'toBlock':100}},True),101)
 def test_type_ids_are_not_schema(self):
  a={1:{'type':{'def':{'primitive':'u64'}}}}
  b={900:{'type':{'def':{'primitive':'u64'}}}}
  self.assertEqual(normalized_type(a,1),normalized_type(b,900))
 def test_changed_target_field_fails_closed(self):
  d={'pallet':'SubtensorModule','palletIndex':7,'event':{'name':'SubnetEmissionWeightsSet','index':3},'shape':[['netuid','u16']]}
  baseline={'layouts':[signature([d])]}
  validate_layout([dict(d,palletIndex=8,event=dict(d['event'],index=4))],baseline)
  with self.assertRaises(ValueError):validate_layout([dict(d,shape=[['netuid','u32']])],baseline)
 def test_unknown_recursive_types_rejected(self):
  with self.assertRaises(ValueError):normalized_type({1:{'type':{'def':{'sequence':{'type':1}}}}},1)

if __name__=='__main__':unittest.main()
