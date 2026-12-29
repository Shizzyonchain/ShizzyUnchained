import test from 'node:test';
import assert from 'node:assert/strict';
import {allocationChanges,decodeEmission,decodeGammaEmission,emissionPercent,emissionHistoryIsStale,mergeEmissionChanges,observationIsResolved} from '../app/lib/etao.ts';
import fs from 'node:fs';
const seed=JSON.parse(fs.readFileSync(new URL('../app/data/etao.json',import.meta.url)));
test('change cards summarize visible gains and losses without rounding noise',()=>{
 const {shares,summary}=allocationChanges({
   before:['0','0','5674218477073058076','6685100052312341505','6087425544324152034'],
   after:['0','0','6087425544324152032','6271892985061247549','6087425544324152034']
 });
 assert.equal(summary,'More for the owner. Less for validators and stakers.');
 assert.deepEqual(shares.map(row=>row.direction),[0,0,1,-1,0]);
 assert.equal(shares[2].from,'30.76%');
 assert.equal(shares[2].to,'33.00%');
 const rounded=allocationChanges({
   before:['0','0','5674218477073058076','6685100052312341505','6087425544324152034'],
   after:['0','0','5674218477073058077','6685100052312341504','6087425544324152034']
 });
 assert.ok(rounded.shares.every(row=>row.direction===0));
 assert.match(rounded.summary,/rounded/);
});
test('a Gamma change can move a share between subnets without changing the other shares',()=>{
 const weights=['0','0','0','0','0'];
 const weight='18446744073709551615';
 const {gamma,summary}=allocationChanges({before:weights,after:weights,beforeGamma:[{netuid:12,weight}],afterGamma:[{netuid:15,weight}]});
 assert.equal(summary,'More for Gamma services from SN15. Less for Gamma services from SN12.');
 assert.deepEqual(gamma.map(row=>row.direction),[-1,1]);
});
test('SCALE emission vectors preserve u64 precision and reject incomplete totals',()=>{
 const weights=['0','0','3320413933267719290','3320413933267719290','11805916207174113035'];const bytes=Buffer.alloc(41);bytes[0]=20;weights.forEach((v,i)=>bytes.writeBigUInt64LE(BigInt(v),1+i*8));
 assert.deepEqual(decodeEmission('0x'+bytes.toString('hex')),weights);
 assert.equal(emissionPercent(weights[4]),'64.00%');
 bytes.writeBigUInt64LE(0n,17);assert.throws(()=>decodeEmission(bytes.toString('hex')));
 assert.throws(()=>decodeEmission('0x00'));
});
test('audited history contains unique transactions with reconciled before and after vectors',()=>{
 assert.ok(seed.changes.length >= 9);
 assert.equal(new Set(seed.changes.map(r=>`${r.block}-${r.extrinsic}-${r.netuid}`)).size,seed.changes.length);
 for(const row of seed.changes)for(const side of ['before','after'])assert.equal(row[side].reduce((s,v)=>s+BigInt(v),0n)+(row[side+'Gamma']??[]).reduce((s,v)=>s+BigInt(v.weight),0n),18446744073709551615n);
 assert.ok(Object.keys(seed.weights).length>=128);
});

test('snapshot refresh cannot hide overdue history',()=>{
 const now=Date.parse('2026-12-01T15:00:00Z');
 assert.equal(emissionHistoryIsStale('2026-11-15T15:00:00Z',now),true);
 assert.equal(emissionHistoryIsStale(now-60_000,now),false);
 assert.equal(emissionHistoryIsStale(undefined,now),true);
 assert.equal(emissionHistoryIsStale(now+1,now),true);
});
test('multi-subnet transactions survive cache merge and reviewed records win',()=>{
 const a={block:1,extrinsic:2,netuid:3},b={...a,netuid:4},reviewed={...a,name:'Historical name'};
 assert.deepEqual(mergeEmissionChanges([a,b],[reviewed]),[reviewed,b]);
});
test('equal base weights cannot clear an unresolved Gamma recipient change',()=>{
 const row={netuid:3,fromBlock:1,toBlock:5,after:['1'],afterGamma:[{netuid:51,weight:'2'}]};
 assert.equal(observationIsResolved(row,[{netuid:3,block:4,after:['1'],afterGamma:[{netuid:80,weight:'2'}]}]),false);
 assert.equal(observationIsResolved(row,[{netuid:3,block:4,after:['1'],afterGamma:[{netuid:51,weight:'2'}]}]),true);
});


test('Gamma allocations reconcile separately with the five base weights',()=>{
 const gamma=decodeGammaEmission('0x043300cccccccccccccc0c');
 assert.deepEqual(gamma,[{netuid:51,weight:'922337203685477580'}]);
 const weights=['0','0','3320413933267719290','7563165070220916162','6640827866535438583'];
 const bytes=Buffer.alloc(41);bytes[0]=20;weights.forEach((v,i)=>bytes.writeBigUInt64LE(BigInt(v),1+i*8));
 assert.deepEqual(decodeEmission('0x'+bytes.toString('hex'),gamma),weights);
 assert.throws(()=>decodeEmission('0x'+bytes.toString('hex')));
 assert.throws(()=>decodeEmission('0x'+bytes.toString('hex'),[{netuid:51,weight:'1'}]));
 assert.deepEqual(decodeGammaEmission('0x00'),[]);
 for(const invalid of ['0x043300','0x00ff','0x01','0xzz','0x083300cccccccccccccc0c3300cccccccccccccc0c'])assert.throws(()=>decodeGammaEmission(invalid));
});
