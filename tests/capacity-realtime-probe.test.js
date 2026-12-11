import test from "node:test";
import assert from "node:assert/strict";
import {capacitySocketAddress, openCapacitySocket} from "../scripts/capacity-realtime-probe.mjs";

const baseUrl = "http://127.0.0.1:8787";
const ticket = "a".repeat(72);
class FakeSocket extends EventTarget {
  static instances = [];
  constructor(address, protocols) {
    super();
    this.address = address;
    this.protocols = protocols;
    this.protocol = "coi-eldoria";
    this.readyState = 0;
    this.respond = true;
    this.sent = [];
    FakeSocket.instances.push(this);
    queueMicrotask(() => { this.readyState = 1; this.dispatchEvent(new Event("open")); });
  }
  send(data) {
    this.sent.push(data);
    this.dispatchEvent(new MessageEvent("message", {data: '{"type":"presence"}'}));
    if (this.respond) queueMicrotask(() => this.dispatchEvent(new MessageEvent("message", {data: '{"type":"pong"}'})));
  }
  close() {
    this.readyState = 2;
    queueMicrotask(() => { this.readyState = 3; this.dispatchEvent(new Event("close")); });
  }
}
const connect = options => openCapacitySocket({baseUrl, room: 7, ticket, WebSocketImpl: FakeSocket, timeoutMs: 100, ...options});

test("capacity realtime address preserves shard and rejects insecure remote targets", () => {
  assert.equal(capacitySocketAddress(baseUrl, 7), "ws://127.0.0.1:8787/api/realtime/eldoria?room=7");
  assert.equal(capacitySocketAddress("https://beta.example", 0), "wss://beta.example/api/realtime/eldoria?room=0");
  for (const room of [-1, 8, "0", null]) assert.throws(() => capacitySocketAddress(baseUrl, room), /room/);
  assert.throws(() => capacitySocketAddress("http://beta.example", 0), /HTTPS/);
  assert.throws(() => capacitySocketAddress("https://user:pass@beta.example", 0), /Credentials/);
});

test("authenticated protocol, application pong and intentional disconnect", async () => {
  let drops = 0;
  const socket = await connect({onUnexpectedDrop: () => drops++});
  const transport = FakeSocket.instances.at(-1);
  assert.deepEqual(transport.protocols, ["coi-eldoria", "coi-ticket." + ticket]);
  assert.equal(transport.address.includes(ticket), false);
  assert.equal(socket.isOpen(), true);
  assert.ok(Number.isFinite(await socket.ping()));
  assert.deepEqual(transport.sent, ['{"type":"ping"}']);
  await socket.disconnect();
  assert.equal(transport.readyState, 3);
  assert.equal(socket.isOpen(), false);
  assert.equal(drops, 0);
});

test("pong timeout is counted once; closed socket cannot report success", async () => {
  let drops = 0;
  const socket = await connect({timeoutMs: 20, onUnexpectedDrop: () => drops++});
  const transport = FakeSocket.instances.at(-1);
  transport.respond = false;
  await assert.rejects(socket.ping(), /pong timeout/);
  await socket.disconnect();
  transport.dispatchEvent(new Event("error"));
  assert.equal(drops, 1);
  assert.equal(socket.isOpen(), false);
  await assert.rejects(socket.ping(), /not ready/);
});

test("unexpected transport error and close are counted only once", async () => {
  let drops = 0;
  const socket = await connect({onUnexpectedDrop: () => drops++});
  const transport = FakeSocket.instances.at(-1);
  transport.dispatchEvent(new Event("error"));
  transport.close();
  await socket.disconnect();
  assert.equal(drops, 1);
  assert.equal(socket.isOpen(), false);
});

test("invalid ticket and wrong negotiated protocol cannot open a diagnostic socket", async () => {
  await assert.rejects(connect({ticket: "bad"}), /Invalid realtime ticket/);
  class WrongProtocol extends FakeSocket {
    constructor(...args) { super(...args); this.protocol = "other"; }
  }
  await assert.rejects(connect({WebSocketImpl: WrongProtocol}), /Unexpected realtime protocol/);
});
