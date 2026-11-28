import React, {useState} from 'react';

// Mount on an email auth route only after connecting server/future-email.js.
// Email links can open the page with #verify=TOKEN so tokens stay out of server access logs.
export default function EmailAuth({onLogin}) {
  const [token] = useState(()=>new URLSearchParams(location.hash.slice(1)).get('verify'));
  const [mode,setMode] = useState(token?'verify':'login');
  const [message,newMessage] = useState('');
  const [busy,setBusy] = useState(false);
  const register = mode==='register', verify = mode==='verify';
  async function submit(event) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    if(register && (!/[A-Z]/.test(fields.password)||!/[0-9]/.test(fields.password)||!/[^\p{L}\p{N}\s]/u.test(fields.password))) {
      newMessage('Parolda katta harf, raqam va maxsus belgi bo‘lishi kerak.');return;
    }
    setBusy(true);newMessage('');
    try {
      const res = await fetch('/api/email/'+mode,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(verify?{token}:fields)});
      const data=await res.json();
      if(!res.ok)throw Error(data.error||'So‘rovni bajarib bo‘lmadi.');
      if(verify){history.replaceState(null,'',location.pathname+location.search);setMode('login');newMessage('Email tasdiqlandi. Endi hisobingizga kiring.');}
      else if(register){setMode('login');newMessage('Tasdiqlash uchun pochtangizni tekshiring.');}
      else onLogin(data.user);
    }catch(err){newMessage(err.message);}finally{setBusy(false);}
  }
  return <section className="login-inner"><h1>{verify?'Emailni tasdiqlash':register?'Ro‘yxatdan o‘tish':'Email bilan kirish'}</h1>
    <form key={mode} onSubmit={submit}>
      {register&&<label>Ism<div className="login-input"><input name="name" autoComplete="name" required maxLength="80"/></div></label>}
      {!verify&&<><label>Email<div className="login-input"><input name="email" type="email" autoComplete="email" required/></div></label>
        <label>Parol<div className="login-input"><input name="password" type="password" autoComplete={register?'new-password':'current-password'} required minLength={register?8:1} maxLength="256"/></div></label></>}
      {register&&<p>Kamida 8 belgi, bitta katta harf, raqam va maxsus belgi kiriting.</p>}
      <button className="enter-btn" disabled={busy}>{verify?'Tasdiqlash':register?'Hisob yaratish':'Kirish'}</button>
    </form>
    {!verify&&<button className="h-help" disabled={busy} onClick={()=>{setMode(register?'login':'register');newMessage('');}}>{register?'Kirishga qaytish':'Ro‘yxatdan o‘tish'}</button>}
    {message&&<p role="status">{message}</p>}
  </section>;
}
