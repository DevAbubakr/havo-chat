import React, { useEffect, useRef, useState } from 'react';
import { AttachmentEditor, MessageMedia } from './Media';
import {accountChanged,accountFetch} from './account-session.js';
import './chat.css';

const icons = {
  bubble: <path d="M21 11.5a8 8 0 0 1-8 8H8l-5 2 1.4-4.7A8 8 0 0 1 3 12v-1a8 8 0 0 1 8-8h2a8 8 0 0 1 8 8Z" />,
  edit: <><path d="M14 5H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-7"/><path d="m12 14 2.5-.6L21 7a2 2 0 0 0-3-3l-6.4 6.6Z"/></>,
  search: <><circle cx="10.8" cy="10.8" r="6.5"/><path d="m16 16 4.5 4.5"/></>,
  users: <><circle cx="9" cy="8" r="3.4"/><path d="M2 20c0-4 2.8-6.3 7-6.3s7 2.3 7 6.3m0-15a3.3 3.3 0 0 1 0 6.3m2 3a5 5 0 0 1 4 5"/></>,
  user: <><circle cx="12" cy="8" r="3.6"/><path d="M5 21v-1.5a7 7 0 0 1 14 0V21"/></>,
  dots: <><circle cx="5" cy="12" r="1" fill="currentColor"/><circle cx="12" cy="12" r="1" fill="currentColor"/><circle cx="19" cy="12" r="1" fill="currentColor"/></>,
  send: <><path d="m21 3-7 18-3.5-7.5L3 10Z"/><path d="m10.5 13.5 6-6"/></>,
  photo: <><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="9.5" r="1.5"/><path d="m4 17 4-5 4 3.5 4-5 5 6"/></>,
  attach: <path d="m9 11 6-6a4 4 0 0 1 5.6 5.7l-9 9A5.8 5.8 0 0 1 3.4 12l8.9-9m3.3 5.8-7.5 7.5a1.6 1.6 0 0 1-2.2-2.2l7.3-7.3"/>,
  shield: <><path d="m12 3 8 3v6c0 4.5-4.5 7.7-8 9-3.5-1.3-8-4.5-8-9V6Z"/><path d="m8.6 12 2.2 2.2 4.5-4.6"/></>,
  logout: <><path d="M10 4H5v16h5m3-4 4-4-4-4m4 4H8"/></>,
  close: <path d="m6 6 12 12M18 6 6 18"/>, back: <path d="m14 5-7 7 7 7"/>,
  reply: <path d="m9 5-6 6 6 6m-6-6h9c5 0 8 3 9 8"/>,
  forward: <path d="m15 5 6 6-6 6m6-6h-9c-5 0-8 3-9 8"/>,
  trash: <><path d="M3 7h18M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5m4-5v5"/></>,
  history: <><path d="M3 5v5h5m-4-2a8.5 8.5 0 1 1-1 7m9-8v5l3 2"/></>,
  doubleCheck: <path d="m1 12 4 4L16 5m-6 9 2 2L23 5"/>,
  check: <path d="m4 12 5 5L20 6"/>, file: <><path d="M5 3h9l5 5v13H5ZM14 3v6h5m-10 5h6"/></>,
  lock: <><rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></>,
  settings: <><path d="M4 7h6m4 0h6M4 17h10m4 0h2"/><circle cx="12" cy="7" r="2.5"/><circle cx="16" cy="17" r="2.5"/></>,
  moon: <path d="M20.4 15.2A8.5 8.5 0 0 1 8.8 3.6 8.5 8.5 0 1 0 20.4 15.2Z"/>,
  sun: <><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/></>,
};
function Icon({ name, size = 20 }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{icons[name]}</svg>;
}
function IconButton({ icon, label, className = '', ...props }) {
  return <button type="button" className={'ch-icon '+className} aria-label={label} title={label} {...props}><Icon name={icon}/></button>;
}
function Avatar({ person, size = '' }) {
  const name = person?.name || person?.username || '?';
  const hue = Array.from(name).reduce((sum, c) => sum + c.charCodeAt(0) * 17, 0) % 360;
  return <span className={'ch-avatar '+size} style={{'--avatar-h': hue}}>
    {person?.avatar ? <img src={person.avatar} alt=""/> : name.split(/\s+/).slice(0,2).map(v=>v[0]).join('').toLocaleUpperCase()}
  </span>;
}
function Modal({ title, children, close, wide = false }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    el.showModal();
    return () => el.close();
  }, []);
  return <dialog className={'ch-modal '+(wide ? 'ch-wide':'')} aria-label={title} ref={ref} onCancel={e=>{e.preventDefault();close();}} onClick={e=>{if(e.target===ref.current) close();}}>
    <section><header><h2>{title}</h2><IconButton icon="close" label="Yopish" onClick={close}/></header>{children}</section>
  </dialog>;
}
function MenuItem({icon, children, onClick, danger}) {
  return <button type="button" className={'ch-menuitem '+(danger?'ch-danger':'')} onClick={onClick}><Icon name={icon} size={17}/>{children}</button>;
}
const time = value => value ? new Date(value).toLocaleTimeString('uz-UZ', {hour:'2-digit',minute:'2-digit',hour12:false}) : '';
const day = value => {
  const date = new Date(value);
  return date.toDateString() === new Date().toDateString() ? 'Bugun' : date.toLocaleDateString('uz-UZ',{day:'numeric',month:'long',year:'numeric'});
};
function dateKey(value) {return new Date(value).toDateString();}
const walls = [{id:'mint',name:'Yalpiz'}, {id:'sky',name:'Osmon'}, {id:'sand',name:'Qum'}, {id:'lilac',name:'Nastarin'}];

async function api(path, method = 'GET', body) {
  const res = await accountFetch('/api' + path, {method, credentials:'same-origin', cache:'no-store',
    ...(body === undefined ? {} : {headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})});
  const data = await res.json().catch(()=>({}));
  if (!res.ok) { const error = new Error(data.error || 'Amal bajarilmadi. Qayta urinib ko‘ring.'); error.status=res.status; throw error; }
  return data;
}
async function uploadAttachment(file) {
  const res=await accountFetch('/api/uploads',{method:'POST',body:file,headers:{
    'Content-Type':file.type || 'application/octet-stream','X-Filename':encodeURIComponent(file.name)
  }});
  const data=await res.json().catch(()=>({}));
  if(!res.ok)throw new Error(data.error || 'Fayl yuklanmadi.');
  return data.attachment.id;
}
function displayName(person) {return person?.alias || person?.name || person?.username || 'Foydalanuvchi';}
function preview(message) {
  if (!message) return '';
  if (message.deletedAt || message.deleted) return 'Xabar o‘chirilgan';
  if (message.once && message.consumed) return message.attachment?.type?.startsWith('video') ? 'Video o‘chirilgan' : 'Rasm o‘chirilgan';
  if (message.once) return 'Bir martalik media';
  return message.text || (message.attachment?.type?.startsWith('image') ? 'Rasm' : message.attachment?.type?.startsWith('video') ? 'Video' : message.attachment?.name || 'Fayl');
}
function Receipt({readAt}) {
  const label=readAt?'O‘qilgan':'Yuborilgan';
  return <span className="ch-receipt" role="img" aria-label={label} title={label}>
    <Icon name={readAt?'doubleCheck':'check'} size={16}/>
  </span>;
}
function PersonRow({person,selected,onClick,contacts,userId}) {
  return <button type="button" className={'ch-person '+(selected?'ch-selected':'')} onClick={onClick}>
    <Avatar person={person}/><span className="ch-person-copy"><strong>{displayName(person)}</strong><small>{contacts ? (person.username ? '@'+person.username : 'Kontakt') : preview(person.lastMessage)}</small></span>
    {!contacts && person.lastAt && <span className="ch-rowtime">{person.lastMessage?.senderId===userId && <Receipt readAt={person.lastMessage.readAt}/>} {time(person.lastAt)}</span>}
  </button>;
}
function Profile({user,onUserChange,close}) {
  const [form,setForm] = useState({name:user.name || '',username:user.username || '',avatar:user.avatar || ''});
  const [error,setError] = useState(''),[busy,setBusy] = useState(false);
  const imageInput = useRef();
  async function changePicture(event) {
    const file=event.target.files[0]; if(!file) return;
    const url=URL.createObjectURL(file);
    try {
      const img=new Image();img.src=url;await img.decode();
      const canvas=document.createElement('canvas');canvas.width=canvas.height=320;
      const side=Math.min(img.width,img.height);
      canvas.getContext('2d').drawImage(img,(img.width-side)/2,(img.height-side)/2,side,side,0,0,320,320);
      setForm(f=>({...f,avatar:canvas.toDataURL('image/jpeg',0.85)}));setError('');
    }catch{setError('Rasm ochilmadi. Boshqa rasmni tanlang.');}finally{URL.revokeObjectURL(url);}
  }
  async function save(event) {
    event.preventDefault();setBusy(true);setError('');
    try{const {user:updated}=await api('/me','PATCH',form);onUserChange(updated);close();}
    catch(e){setError(e.message);}finally{setBusy(false);}
  }
  return <Modal title="Profilim" close={close}><form className="ch-form" onSubmit={save}>
    <div className="ch-avatar-editor"><Avatar person={form} size="ch-large"/><button type="button" className="ch-secondary" onClick={()=>imageInput.current.click()}>Rasmni tanlash</button><input type="file" hidden accept="image/*" ref={imageInput} onChange={changePicture}/></div>
    <label>Ismingiz<input required maxLength={80} value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/></label>
    <label>Username<input pattern="[A-Za-z0-9_]{3,32}" maxLength={32} placeholder="masalan, dilshod" value={form.username} onChange={e=>setForm({...form,username:e.target.value.replace(/^@/,'')})}/></label>
    <small>Username orqali boshqalar sizni qidira oladi. 3–32 ta lotin harfi, raqam yoki pastki chiziq kiriting.</small>
    {error && <div role="alert" className="ch-error">{error}</div>}<button className="ch-primary" disabled={busy}>Saqlash</button>
  </form></Modal>;
}
function Alias({person,close,saved}) {
  const [name,setName]=useState(person.alias || ''),[error,setError]=useState('');
  return <Modal title="Kontakt nomi" close={close}><form className="ch-form" onSubmit={async e=>{e.preventDefault();try{await api('/contacts/'+person.id,'PATCH',{alias:name.trim()});saved();close();}catch(err){setError(err.message);}}}>
    <div className="ch-avatar-editor"><Avatar person={person}/><div><strong>{person.name}</strong><div className="ch-muted">{person.username && '@'+person.username}</div></div></div>
    <label>Sizga ko‘rinadigan nom<input autoFocus maxLength={80} placeholder={person.name} value={name} onChange={e=>setName(e.target.value)}/></label>
    {error && <div role="alert" className="ch-error">{error}</div>}<button className="ch-primary">Saqlash</button></form></Modal>;
}
async function wallpaperImage(file) {
  const src=URL.createObjectURL(file);
  try {
    const img=new Image();img.src=src;
    try {await img.decode();}catch{throw new Error('Rasm ochilmadi. Boshqa rasmni tanlang.');}
    const scale=Math.min(1,1000/Math.max(img.width,img.height));
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));
    canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
    return canvas.toDataURL('image/jpeg',.72);
  } finally { URL.revokeObjectURL(src); }
}
function AvatarTitle({person,subtitle}) {
  return <><Avatar person={person}/><div className="ch-title-copy"><strong>{displayName(person)}</strong><small>{subtitle || (person?.username ? '@'+person.username : 'Shaxsiy suhbat')}</small></div></>;
}

function MessageHistory({versions}) {
  if (!versions?.length) return null;
  return <details className="ch-versions">
    <summary>Oldingi holatlar ({versions.length})</summary>
    {versions.map((version,index)=><div className="ch-history" key={index}>
      <time>{day(version.editedAt)} · {time(version.editedAt)}</time>
      {version.text && <p>{version.text}</p>}
      {version.attachment && <MessageMedia media={version.attachment}/>}
    </div>)}
  </details>;
}

function AccountSwitcher({user,close,edit}) {
  const [accounts,setAccounts]=useState([user]);
  const [adding,setAdding]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
  useEffect(()=>{
    let alive=true;
    api('/accounts').then(data=>{if(alive)setAccounts(data.accounts);})
      .catch(err=>{if(alive)setError(err.message);});
    return ()=>{alive=false;};
  },[]);
  async function change(action,data) {
    if (busy) return;
    setBusy(true);setError('');
    try {
      await api('/accounts/'+action,'POST',data);
      accountChanged();
    } catch(err) {setError(err.message);setBusy(false);}
  }
  function add(event) {
    event.preventDefault();
    const fields=new FormData(event.currentTarget);
    change('add',{login:fields.get('login').trim(),password:fields.get('password')});
  }
  return <Modal title={adding?'Profil qo‘shish':'Profillar'} close={()=>{if(!busy)close();}}>
    {adding ? <form className="ch-form" onSubmit={add}>
      <label>Login<input name="login" autoComplete="username" autoCapitalize="none" maxLength={64} required autoFocus/></label>
      <label>Parol<input name="password" type="password" autoComplete="current-password" maxLength={256} required/></label>
      <div className="ch-buttons"><button className="ch-secondary" type="button" disabled={busy} onClick={()=>{setAdding(false);setError('');}}>Orqaga</button>
        <button className="ch-primary" disabled={busy}>{busy?'Kirilmoqda…':'Kirish'}</button></div>
    </form> : <>
      <div className="ch-account-list">{accounts.map(person=><button type="button" className="ch-person" key={person.id}
        disabled={busy || person.id===user.id} onClick={()=>change('switch',{accountId:person.id})}>
        <AvatarTitle person={person} subtitle={person.username?'@'+person.username:person.login}/>
        {person.id===user.id && <span className="ch-active-account"><Icon name="check" size={15}/>Faol</span>}
      </button>)}</div>
      <div className="ch-account-actions"><button type="button" className="ch-primary" disabled={busy} onClick={()=>{setAdding(true);setError('');}}>Profil qo‘shish</button>
        <button type="button" className="ch-secondary" disabled={busy} onClick={edit}>Profilni tahrirlash</button></div>
    </>}
    {error && <p role="alert" className="ch-error">{error}</p>}
  </Modal>;
}

function AdminPanel({user,close,onUpdated}) {
  const [tab,setTab]=useState('users'),[users,setUsers]=useState([]),[chats,setChats]=useState([]),[conversation,setConversation]=useState(null),[messages,setMessages]=useState([]),[form,setForm]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const [moderation,setModeration]=useState(null);
  const load=async()=>{const [a,b]=await Promise.all([api('/admin/users'),api('/admin/chats')]);setUsers(a.users);setChats(b.chats);};
  useEffect(()=>{load().catch(e=>setError(e.message));},[]);
  useEffect(()=>{
    if(!conversation)return;
    let active=true;
    const refresh=()=>api('/admin/chats/'+conversation.a.id+'/'+conversation.b.id).then(r=>{if(active)setMessages(r.messages);}).catch(e=>{if(active)setError(e.message);});
    refresh();const id=setInterval(refresh,3500);return()=>{active=false;clearInterval(id);};
  },[conversation]);
  function switchTab(t){setModeration(null);setTab(t);setConversation(null);setForm(null);setError('');}
  async function save(e) {
    e.preventDefault();setBusy(true);setError('');
    const body={name:form.name,role:form.role};
    if(!form.id)body.login=form.login;
    if(form.password)body.password=form.password;
    if(form.id)body.disabled=!!form.disabled;
    try{await api('/admin/users'+(form.id?'/'+form.id:''),form.id?'PATCH':'POST',body);await load();onUpdated();setForm(null);}
    catch(err){setError(err.message);}finally{setBusy(false);}
  }
  async function moderate(event) {
    event.preventDefault();if(busy || !moderation)return;setBusy(true);setError('');
    try {
      const body={text:moderation.text};
      if(moderation.file)body.attachmentId=await uploadAttachment(moderation.file);
      const deleting=moderation.type==='delete';
      await api('/messages/'+moderation.id,deleting?'DELETE':'PATCH',deleting?undefined:body);
      const data=await api('/admin/chats/'+conversation.a.id+'/'+conversation.b.id);
      setMessages(data.messages);setModeration(null);onUpdated();
    } catch(err){setError(err.message);}finally{setBusy(false);}
  }
  return <Modal title="Admin paneli" wide close={close}>
    <div className="ch-tabs ch-admin-tabs"><button className={tab==='users'?'active':''} onClick={()=>switchTab('users')}>Foydalanuvchilar</button><button className={tab==='chats'?'active':''} onClick={()=>switchTab('chats')}>Yozishmalar</button></div>
    {error && <div role="alert" className="ch-error">{error}</div>}
    {tab==='users' && (form ? <form className="ch-form" onSubmit={save}>
      <h3>{form.id?'Hisobni tahrirlash':'Hisob yaratish'}</h3>
      <label>Ism<input required value={form.name} maxLength={80} onChange={e=>setForm({...form,name:e.target.value})}/></label>
      <label>Login<input required value={form.login || ''} disabled={!!form.id} autoComplete="off" onChange={e=>setForm({...form,login:e.target.value})}/></label>
      <label>{form.id?'Yangi parol (ixtiyoriy)':'Parol'}<input type="password" minLength={8} required={!form.id} autoComplete="new-password" value={form.password} onChange={e=>setForm({...form,password:e.target.value})}/></label>
      <small>Parol kamida 8 belgidan iborat bo‘lib, katta harf, raqam va maxsus belgini o‘z ichiga olishi kerak.</small>
      <label>Huquqlar<select value={form.role} onChange={e=>setForm({...form,role:e.target.value})}><option value="user">Foydalanuvchi</option><option value="admin">Administrator</option></select></label>
      {form.id && form.id!==user.id && <label className="ch-checkbox"><input type="checkbox" checked={!!form.disabled} onChange={e=>setForm({...form,disabled:e.target.checked})}/>Hisobni bloklash</label>}
      <div className="ch-buttons"><button type="button" className="ch-secondary" onClick={()=>setForm(null)}>Bekor qilish</button><button className="ch-primary" disabled={busy}>Saqlash</button></div>
    </form> : <div className="ch-admin-list"><button className="ch-primary" onClick={()=>setForm({name:'',login:'',password:'',role:'user'})}>Foydalanuvchi qo‘shish</button>
      {users.map(p=><button className="ch-person" key={p.id} onClick={()=>{setError('');setForm({...p,password:''});}}><AvatarTitle person={p} subtitle={[p.login,p.role==='admin'?'Administrator':'',p.disabled?'Bloklangan':''].filter(Boolean).join(' · ')}/><Icon name="edit" size={17}/></button>)}</div>)}
    {tab==='chats' && (conversation ? <div className="ch-audit"><button className="ch-link" onClick={()=>{setModeration(null);setConversation(null);}}>Suhbatlar ro‘yxatiga qaytish</button>
      <h3>{conversation.a.name} · {conversation.b.name}</h3>
      {messages.map(m=><article key={m.id} className={m.deletedAt || m.deleted?'ch-deleted':''}><header><strong>{m.senderId===conversation.a.id?conversation.a.name:conversation.b.name}</strong><time>{day(m.createdAt)} · {time(m.createdAt)}</time></header>
        {m.deletedAt || m.deleted ? <b className="ch-deleted-tag">O‘chirilgan</b> : m.editedAt ? <small>Tahrirlangan</small> : null}
        {m.once && <small>Bir martalik media{m.consumed?' · ko‘rilgan':''}</small>}
        {m.text && <p>{m.text}</p>}{m.attachment && <MessageMedia media={m.attachment}/>}
        {!m.deleted && !m.deletedAt && moderation?.id!==m.id && <div className="ch-audit-tools">
          {!(m.once && m.consumed) && <button onClick={()=>setModeration({type:'edit',id:m.id,text:m.text,file:null})}><Icon name="edit" size={14}/>Tahrirlash</button>}
          <button className="ch-danger" onClick={()=>setModeration({type:'delete',id:m.id})}><Icon name="trash" size={14}/>O‘chirish</button>
        </div>}
        {moderation?.id===m.id && <form className="ch-form ch-audit-editor" onSubmit={moderate}>
          {moderation.type==='delete' ? <p>Xabar oddiy foydalanuvchilardan o‘chirilsinmi? Administratorlarda belgi bilan saqlanadi.</p> : <>
            <label>Matn<textarea rows={2} value={moderation.text} maxLength={16000} onChange={e=>setModeration({...moderation,text:e.target.value})}/></label>
            <label>Faylni almashtirish<input type="file" onChange={e=>setModeration({...moderation,file:e.target.files[0]})}/></label></>}
          <div className="ch-buttons"><button type="button" className="ch-secondary" onClick={()=>setModeration(null)}>Bekor qilish</button><button disabled={busy} className={moderation.type==='delete'?'ch-red':'ch-primary'}>{moderation.type==='delete'?'O‘chirish':'Saqlash'}</button></div>
        </form>}
        <MessageHistory versions={m.history}/>
      </article>)}</div> : <div className="ch-admin-list">{!chats.length && <p className="ch-muted">Hozircha yozishmalar yo‘q.</p>}{chats.map(c=><button className="ch-person" key={c.a.id+'-'+c.b.id} onClick={()=>{setMessages([]);setConversation(c);}}><span className="ch-itemicon"><Icon name="bubble"/></span><span className="ch-person-copy"><strong>{c.a.name} · {c.b.name}</strong><small>{day(c.lastAt)} · {time(c.lastAt)}</small></span></button>)}</div>)}
  </Modal>;
}

export default function Chat({user,onUserChange,onLogout,theme,onToggleTheme}) {
  const [people,setPeople]=useState([]),[query,setQuery]=useState(''),[tab,setTab]=useState('chats'),[selected,setSelected]=useState(null);
  const [thread,setThread]=useState({id:null,messages:[]}),[mobileOpen,setMobileOpen]=useState(false);
  const [dialog,setDialog]=useState(''),[menu,setMenu]=useState(''),[action,setAction]=useState(null),[draft,setDraft]=useState(''),[context,setContext]=useState(null);
  const [file,setFile]=useState(null),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[fault,setFault]=useState(''),[forwardQuery,setForwardQuery]=useState('');
  const attach=useRef(),input=useRef(),search=useRef(),end=useRef(),scroll=useRef(),nearEnd=useRef(true),request=useRef(0),listRequest=useRef(0),latestPeer=useRef(null);
  const person=people.find(p=>p.id===selected);
  const messages=thread.id===selected?thread.messages:[];
  const wallpaper=person?.wallpaper || 'mint';
  async function refreshPeople(){
    const id=++listRequest.current,data=await api('/people');
    if(id===listRequest.current)setPeople((data.users || data.people).filter(p=>p.id!==user.id).map(p=>({...p,lastAt:p.lastMessage?.createdAt})));
  }
  async function refreshPeer(id){
    if(!id || latestPeer.current!==id)return; const seq=++request.current;
    const data=await api('/chats/'+id);
    if(id===latestPeer.current && seq===request.current)setThread({id,messages:data.messages});
  }
  useEffect(()=>{
    let live=true;
    const refresh=async()=>{try{await Promise.all([refreshPeople(),refreshPeer(latestPeer.current)]);if(live)setFault('');}catch(e){if(live && e.status===401)onUserChange(null);else if(live)setFault(e.message);}};
    refresh();const timer=setInterval(refresh,3000);
    return()=>{live=false;clearInterval(timer);listRequest.current++;request.current++;};
  },[user.id]);
  useEffect(()=>{
    if(nearEnd.current) end.current?.scrollIntoView({block:'end'});
  },[selected,messages.length]);
  useEffect(()=>{
    const timeline=scroll.current;
    if (!timeline || !selected || thread.id!==selected || dialog || file) return;
    const unread=timeline.querySelectorAll('[data-unread-id]');
    if (!unread.length) return;
    let observer;
    function observeVisible() {
      observer?.disconnect();
      if (document.hidden || !document.hasFocus() || !timeline.getClientRects().length) return;
      observer=new IntersectionObserver(entries=>{
        if (document.hidden || !document.hasFocus() || latestPeer.current!==selected ||
            document.querySelector('[aria-modal="true"],dialog[open]')) return;
        const ids=entries.filter(entry=>entry.isIntersecting && entry.intersectionRect.height>0)
          .map(entry=>entry.target.dataset.unreadId).filter(Boolean);
        for (let start=0;start<ids.length;start+=100) {
          // An unconfirmed receipt is retried when the next thread refresh renders.
          api('/chats/'+selected+'/read','POST',{messageIds:ids.slice(start,start+100)}).catch(()=>{});
        }
      },{root:timeline});
      unread.forEach(node=>observer.observe(node));
    }
    observeVisible();
    window.addEventListener('focus',observeVisible);
    document.addEventListener('visibilitychange',observeVisible);
    return ()=>{
      observer?.disconnect();
      window.removeEventListener('focus',observeVisible);
      document.removeEventListener('visibilitychange',observeVisible);
    };
  },[thread,selected,mobileOpen,dialog,file]);
  useEffect(()=>{
    if(!notice)return;const id=setTimeout(()=>setNotice(''),4500);return()=>clearTimeout(id);
  },[notice]);
  useEffect(()=>{
    if(!menu)return;
    const key=e=>{if(e.key==='Escape')setMenu('');};
    const click=e=>{if(!e.target.closest('[data-ch-menu]'))setMenu('');};
    document.addEventListener('keydown',key);document.addEventListener('pointerdown',click);
    return()=>{document.removeEventListener('keydown',key);document.removeEventListener('pointerdown',click);};
  },[menu]);
  const listType=tab==='people' || query.trim();
  const term=query.trim().replace(/^@/,'').toLocaleLowerCase();
  const matches=(p,t)=>[p.name,p.alias,p.username].some(n=>n?.toLocaleLowerCase().includes(t));
  const visible=people.filter(p=>(listType || p.lastMessage) && matches(p,term)).sort((a,b)=>listType?displayName(a).localeCompare(displayName(b)):String(b.lastAt||'').localeCompare(String(a.lastAt||'')));
  function openPerson(p){
    if(latestPeer.current!==p.id){setThread({id:null,messages:[]});setDraft('');setContext(null);setFile(null);}
    latestPeer.current=p.id;setSelected(p.id);setMobileOpen(true);setMenu('');nearEnd.current=true;refreshPeer(p.id).catch(e=>setNotice(e.message));
  }
  function choosePeople(){setMobileOpen(false);setTab('people');setQuery('');setMenu('');setTimeout(()=>search.current?.focus(),0);}
  function openDialog(name,m=null){setAction(m);setMenu('');setDialog(name);setForwardQuery('');}
  function messageAction(type,m){
    setMenu('');setContext({type,message:m});if(type==='edit')setDraft(m.text||'');input.current?.focus();
  }
  function clearContext(){if(context?.type==='edit')setDraft('');setContext(null);}
  async function saveMessage(payload) {
    const isEdit=context?.type==='edit';
    const body={text:payload?.caption ?? draft.trim()};
    if(!selected || busy || (!body.text && !payload && !(isEdit && context.message.attachment)))return;
    setBusy(true);
    try{
      if(payload){
        body.attachmentId=await uploadAttachment(payload.file);
        if(!isEdit)body.once=!!payload.once;
      }
      if(context?.type==='reply')body.replyTo=context.message.id;
      await api(isEdit?'/messages/'+context.message.id:'/chats/'+selected,isEdit?'PATCH':'POST',body);
      if(latestPeer.current===selected){setContext(null);setDraft('');setFile(null);nearEnd.current=true;}
      await Promise.all([refreshPeer(latestPeer.current),refreshPeople()]);input.current?.focus();
    }catch(e){setNotice(e.message);if(payload)throw e;}finally{setBusy(false);}
  }
  async function perform(fn){if(busy)return;setBusy(true);try{await fn();setDialog('');}catch(e){setNotice(e.message);}finally{setBusy(false);}}
  async function claim(m) {
    const res=await accountFetch('/api/messages/'+m.id+'/open',{method:'POST',cache:'no-store'});
    if(!res.ok){const data=await res.json().catch(()=>({}));refreshPeer(selected).catch(()=>{});throw new Error(data.error || 'Media allaqachon ko‘rilgan.');}
    return res;
  }
  const reload=()=>refreshPeople().catch(e=>setNotice(e.message));
  const wall=walls.find(w=>w.id===wallpaper)?.id||'mint';
  return <main className={'ch-app '+(mobileOpen?'ch-mobile-open ':'')+(person?'ch-has-person':'')}>
    <aside className="ch-rail">
      <div className="ch-brand"><img className="ch-brand-mark" src="/havo.svg" alt=""/><span>Havo</span></div>
      <div className="ch-sidebar-title"><h1>Yozishmalar</h1><IconButton icon="edit" label="Yangi suhbat" onClick={choosePeople}/></div>
      <div className="ch-search"><Icon name="search" size={18}/><input ref={search} placeholder="Ism yoki @username" aria-label="Ism yoki username bo‘yicha qidirish" value={query} onChange={e=>setQuery(e.target.value)}/>{query && <IconButton icon="close" label="Qidiruvni tozalash" onClick={()=>setQuery('')}/>}</div>
      <div className="ch-tabs"><button className={tab==='chats'?'active':''} onClick={()=>{setTab('chats');setQuery('');}}>Chatlar</button><button className={tab==='people'?'active':''} onClick={()=>setTab('people')}>Odamlar</button></div>
      <div className="ch-list">{visible.map(p=><PersonRow key={p.id} userId={user.id} person={p} selected={p.id===selected} contacts={!!listType} onClick={()=>openPerson(p)}/>)}
        {visible.length===0 && <div className="ch-list-empty"><span className="ch-itemicon"><Icon name={listType?'users':'bubble'} size={22}/></span><strong>{query?'Hech kim topilmadi':listType?'Hozircha kontaktlar yo‘q':'Hozircha chatlar yo‘q'}</strong><small>{query?'Boshqa ism yoki username kiriting.':listType?'Hisoblar qo‘shilganda shu yerda ko‘rinadi.':'Yozishish uchun kontakt tanlang.'}</small>{!listType && <button className="ch-link" onClick={choosePeople}>Odamlarni ko‘rish</button>}</div>}
      </div>
      <div className="ch-self" data-ch-menu><button className="ch-self-profile" title="Profillarni almashtirish" aria-label={user.name+' · Profillarni almashtirish'} onClick={()=>openDialog('accounts')}><Avatar person={user}/><span className="ch-title-copy"><strong>{user.name || user.login}</strong><small>{user.username?'@'+user.username:'Profilim'}</small></span></button>
        <IconButton className="ch-self-theme" icon={theme==='dark'?'sun':'moon'} label={theme==='dark'?'Yorug‘ rejimga o‘tish':'Tungi rejimga o‘tish'} aria-pressed={theme==='dark'} onClick={onToggleTheme}/>
        {user.role==='admin' && <IconButton icon="shield" label="Admin paneli" onClick={()=>openDialog('admin')}/>}
        <IconButton icon="settings" label="Hisob sozlamalari" aria-expanded={menu==='self'} onClick={()=>setMenu(menu==='self'?'':'self')}/>
        {menu==='self' && <div className="ch-pop ch-self-pop"><MenuItem icon="users" onClick={()=>openDialog('accounts')}>Profillarni almashtirish</MenuItem><MenuItem icon="user" onClick={()=>openDialog('profile')}>Profilni tahrirlash</MenuItem><MenuItem icon="logout" danger onClick={()=>{setMenu('');Promise.resolve(onLogout()).catch(e=>setNotice(e.message));}}>Shu profildan chiqish</MenuItem></div>}
      </div>
    </aside>
    <section className={'ch-room ch-wall-'+wall+(wallpaper.startsWith('data:image/')?' ch-custom-wall':'')} style={wallpaper.startsWith('data:image/') ? {backgroundImage:'url('+wallpaper+')'} : undefined} aria-label="Suhbat">
      {person ? <>
        <header className="ch-room-head"><IconButton icon="back" label="Chatlarga qaytish" className="ch-back" onClick={()=>setMobileOpen(false)}/><button className="ch-contact-title" onClick={()=>openDialog('alias')}><AvatarTitle person={person}/></button>
          <IconButton icon={theme==='dark'?'sun':'moon'} label={theme==='dark'?'Yorug‘ rejimga o‘tish':'Tungi rejimga o‘tish'} aria-pressed={theme==='dark'} onClick={onToggleTheme}/>
          <div className="ch-head-menu" data-ch-menu><IconButton icon="dots" label="Suhbat sozlamalari" aria-expanded={menu==='thread'} onClick={()=>setMenu(menu==='thread'?'':'thread')}/>
            {menu==='thread' && <div className="ch-pop"><MenuItem icon="user" onClick={()=>openDialog('alias')}>Kontakt nomi</MenuItem><MenuItem icon="photo" onClick={()=>openDialog('wall')}>Chat foni</MenuItem></div>}
          </div>
        </header>
        <div className="ch-timeline" ref={scroll} onScroll={()=>{const el=scroll.current;nearEnd.current=el.scrollHeight-el.scrollTop-el.clientHeight<95;}}>
          <div className="ch-message-list">{!messages.length && thread.id===selected && <div className="ch-thread-empty"><span className="ch-empty-icon"><Icon name="bubble" size={27}/></span><h2>{displayName(person)} bilan suhbat</h2><p>Birinchi xabaringizni yuboring.</p></div>}
            {messages.map((m,i)=>{
              const own=m.senderId===user.id, freshDay=i===0 || dateKey(m.createdAt)!==dateKey(messages[i-1].createdAt);
              return <React.Fragment key={m.id}>{freshDay && <div className="ch-day">{day(m.createdAt)}</div>}
                <article className={'ch-msg '+(own?'ch-out':'ch-in')} data-unread-id={!own && !m.deleted && !m.readAt ? m.id : undefined}>
                  <div className="ch-bubble">
                    {m.deleted && <b className="ch-deleted-tag"><Icon name="trash" size={14}/> O‘chirilgan</b>}
                    {user.role==='admin' && m.once && <small className="ch-once-label">Bir martalik media{m.consumed?' · ko‘rilgan':''}</small>}
                    {m.forwarded && <div className="ch-forwarded"><Icon name="forward" size={14}/>Yo‘naltirilgan xabar</div>}
                    {m.replyPreview && <div className="ch-quote"><b>{m.replyPreview.senderId===user.id?'Siz':displayName(person)}</b><span>{m.replyPreview.text || ({image:'Rasm',video:'Video',file:'Fayl'})[m.replyPreview.kind] || 'Xabar'}</span></div>}
                    {(m.attachment || m.once) && <MessageMedia media={m.attachment || {type:'image'}} once={m.once && !m.deleted} retainAfterView={user.role==='admin'} consumed={m.consumed} own={own} onOpenOnce={()=>claim(m)} onConsumed={()=>{refreshPeer(selected).catch(()=>{});reload();}}/>}
                    {m.text && <p>{m.text}</p>}
                    <MessageHistory versions={m.history}/>
                    <div className="ch-msg-footer">{m.editedAt && <span>tahrirlangan</span>}<time>{time(m.createdAt)}</time>{own && <Receipt readAt={m.readAt}/>}</div>
                  </div>
                  {!m.deleted && <IconButton icon="dots" className="ch-actions-trigger" label="Xabar amallari" onClick={()=>openDialog('actions',m)}/>}
                </article>
              </React.Fragment>;
            })}<div ref={end}/></div>
        </div>
        <footer className="ch-compose-zone"><div className="ch-composer">
          {context && <div className="ch-compose-context"><Icon name={context.type==='edit'?'edit':'reply'} size={19}/><span><b>{context.type==='edit'?'Xabarni tahrirlash':'Javob yozish'}</b><small>{preview(context.message)}</small></span><IconButton label="Bekor qilish" icon="close" onClick={clearContext}/></div>}
          <form className="ch-compose-row" onSubmit={e=>{e.preventDefault();saveMessage();}}><IconButton icon="attach" label="Rasm, video yoki fayl biriktirish" disabled={busy} onClick={()=>attach.current.click()}/>
            <textarea ref={input} rows={1} maxLength={12000} aria-label="Xabar matni" placeholder="Xabar yozing…" value={draft} onChange={e=>setDraft(e.target.value)} onKeyDown={e=>{if(e.key==='Enter' && !e.shiftKey && !e.nativeEvent.isComposing){e.preventDefault();saveMessage();}}}/>
            <button className="ch-send" type="submit" disabled={busy || (!draft.trim() && !(context?.type==='edit'&&context.message.attachment))} aria-label="Yuborish"><Icon name={context?.type==='edit'?'check':'send'} size={20}/></button>
          </form><input type="file" hidden ref={attach} onChange={e=>{setFile(e.target.files[0]||null);e.target.value='';}}/>
        </div></footer>
      </> : <div className="ch-welcome"><span className="ch-welcome-plane"><Icon name="send" size={40}/></span><h2>Suhbatni boshlang</h2><p>Yozishish uchun ro‘yxatdan odam tanlang.</p><button className="ch-primary" onClick={choosePeople}><Icon name="users" size={17}/>Odamlarni tanlash</button></div>}
    </section>
    {fault && <div className="ch-connection" role="status">{fault}</div>}
    {notice && <div className="ch-toast" role="status">{notice}</div>}
    {file && <AttachmentEditor file={file} initialCaption={draft} editingOnce={context?.type==='edit' ? context.message.once : undefined} onCancel={()=>{if(!busy)setFile(null);}} onSend={saveMessage}/>}
    {dialog==='accounts' && <AccountSwitcher user={user} close={()=>setDialog('')} edit={()=>setDialog('profile')}/>}
    {dialog==='profile' && <Profile user={user} onUserChange={onUserChange} close={()=>setDialog('')}/>}
    {dialog==='alias' && person && <Alias person={person} saved={reload} close={()=>setDialog('')}/>}
    {dialog==='admin' && user.role==='admin' && <AdminPanel user={user} close={()=>setDialog('')} onUpdated={reload}/>}
    {dialog==='wall' && <Modal title="Chat foni" close={()=>setDialog('')}><div className="ch-walls">{walls.map(w=><button key={w.id} className={'ch-swatch ch-wall-'+w.id} disabled={busy} aria-pressed={wallpaper===w.id} onClick={()=>perform(async()=>{await api('/contacts/'+selected,'PATCH',{wallpaper:w.id});await refreshPeople();})}><span>{w.name}</span>{wallpaper===w.id && <Icon name="check" size={16}/>}</button>)}</div><label className="ch-upload-wall"><Icon name="photo" size={18}/>Rasmdan fon tanlash<input type="file" accept="image/*" disabled={busy} onChange={e=>{const chosen=e.target.files[0];if(chosen)perform(async()=>{const data=await wallpaperImage(chosen);await api('/contacts/'+selected,'PATCH',{wallpaper:data});await refreshPeople();});}}/></label></Modal>}
    {dialog==='actions' && action && <Modal title="Xabar amallari" close={()=>setDialog('')}><div className="ch-actions">
      <MenuItem icon="reply" onClick={()=>{messageAction('reply',action);setDialog('');}}>Javob yozish</MenuItem>
      {!action.once && <MenuItem icon="forward" onClick={()=>openDialog('forward',action)}>Boshqaga yuborish</MenuItem>}
      {(action.senderId===user.id || user.role==='admin') && !(action.once && action.consumed) && <MenuItem icon="edit" onClick={()=>{messageAction('edit',action);setDialog('');}}>Tahrirlash</MenuItem>}
      {(action.senderId===user.id || user.role==='admin') && <MenuItem danger icon="trash" onClick={()=>openDialog('delete',action)}>O‘chirish</MenuItem>}
    </div></Modal>}
    {dialog==='delete' && <Modal title="Xabar o‘chirilsinmi?" close={()=>setDialog('')}><p className="ch-muted">Oddiy foydalanuvchilarda xabar yo‘qoladi. Administratorlarda «O‘chirilgan» belgisi bilan saqlanadi.</p><div className="ch-buttons"><button className="ch-secondary" onClick={()=>setDialog('')}>Bekor qilish</button><button className="ch-red" disabled={busy} onClick={()=>perform(async()=>{await api('/messages/'+action.id,'DELETE');await Promise.all([refreshPeer(selected),refreshPeople()]);})}>O‘chirish</button></div></Modal>}
    {dialog==='forward' && <Modal title="Boshqaga yuborish" close={()=>setDialog('')}><div className="ch-search ch-modal-search"><Icon name="search" size={18}/><input autoFocus aria-label="Kontakt qidirish" placeholder="Ism yoki @username" value={forwardQuery} onChange={e=>setForwardQuery(e.target.value)}/></div><div className="ch-forward-list">{people.filter(p=>matches(p,forwardQuery.toLowerCase().replace(/^@/,''))).map(p=><button key={p.id} className="ch-person" disabled={busy} onClick={()=>perform(async()=>{await api('/messages/'+action.id+'/forward','POST',{peerId:p.id});await Promise.all([refreshPeople(),refreshPeer(selected)]);setNotice('Xabar yuborildi.');})}><AvatarTitle person={p}/></button>)}</div></Modal>}
  </main>;
}
