import {test} from 'node:test';
import assert from 'node:assert/strict';
import {handleApi,hashPassword} from '../server/api.js';
import {handleEmailAuth} from '../server/future-email.js';
import {makeEnvironment} from './adapter.mjs';

async function fixture() {
  const env=await makeEnvironment();
  const password='Test-account9!';
  const hash=await hashPassword(password);
  const users=['owner','sender','reader','other'];
  const sessions={};
  function call(account,method,path,data,headers={}) {
    const raw=data instanceof Uint8Array;
    const request=new Request('https://chat.example/api/'+path,{method,
      headers:{...(sessions[account]?{cookie:sessions[account]}:{}),...(data!==undefined?{'Content-Type':raw?'image/png':'application/json'}:{}),...headers},
      body:data===undefined ? undefined : raw ? data : JSON.stringify(data)});
    return handleApi(request,env);
  }
  for (const id of users) {
    await env.DB.prepare('INSERT INTO users(id,login,password_hash,name,role) VALUES(?,?,?,?,?)').bind(id,id,hash,id,id==='owner'?'admin':'user').run();
    const res=await call(null,'POST','login',{login:id,password});
    assert.equal(res.status,200);
    sessions[id]=res.headers.get('set-cookie').split(';')[0];
  }
  async function ok(account,method,path,data,headers) {
    const res=await call(account,method,path,data,headers);
    assert.ok(res.ok,method+' '+path+' '+res.status+' '+await res.clone().text());
    return res.json();
  }
  async function upload() {
    const data=await ok('sender','POST','uploads',new Uint8Array([1,2,3]),{'X-Filename':'photo.png'});
    return data.attachment.id;
  }
  return {env,call,ok,upload};
}

test('Only the intended recipient can open one-time media, exactly once across simultaneous requests',async()=>{
  const {call,ok,upload}=await fixture();
  const {message}=await ok('sender','POST','chats/reader',{attachmentId:await upload(),once:true});
  const path='messages/'+message.id;
  for(const viewer of ['reader','sender','other']) assert.equal((await call(viewer,'GET',path+'/file')).status,404);
  for(const viewer of ['sender','other']) assert.equal((await call(viewer,'POST',path+'/open')).status,404);
  const simultaneous=await Promise.all([call('reader','POST',path+'/open'),call('reader','POST',path+'/open')]);
  assert.deepEqual(simultaneous.map(r=>r.status).sort(),[200,410]);
  const consumed=(await ok('reader','GET','chats/sender')).messages[0];
  assert.equal(consumed.consumed,true);
  assert.equal(consumed.attachment.url,null);
  assert.equal((await call('reader','POST',path+'/forward',{peerId:'other'})).status,403);
  const archive=await ok('owner','GET','admin/chats/sender/reader');
  assert.ok((await call('owner','GET',archive.messages[0].attachment.url.slice(5))).ok);
});

test('Edit history retains both attachments and deletion withdraws forwarded copies',async()=>{
  const {call,ok,upload}=await fixture();
  const {message}=await ok('sender','POST','chats/reader',{text:'before',attachmentId:await upload()});
  const path='messages/'+message.id;
  await ok('sender','PATCH',path,{text:'after',attachmentId:await upload()});
  const reply=(await ok('reader','POST','chats/sender',{text:'Reply',replyTo:message.id})).message;
  assert.equal(reply.replyPreview.text,'after');
  const copy=(await ok('reader','POST',path+'/forward',{peerId:'other'})).message;
  assert.equal(copy.forwarded,true);
  await ok('sender','DELETE',path);
  assert.equal((await call('reader','GET',path+'/file')).status,404);
  assert.equal((await call('other','GET','messages/'+copy.id+'/file')).status,404);
  const thread=(await ok('reader','GET','chats/sender')).messages;
  assert.equal(thread.length,1);
  assert.equal(thread[0].replyPreview,null);
  const archive=(await ok('owner','GET','admin/chats/sender/reader')).messages[0];
  assert.equal(archive.deleted,true);
  assert.equal(archive.text,'after');
  assert.equal(archive.history[0].text,'before');
  assert.notEqual(archive.history[0].attachment.id,archive.attachment.id);
  assert.equal((await call('other','GET',archive.attachment.url.slice(5))).status,403);
});

test('Private aliases, username search, wallpaper, provisioning and session revocation',async()=>{
  const {call,ok}=await fixture();
  await ok('reader','PATCH','me',{username:'u_Reader',name:'Reader'});
  await ok('sender','PATCH','contacts/reader',{alias:'Friend',wallpaper:'lavender'});
  const {users}=await ok('sender','GET','people?q=@u_Reader');
  assert.equal(users[0].alias,'Friend');
  assert.equal(users[0].login,undefined);
  assert.equal((await ok('other','GET','people?q=u_reader')).users[0].alias,'');
  assert.equal((await ok('sender','GET','chats/reader')).wallpaper,'lavender');
  assert.equal((await call('reader','GET','admin/users')).status,403);
  assert.equal((await call(null,'POST','email/register',{})).status,401);
  await ok('owner','POST','admin/users',{login:'new',password:'Strong_password9',name:'New',role:'user'});
  await ok('owner','PATCH','admin/users/reader',{disabled:true});
  assert.equal((await call('reader','GET','me')).status,401);
});

test('Optional email accounts become usable only after a single verification',async()=>{
  const {env}=await fixture();
  let token;
  const call=(endpoint,data)=>handleEmailAuth(new Request('https://chat.example/api/email/'+endpoint,{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)
  }),env,{sendVerification:async msg=>{token=msg.token;}});
  const credentials={email:'alice@example.test',password:'Password.8'};
  assert.equal((await call('register',{...credentials,password:'weak'})).status,400);
  assert.equal((await call('register',credentials)).status,202);
  assert.equal((await call('login',credentials)).status,401);
  assert.equal((await call('verify',{token})).status,200);
  assert.equal((await call('verify',{token})).status,410);
  assert.equal((await call('login',credentials)).status,200);
});

test('Admin chat retains viewed media, deleted messages and original attachments in place',async()=>{
  const {ok,call}=await fixture();
  const ids=[];
  for(const type of ['image/png','video/mp4']){
    const upload=async byte=>(await ok('sender','POST','uploads',new Uint8Array([byte]),{'Content-Type':type,'X-Filename':'media'})).attachment.id;
    const original=await upload(1);
    const replacement=await upload(2);
    const {message}=await ok('sender','POST','chats/owner',{attachmentId:original,once:true,text:'Old'});
    const path='messages/'+message.id;
    ids.push(message.id);
    await ok('sender','PATCH',path,{attachmentId:replacement,text:'New'});
    assert.equal((await call('owner','POST',path+'/open')).status,200);
    const before=(await ok('owner','GET','chats/sender')).messages.at(-1);
    assert.equal(before.consumed,true);
    assert.equal((await call('owner','GET',before.attachment.url.slice(5))).status,200);
    const ordinary=(await ok('sender','GET','chats/owner')).messages.at(-1);
    assert.equal(ordinary.attachment.url,null);
    assert.equal(ordinary.history,undefined);
    await ok(type==='image/png'?'owner':'sender','DELETE',path);
    const after=(await ok('owner','GET','chats/sender')).messages.at(-1);
    assert.equal(after.deleted,true);
    assert.equal(after.text,'New');
    assert.equal(after.history[0].text,'Old');
    for(const [file,byte] of [[after.attachment,2],[after.history[0].attachment,1]]){
      const url=file.url.slice(5);
      assert.deepEqual(new Uint8Array(await (await call('owner','GET',url)).arrayBuffer()),new Uint8Array([byte]));
      assert.equal((await call('sender','GET',url)).status,403);
    }
  }
  const {message}=await ok('owner','POST','chats/sender',{text:'Admin xabari'});
  ids.push(message.id);
  await ok('owner','DELETE','messages/'+message.id);
  const ownerChat=await ok('owner','GET','chats/sender');
  assert.deepEqual(ownerChat.messages.map(m=>m.id),ids);
  assert.ok(ownerChat.messages.every(m=>m.deleted));
  assert.deepEqual((await ok('sender','GET','chats/owner')).messages,[]);
  const latest=async(actor,peer)=>(await ok(actor,'GET','people')).users.find(p=>p.id===peer).lastMessage;
  assert.equal((await latest('owner','sender')).id,message.id);
  assert.equal(await latest('sender','owner'),null);
});

test('Read receipts are recorded only for messages seen by their recipient',async()=>{
  const {ok}=await fixture();
  const send=async text=>(await ok('sender','POST','chats/reader',{text})).message.id;
  const visible=await send('Visible');
  const offscreen=await send('Offscreen');
  const {message:reverse}=await ok('reader','POST','chats/sender',{text:'Reply'});
  const get=async()=>(await ok('sender','GET','chats/reader')).messages;
  const mark=(user,peer,ids)=>ok(user,'POST','chats/'+peer+'/read',{messageIds:ids});
  await ok('reader','GET','people');
  await ok('owner','GET','admin/chats/reader/sender');
  await ok('reader','GET','chats/sender');
  await mark('sender','reader',[visible]);
  await mark('other','sender',[visible]);
  await mark('owner','sender',[visible]);
  assert.ok((await get()).every(m=>m.readAt===null));
  await mark('reader','sender',[visible,reverse.id]);
  const first=(await get()).find(m=>m.id===visible).readAt;
  assert.ok(first);
  await mark('reader','sender',[visible]);
  const receipts=new Map((await get()).map(m=>[m.id,m.readAt]));
  assert.equal(receipts.get(visible),first);
  assert.equal(receipts.get(offscreen),null);
  assert.equal(receipts.get(reverse.id),null);
});

test('A browser can switch authenticated profiles and sign out of just one account',async()=>{
  const {env}=await fixture();
  const jar=new Map();
  async function request(method,path,data,extraHeaders={}) {
    const url=new URL('https://chat.example/api/'+path);
    const cookies=[...jar].filter(([,c])=>url.pathname.startsWith(c.path)).map(([key,c])=>key+'='+c.value);
    const res=await handleApi(new Request(url,{method,headers:{cookie:cookies.join('; '),'Content-Type':'application/json',...extraHeaders},
      body:data===undefined?undefined:JSON.stringify(data)}),env);
    for(const field of res.headers.getSetCookie()){
      const [pair]=field.split(';'),[key,value]=pair.split('=');
      assert.match(field,/HttpOnly/);assert.match(field,/Secure/);
      if(value)jar.set(key,{value,path:/; Path=([^;]+)/.exec(field)[1]});else jar.delete(key);
    }
    return res;
  }
  const credentials=login=>({login,password:'Test-account9!'});
  await request('POST','login',credentials('owner'));
  jar.delete('havo_profile_owner'); // An existing login issued before profile switching.
  assert.equal((await request('POST','accounts/add',{login:'reader',password:'wrong'})).status,401);
  assert.equal((await (await request('GET','me')).json()).user.id,'owner');
  assert.equal((await request('POST','accounts/add',credentials('reader'))).status,200);
  assert.equal((await request('GET','admin/users')).status,403);
  assert.equal((await request('POST','chats/sender',{text:'unsent'},{'X-Havo-Account':'owner'})).status,409);
  let list=await (await request('GET','accounts')).json();
  assert.deepEqual(list.accounts.map(a=>a.id).sort(),['owner','reader']);
  assert.equal(list.user.id,'reader');
  assert.equal((await request('POST','accounts/switch',{accountId:'other'})).status,403);
  assert.equal((await request('POST','accounts/switch',{accountId:'owner'})).status,200);
  assert.equal((await request('GET','admin/users')).status,200);
  const signedOut=await (await request('POST','accounts/logout')).json();
  assert.equal(signedOut.user.id,'reader');
  assert.equal((await request('POST','accounts/switch',{accountId:'owner'})).status,403);
  assert.equal((await (await request('POST','accounts/logout')).json()).user,null);
  assert.deepEqual((await (await request('GET','accounts')).json()).accounts,[]);
});

test('Revoking a saved account prevents switching back to it',async()=>{
  const {env,call,ok}=await fixture();
  const res=await call(null,'POST','login',{login:'reader',password:'Test-account9!'});
  const standby=res.headers.getSetCookie().find(line=>line.startsWith('havo_profile_')).split(';')[0];
  await ok('owner','PATCH','admin/users/reader',{disabled:true});
  const request=new Request('https://chat.example/api/accounts/switch',{method:'POST',headers:{cookie:standby,'Content-Type':'application/json'},body:JSON.stringify({accountId:'reader'})});
  assert.equal((await handleApi(request,env)).status,403);
});
