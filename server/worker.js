import {importLocal} from './import-local.js';
import { handleApi } from './api.js';
import { assets } from 'havo:assets';

// Owner-chosen runtime settings may provision one administrator on an empty hosted database.
async function provisionOwner(env) {
  const login = env.HAVO_OWNER_LOGIN?.trim().toLowerCase();
  const hash = env.HAVO_OWNER_HASH;
  if (!/^[a-z0-9_.-]{3,64}$/.test(login || '') || !/^pbkdf2-sha256\$100000\$[a-f0-9]{32}\$[a-f0-9]{64}$/.test(hash || '')) return;
  await env.DB.prepare("INSERT INTO users(id,login,password_hash,name,role) SELECT ?,?,?,?,'admin' WHERE NOT EXISTS (SELECT 1 FROM users)").bind(crypto.randomUUID(),login,hash,login).run();
}

export default {
  async fetch(request,env) {
    const {pathname} = new URL(request.url);
    if (pathname==='/api/import-local' && env?.DB) return importLocal(request,env);
    if (pathname.startsWith('/api/')) {
      if (pathname==='/api/login' && request.method==='POST' && env.HAVO_OWNER_HASH) await provisionOwner(env);
      return handleApi(request,env);
    }
    if (!['GET','HEAD'].includes(request.method)) return new Response(null,{status:405});
    if (!Object.hasOwn(assets,pathname)) return new Response(null,{status:404});
    const asset = assets[pathname];
    const body = request.method === 'HEAD' ? null : asset.binary ? Uint8Array.from(atob(asset.body), c=>c.charCodeAt(0)) : asset.body;
    return new Response(body,{headers:{
      'Content-Type':asset.type,'Cache-Control':'no-cache',
      'X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin',
      'Permissions-Policy':'display-capture=(),camera=(),microphone=()',
      'Content-Security-Policy':"default-src 'self'; script-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; object-src 'none'; base-uri 'none'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'"
    }});
  }
};
