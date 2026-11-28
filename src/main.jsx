import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import Chat from './Chat.jsx';
import {accountChanged,accountFetch,bindAccount} from './account-session.js';
import './global.css';

function Mark({small = false}) {
  return <svg className={small ? 'h-mark small' : 'h-mark'} viewBox="0 0 48 48" aria-hidden="true"><rect width="48" height="48" rx="14" fill="#168bd1"/><path d="M8 24.2 38.7 10l-8.4 28.6-7.7-8.3 10.9-14.1-14.8 11.1-10.7-3.1Z" fill="white"/><path d="m18.7 27.3 2.2 8 1.7-5 10.9-14.1Z" fill="#a7e6fa"/></svg>;
}

const paths = {
  user: <><circle cx="12" cy="8" r="3.4"/><path d="M5 20v-2a7 7 0 0 1 14 0v2"/></>,
  lock: <><rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2"/></>,
  eye: <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="2.5"/></>,
  eyeOff: <><path d="m3 3 18 18M10 5.2q8-1.4 12 6.8-1.2 2.5-3.2 4.2M6.3 6.8Q3.5 9 2 12s3.5 7 10 7q2.2 0 4.2-.9"/></>,
  help: <><circle cx="12" cy="12" r="9"/><path d="M9.6 9a2.5 2.5 0 1 1 3.5 2.3c-1 .4-1.2 1-1.2 2.2m0 2.6h.1"/></>,
  plane: <><path d="m2.6 10.3 17.8-7.1a.5.5 0 0 1 .7.6l-4.7 17-5.1-5.6-3.5 2 .7-5.2-5.9-1.7Z"/><path d="m8.5 12 8-5.1-5.2 8.3"/></>,
  info: <><circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/></>,
  shield: <><path d="m12 2 8 3v6c0 5-3 8-8 11-5-3-8-6-8-11V5l8-3Z"/><path d="m8.5 11.8 2.3 2.3 4.8-5"/></>,
  moon: <path d="M20.4 15.2A8.5 8.5 0 0 1 8.8 3.6 8.5 8.5 0 1 0 20.4 15.2Z"/>,
  sun: <><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/></>,
  x:<path d="m5 5 14 14m0-14L5 19"/>
};
function Icon({name,size=20}) { return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg> }

function Login({onLogin,theme,onToggleTheme}) {
  const [visible,show]=useState(false), [busy,setBusy]=useState(false), [error,setError]=useState('');
  const [info,setInfo]=useState(''); const dialog=useRef(null);
  useEffect(()=>{if(info) dialog.current.showModal()},[info]);
  async function submit(e) {
    e.preventDefault(); if(busy) return;
    const fields = new FormData(e.currentTarget); setBusy(true);setError('');
    try {
      const r=await fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({login:fields.get('login').trim(),password:fields.get('password')})});
      if(!r.ok) throw new Error(r.status===429?'Urinishlar ko‘payib ketdi. Birozdan so‘ng qayta urining.':r.status===401?'Login yoki parol noto‘g‘ri.':'Hozir kirib bo‘lmadi. Qayta urinib ko‘ring.');
      onLogin((await r.json()).user);
    } catch(err){setError(err instanceof TypeError?'Serverga ulanib bo‘lmadi. Aloqani tekshiring.':err.message)}finally{setBusy(false)}
  }
  return <main className="landing">
    <header className="portal-head"><div className="h-brand"><Mark/><b>Havo</b><span>Messenger</span></div><div className="portal-actions"><button className="h-theme" type="button" aria-label={theme==='dark'?'Yorug‘ rejimga o‘tish':'Tungi rejimga o‘tish'} aria-pressed={theme==='dark'} onClick={onToggleTheme}><Icon name={theme==='dark'?'sun':'moon'} size={17}/><span>{theme==='dark'?'Yorug‘ rejim':'Tungi rejim'}</span></button><button className="h-help" onClick={()=>setInfo('help')}><Icon name="help" size={17}/>Yordam</button></div></header>
    <section className="entry-card">
      <div className="flight-poster">
        <div className="poster-badge"><span/>Shaxsiy makon</div>
        <div className="poster-caption"><h2>Suhbatlar shu<br/>yerdan boshlanadi<span>.</span></h2><p>Xabarlar, rasmlar va videolar bir joyda.</p></div>
      </div>
      <div className="login-side"><div className="login-inner">
        <div className="login-symbol"><Icon name="plane" size={28}/></div>
        <h1>Xush kelibsiz</h1><p className="login-intro">Suhbatlarni davom ettirish uchun hisobingizga kiring.</p>
        <form onSubmit={submit}>
          <label htmlFor="h-login">Login</label>
          <div className="login-input"><Icon name="user"/><input id="h-login" name="login" autoComplete="username" autoCapitalize="none" placeholder="Loginingizni kiriting" required maxLength="128"/></div>
          <label htmlFor="h-password">Parol</label>
          <div className="login-input"><Icon name="lock"/><input id="h-password" name="password" type={visible?'text':'password'} autoComplete="current-password" placeholder="Parolingizni kiriting" required maxLength="256"/><button type="button" onClick={()=>show(!visible)} aria-label={visible?'Parolni yashirish':'Parolni ko‘rsatish'} aria-pressed={visible}><Icon name={visible?'eyeOff':'eye'} size={18}/></button></div>
          {error&&<div className="h-error" role="alert">{error}</div>}
          <button className="enter-btn" disabled={busy}><Icon name="plane" size={19}/>{busy?'Kirilmoqda…':'Kirish'}</button>
        </form>
        <div className="access-note"><span className="note-icon"><Icon name="shield" size={22}/></span><div><strong>Taklif asosida kirish</strong><p>Login va parolni administratoringizdan oling.</p></div></div>
      </div></div>
    </section>
    <footer className="portal-foot"><span>© {new Date().getFullYear()} Havo Messenger</span><button onClick={()=>setInfo('privacy')}><Icon name="lock" size={14}/>Maxfiylik</button></footer>
    <dialog className="entry-dialog" ref={dialog} onClose={()=>setInfo('')} onClick={e=>{if(e.target===dialog.current)dialog.current.close()}}>
      <header><h2>{info==='privacy'?'Maxfiylik':'Kirishda yordam'}</h2><button aria-label="Yopish" onClick={()=>dialog.current.close()}><Icon name="x"/></button></header>
      {info==='privacy'?<p>Suhbat ishtirokchilari yozishmalarini ko‘radi. Tayinlangan administratorlar suhbatlar, xabarlarning oldingi nusxalari, o‘chirilgan fayllar va bir martalik mediani ko‘ra oladi. Qurilmadagi skrinshot yoki ekran yozuvini brauzer to‘liq to‘sa olmaydi. Qurilmada skrinshot va ekran yozuvini brauzer to‘liq to‘sa olmaydi.</p>:<p>Administrator sizga login va parol beradi. Parolni unutgan bo‘lsangiz, hisobingiz parolini yangilash uchun administratorga murojaat qiling.</p>}
    </dialog>
  </main>
}

function App(){
  const [user,setUser]=useState(null),[loading,setLoading]=useState(true);
  const [theme,setTheme]=useState(()=>{
    try {
      const saved=localStorage.getItem('havo-theme');
      if(saved==='dark' || saved==='light')return saved;
    } catch {}
    return window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';
  });
  useEffect(()=>{
    document.documentElement.dataset.theme=theme;
    document.documentElement.style.colorScheme=theme;
    document.querySelector('meta[name="theme-color"]').content=theme==='dark'?'#111922':'#168bd1';
    try{localStorage.setItem('havo-theme',theme);}catch{}
  },[theme]);
  useEffect(()=>{
    const sync=event=>{if(event.key==='havo-account-change')location.reload();};
    window.addEventListener('storage',sync);
    async function restore() {
      const response=await fetch('/api/accounts',{cache:'no-store'});
      if(!response.ok)return;
      const {user:active,accounts}=await response.json();
      if(active){bindAccount(active.id);setUser(active);}
      else if(accounts.length){
        const selected=await fetch('/api/accounts/switch',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({accountId:accounts[0].id})});
        if(selected.ok)accountChanged();
      }
    }
    restore().catch(()=>{}).finally(()=>setLoading(false));
    return ()=>window.removeEventListener('storage',sync);
  },[]);
  async function logout(){
    const response=await accountFetch('/api/accounts/logout',{method:'POST'});
    if(response.ok || response.status===401)accountChanged();
    else throw Error('Hisobdan chiqib bo‘lmadi. Sahifani yangilang.');
  }
  if(loading)return <div className="h-loading"><Mark/></div>;
  const toggleTheme=()=>setTheme(value=>value==='dark'?'light':'dark');
  return user?<Chat user={user} onUserChange={next=>next?setUser(next):location.reload()} onLogout={logout} theme={theme} onToggleTheme={toggleTheme}/>:<Login onLogin={accountChanged} theme={theme} onToggleTheme={toggleTheme}/>;
}
createRoot(document.getElementById('root')).render(<App/>);
