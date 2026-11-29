import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {selectAssetDecoderWorkerLimit} from "../scripts/kingdom-quality.js";
import {fitScannedMaterialSize} from "../scripts/city-scanned-materials.js";
test("mobile decoders have a conservative per-pool CPU budget",()=>{
 for(const tier of ["low","balanced","high"])for(const cores of [undefined,0,2,4,6,NaN,Infinity])assert.equal(selectAssetDecoderWorkerLimit({tier},cores),1);
 assert.equal(selectAssetDecoderWorkerLimit({tier:"balanced"},12),1);
 assert.equal(selectAssetDecoderWorkerLimit({tier:"high"},8),2);
});
test("scanned textures preserve aspect ratio and never exceed either axis budget",()=>{
 assert.deepEqual(fitScannedMaterialSize(2048,1024,512),{width:512,height:256});
 assert.deepEqual(fitScannedMaterialSize(1024,2048,256),{width:128,height:256});
 assert.deepEqual(fitScannedMaterialSize(128,64,512),{width:128,height:64});
 assert.deepEqual(fitScannedMaterialSize(1,100000,256),{width:1,height:256});
 assert.throws(()=>fitScannedMaterialSize(0,512,256),RangeError);
});
test("production city applies both decoder limits and the scanned texture bound",async()=>{
 const source=await readFile(new URL("../scripts/kingdom-3d.js",import.meta.url),"utf8");
 assert.match(source,/ktx2\.setWorkerLimit\(decoderWorkerLimit\)/);
 assert.match(source,/draco\.setWorkerLimit\(decoderWorkerLimit\)/);
 assert.match(source,/fitScannedMaterialSize\(image\.width,image\.height,resolution\)/);
 assert.match(source,/canvas\.width=size\.width/);
 assert.match(source,/canvas\.height=size\.height/);
});
