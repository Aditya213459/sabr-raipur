import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import Redis from 'ioredis'
import {processOrder} from './storage.mjs'
const {REDIS_URL,STAFF_HASHES,PORT=10000}=process.env
if(!REDIS_URL||!['admin','waiter','kitchen'].every(r=>/^[a-f0-9]{64}$/.test(JSON.parse(STAFF_HASHES||'{}')[r])))throw Error('Service configuration incomplete')
const redis=new Redis(REDIS_URL,{maxRetriesPerRequest:1,connectTimeout:4000,commandTimeout:4500})
redis.on('error',e=>console.error('Store connection:',e.code))
const key='sabr:snapshot:v1'
const store={get:()=>redis.get(key),swap:(old,next)=>redis.eval("if (redis.call('get',KEYS[1]) or '') == ARGV[1] then redis.call('set',KEYS[1],ARGV[2]); return 1 end return 0",1,key,old||'',next)}
const pages=new Set(['/','/admin','/kitchen','/waiter','/waiter/qr','/menu','/legal','/cookies','/table'])
const assets=new Map(['client.js','site.css','photos.js','render.html'].map(file=>{
 const data=readFileSync(file)
 return ['/'+file,{data,compressed:gzipSync(data),type:file.endsWith('js')?'text/javascript':file.endsWith('css')?'text/css':'text/html'}]
}))
const server=createServer(async(req,res)=>{
 res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('Referrer-Policy','no-referrer')
 res.setHeader('X-Frame-Options','DENY')
 res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
 res.setHeader('Cache-Control','no-store')
 try{
 const path=req.url.split('?')[0].replace(/\/+$/,'')||'/'
 if(path==='/healthz'){await redis.ping();return res.end('OK')}
 if(path==='/api/orders'&&req.method==='POST'){
  if(req.headers.origin&&req.headers.origin!=='https://'+req.headers.host){res.writeHead(403);return res.end()}
  let body=''
  req.setEncoding('utf8')
  for await(const chunk of req){body+=chunk;if(body.length>3000){res.writeHead(413);return res.end()}}
  const headers=new Headers(req.headers)
  headers.set('CF-Connecting-IP',req.headers['cf-connecting-ip']||req.headers['x-forwarded-for']?.split(',').at(-1)?.trim()||req.socket.remoteAddress)
  const response=await processOrder(new Request('https://sabr.invalid/api/orders',{method:'POST',headers,body}),store,STAFF_HASHES)
  res.writeHead(response.status,Object.fromEntries(response.headers))
  return res.end(await response.text())
 }
 const asset=assets.get(pages.has(path)?'/render.html':path)
 if(!asset||!['GET','HEAD'].includes(req.method)){res.writeHead(404);return res.end('Not found')}
 res.setHeader('Content-Type',asset.type+'; charset=utf-8')
 res.setHeader('Vary','Accept-Encoding')
 const gzip=req.headers['accept-encoding']?.includes('gzip')
 if(gzip)res.setHeader('Content-Encoding','gzip')
 return res.end(gzip?asset.compressed:asset.data)
 }catch(e){console.error('Request failed',e.code||e.name);res.writeHead(503,{'Content-Type':'application/json'});res.end(JSON.stringify({error:'Service temporarily unavailable. Retry shortly.'}))}
})
server.listen(Number(PORT),'0.0.0.0',()=>console.log('Sabr listening',PORT))
