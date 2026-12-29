import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {POST} from './orders.mjs'
const schema=readFileSync(new URL('./schema.sql',import.meta.url),'utf8')
const names=['tickets','cafe_tables','staff_sessions','attempts']
// The demo fits in one small snapshot. Compare and swap across concurrent requests and deploys.
export async function processOrder(request,store,STAFF_HASHES){
 const raw=await request.text()
 for(let attempt=0;attempt<8;attempt++){
  const previous=await store.get()
  const state=JSON.parse(previous||'{}')
  const sql=new DatabaseSync(':memory:')
  try{
   sql.exec(schema)
   for(const name of names){
    const rows=state[name]||[]
    if(!rows.length)continue
    const insert=sql.prepare('INSERT INTO '+name+' VALUES ('+rows[0].map(()=>'?').join(',')+')')
    for(const row of rows)insert.run(...row)
   }
   let changed=false
   const DB={
    prepare(query){
     const stmt=sql.prepare(query)
     return {all:()=>({results:stmt.all()}),bind(...args){
      return {first:k=>{if(!query.startsWith('SELECT'))changed=true;const row=stmt.get(...args);return k?row?.[k]:row},
        run:()=>{changed=true;return {meta:stmt.run(...args)}},all:()=>({results:stmt.all(...args)})}
     }}
    },
    batch(cmds){return cmds.map(c=>c.run())}
   }
   const result=await POST(new Request(request.url,{method:'POST',headers:request.headers,body:raw}),{DB,STAFF_HASHES})
   if(!changed)return result
   const next={}
   for(const name of names)next[name]=sql.prepare('SELECT * FROM '+name).all().map(row=>Object.values(row))
   if(await store.swap(previous,JSON.stringify(next)))return result
  }finally{sql.close()}
 }
 return Response.json({error:'Kitchen busy. Please retry.'},{status:503})
}
