import test from 'node:test';
import assert from 'node:assert/strict';
import {historyCheck} from '../scripts/check-etao-history.mjs';
test('a complete scan past the index supplies the verified history time',()=>{
 const now=Date.parse('2027-01-01T16:05:00Z');
 const full={toBlock:9850107,throughTime:now-180000};
 const r=historyCheck({eventReview:full,indexedReview:{toBlock:9849508,throughTime:now-86400001}},now);
 assert.equal(r.status,'RECENTLY_REVIEWED');
 assert.equal(r.reviewedThrough,'2027-01-01T16:02:00.000Z');
 assert.equal(r.nextIndexedReviewBlock,9850108);
 assert.equal(r.indexedThrough,9849508);
});
test('morning history check ignores a fresh snapshot over an old archive',()=>{
 const now=Date.parse('2026-12-01T14:00:00Z');
 const r=historyCheck({checkedAt:new Date(now).toISOString(),eventReview:{toBlock:100,checkedAt:'2026-11-15T14:00:00Z'}},now);
 assert.equal(r.status,'REPAIR_REQUIRED');assert.equal(r.nextFullScanBlock,101);assert.equal(r.newsIndependent,true);
});
test('indexed transaction recovery retains the full-scan gap',()=>{
 const now=Date.parse('2026-12-01T14:00:00Z');
 const r=historyCheck({eventReview:{toBlock:100,checkedAt:'2026-11-15T14:00:00Z'},indexedReview:{toBlock:200,throughTime:now-60000}},now);
 assert.equal(r.status,'RECENTLY_REVIEWED');assert.equal(r.fullScanThrough,100);assert.equal(r.indexedThrough,200);assert.equal(r.nextFullScanBlock,101);assert.equal(r.nextIndexedReviewBlock,201);
});
