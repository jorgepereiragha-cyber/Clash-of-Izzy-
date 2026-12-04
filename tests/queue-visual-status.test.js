import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const html=await readFile(new URL("../kingdom.html",import.meta.url),"utf8");
const start=html.indexOf("function formatDuration(seconds){"),end=html.indexOf("function renderQueues(){",start);
const timing=new Function(html.slice(start,end)+"\nreturn queueTimingView;")();
const from="2026-12-01T12:00:00Z",to="2026-12-01T12:10:00Z";
test("queue progress is bounded and elapsed time awaits authoritative confirmation",()=>{
 const middle=timing(from,to,Date.parse("2026-12-01T12:05:00Z"));
 assert.equal(middle.progress,50);assert.equal(middle.status,"running");assert.equal(middle.label,"5m 00s");
 for(const n of [Date.parse(to),Date.parse(to)+60000]){
  const view=timing(from,to,n);assert.equal(view.progress,100);assert.equal(view.status,"pending");assert.equal(view.label,"Aguardando confirmação");
 }
 assert.equal(timing(from,to,Date.parse(from)-10000).progress,0);
});
test("missing invalid and reversed timestamps never claim completion",()=>{
 for(const [a,b,n] of [[null,to,Date.parse(to)],[from,"invalid",Date.parse(to)],[to,from,Date.parse(to)],[from,from,Date.parse(to)],[from,to,NaN]]){
  const view=timing(a,b,n);assert.equal(view.progress,0);assert.equal(view.status,"unknown");assert.equal(view.label,"Horário indisponível");
 }
});
test("queue rendering and clock share timing view; refresh remains server-authoritative",()=>{
 const render=html.slice(end,html.indexOf("async function refreshQueueState",end));
 const clock=html.slice(html.indexOf("function updateQueueClock()"),html.indexOf("function stopQueueTimers()"));
 assert.match(render,/queueTimingView\(q.started_at,q.completes_at,now\)/);
 assert.match(render,/esc\(q.queue_slot\)/);
 assert.match(clock,/queueTimingView\(el.dataset.started,el.dataset.completes,now\)/);
 assert.match(clock,/aria-valuetext/);
 assert.doesNotMatch(clock,/request\(|state\s*=/);
});
