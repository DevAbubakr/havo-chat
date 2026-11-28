import { createServer } from 'node:http';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { execFileSync } from 'node:child_process';
import { readFileSync, watch } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { openLocal } from '../server/local-storage.js';
process.chdir(fileURLToPath(new URL('../',import.meta.url)));
let app;
async function rebuild() {
  execFileSync(process.execPath,['scripts/build.mjs'],{stdio:'inherit'});
  app = (await import('../dist/server/index.js?build='+Date.now())).default;
}
await rebuild();
const env = openLocal();
const host = process.env.HOST || '127.0.0.1';
const port = Number(process.env.PORT || 4173);
const server = createServer(async(req,res)=>{
  try {
    const authority = req.headers.host;
    const origin = process.env.HAVO_ORIGIN || ('http://'+authority);
    const headers = new Headers(req.headers);
    headers.set('CF-Connecting-IP',req.socket.remoteAddress || 'local');
    const opts = {headers,method:req.method};
    if(!['GET','HEAD'].includes(req.method)){opts.body=Readable.toWeb(req);opts.duplex='half';}
    const request = new Request(new URL(req.url,origin),opts);
    const result = await app.fetch(request,env);
    const responseHeaders=Object.fromEntries(result.headers);
    const cookies=result.headers.getSetCookie();
    if (cookies.length) responseHeaders['set-cookie']=cookies;
    res.writeHead(result.status,responseHeaders);
    if(result.body)await pipeline(Readable.fromWeb(result.body),res);else res.end();
  } catch(error) {
    if (error.code==='ERR_STREAM_PREMATURE_CLOSE' || error.code==='ECONNRESET') return;
    console.error(error.message);
    if(!res.headersSent) res.writeHead(500);
    res.end();
  }
});
const addressHost = host === '0.0.0.0' ? '127.0.0.1' : host === '::' ? '[::1]' : host.includes(':') ? '['+host+']' : host;
const address = 'http://'+addressHost+':'+port;

server.once('error', async error=>{
  if(error.code==='EADDRINUSE'){
    try {
      const icon = await fetch(address+'/havo.svg',{redirect:'error',signal:AbortSignal.timeout(1500)});
      if(icon.ok && (await icon.text())===readFileSync('public/havo.svg','utf8')){
        console.log('Havo allaqachon ishlayapti. Brauzerda oching: '+address+'/');
        return;
      }
    } catch { /* An occupied port may belong to a non-HTTP service. */ }
    console.error(port+'-port band. Boshqa portni tanlang, masalan: PORT='+(port===4174?4175:4174)+' npm start');
  } else {
    console.error('Havo serverini ishga tushirib bo‘lmadi: '+error.message);
  }
  process.exitCode=1;
});
server.listen(port,host,()=>{
  console.log('Havo: http://'+addressHost+':'+server.address().port+'/');
  if(!process.argv.includes('--dev'))return;
  let timer;
  for(const dir of ['src','server','public'])watch(dir,()=>{
    clearTimeout(timer);
    timer=setTimeout(()=>rebuild().catch(e=>console.error(e.message)),150);
  });
});
