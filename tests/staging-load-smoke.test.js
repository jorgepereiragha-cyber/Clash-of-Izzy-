import test from "node:test";
import assert from "node:assert/strict";
import { percentile, runStagingLoad, validateStagingTarget } from "../scripts/staging-load-smoke.mjs";

const readyHealth = JSON.stringify({ok:true,status:"ready",checks:{database:true,session:true,schema:true},missingTables:[]});

test("staging origin allowlist rejects production, redirects and external domains", () => {
  const allowed = [
    "https://preview.clash-of-izzy.jorgepereiragha.workers.dev/",
    "https://clash-of-izzy-preview.jorgepereiragha.workers.dev/",
    "https://clash-of-izzy-beta.jorgepereiragha.workers.dev/",
    "https://staging.clashofbrazil.com/"
  ];
  for (const url of allowed) assert.equal(validateStagingTarget(url), new URL(url).origin);
  for (const url of [
    "https://clash-of-izzy.jorgepereiragha.workers.dev/",
    "https://clashofbrazil.com/",
    "https://www.clashofbrazil.com/",
    "https://preview.clash-of-izzy.jorgepereiragha.workers.dev/api/game/state",
    "https://preview.clash-of-izzy.jorgepereiragha.workers.dev/?x=1",
    "https://preview.clash-of-izzy.jorgepereiragha.workers.dev:8443/",
    "https://preview.clash-of-izzy.jorgepereiragha.workers.dev@evil.example/",
    "https://evil-preview.workers.dev/",
    "https://clash-of-izzy-preview.other-account.workers.dev/",
    "https://clash-of-izzy-preview.evil.workers.dev/",
    "http://preview.clash-of-izzy.jorgepereiragha.workers.dev/",
    "https://preview.clash-of-izzy.jorgepereiragha.workers.dev.evil.example/"
  ]) assert.throws(() => validateStagingTarget(url), { name: "Error" });
});

test("percentiles use nearest rank, with empty values handled explicitly", () => {
  assert.equal(percentile([], 95), null);
  assert.equal(percentile([30, 10, 20, 50, 40], 50), 30);
  assert.equal(percentile([30, 10, 20, 50, 40], 95), 50);
});

test("bounded probe makes 1000 GETs only to staging and summarizes success", async () => {
  const observed = [];
  let inFlight = 0;
  let peak = 0;
  const mock = async (url, opts) => {
    observed.push({ url, method: opts.method, redirect: opts.redirect });
    inFlight++;
    peak = Math.max(peak, inFlight);
    await Promise.resolve();
    inFlight--;
    return new Response(readyHealth, { status: 200 });
  };
  const result = await runStagingLoad({
    targetUrl: "https://preview.clash-of-izzy.jorgepereiragha.workers.dev/",
    requests: 1000,
    concurrency: 25,
    fetchImpl: mock
  });
  assert.equal(observed.length, 1000);
  assert.ok(observed.every(x => x.method === "GET" && x.redirect === "manual" &&
    x.url.endsWith("/api/health")));
  assert.ok(peak <= 25 && peak > 0);
  assert.equal(result.completed, 1000);
  assert.equal(result.failures, 0);
  assert.equal(result.passed, true);
  assert.equal(result.httpStatuses["200"], 1000);
});

test("rate and latency failures cause a failed acceptance without retries or writes", async () => {
  let number = 0;
  const result = await runStagingLoad({
    targetUrl: "https://staging.clashofbrazil.com/",
    requests: 10,
    concurrency: 3,
    fetchImpl: async () => {
      number++;
      return new Response(number <= 2 ? "unavailable" : readyHealth, { status: number <= 2 ? 503 : 200 });
    }
  });
  assert.equal(number, 10);
  assert.equal(result.successRate, 0.8);
  assert.equal(result.failures, 2);
  assert.equal(result.passed, false);
  assert.equal(result.httpStatuses["503"], 2);
});

test("rejects unbounded request, concurrency and timeout settings", async () => {
  const targetUrl = "https://staging.clashofbrazil.com/";
  for (const bad of [{ requests: 1001 }, { requests: 0 }, { concurrency: 51 }, { concurrency: 0 }, { timeoutMs: 99 }]) {
    await assert.rejects(runStagingLoad({ targetUrl, ...bad, fetchImpl: async () => new Response("{}") }));
  }
});

test("HTTP 200 with invalid or degraded health is never counted as success", async () => {
  const bodies = [
    "<html>fallback</html>",
    JSON.stringify({ok:true}),
    JSON.stringify({...JSON.parse(readyHealth),ok:false}),
    JSON.stringify({...JSON.parse(readyHealth),checks:{database:true,session:true,schema:false}}),
    JSON.stringify({...JSON.parse(readyHealth),missingTables:["marches"]}),
    JSON.stringify({...JSON.parse(readyHealth),status:"degraded"}),
    readyHealth
  ];
  let i=0;
  const result=await runStagingLoad({
    targetUrl:"https://clash-of-izzy-preview.jorgepereiragha.workers.dev/",
    requests:bodies.length,concurrency:1,
    fetchImpl:async()=>new Response(bodies[i++],{status:200})
  });
  assert.equal(result.httpStatuses["200"],bodies.length);
  assert.equal(result.successes,1);
  assert.equal(result.failures,6);
  assert.equal(result.fetchErrors.InvalidHealthContract,6);
  assert.equal(result.passed,false);
});

test("staging probe stops scheduling on HTTP 429 and reports incomplete run", async () => {
  let calls = 0;
  const result = await runStagingLoad({
    targetUrl: "https://staging.clashofbrazil.com/",
    requests: 1000, concurrency: 1,
    fetchImpl: async () => {
      calls++;
      return new Response("limited", { status: 429 });
    }
  });
  assert.equal(calls, 1);
  assert.equal(result.stopReason, "HTTP_429_RATE_LIMIT");
  assert.equal(result.completed, 1);
  assert.equal(result.unattempted, 999);
  assert.equal(result.failures, 1);
  assert.equal(result.httpStatuses[429], 1);
  assert.equal(result.passed, false);
});

test("staging probe drains in-flight workers without scheduling more after 429", async () => {
  let calls = 0;
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const result = await runStagingLoad({
    targetUrl: "https://staging.clashofbrazil.com/",
    requests: 100, concurrency: 3,
    fetchImpl: async () => {
      const n = ++calls;
      if (n === 1) return { status: 429, text: async () => { release(); return "limited"; } };
      await gate;
      return new Response(readyHealth, { status: 200 });
    }
  });
  assert.equal(calls, 3);
  assert.equal(result.completed, 3);
  assert.equal(result.unattempted, 97);
  assert.equal(result.successes, 2);
  assert.equal(result.failures, 1);
  assert.equal(result.passed, false);
});

test("503 with Retry-After stops new staging traffic and drains outstanding requests", async () => {
  let calls = 0;
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const result = await runStagingLoad({
    targetUrl: "https://staging.clashofbrazil.com/",
    requests: 100, concurrency: 3,
    fetchImpl: async () => {
      const n = ++calls;
      if (n === 1) return { status: 503, headers: new Headers({"Retry-After":"30"}),
        text: async () => { release(); return "overloaded"; } };
      await gate;
      return new Response(n === 2 ? "limited" : readyHealth, {status:n === 2 ? 429 : 200});
    }
  });
  assert.equal(calls, 3);
  assert.equal(result.stopReason, "HTTP_503_RETRY_AFTER");
  assert.equal(result.completed, 3);
  assert.equal(result.unattempted, 97);
  assert.equal(result.failures, 2);
  assert.equal(result.passed, false);
});

test("503 Retry-After HTTP-date also terminates the probe without retries", async () => {
  let calls = 0;
  const result = await runStagingLoad({
    targetUrl: "https://staging.clashofbrazil.com/", requests: 10, concurrency: 1,
    fetchImpl: async () => {
      calls++;
      return new Response("maintenance", {status:503,headers:{"Retry-After":"Sat, 28 Nov 2026 23:59:00 GMT"}});
    }
  });
  assert.equal(calls, 1);
  assert.equal(result.stopReason, "HTTP_503_RETRY_AFTER");
  assert.equal(result.unattempted, 9);
  assert.equal(result.passed, false);
});

const fullHealth = {...JSON.parse(readyHealth),checks:{...JSON.parse(readyHealth).checks,expeditionSchema:true,overflowSchema:true},androidApiContract:"eldoria-android-v1",gameplayReadiness:Object.fromEntries(["advanced4x","canonicalWorld","specialCity","expeditionAccounting","expeditionDispatch","expeditionOverflow","monsterHunts","worldInvalidation"].map(key=>[key,true]))};

test("full gameplay load stops when a capability disappears after initial success",async()=>{
  let calls=0;
  const result=await runStagingLoad({targetUrl:"https://staging.clashofbrazil.com/",requests:1000,concurrency:1,requireFullGameplay:true,fetchImpl:async()=>{
    calls++;
    return Response.json(calls===1?fullHealth:{...fullHealth,gameplayReadiness:{...fullHealth.gameplayReadiness,expeditionDispatch:false}});
  }});
  assert.equal(calls,2);
  assert.equal(result.successes,1);
  assert.equal(result.stopReason,"GAMEPLAY_READINESS_LOST");
  assert.equal(result.fetchErrors.InvalidGameplayContract,1);
  assert.equal(result.passed,false);
});

test("full gameplay load accepts only the complete release contract, legacy mode remains unchanged",async()=>{
  const targetUrl="https://staging.clashofbrazil.com/";
  const good=await runStagingLoad({targetUrl,requests:3,concurrency:1,requireFullGameplay:true,fetchImpl:async()=>Response.json(fullHealth)});
  assert.equal(good.passed,true);
  assert.equal(good.requireFullGameplay,true);
  for(const bad of [JSON.parse(readyHealth),{...fullHealth,androidApiContract:"legacy"}]){
    const result=await runStagingLoad({targetUrl,requests:3,concurrency:1,requireFullGameplay:true,fetchImpl:async()=>Response.json(bad)});
    assert.equal(result.passed,false);
    assert.equal(result.stopReason,"GAMEPLAY_READINESS_LOST");
  }
  await assert.rejects(runStagingLoad({targetUrl,requireFullGameplay:"true"}),/booleano/);
});

test("beta health requires expedition schema and empty missing triggers without weakening backpressure or gameplay checks",async()=>{
  const targetUrl="https://clash-of-izzy-beta.jorgepereiragha.workers.dev/";
  const beta={...JSON.parse(readyHealth),checks:{...JSON.parse(readyHealth).checks,expeditionSchema:true},missingTriggers:[]};
  for(const body of [JSON.parse(readyHealth),{...beta,checks:{...beta.checks,expeditionSchema:false}},{...beta,missingTriggers:["required"]}]){
    const result=await runStagingLoad({targetUrl,requests:1,concurrency:1,fetchImpl:async()=>Response.json(body)});
    assert.equal(result.passed,false);
    assert.equal(result.failures,1);
    assert.equal(result.fetchErrors.InvalidHealthContract,1);
  }
  const valid=await runStagingLoad({targetUrl,requests:1,concurrency:1,fetchImpl:async()=>Response.json(beta)});
  assert.equal(valid.passed,true);
  const limited=await runStagingLoad({targetUrl,requests:10,concurrency:1,fetchImpl:async()=>new Response("limited",{status:429})});
  assert.equal(limited.stopReason,"HTTP_429_RATE_LIMIT");
  assert.equal(limited.unattempted,9);
  assert.equal(limited.passed,false);
  const missingGameplay=await runStagingLoad({targetUrl,requests:1,concurrency:1,requireFullGameplay:true,fetchImpl:async()=>Response.json(beta)});
  assert.equal(missingGameplay.stopReason,"GAMEPLAY_READINESS_LOST");
  assert.equal(missingGameplay.passed,false);
});

test("isolated beta requires complete expedition readiness, not merely HTTP 200",async()=>{
  const targetUrl="https://clash-of-izzy-beta.jorgepereiragha.workers.dev/";
  const beta={...JSON.parse(readyHealth),checks:{...JSON.parse(readyHealth).checks,expeditionSchema:true},missingTriggers:[]};
  for(const body of [{ok:true},JSON.parse(readyHealth),{...beta,checks:{...beta.checks,expeditionSchema:false}},{...beta,missingTriggers:["required"]}]){
    const result=await runStagingLoad({targetUrl,requests:1,concurrency:1,fetchImpl:async()=>Response.json(body)});
    assert.equal(result.passed,false);
    assert.equal(result.failures,1);
    assert.equal(result.httpStatuses["200"],1);
  }
  const result=await runStagingLoad({targetUrl,requests:1,concurrency:1,fetchImpl:async()=>Response.json(beta)});
  assert.equal(result.passed,true);
  const html=await runStagingLoad({targetUrl,requests:1,concurrency:1,fetchImpl:async()=>new Response("<html>login</html>",{status:200})});
  assert.equal(html.passed,false);
});


test("full gameplay beta probe stops at the first loss of expedition schema or triggers",async()=>{
  const targetUrl="https://clash-of-izzy-beta.jorgepereiragha.workers.dev/";
  const beta={...fullHealth,checks:{...fullHealth.checks,expeditionSchema:true},missingTriggers:[]};
  for(const broken of [{...beta,checks:{...beta.checks,expeditionSchema:false}},{...beta,missingTriggers:["required"]}]){
    let calls=0;
    const result=await runStagingLoad({targetUrl,requests:1000,concurrency:1,requireFullGameplay:true,fetchImpl:async()=>Response.json(++calls===1?beta:broken)});
    assert.equal(calls,2);
    assert.equal(result.successes,1);
    assert.equal(result.stopReason,"GAMEPLAY_READINESS_LOST");
    assert.equal(result.passed,false);
  }
});


test("explicit HTTP 503 readiness loss cannot pass the full gameplay error budget", async () => {
  const targetUrl = "https://clash-of-izzy-beta.jorgepereiragha.workers.dev/";
  const beta = {...fullHealth, checks:{...fullHealth.checks,expeditionSchema:true},missingTriggers:[]};
  const unavailable = {...beta,ok:false,status:"not_ready",checks:{...beta.checks,schema:false,expeditionSchema:false}};
  for (const [requireFullGameplay, retryAfter, expectedStop, expectedCalls, passed] of [
    [true,null,"GAMEPLAY_READINESS_LOST",2,false],
    [false,null,null,100,true],
    [true,"30","HTTP_503_RETRY_AFTER",2,false],
  ]) {
    let calls = 0;
    const result = await runStagingLoad({targetUrl,requests:100,concurrency:1,requireFullGameplay,
      fetchImpl:async()=>++calls===2
        ? Response.json(unavailable,{status:503,headers:retryAfter?{"Retry-After":retryAfter}:{}})
        : Response.json(beta)});
    assert.equal(calls,expectedCalls);
    assert.equal(result.stopReason,expectedStop);
    assert.equal(result.passed,passed);
    assert.equal(result.failures,1);
    if(requireFullGameplay) assert.equal(result.fetchErrors.InvalidGameplayContract,1);
  }
});


test("HTTP routing and access loss cannot pass the full gameplay error budget", async () => {
  const targetUrl = "https://clash-of-izzy-beta.jorgepereiragha.workers.dev/";
  const beta = {...fullHealth,checks:{...fullHealth.checks,expeditionSchema:true},missingTriggers:[]};
  for (const status of [301,302,303,307,308,401,403,404,405,410]) {
    for (const requireFullGameplay of [true,false]) {
      let calls = 0;
      const result = await runStagingLoad({targetUrl,requests:100,concurrency:1,requireFullGameplay,
        fetchImpl:async(url,opts)=>{
          assert.equal(opts.redirect,"manual");
          return ++calls===2 ? new Response("not accessible",{status,headers:status<400?{Location:"https://example.invalid/"}:{}}) : Response.json(beta);
        }});
      assert.equal(calls,requireFullGameplay?2:100);
      assert.equal(result.stopReason,requireFullGameplay?"GAMEPLAY_READINESS_LOST":null);
      assert.equal(result.passed,!requireFullGameplay);
      assert.equal(result.failures,1);
      if(requireFullGameplay) assert.equal(result.fetchErrors.InvalidGameplayContract,1);
    }
  }
});
