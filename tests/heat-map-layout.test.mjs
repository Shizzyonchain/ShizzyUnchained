import {test} from "node:test";
import assert from "node:assert/strict";
import {heatMapLayout,labelWidth,labelHeight} from "../app/lib/heat-map-layout.ts";

test("every subnet gets two full lines in a fully packed map at any screen size",()=>{
  for(const n of [1,3,128,141,181]) for (const width of [240,264,288,329,330,390,630,741,920,1130,1450,1512]) {
    const {boxes,height}=heatMapLayout(Array.from({length:n},(_,i)=>1000000/((i+1)**3)),width);
    assert.equal(boxes.length,n);
    assert.equal(boxes.reduce((a,b)=>a+b.width*b.height,0),width*height);
    boxes.forEach((a,i)=>{
      assert.ok(a.width>=labelWidth && a.height>=labelHeight);
      assert.ok(a.left>=0 && a.top>=0 && a.left+a.width<=width && a.top+a.height<=height);
      for(const b of boxes.slice(i+1)) assert.ok(a.left>=b.left+b.width || b.left>=a.left+a.width || a.top>=b.top+b.height || b.top>=a.top+a.height);
    });
  }
});
