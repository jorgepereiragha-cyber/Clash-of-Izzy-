import test from "node:test";
import assert from "node:assert/strict";
import {parseGfxSummary,parseBatteryTemperature,assertPhysical,assertSamePid} from "../scripts/android-physical-evidence.mjs";

test("parses Android UI counters without inventing missing values",()=>{
  assert.deepEqual(parseGfxSummary("Total frames rendered: 150\nJanky frames: 3 (2%)\n50th percentile: 12ms\n95th percentile: 32ms\n99th percentile: 67ms"),{frames:150,jankyFrames:3,p50Ms:12,p95Ms:32,p99Ms:67});
  assert.deepEqual(parseGfxSummary("No data"),{frames:null,jankyFrames:null,p50Ms:null,p95Ms:null,p99Ms:null});
});
test("rejects emulator indicators and missing device model",()=>{
  for(const args of [["1","","Phone","qcom"],["","1","Phone","qcom"],["","","sdk_gphone64_arm64","qcom"],["","","","qcom"],["0","","Phone","ranchu"],["0","","Phone",""],["0","","Phone","cuttlefish"]])assert.throws(()=>assertPhysical(...args));
  assert.doesNotThrow(()=>assertPhysical("0","","SM-G990E","qcom"));
});
test("rejects missing, restarted or ambiguous package processes",()=>{
  assert.doesNotThrow(()=>assertSamePid("123","123"));
  for(const pair of [["123","456"],["123",""],["",""],["123 456","123 456"]])assert.throws(()=>assertSamePid(...pair));
});

test("parses battery temperature in tenths of a degree without inventing data",()=>{
  assert.equal(parseBatteryTemperature("Current Battery Service state:\n  temperature: 387\n  voltage: 4200"),38.7);
  assert.equal(parseBatteryTemperature("temperature: -50"),-5);
  for(const raw of ["","temperature: unknown","temperature: 9999","temperature: 38.7","other_temperature: 390"])assert.equal(parseBatteryTemperature(raw),null);
});
