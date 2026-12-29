import {processOrder} from "./storage.mjs"
let state=null
const store={get:async()=>state,swap:async(old,next)=>{if(old!==state)return false;state=next;return true}}
const invoke=req=>processOrder(req,store,STAFF_HASHES)
import assert from "node:assert/strict"
import {randomUUID,createHash} from "node:crypto"

const keys=Object.fromEntries(['admin','kitchen','waiter'].map(r=>[r,randomUUID()]))
const STAFF_HASHES=JSON.stringify(Object.fromEntries(Object.entries(keys).map(([r,k])=>[r,createHash('sha256').update(k).digest('hex')])))
const cookies={}
async function call(view,action,data={},status=200){
const res=await invoke(new Request("https://example.invalid/api/orders",{method:"POST",headers:{"content-type":"application/json",cookie:cookies[view]||""},body:JSON.stringify({view,action,...data})}))
assert.equal(res.status,status,action+': '+res.status)
if(res.headers.has("set-cookie"))cookies[view]=res.headers.get("set-cookie").split(";")[0]
return res.json()
}
await call("admin","list",{},401)
await call("admin","login",{password:keys.waiter},401)
for(const view in keys)await call(view,"login",{password:keys[view]})
const tables=(await call('waiter','list')).tables
assert.equal(tables.length,20)
const {room}=tables[6],id=randomUUID()
await call('guest','guest',{room:randomUUID()},403)
await call('guest','request',{room,kind:"Water"})
assert.equal((await call('waiter','list')).tables[6].request,"Water")
await call("kitchen","resolve",{room},403)
await call("waiter","resolve",{room})
for(let i=0;i<2;i++)await call('guest','place',{room,id,basket:{0:1,"17f":1},seat:15,total:1})
const orders=(await call("kitchen","list")).orders
assert.equal(orders.length,1);assert.equal(orders[0].total,670);assert.equal(orders[0].seat,7)
await call('waiter','advance',{id,state:0},403)
await call('waiter','close',{room},409)
for(let state=0;state<3;state++){
await call(state===2?'waiter':'kitchen','advance',{state,id})
assert.equal((await call('guest','track',{room,id}))[0].state,state+1)
}
await call('waiter','close',{room})
await call('guest','guest',{room},403)
await call('kitchen','reset',{},403)
await call('admin','revoke')
await call('waiter','list',{},401)
await call('admin','reset')
await call('admin','logout')
await call('admin','list',{},401)
console.log("PASS roles, requests, table QR rotation, orders, pricing, tracking, session revocation")
