import { createServer } from 'node:http';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { execFileSync } from 'node:child_process';
import { watch } from 'node:fs';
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
    res.writeHead(result.status,Object.fromEntries(result.headers));
    if(result.body)await pipeline(Readable.fromWeb(result.body),res);else res.end();
  } catch(error) {
    if (error.code==='ERR_STREAM_PREMATURE_CLOSE' || error.code==='ECONNRESET') return;
    console.error(error.message);
    if(!res.headersSent) res.writeHead(500);
    res.end();
  }
});
server.listen(port,host,()=>console.log('Havo: http://'+host+':'+port));
if(process.argv.includes('--dev')) {
  let timer;
  for(const dir of ['src','server','public'])watch(dir,()=>{
    clearTimeout(timer);
    timer=setTimeout(()=>rebuild().catch(e=>console.error(e.message)),150);
  });
}
