// Disconnected by default. Route /api/email/* here only when a mail transport
// and a verification page have been configured by the site owner.
import {digest, hashPassword, randomSecret, verifyPassword} from './auth.js';
import {ApiError,createSession,fail,field,form,json,one,passCheck,rateLimit,run,sql} from './api.js';

function address(value) {
  const email=field(value,254,true).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(400,'Email manzilini tekshiring.');
  return email;
}

export async function handleEmailAuth(request, env, {sendVerification} = {}) {
  try {
    const url=new URL(request.url);
    if (request.method!=='POST' || !/^\/api\/email\/(register|verify|login)$/.test(url.pathname)) fail(404,'Topilmadi.');
    const origin=request.headers.get('Origin');
    if ((origin && origin!==url.origin) || request.headers.get('Sec-Fetch-Site')==='cross-site') fail(403,'So‘rov manbasi mos kelmadi.');
    const db=env.DB;
    const data=await form(request);
    const ip=request.headers.get('CF-Connecting-IP');
    if (ip) await rateLimit(db,'email-ip:'+ip,80);
    const now=Date.now();
    await run(db,'DELETE FROM pending_email WHERE expires<=?',now);
    if (url.pathname.endsWith('/verify')) {
      if (typeof data.token!=='string' || !/^[a-f0-9]{64}$/.test(data.token)) fail(400,'Tasdiqlash havolasi yaroqsiz.');
      const key=await digest(data.token);
      const pending=await one(db,'SELECT * FROM pending_email WHERE digest=? AND expires>?',key,now);
      if (!pending) fail(410,'Tasdiqlash havolasi eskirgan.');
      const id=crypto.randomUUID();
      // Conditional inserts bind creation to the same valid, unconsumed token.
      // D1 batch is atomic, including concurrent registration confirmations.
      const results=await db.batch([
        sql(db,`INSERT INTO users(id,login,password_hash,name) SELECT ?,?,p.password_hash,p.name FROM pending_email p
          WHERE p.digest=? AND p.expires>? AND NOT EXISTS(SELECT 1 FROM email_identities e WHERE e.email=p.email)`,id,'mail-'+id,key,now),
        sql(db,`INSERT INTO email_identities(user_id,email,verified_at) SELECT u.id,p.email,? FROM users u JOIN pending_email p ON p.digest=?
          WHERE u.id=?`,new Date(now).toISOString(),key,id),
        sql(db,'DELETE FROM pending_email WHERE email=?',pending.email)
      ]);
      if (!results[0].meta.changes) fail(410,'Tasdiqlash havolasi ishlatilgan.');
      return json({ok:true});
    }
    const email=address(data.email);
    const action=url.pathname.endsWith('/register') ? 'register' : 'login';
    await rateLimit(db,'email-'+action+':'+email,action==='register'?5:20);
    if (action==='register') {
      if (typeof sendVerification!=='function') fail(503,'Email jo‘natish xizmati ulanmagan.');
      passCheck(data.password);
      const name=field(data.name || email.split('@')[0],80,true);
      const present=await one(db,'SELECT user_id FROM email_identities WHERE email=?',email);
      if (!present) {
        const token=randomSecret();
        const key=await digest(token);
        await run(db,'INSERT INTO pending_email(digest,email,password_hash,name,expires) VALUES(?,?,?,?,?)',
          key,email,await hashPassword(data.password),name,now+30*60*1000);
        try {await sendVerification({email,token});} catch {
          await run(db,'DELETE FROM pending_email WHERE digest=?',key);
          fail(503,'Tasdiqlash xati yuborilmadi. Qayta urinib ko‘ring.');
        }
      }
      return json({ok:true},202);
    }
    if (typeof data.password!=='string' || data.password.length>256) fail(400,'Parolni tekshiring.');
    const user=await one(db,'SELECT u.* FROM users u JOIN email_identities e ON u.id=e.user_id WHERE e.email=? AND e.verified_at IS NOT NULL',email);
    const dummy='pbkdf2-sha256$100000$'+'0'.repeat(32)+'$'+'0'.repeat(64);
    const valid=await verifyPassword(data.password,user?.password_hash || dummy);
    if (!user || user.disabled || !valid) fail(401,'Email yoki parol noto‘g‘ri.');
    return await createSession(request,db,user);
  } catch(error) {
    if (error instanceof ApiError) return json({error:error.message},error.status);
    console.error('Email auth:',error.name,error.message);
    return json({error:'Server so‘rovni bajara olmadi.'},500);
  }
}
