import test from "node:test";
import assert from "node:assert/strict";
import {parseGfxSummary,parseBatteryTemperature,parseBatteryLevel,parseDeviceMemory,parsePowerSaver,parseThermalStatus,thermalStopReason,assertPhysical,assertSamePid} from "../scripts/android-physical-evidence.mjs";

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

test("records battery percentage with scale and refuses malformed evidence",()=>{
  assert.equal(parseBatteryLevel("level: 39\nscale: 100"),39);
  assert.equal(parseBatteryLevel("level: 1\nscale: 2"),50);
  for(const s of ["","level: 39","level: 50\nscale: 0","level: 101\nscale: 100","level: -1\nscale: 100"])assert.equal(parseBatteryLevel(s),null);
});
test("reports system memory and power saving without guessing",()=>{
  assert.deepEqual(parseDeviceMemory("MemTotal: 4000000 kB\nMemAvailable: 1000000 kB"),{totalKb:4000000,availableKb:1000000});
  assert.deepEqual(parseDeviceMemory(""),{totalKb:null,availableKb:null});
  assert.equal(parsePowerSaver("1"),true);
  assert.equal(parsePowerSaver("0"),false);
  assert.equal(parsePowerSaver("null"),null);
});


test("reads only valid physical framework thermal states and rejects overridden readings",()=>{
  const dump=(status,override="false",ready="true")=>"IsStatusOverride: "+override+"\r\nThermal Status: "+status+"\r\nHAL Ready: "+ready;
  for(let i=0;i<=6;i++)assert.deepEqual(parseThermalStatus(dump(i)),{status:i,overridden:false,halReady:true});
  assert.deepEqual(parseThermalStatus(dump(0,"true")),{status:null,overridden:true,halReady:true});
  assert.deepEqual(parseThermalStatus(dump(0,"false","false")),{status:null,overridden:false,halReady:false});
  for(const raw of ["", "Thermal Status: 0", dump(7),dump("3.5"),"Permission Denial"])assert.equal(parseThermalStatus(raw).status,null);
  assert.equal(thermalStopReason(parseThermalStatus(dump(2))),null);
  assert.equal(thermalStopReason(parseThermalStatus("")),null);
  for(let i=3;i<=6;i++)assert.match(thermalStopReason(parseThermalStatus(dump(i))),/severa/);
  assert.match(thermalStopReason(parseThermalStatus(dump(0,"true"))),/simulado/);
});
