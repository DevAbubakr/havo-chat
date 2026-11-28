import { build } from 'esbuild';
import { readFile, mkdir, copyFile } from 'node:fs/promises';
import { basename, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('../',import.meta.url)));
const client = await build({entryPoints:['src/main.jsx'],bundle:true,minify:true,write:false,external:['/parvoz.jpg'],outdir:'dist/client',jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'},entryNames:'app',target:'es2022'});
const types = {'.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.html':'text/html; charset=utf-8','.jpg':'image/jpeg','.svg':'image/svg+xml'};
const assets = {};
for (const file of client.outputFiles) assets['/'+basename(file.path)] = {body:file.text,type:types[extname(file.path)]};
for (const file of ['index.html','havo.svg','parvoz.jpg']) {
  const data = await readFile('public/'+file);
  const binary = file.endsWith('.jpg');
  assets[file==='index.html'?'/':'/'+file] = {type:types[extname(file)],binary,body:data.toString(binary?'base64':'utf8')};
}
await build({entryPoints:['server/worker.js'],outfile:'dist/server/index.js',bundle:true,format:'esm',platform:'browser',target:'es2022',plugins:[{
  name:'havo-assets',setup(b) {
    b.onResolve({filter:/^havo:assets$/},()=>({path:'assets',namespace:'havo'}));
    b.onLoad({filter:/.*/,namespace:'havo'},()=>({contents:'export const assets = '+JSON.stringify(assets),loader:'js'}));
  }
}]});
await mkdir('dist/.openai',{recursive:true});
await copyFile('.openai/hosting.json','dist/.openai/hosting.json');
console.log('Havo tayyor: dist/server/index.js');
