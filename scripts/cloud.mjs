import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';

export function cloudConfig() {
  let config;
  try {config=JSON.parse(readFileSync(resolve(process.env.HAVO_DATA || '.havo','cloud.json'),'utf8'));}
  catch(error){if(error.code==='ENOENT')return null;throw error;}
  if(!config.token || config.origin!=='https://havo-private-chat-nd28.windyturtle8.chatgpt.site') throw Error('Bulut ulanish sozlamalarini tekshiring.');
  return config;
}
export async function cloudApi(request,config) {
  const local=new URL(request.url);
  const origin=request.headers.get('Origin');
  if((origin && origin!==local.origin) || request.headers.get('Sec-Fetch-Site')==='cross-site')
    return new Response(null,{status:403});
  const url=new URL(config.origin);
  url.pathname=local.pathname;url.search=local.search;
  const headers=new Headers({'OAI-Sites-Authorization':'Bearer '+config.token});
  for(const key of ['Content-Type','Accept','Range','X-Filename','X-Havo-Account']) {
    if(request.headers.has(key))headers.set(key,request.headers.get(key));
  }
  const cookies=(request.headers.get('Cookie') || '').split(';').map(x=>x.trim()).filter(x=>/^(suhbat_sid|havo_profile_[^=;]+)=[a-f0-9]{64}$/.test(x));
  if(cookies.length)headers.set('Cookie',cookies.join('; '));
  if(origin)headers.set('Origin',url.origin);
  const upstream=await fetch(url,{method:request.method,headers,body:request.body,duplex:'half',redirect:'manual'});
  if(upstream.status>=300 && upstream.status<400) return new Response('Bulutga ulanish uchun ruxsatni tekshiring.',{status:502});
  const output=new Headers();
  for(const key of ['Content-Type','Cache-Control','Content-Disposition','Content-Range','Accept-Ranges','X-Content-Type-Options','Content-Security-Policy','Cross-Origin-Resource-Policy','X-Havo-Account-Changed']){
    if(upstream.headers.has(key))output.set(key,upstream.headers.get(key));
  }
  for(const cookie of upstream.headers.getSetCookie()){
    if(/^(suhbat_sid|havo_profile_[^=;]+)=/.test(cookie))output.append('Set-Cookie',cookie);
  }
  return new Response(upstream.body,{status:upstream.status,headers:output});
}
