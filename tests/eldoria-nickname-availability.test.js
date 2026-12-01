import test from "node:test";
import assert from "node:assert/strict";
import { checkNicknameAvailability } from "../eldoria-nickname-availability.js";

function registry(row) {
  const calls=[];
  return {calls,db:{prepare(sql){calls.push(sql);return {bind(...args){calls.push(args);return {async first(){return row;}};}};}}};
}
test("nickname lookup normalizes and binds player identity and name",async()=>{
  const {db,calls}=registry({authenticated_player:1,taken:0});
  assert.deepEqual(await checkNicknameAvailability(db,"p1","  Ｅldoria  "),{status:200,body:{nickName:"Eldoria",available:true}});
  assert.deepEqual(calls[1],["p1","eldoria","p1"]);
  assert.match(calls[0],/nickname_key=\? AND p\.player_id<>\?/);
});
test("another player owns the name",async()=>{
  const {db}=registry({authenticated_player:1,taken:1});
  assert.deepEqual(await checkNicknameAvailability(db,"p1","Eldoria"),{status:409,body:{nickName:"Eldoria",available:false,errorCode:"E100001"}});
});
test("invalid input cannot query D1",async()=>{
  const {db,calls}=registry(null);
  for(const value of [null,{},1,"ab","a b","' OR 1=1","a".repeat(81)]) {
    assert.equal((await checkNicknameAvailability(db,"p1",value)).status,400);
  }
  assert.equal((await checkNicknameAvailability(db,"","Eldoria")).status,401);
  assert.equal(calls.length,0);
});
test("missing player does not reveal nickname availability",async()=>{
  const {db}=registry({authenticated_player:0,taken:1});
  assert.equal((await checkNicknameAvailability(db,"missing","Eldoria")).status,401);
});
test("database failure cannot produce a successful result",async()=>{
  await assert.rejects(checkNicknameAvailability({prepare(){throw Error("D1 unavailable");}},"p1","Eldoria"),/D1 unavailable/);
  const {db}=registry({authenticated_player:1,taken:null});
  await assert.rejects(checkNicknameAvailability(db,"p1","Eldoria"),/Invalid nickname registry/);
});
