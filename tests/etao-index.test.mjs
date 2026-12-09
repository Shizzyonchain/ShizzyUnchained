import test from 'node:test';
import assert from 'node:assert/strict';
import {validatePage} from '../scripts/collect-etao-index.mjs';
const name='SubnetEmissionWeightsSet';
const payload=()=>({pagination:{current_page:1,total_items:1,total_pages:1,next_page:null},data:[{id:'123-0004',block_number:123,index:4,pallet:'SubtensorModule',name}]});
test('allocation discovery rejects wrong ranges, identities, duplicates and changing totals',()=>{
  assert.equal(validatePage(payload(),name,1,120,130,undefined,new Set()).total,1);
  assert.throws(()=>validatePage(payload(),name,1,124,130,undefined,new Set()));
  assert.throws(()=>validatePage(payload(),name,1,120,130,2,new Set()));
  assert.throws(()=>validatePage(payload(),name,1,120,130,undefined,new Set(['123-0004'])));
  const p=payload();p.data[0].name='Other';assert.throws(()=>validatePage(p,name,1,120,130,undefined,new Set()));
});
