import test from "node:test";
import assert from "node:assert/strict";
import {createAdaptivePixelScaleController} from "../scripts/kingdom-quality.js";

test("mixed visible frame workload lowers adaptive resolution even with a fast median",()=>{
 const controller=createAdaptivePixelScaleController();
 for(let i=0;i<54;i++)assert.equal(controller.observe(16),false);
 for(let i=0;i<35;i++)assert.equal(controller.observe(100),false);
 assert.equal(controller.observe(100),true);
 assert.equal(controller.scale,.9);
});

test("isolated slow frames do not force a quality reduction",()=>{
 const controller=createAdaptivePixelScaleController();
 for(let i=0;i<89;i++)assert.equal(controller.observe(16),false);
 assert.equal(controller.observe(100),false);
 assert.equal(controller.scale,1);
});

test("background gaps reset evidence and recovery stays gradual",()=>{
 const controller=createAdaptivePixelScaleController();
 for(let i=0;i<89;i++)controller.observe(100);
 assert.equal(controller.observe(1000),false);
 assert.equal(controller.scale,1);
 for(let i=0;i<90;i++)controller.observe(35);
 assert.equal(controller.scale,.9);
 for(let i=0;i<269;i++)assert.equal(controller.observe(16),false);
 assert.equal(controller.observe(16),true);
 assert.equal(controller.scale,.95);
});
