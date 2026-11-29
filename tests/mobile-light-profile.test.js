import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {selectKingdomQualityProfile,calculateKingdomPixelRatio} from "../scripts/kingdom-quality.js";
const mid={deviceMemory:6,hardwareConcurrency:8,maxTextureSize:4096,viewportWidth:390};
const strong={deviceMemory:8,hardwareConcurrency:8,maxTextureSize:8192,viewportWidth:390};
test("automatic mobile starts lighter without changing desktop or manually selected safe tiers",()=>{
 for(const [device,desktopTier,mobileTier] of [[mid,"balanced","low"],[strong,"high","balanced"]]){
  assert.equal(selectKingdomQualityProfile(device).tier,desktopTier);
  const mobile=selectKingdomQualityProfile({...device,mobilePerformanceMode:true});
  assert.equal(mobile.tier,mobileTier);
  assert.equal(mobile.shadows,false);
  assert.ok(mobile.pixelRatioCap<selectKingdomQualityProfile(device).pixelRatioCap);
  assert.ok(calculateKingdomPixelRatio({width:390,height:740,devicePixelRatio:3,profile:mobile})<=mobile.pixelRatioCap);
 }
 assert.equal(selectKingdomQualityProfile({...strong,mobilePerformanceMode:true,preferredTier:"high"}).tier,"high");
 assert.equal(selectKingdomQualityProfile({...mid,mobilePerformanceMode:true,preferredTier:"balanced"}).tier,"balanced");
 assert.equal(selectKingdomQualityProfile({...strong,mobilePerformanceMode:true,preferredTier:"high",saveData:true}).tier,"low");
});
test("city and world pass touch-first policy; world binds actual shadow work to the budget",async()=>{
 const [city,map]=await Promise.all(["scripts/kingdom-3d.js","world-map-3d.js"].map(p=>readFile(new URL("../"+p,import.meta.url),"utf8")));
 assert.ok(city.includes('mobilePerformanceMode: window.matchMedia?.("(pointer: coarse)")?.matches === true'));
 assert.ok(map.includes('const mobilePerformanceMode = window.matchMedia?.("(pointer: coarse)")?.matches === true'));
 assert.ok(map.includes('preferredTier:preference,mobilePerformanceMode'));
 assert.ok(map.includes('antialias: quality === "high"'));
 assert.ok(map.includes('worldSunLight.castShadow = renderer.shadowMap.enabled'));
});


test("unchanged static world refreshes skip GPU drawing while preserving HTML projection",async()=>{
 const map=await readFile(new URL("../world-map-3d.js",import.meta.url),"utf8");
 const state=map.slice(map.indexOf("function setWorldState("),map.indexOf("function resize()"));
 assert.ok(state.includes("homeVisibilityChanged"));
 assert.ok(state.includes("else if(sceneChanged||activeMarches.length)draw()"));
 assert.match(state,/staticFramesSkipped\+\+;\s*projectTerritories\(\)/);
 assert.ok(map.includes("staticFramesSkipped,"));
});
