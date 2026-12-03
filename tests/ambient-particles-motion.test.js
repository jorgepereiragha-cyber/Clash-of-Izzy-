import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";

const source=await readFile(new URL("../scripts/ambient-particles.js",import.meta.url),"utf8");
function mount({ reduced=false, saveData=false }={}){
 const frames=new Map(),motionListeners=new Set(),docListeners=new Map(),windowListeners=new Map();
 let painted=0,cleared=0,mounted=0,removed=0,nextFrame=0;
 const context={setTransform(){},clearRect(){cleared++},beginPath(){},arc(){},fill(){painted++}};
 const canvas={setAttribute(){},getContext:()=>context,remove(){removed++}};
 const city={querySelector:()=>null,append(){mounted++},getBoundingClientRect:()=>({width:360,height:260})};
 const media={matches:reduced,addEventListener(_type,cb){motionListeners.add(cb)},removeEventListener(_type,cb){motionListeners.delete(cb)}};
 const window={matchMedia:q=>q.includes("prefers-reduced-motion")?media:{matches:true},devicePixelRatio:1,
  requestAnimationFrame(fn){const id=++nextFrame;frames.set(id,fn);return id},
  cancelAnimationFrame(id){frames.delete(id)},
  addEventListener(type,cb){windowListeners.set(type,cb)},removeEventListener(type){windowListeners.delete(type)}
 };
 const document={hidden:false,getElementById:()=>city,createElement:()=>canvas,
  addEventListener(type,cb){docListeners.set(type,cb)},removeEventListener(type){docListeners.delete(type)}
 };
 runInNewContext(source,{window,document,navigator:{deviceMemory:4,connection:{saveData}}});
 return {frames,motionListeners,document,windowListeners,docListeners,painted:()=>painted,cleared:()=>cleared,mounted:()=>mounted,removed:()=>removed,
   setReduced(value){media.matches=value;for(const cb of motionListeners)cb()},
   tick(timestamp){const [id,fn]=frames.entries().next().value;frames.delete(id);fn(timestamp)}
 };
}
test("effects honor motion changes without refresh and stay stopped while hidden",()=>{
 const a=mount();
 assert.equal(a.frames.size,1);
 a.tick(40);assert.ok(a.painted()>0);
 const cleared=a.cleared();
 a.setReduced(true);
 assert.equal(a.frames.size,0);
 assert.ok(a.cleared()>cleared);
 a.docListeners.get("visibilitychange")();
 assert.equal(a.frames.size,0);
 a.document.hidden=true;
 a.setReduced(false);
 assert.equal(a.frames.size,0);
 a.document.hidden=false;
 a.docListeners.get("visibilitychange")();
 assert.equal(a.frames.size,1);
 a.setReduced(false);
 assert.equal(a.frames.size,1);
 a.windowListeners.get("pagehide")({persisted:false});
 assert.equal(a.frames.size,0);
 assert.equal(a.motionListeners.size,0);
 assert.equal(a.removed(),1);
});
test("reduced motion or data saving on first load allocate no effects layer",()=>{
 for(const setting of [{reduced:true},{saveData:true}]){
  const a=mount(setting);assert.equal(a.mounted(),0);assert.equal(a.frames.size,0);
 }
});
