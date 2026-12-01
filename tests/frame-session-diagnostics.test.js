import test from "node:test";
import assert from "node:assert/strict";
import { createFrameSessionSampler } from "../scripts/kingdom-quality.js";
test("frame session preserves worst 10s window and absolute stall across animation pauses", () => {
 const s = createFrameSessionSampler();
 assert.equal(s.snapshot().averageFps,null);
 for(let i=0;i<600;i++) s.record(1000/60);
 s.record(200); // visible stall; counted even when P95 would hide it
 for(let i=0;i<300;i++) s.record(34);
 s.breakWindow();
 const r=s.snapshot();
 assert.ok(r.completedWindows>=1);
 assert.equal(r.maxFrameMs,200);
 assert.equal(r.worstWindowP95Ms,34);
 assert.ok(r.averageFps>0);
 assert.equal(r.invalidWindows,0);
});
test("incomplete and invalid windows are not represented as complete",()=>{
 const s=createFrameSessionSampler();
 s.record(NaN);s.record(-1);
 for(let i=0;i<100;i++)s.record(16);
 s.breakWindow();
 assert.equal(s.snapshot().completedWindows,0);
 assert.equal(s.snapshot().maxFrameMs,16);
 assert.equal(s.snapshot().frames,100);
 for(let i=0;i<10000;i++)s.record(1);
 assert.equal(s.snapshot().invalidWindows,1);
 assert.equal(s.snapshot().worstWindowP95Ms,null);
});
