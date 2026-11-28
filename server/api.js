import { digest, hashPassword, randomSecret, strongPassword, verifyPassword } from './auth.js';
export {hashPassword};
const now = () => new Date().toISOString();
const uuid = () => crypto.randomUUID();
const limit = 32 * 1024 * 1024;
const imageTypes = new Set(['image/jpeg','image/png','image/webp','image/gif','image/avif']);
const videoTypes = new Set(['video/mp4','video/webm','video/quicktime','video/ogg']);
const kind = type => imageTypes.has(type) ? 'image' : videoTypes.has(type) ? 'video' : 'file';
const json = (value, status = 200, headers = {}) => new Response(JSON.stringify(value), {
  status, headers: {'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...headers}
});
class ApiError extends Error {
  constructor(status, message) {super(message); this.status = status;}
}
function fail(status, message) { throw new ApiError(status,message); }
function missing() { fail(404,'Topilmadi.'); }
const sql = (db, query, ...args) => db.prepare(query).bind(...args);
const one = (db, query, ...args) => sql(db,query,...args).first();
const all = async (db, query, ...args) => (await sql(db,query,...args).all()).results;
const run = (db, query, ...args) => sql(db,query,...args).run();

async function bodyBytes(request, max) {
  if (Number(request.headers.get('Content-Length')) > max) fail(413,'Hajm ruxsat etilgan chegaradan katta.');
  const reader = request.body?.getReader();
  if (!reader) return new Uint8Array();
  const parts = [];
  let length = 0;
  while (true) {
    const chunk = await reader.read();
    if (chunk.done) break;
    length += chunk.value.byteLength;
    if (length > max) {await reader.cancel(); fail(413,'Hajm ruxsat etilgan chegaradan katta.');}
    parts.push(chunk.value);
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const part of parts) {bytes.set(part,offset);offset += part.length;}
  return bytes;
}
async function form(request) {
  if (request.headers.get('Content-Type')?.split(';')[0] !== 'application/json') fail(415,'JSON talab qilinadi.');
  const bytes = await bodyBytes(request, 1200000);
  let result;
  try {result = JSON.parse(new TextDecoder().decode(bytes));} catch {fail(400,"So‘rov formati noto‘g‘ri.");}
  if (!result || typeof result !== 'object' || Array.isArray(result)) fail(400,"So‘rov formati noto‘g‘ri.");
  return result;
}
function field(value, max, required = false) {
  if (typeof value !== 'string' || value.length > max || (required && !value.trim())) fail(400,"Maydon qiymatini tekshiring.");
  return value.trim();
}
function pub(user, privateFields = false) {
  const view = {id:user.id,name:user.name,username:user.username || '',avatar:user.avatar || ''};
  if (privateFields) Object.assign(view,{login:user.login,role:user.role,disabled:Boolean(user.disabled)});
  return view;
}
function passCheck(value) {
  if (!strongPassword(value)) fail(400,'Parol kamida 8 belgidan iborat bo‘lsin va katta harf, raqam hamda maxsus belgi qatnashsin.');
}
function cookie(request, token, seconds, accountId) {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  const name=accountId ? 'havo_profile_'+encodeURIComponent(accountId) : 'suhbat_sid';
  const path=accountId ? '/api/accounts' : '/';
  return name+'='+token+'; Path='+path+'; HttpOnly; SameSite=Strict; Max-Age='+seconds+secure;
}
function sessionToken(request) {
  return /(?:^|;\s*)suhbat_sid=([a-f0-9]{64})(?:;|$)/.exec(request.headers.get('Cookie') || '')?.[1];
}
// Saved cookies are scoped to the switcher. The normal chat API uses only the active cookie.
async function browserSessions(request,db) {
  const tokens=new Set();
  const active=sessionToken(request);
  if (active) tokens.add(active);
  for (const item of (request.headers.get('Cookie') || '').split(';')) {
    const match=/^havo_profile_[^=]+=([a-f0-9]{64})$/.exec(item.trim());
    if (match) tokens.add(match[1]);
  }
  if (!tokens.size) return [];
  const byHash=new Map(await Promise.all([...tokens].map(async token=>[await digest(token),token])));
  const rows=await all(db,`SELECT u.id,u.login,u.username,u.name,u.avatar,u.role,u.disabled,s.expires,s.token_hash
    FROM sessions s JOIN users u ON u.id=s.user_id
    WHERE s.token_hash IN (SELECT value FROM json_each(?)) AND s.expires>? AND u.disabled=0
    ORDER BY s.expires DESC`,JSON.stringify([...byHash.keys()]),Date.now());
  return rows.map(row=>({...row,token:byHash.get(row.token_hash)}));
}
function remainingSeconds(session) {
  return Math.max(0,Math.ceil((session.expires-Date.now())/1000));
}
function selectSession(request,session) {
  const response=json({user:session ? pub(session,true) : null});
  response.headers.append('Set-Cookie',cookie(request,session?.token || '',session ? remainingSeconds(session) : 0));
  return response;
}
async function accounts(request,db,action,user) {
  const sessions=await browserSessions(request,db);
  if (!action && request.method==='GET') {
    const unique=new Map(sessions.map(session=>[session.id,pub(session,true)]));
    return json({user:user ? pub(user,true) : null,accounts:[...unique.values()]});
  }
  if (action==='switch' && request.method==='POST') {
    const {accountId}=await form(request);
    const chosen=sessions.find(session=>session.id===accountId);
    if (!chosen) fail(403,'Bu profilga login va parol bilan qayta kiring.');
    return selectSession(request,chosen);
  }
  if (!user) fail(401,'Hisobga qayta kiring.');
  if (action==='add' && request.method==='POST') return login(request,db);
  if (action==='logout' && request.method==='POST') {
    const hashes=sessions.filter(session=>session.id===user.id).map(session=>session.token_hash);
    await run(db,'DELETE FROM sessions WHERE token_hash IN (SELECT value FROM json_each(?))',JSON.stringify(hashes));
    const response=selectSession(request,sessions.find(session=>session.id!==user.id));
    response.headers.append('Set-Cookie',cookie(request,'',0,user.id));
    return response;
  }
  missing();
}
export async function createSession(request, db, user) {
  const token = randomSecret();
  const seconds = 60*60*24*7;
  const created = await db.batch([
    sql(db,'DELETE FROM sessions WHERE expires<=?',Date.now()),
    sql(db,'INSERT INTO sessions(token_hash,user_id,expires) SELECT ?,id,? FROM users WHERE id=? AND password_hash=? AND disabled=0',await digest(token),Date.now()+seconds*1000,user.id,user.password_hash)
  ]);
  if (!created[1].meta.changes) fail(401,'Hisob ma’lumotlari o‘zgargan. Qayta kiring.');
  const response=json({user:pub(user,true)},200,{'Set-Cookie':cookie(request,token,seconds)});
  response.headers.append('Set-Cookie',cookie(request,token,seconds,user.id));
  // Keep an existing pre-switcher login when its owner first adds another account.
  const previous=sessionToken(request);
  if (previous) {
    const session=await one(db,'SELECT user_id,expires FROM sessions WHERE token_hash=? AND expires>?',await digest(previous),Date.now());
    if (session && session.user_id!==user.id)
      response.headers.append('Set-Cookie',cookie(request,previous,remainingSeconds(session),session.user_id));
  }
  return response;
}
export async function rateLimit(db, key, max) {
  const current = Date.now();
  const bucket = await digest(key);
  const windowEnd = current + 15*60*1000;
  const row = await one(db,`INSERT INTO login_limits(bucket,attempts,until_ms) VALUES(?,1,?)
    ON CONFLICT(bucket) DO UPDATE SET attempts=CASE WHEN until_ms<=? THEN 1 ELSE attempts+1 END,
    until_ms=CASE WHEN until_ms<=? THEN excluded.until_ms ELSE until_ms END RETURNING attempts`,bucket,windowEnd,current,current);
  if (row.attempts > max) fail(429,'Urinishlar ko‘p. 15 daqiqadan so‘ng qayta urinib ko‘ring.');
  return bucket;
}
async function login(request, db) {
  const data = await form(request);
  const login = field(data.login,64,true).toLowerCase();
  if (typeof data.password !== 'string' || data.password.length > 256) fail(400,'Parolni tekshiring.');
  await run(db,'DELETE FROM login_limits WHERE until_ms<=?',Date.now());
  const accountBucket = await rateLimit(db,'login:'+login,20);
  const ip = request.headers.get('CF-Connecting-IP');
  if (ip) await rateLimit(db,'ip:'+ip,100);
  const user = await one(db,'SELECT * FROM users WHERE login=?',login);
  const dummy = 'pbkdf2-sha256$100000$' + '0'.repeat(32) + '$' + '0'.repeat(64);
  const valid = await verifyPassword(data.password,user?.password_hash || dummy);
  if (!valid || !user || user.disabled) fail(401,"Login yoki parol noto‘g‘ri.");
  await run(db,'DELETE FROM login_limits WHERE bucket=?',accountBucket);
  return createSession(request,db,user);
}
function sameChat(row,a,b) {
  return row && ((row.sender_id===a && row.recipient_id===b) || (row.sender_id===b && row.recipient_id===a));
}
function ownChat(row,id) {return row && (row.sender_id===id || row.recipient_id===id);}
const messageSelect = `SELECT m.*, seen.read_at, f.name AS fname,f.type AS ftype,f.size AS fsize,
  r.id AS rid,r.sender_id AS rsender,r.text AS rtext,r.deleted_at AS rdeleted,r.once_only AS ronce,rf.type AS rtype
  FROM messages m LEFT JOIN attachments f ON f.id=m.attachment_id
  LEFT JOIN message_reads seen ON seen.message_id=m.id
  LEFT JOIN messages r ON r.id=m.reply_to LEFT JOIN attachments rf ON rf.id=r.attachment_id`;
function attachment(row,url) {
  return row.attachment_id ? {id:row.attachment_id,name:row.fname,type:row.ftype,size:row.fsize,url} : null;
}
function message(row, admin = false) {
  let file = attachment(row,admin ? '/api/admin/files/'+row.attachment_id : row.once_only ? null : '/api/messages/'+row.id+'/file');
  if (file && row.consumed_at && !admin) file = {id:null,name:'',type:file.type,size:0,url:null};
  const reply = row.rid && (!row.rdeleted || admin) ? {
    id:row.rid,senderId:row.rsender,text:row.ronce ? 'Bir martalik media' : row.rtext,
    kind:row.rtype ? kind(row.rtype) : 'text'
  } : null;
  return {id:row.id,senderId:row.sender_id,recipientId:row.recipient_id,text:row.text,createdAt:row.created_at,readAt:row.read_at || row.consumed_at || null,
    editedAt:row.edited_at,deletedAt:row.deleted_at,deleted:Boolean(row.deleted_at),once:Boolean(row.once_only),
    consumed:Boolean(row.consumed_at),forwarded:Boolean(row.forwarded),replyTo:reply?.id || null,replyPreview:reply,attachment:file};
}
async function readMessage(db,id,admin=false) {
  const row = await one(db,messageSelect+' WHERE m.id=?',id);
  return row && message(row,admin);
}
async function peer(db,id,me) {
  if (id===me) fail(400,"Boshqa foydalanuvchini tanlang.");
  const person = await one(db,'SELECT id,name,username,avatar FROM users WHERE id=? AND disabled=0',id);
  if (!person) missing();
  return person;
}
async function conversation(db,a,b,admin=false) {
  const pair = '((m.sender_id=? AND m.recipient_id=?) OR (m.recipient_id=? AND m.sender_id=?))';
  const rows = await all(db,messageSelect+' WHERE '+pair+(admin?'':' AND m.deleted_at IS NULL')+' ORDER BY m.created_at,m.rowid',a,b,a,b);
  const messages = rows.map(row=>message(row,admin));
  if (admin) {
    const map = new Map(messages.map(m=>[m.id,m]));
    for (const msg of messages) msg.history=[];
    const history = await all(db,`SELECT h.*,f.type AS ftype,f.name AS fname,f.size AS fsize FROM revisions h
      JOIN messages m ON m.id=h.message_id LEFT JOIN attachments f ON f.id=h.attachment_id WHERE `+pair+' ORDER BY h.edited_at,h.rowid',a,b,a,b);
    for (const h of history) map.get(h.message_id)?.history.push({text:h.text,editedAt:h.edited_at,attachment:attachment(h,'/api/admin/files/'+h.attachment_id)});
  }
  return messages;
}
async function people(db,me,search,admin) {
  const query = search.trim().replace(/^@/,'').toLowerCase();
  const users = await all(db,`SELECT u.id,u.name,u.avatar,u.username,c.alias,c.wallpaper
    FROM users u LEFT JOIN contacts c ON c.owner=? AND c.peer=u.id WHERE u.id<>? AND u.disabled=0 ORDER BY u.name`,me,me);
  const recent = await all(db,`WITH ranked AS (SELECT id,
    row_number() OVER(PARTITION BY CASE WHEN sender_id=? THEN recipient_id ELSE sender_id END ORDER BY created_at DESC,rowid DESC) AS n
    FROM messages WHERE (? OR deleted_at IS NULL) AND (sender_id=? OR recipient_id=?)) `+messageSelect+' JOIN ranked ON ranked.id=m.id AND ranked.n=1',me,Number(admin),me,me);
  const latest=new Map(recent.map(m=>[m.sender_id===me?m.recipient_id:m.sender_id,message(m,admin)]));
  const found=users.filter(u=>[u.name,u.username,u.alias].some(v=>v?.toLowerCase().includes(query))).map(u=>({
    ...pub(u),alias:u.alias || '',wallpaper:u.wallpaper || '',lastAt:latest.get(u.id)?.createdAt || null,lastMessage:latest.get(u.id) || null
  })).sort((a,b)=>(b.lastMessage?.createdAt || '').localeCompare(a.lastMessage?.createdAt || ''));
  return json({users:found});
}
async function profile(db,user,data) {
  const name = field(data.name ?? user.name,80,true);
  const username = field(data.username ?? user.username ?? '',32).replace(/^@/,'').toLowerCase();
  if (username && !/^[a-z0-9_]{3,32}$/.test(username)) fail(400,'Username uchun 3–32 ta harf, raqam yoki pastki chiziq kiriting.');
  const avatar = data.avatar ?? user.avatar;
  if (typeof avatar!=='string' || avatar.length>1000000 || (avatar && !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/i.test(avatar))) fail(400,'Profil rasmi JPEG, PNG yoki WebP formatida va 750 KB dan kichik bo‘lsin.');
  await run(db,'UPDATE users SET name=?,username=?,avatar=? WHERE id=?',name,username||null,avatar,user.id);
  return json({user:pub({...user,name,username,avatar},true)});
}
async function contact(db,owner,id,data) {
  await peer(db,id,owner);
  const previous = await one(db,'SELECT alias,wallpaper FROM contacts WHERE owner=? AND peer=?',owner,id);
  const alias = field(data.alias ?? previous?.alias ?? '',80);
  const wallpaper = field(data.wallpaper ?? previous?.wallpaper ?? '',1000000);
  if (wallpaper && !/^[a-zA-Z0-9_#-]{1,50}$/.test(wallpaper) && !/^data:image\/(jpeg|png|webp);base64,[a-zA-Z0-9+/]+=*$/.test(wallpaper)) fail(400,'Fon formati mos kelmadi.');
  await run(db,'INSERT INTO contacts(owner,peer,alias,wallpaper) VALUES(?,?,?,?) ON CONFLICT(owner,peer) DO UPDATE SET alias=excluded.alias,wallpaper=excluded.wallpaper',owner,id,alias,wallpaper);
  return json({alias,wallpaper});
}
async function upload(request,env,owner) {
  let decoded;
  try {decoded = decodeURIComponent(request.headers.get('X-Filename') || 'fayl');} catch {fail(400,'Fayl nomi noto‘g‘ri.');}
  const name = field(decoded.split(/[\/\\]/).pop().replace(/[\u0000-\u001f\u007f]/g,''),255,true);
  const claimed = (request.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase();
  const type = /^[a-z0-9.+-]+\/[a-z0-9.+-]+$/.test(claimed) ? claimed : 'application/octet-stream';
  const bytes = await bodyBytes(request,limit);
  if (!bytes.length) fail(400,'Bo‘sh faylni yuborib bo‘lmaydi.');
  const id = uuid();
  await env.MEDIA.put(id,bytes);
  try {await run(env.DB,'INSERT INTO attachments(id,owner,name,type,size,created_at) VALUES(?,?,?,?,?,?)',id,owner,name,type,bytes.length,now());}
  catch(e) {await env.MEDIA.delete(id);throw e;}
  return json({attachment:{id,name,type,size:bytes.length,url:null}},201);
}
async function ownedAttachment(db,id,owner) {
  if (typeof id!=='string') fail(400,'Faylni tanlang.');
  const row = await one(db,'SELECT * FROM attachments WHERE id=? AND owner=?',id,owner);
  if (!row) missing();
  return row;
}
function rangeFor(header,size) {
  if (!header) return null;
  const match=/^bytes=(\d*)-(\d*)$/.exec(header);
  if (!match || (!match[1] && !match[2])) return null;
  const start = match[1] ? Number(match[1]) : Math.max(0,size-Number(match[2]));
  const end = match[1] && match[2] ? Math.min(size-1,Number(match[2])) : size-1;
  if (!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start>end||start>=size) fail(416,'Oraliq xato.');
  return {offset:start,length:end-start+1};
}
async function binary(request,env,file,viewOnce=false) {
  const range = viewOnce ? null : rangeFor(request.headers.get('Range'),file.size);
  const object = await env.MEDIA.get(file.id,range ? {range} : undefined);
  if (!object) missing();
  const headers = {'Content-Type':file.type,'X-Content-Type-Options':'nosniff','Cache-Control':'private, no-store',
    'Referrer-Policy':'no-referrer','Cross-Origin-Resource-Policy':'same-origin',
    'Content-Security-Policy':"sandbox; default-src 'none'",
    'Content-Disposition':(kind(file.type)==='file' ? 'attachment' : 'inline')+"; filename*=UTF-8''"+encodeURIComponent(file.name).replace(/['()*]/g,c=>'%'+c.charCodeAt(0).toString(16))};
  if (!viewOnce) headers['Accept-Ranges']='bytes';
  if (range && object.range?.offset===range.offset && object.range?.length===range.length) {
    headers['Content-Length']=String(range.length);
    headers['Content-Range']='bytes '+range.offset+'-'+(range.offset+range.length-1)+'/'+file.size;
    return new Response(object.body,{status:206,headers});
  }
  headers['Content-Length']=String(file.size);
  return new Response(object.body,{headers});
}
async function send(db,user,id,data) {
  await peer(db,id,user.id);
  const text=field(data.text ?? '',16000);
  const file=data.attachmentId ? await ownedAttachment(db,data.attachmentId,user.id) : null;
  const once=data.once===true;
  if (!text && !file) fail(400,'Xabar yozing yoki fayl tanlang.');
  if (once && (!file || kind(file.type)==='file')) fail(400,'Bir martalik rejim rasm va video uchun.');
  if (data.replyTo) {
    const target=await one(db,'SELECT * FROM messages WHERE id=? AND deleted_at IS NULL',field(data.replyTo,64,true));
    if (!sameChat(target,user.id,id)) missing();
  }
  const mid=uuid();
  await run(db,'INSERT INTO messages(id,sender_id,recipient_id,text,attachment_id,once_only,reply_to,created_at) VALUES(?,?,?,?,?,?,?,?)',mid,user.id,id,text,file?.id||null,once?1:0,data.replyTo||null,now());
  return json({message:await readMessage(db,mid)},201);
}
async function modifyMessage(request,env,user,id,action) {
  const db=env.DB;
  const m=await one(db,'SELECT * FROM messages WHERE id=?',id);
  if (!m || m.deleted_at) missing();
  const isParticipant=ownChat(m,user.id);
  if (action==='open' && request.method==='POST') {
    if (m.recipient_id!==user.id || !m.once_only || !m.attachment_id) missing();
    if (m.consumed_at) fail(410,'Media avval ochilgan.');
    const file=await one(db,'SELECT * FROM attachments WHERE id=?',m.attachment_id);
    const response=await binary(request,env,file,true);
    const claimed=await one(db,'UPDATE messages SET consumed_at=? WHERE id=? AND consumed_at IS NULL AND deleted_at IS NULL AND attachment_id=? RETURNING id',now(),id,m.attachment_id);
    if (!claimed) {await response.body?.cancel();fail(410,'Media avval ochilgan.');}
    return response;
  }
  if (action==='file' && request.method==='GET') {
    if (!isParticipant || m.once_only || !m.attachment_id) missing();
    return binary(request,env,await one(db,'SELECT * FROM attachments WHERE id=?',m.attachment_id));
  }
  if (action==='forward' && request.method==='POST') {
    if (!isParticipant && user.role!=='admin') missing();
    if (m.once_only) fail(403,'Bir martalik mediani uzatish cheklangan.');
    const data=await form(request);
    const dest=await peer(db,field(data.peerId,64,true),user.id);
    const mid=uuid();
    const result=await one(db,`INSERT INTO messages(id,sender_id,recipient_id,text,attachment_id,forwarded,source_id,created_at)
      SELECT ?,?,?,text,attachment_id,1,id,? FROM messages WHERE id=? AND deleted_at IS NULL AND once_only=0 RETURNING id`,mid,user.id,dest.id,now(),id);
    if (!result) missing();
    return json({message:await readMessage(db,mid)},201);
  }
  if (action || (m.sender_id!==user.id && user.role!=='admin')) missing();
  if (request.method==='DELETE') {
    await run(db,`WITH RECURSIVE copies(id) AS (SELECT ? UNION ALL SELECT m.id FROM messages m JOIN copies c ON m.source_id=c.id)
      UPDATE messages SET deleted_at=? WHERE id IN (SELECT id FROM copies) AND deleted_at IS NULL`,id,now());
    return json({ok:true});
  }
  if (request.method==='PATCH') {
    const data=await form(request);
    const text=field(data.text ?? m.text,16000);
    let fileId=m.attachment_id;
    if (data.attachmentId !== undefined && data.attachmentId!==fileId) {
      const file=data.attachmentId ? await ownedAttachment(db,data.attachmentId,user.id) : null;
      if (m.once_only && (!file || kind(file.type)==='file')) fail(400,'Rasm yoki video tanlang.');
      fileId=file?.id || null;
    }
    if (!text && !fileId) fail(400,'Xabar bo‘sh bo‘lmasin.');
    if (m.once_only && m.consumed_at) fail(409,'Ochilgan mediani tahrirlab bo‘lmaydi.');
    const ts=now();
    const condition='id=? AND deleted_at IS NULL AND (once_only=0 OR consumed_at IS NULL) AND edited_at IS ?';
    const changes=await db.batch([
      sql(db,'INSERT INTO revisions(id,message_id,text,attachment_id,edited_at) SELECT ?,id,text,attachment_id,? FROM messages WHERE '+condition,uuid(),ts,id,m.edited_at),
      sql(db,'UPDATE messages SET text=?,attachment_id=?,edited_at=? WHERE '+condition,text,fileId,ts,id,m.edited_at)
    ]);
    if (!changes[1].meta.changes) fail(409,'Xabar o‘zgargan. Yangilang va qayta urinib ko‘ring.');
    return json({message:await readMessage(db,id,user.role==='admin'&&!isParticipant)});
  }
  missing();
}
async function admin(request,env,user,path) {
  if (user.role!=='admin') fail(403,'Administrator ruxsati kerak.');
  const db=env.DB;
  if (path[0]==='users' && path.length===1 && request.method==='GET') {
    const rows=await all(db,'SELECT * FROM users ORDER BY name');
    return json({users:rows.map(r=>pub(r,true))});
  }
  if (path[0]==='users' && path.length===1 && request.method==='POST') {
    const data=await form(request);
    const login=field(data.login,64,true).toLowerCase();
    if (!/^[a-z0-9_.-]{2,64}$/.test(login)) fail(400,'Login 2–64 ta lotin harfi, raqam, nuqta, tire yoki pastki chiziqdan iborat bo‘lsin.');
    const name=field(data.name || login,80,true);
    passCheck(data.password);
    const role=data.role ?? 'user';
    if (!['user','admin'].includes(role)) fail(400,'Rolni tekshiring.');
    const id=uuid();
    await run(db,'INSERT INTO users(id,login,password_hash,name,role) VALUES(?,?,?,?,?)',id,login,await hashPassword(data.password),name,role);
    return json({user:pub(await one(db,'SELECT * FROM users WHERE id=?',id),true)},201);
  }
  if (path[0]==='users' && path.length===2 && request.method==='PATCH') {
    const target=await one(db,'SELECT * FROM users WHERE id=?',path[1]);
    if (!target) missing();
    const data=await form(request);
    const role=data.role ?? target.role;
    if (!['admin','user'].includes(role) || (data.disabled!==undefined && typeof data.disabled!=='boolean')) fail(400,'Hisob sozlamalarini tekshiring.');
    const disabled=data.disabled===undefined ? target.disabled : Number(data.disabled);
    const name=field(data.name ?? target.name,80,true);
    if ((disabled || role!=='admin') && target.id===user.id) fail(400,'O‘z administrator hisobingizni cheklab bo‘lmaydi.');
    if (data.password!==undefined) passCheck(data.password);
    const nextHash=data.password ? await hashPassword(data.password) : null;
    const operations=[sql(db,'UPDATE users SET name=?,role=?,disabled=?,password_hash=coalesce(?,password_hash) WHERE id=? AND EXISTS (SELECT 1 FROM users WHERE id=? AND role=\'admin\' AND disabled=0)',name,role,disabled,nextHash,target.id,user.id)];
    if (nextHash || target.role!==role || disabled) operations.push(sql(db,'DELETE FROM sessions WHERE user_id=?',target.id));
    await db.batch(operations);
    return json({user:pub(await one(db,'SELECT * FROM users WHERE id=?',target.id),true)});
  }
  if (path[0]==='files' && path.length===2 && request.method==='GET') {
    const file=await one(db,'SELECT * FROM attachments WHERE id=?',path[1]);
    if (!file) missing();
    return binary(request,env,file);
  }
  if (path[0]==='chats' && path.length===3 && request.method==='GET') return json({messages:await conversation(db,path[1],path[2],true)});
  if (path[0]==='chats' && path.length===1 && request.method==='GET') {
    const rows=await all(db,`SELECT x.*, a.name AS aname,b.name AS bname,a.avatar AS aavatar,b.avatar AS bavatar FROM
      (SELECT min(sender_id,recipient_id) a,max(sender_id,recipient_id) b,max(created_at) lastAt FROM messages GROUP BY min(sender_id,recipient_id),max(sender_id,recipient_id)) x
      JOIN users a ON a.id=x.a JOIN users b ON b.id=x.b ORDER BY x.lastAt DESC`);
    return json({chats:rows.map(r=>({a:{id:r.a,name:r.aname,avatar:r.aavatar},b:{id:r.b,name:r.bname,avatar:r.bavatar},lastAt:r.lastAt}))});
  }
  missing();
}
export async function handleApi(request,env) {
  try {
    const url=new URL(request.url);
    const [base,...parts]=url.pathname.split('/').filter(Boolean);
    if (base!=='api') missing();
    const [resource,id,action]=parts;
    const origin=request.headers.get('Origin');
    if (!['GET','HEAD'].includes(request.method) && ((origin && origin!==url.origin) || request.headers.get('Sec-Fetch-Site')==='cross-site')) fail(403,'So‘rov manbasi mos kelmadi.');
    const db=env.DB;
    if (resource==='login' && !id && request.method==='POST') return await login(request,db);
    const token=sessionToken(request);
    const tokenHash=token && await digest(token);
    const user=tokenHash && await one(db,'SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires>? AND u.disabled=0',tokenHash,Date.now());
    const expected=request.headers.get('X-Havo-Account');
    if (expected && expected!==user?.id) return json({error:'Faol profil o‘zgardi.'},409,{'X-Havo-Account-Changed':'1'});
    if (resource==='accounts' && parts.length<=2) return await accounts(request,db,id,user);
    if (!user) fail(401,'Kirish uchun login va parolni kiriting.');
    if (resource==='logout' && !id && request.method==='POST') {
      await run(db,'DELETE FROM sessions WHERE token_hash=?',tokenHash);
      return json({ok:true},200,{'Set-Cookie':cookie(request,'',0)});
    }
    if (resource==='me' && !id) {
      if (request.method==='GET') return json({user:pub(user,true)});
      if (request.method==='PATCH') return await profile(db,user,await form(request));
    }
    if (resource==='people' && !id && request.method==='GET') return await people(db,user.id,url.searchParams.get('q') || '',user.role==='admin');
    if (resource==='contacts' && id && !action && request.method==='PATCH') return await contact(db,user.id,id,await form(request));
    if (resource==='uploads' && !id && request.method==='POST') return await upload(request,env,user.id);
    if (resource==='chats' && id && action==='read' && parts.length===3 && request.method==='POST') {
      const {messageIds}=await form(request);
      if (!Array.isArray(messageIds) || messageIds.length>100 || !messageIds.every(value=>typeof value==='string' && value.length<=64)) {
        fail(400,'Xabarlar ro‘yxatini tekshiring.');
      }
      await run(db,`INSERT OR IGNORE INTO message_reads(message_id,read_at)
        SELECT id,? FROM messages WHERE recipient_id=? AND sender_id=? AND deleted_at IS NULL
        AND id IN (SELECT value FROM json_each(?))`,now(),user.id,id,JSON.stringify(messageIds));
      return json({ok:true});
    }
    if (resource==='chats' && id && !action) {
      if (request.method==='GET') {
        await peer(db,id,user.id);
        const messages=await conversation(db,user.id,id,user.role==='admin');
        const prefs=await one(db,'SELECT wallpaper FROM contacts WHERE owner=? AND peer=?',user.id,id);
        return json({messages,wallpaper:prefs?.wallpaper || ''});
      }
      if (request.method==='POST') return await send(db,user,id,await form(request));
    }
    if (resource==='messages' && id && parts.length<=3) return await modifyMessage(request,env,user,id,action);
    if (resource==='admin') return await admin(request,env,user,parts.slice(1));
    missing();
  } catch(error) {
    if (error instanceof ApiError) return json({error:error.message},error.status);
    if (/UNIQUE constraint/i.test(String(error.message)+' '+String(error.cause))) return json({error:'Bu login yoki username band.'},409);
    console.error('Chat API:',error.name,error.message);
    return json({error:'Server so‘rovni bajara olmadi.'},500);
  }
}

export {ApiError, fail, field, form, json, one, passCheck, run, sql};
