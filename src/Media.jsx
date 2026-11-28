import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import './media.css';

const bound = (value, min, max) => Math.min(max, Math.max(min, value));
const shortTime = seconds => {
  const tenths = Math.round(seconds * 10);
  return Math.floor(tenths / 600) + ':' + String(Math.floor(tenths / 10) % 60).padStart(2, '0') + '.' + tenths % 10;
};
const formatSize = bytes => bytes >= 1048576 ? (bytes / 1048576).toFixed(1) + ' MB' : Math.ceil(bytes / 1024) + ' KB';
const kindOf = type => ['image', 'video'].includes((type || '').split('/')[0]) ? type.split('/')[0] : 'file';

function Glyph({ name }) {
  const paths = {
    close: 'M6 6l12 12M18 6 6 18',
    crop: 'M6 3v13a2 2 0 0 0 2 2h13M3 6h13a2 2 0 0 1 2 2v13',
    file: 'M6 3h8l4 4v14H6z M14 3v5h4 M9 13h6 M9 16h5',
    once: 'M11 3a9 9 0 1 0 10 10 M15 3.5l1 .4 M19 6l.6.8 M21 9v.6 M10 10l2-1v7',
    gone: 'M3 3l18 18 M10 6c5-1 9 3 12 6-1 2-2 3-4 4 M6 7c-2 1-4 3-5 5 3 4 7 7 12 6 M10 10a3 3 0 0 0 4 4',
    play: 'M8 5l11 7-11 7z',
  };
  return <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]} /></svg>;
}

function MediaDialog({ children, onClose, label, viewer = false }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => { if (dialog.open) dialog.close(); };
  }, []);
  return createPortal(<dialog className={'md-dialog' + (viewer ? ' md-viewer' : '')} ref={ref}
    aria-label={label} onCancel={event => { event.preventDefault(); onClose(); }}
    onClick={event => { if (event.target === ref.current) {
      const rect = ref.current.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) onClose();
    } }}>{children}</dialog>, document.body);
}

function cropRegion(width, height, ratio, zoom, x, y) {
  const regionWidth = Math.min(width, height * ratio) / zoom;
  const regionHeight = regionWidth / ratio;
  return { left: (width - regionWidth) * x, top: (height - regionHeight) * y, width: regionWidth, height: regionHeight };
}

async function cropFile(file, image, region) {
  if (!image?.naturalWidth) throw new Error('Rasm hali yuklanmadi.');
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(region.width));
  canvas.height = Math.max(1, Math.round(region.height));
  canvas.getContext('2d').drawImage(image, region.left, region.top, region.width, region.height, 0, 0, canvas.width, canvas.height);
  const type = file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png';
  const blob = await new Promise(resolve => canvas.toBlob(resolve, type, 0.92));
  if (!blob) throw new Error('Rasmni kesib bo‘lmadi.');
  return new File([blob], file.name.replace(/\.[^.]+$/, '') + (type === 'image/jpeg' ? '.jpg' : '.png'), { type });
}

function waitFor(element, name, signal) {
  return new Promise((resolve, reject) => {
    const clean = () => {
      element.removeEventListener(name, done);
      element.removeEventListener('error', fail);
      signal.removeEventListener('abort', fail);
      clearTimeout(timer);
    };
    const done = () => { clean(); resolve(); };
    const fail = () => { clean(); reject(new Error('Videoni o‘qib bo‘lmadi.')); };
    const timer = setTimeout(fail, 20000);
    element.addEventListener(name, done, { once: true });
    element.addEventListener('error', fail, { once: true });
    signal.addEventListener('abort', fail, { once: true });
    if (signal.aborted) fail();
  });
}

async function trimFile(file, url, start, end, onProgress, signal) {
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream || !Audio) {
    throw new Error('Brauzeringiz video qisqartirishni qo‘llamaydi. Yangilangan brauzerda oching yoki to‘liq videoni yuboring.');
  }
  const audioContext = new Audio();
  const video = document.createElement('video');
  video.playsInline = true;
  video.preload = 'auto';
  const canvas = document.createElement('canvas');
  let stream, recorder, interval, cancel;
  try {
    await audioContext.resume();
    const ready = waitFor(video, 'loadeddata', signal);
    video.src = url;
    await ready;
    if (start > 0) {
      const sought = waitFor(video, 'seeked', signal);
      video.currentTime = start;
      await sought;
    }
    const scale = Math.min(1, 1920 / Math.max(video.videoWidth, video.videoHeight));
    canvas.width = Math.max(2, Math.round(video.videoWidth * scale / 2) * 2);
    canvas.height = Math.max(2, Math.round(video.videoHeight * scale / 2) * 2);
    const context = canvas.getContext('2d', { alpha: false });
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    stream = canvas.captureStream(30);
    const audioOutput = audioContext.createMediaStreamDestination();
    audioContext.createMediaElementSource(video).connect(audioOutput);
    audioOutput.stream.getAudioTracks().forEach(track => stream.addTrack(track));
    const mimeType = ['video/mp4', 'video/webm;codecs=vp8,opus', 'video/webm'].find(type => MediaRecorder.isTypeSupported(type));
    recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    const chunks = [];
    recorder.ondataavailable = ({ data }) => { if (data.size) chunks.push(data); };
    await new Promise((resolve, reject) => {
      const fail = () => reject(new Error('Videoni qisqartirish to‘xtatildi. Qayta urinib ko‘ring.'));
      cancel = fail;
      signal.addEventListener('abort', fail, { once: true });
      if (signal.aborted) return fail();
      recorder.onerror = fail;
      recorder.onstop = resolve;
      video.onerror = fail;
      const stop = () => {
        video.pause();
        clearInterval(interval);
        if (recorder.state !== 'inactive') recorder.stop();
      };
      video.onended = stop;
      let lastProgress = -1;
      let lastTime = start;
      let lastAdvance = performance.now();
      const draw = () => {
        if (document.hidden || signal.aborted) return fail();
        if (video.currentTime >= end) return stop();
        if (video.currentTime > lastTime) {
          lastTime = video.currentTime;
          lastAdvance = performance.now();
        } else if (performance.now() - lastAdvance > 20000) return fail();
        context.drawImage(video, 0, 0, canvas.width, canvas.height);
        const progress = Math.round((video.currentTime - start) / (end - start) * 100);
        if (progress !== lastProgress) { lastProgress = progress; onProgress(progress); }
      };
      recorder.start(250);
      interval = setInterval(draw, 1000 / 30);
      video.play().catch(fail);
    });
    if (!chunks.length) throw new Error('Video fayli yaratilmadi.');
    const type = recorder.mimeType.split(';')[0] || chunks[0].type.split(';')[0];
    return new File(chunks, file.name.replace(/\.[^.]+$/, '') + (type === 'video/mp4' ? '.mp4' : '.webm'), {type});
  } finally {
    clearInterval(interval);
    if (cancel) signal.removeEventListener('abort', cancel);
    if (recorder && recorder.state !== 'inactive') recorder.stop();
    stream?.getTracks().forEach(track => track.stop());
    video.pause();
    video.onended = video.onerror = null;
    video.removeAttribute('src');
    video.load();
    await audioContext.close();
  }
}

export function AttachmentEditor({ file, onCancel, onSend }) {
  if (!file) return null;
  return <AttachmentForm key={file.name + file.size + file.lastModified} file={file} onCancel={onCancel} onSend={onSend} />;
}
function AttachmentForm({ file, onCancel, onSend }) {
  const kind = kindOf(file.type);
  const [url, setUrl] = useState('');
  const [caption, setCaption] = useState('');
  const [once, setOnce] = useState(false);
  const [crop, setCrop] = useState(false);
  const [ratio, setRatio] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [pos, setPos] = useState({x: 0.5, y: 0.5});
  const [dimensions, setDimensions] = useState(null);
  const [duration, setDuration] = useState(0);
  const [start, setStart] = useState(0);
  const [end, setEnd] = useState(0);
  const [progress, setProgress] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const image = useRef(null), preview = useRef(null), drag = useRef(null), aborter = useRef(null), sending = useRef(false);
  useEffect(() => {
    const obj = URL.createObjectURL(file);
    setUrl(obj);
    return () => { URL.revokeObjectURL(obj); aborter.current?.abort(); };
  }, [file]);
  const region = dimensions ? cropRegion(dimensions.width, dimensions.height, ratio, zoom, pos.x, pos.y) : null;
  const moveCrop = event => {
    if (!drag.current || !region) return;
    const {box, x, y, origin} = drag.current;
    const dx = (event.clientX - x) / box.width * dimensions.width;
    const dy = (event.clientY - y) / box.height * dimensions.height;
    setPos({x: bound(origin.x + dx / Math.max(1, dimensions.width - region.width), 0, 1),
      y: bound(origin.y + dy / Math.max(1, dimensions.height - region.height), 0, 1)});
  };
  const send = async event => {
    event.preventDefault();
    if (sending.current) return;
    sending.current = true;
    setBusy(true); setError('');
    const controller = new AbortController();
    aborter.current = controller;
    try {
      let result = file;
      preview.current?.pause();
      if (kind === 'image' && crop && region) result = await cropFile(file, image.current, region);
      if (kind === 'video' && duration && (start > 0 || end < duration)) {
        setProgress(0);
        result = await trimFile(file, url, start, end, setProgress, controller.signal);
        setProgress(null);
      }
      if (!controller.signal.aborted) await onSend({file: result, once, caption: caption.trim()});
    } catch (err) { if (!controller.signal.aborted) setError(err.message || 'Fayl yuborilmadi.'); }
    finally { sending.current = false; setBusy(false); setProgress(null); }
  };
  const close = () => { if (!busy || progress !== null) { aborter.current?.abort(); onCancel(); } };
  const label = kind === 'image' ? 'Rasm yuborish' : kind === 'video' ? 'Video yuborish' : 'Fayl yuborish';
  return <MediaDialog label={label} onClose={close}><form onSubmit={send}>
    <header className="md-head"><h2>{label}</h2><button className="md-icon" type="button" aria-label="Yopish" onClick={close} disabled={busy && progress === null}><Glyph name="close" /></button></header>
    <div className="md-body">
      {url && kind === 'image' && <div className="md-stage"><div className={'md-photo' + (crop ? ' md-cropping' : '')}
        onPointerDown={event => { if (!crop || busy) return; event.currentTarget.setPointerCapture(event.pointerId); drag.current = { x:event.clientX, y:event.clientY, origin:pos, box:event.currentTarget.getBoundingClientRect() }; }}
        onPointerMove={moveCrop} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}>
        <img src={url} ref={image} alt="Rasmni yuborishdan oldin ko‘rish" draggable="false" onLoad={e => setDimensions({width:e.target.naturalWidth,height:e.target.naturalHeight})}/>
        {crop && region && <div className="md-frame" style={{left:100*region.left/dimensions.width+'%', top:100*region.top/dimensions.height+'%',width:100*region.width/dimensions.width+'%',height:100*region.height/dimensions.height+'%'}}/>}
      </div></div>}
      {url && kind === 'video' && <div className="md-stage"><video ref={preview} src={url} controls playsInline preload="metadata" onLoadedMetadata={e => { const d = e.target.duration; if (Number.isFinite(d) && d > 0) { setDuration(d); setEnd(d); } }}
        onPlay={e => { if (duration && (e.target.currentTime < start || e.target.currentTime >= end)) e.target.currentTime = start; }}
        onTimeUpdate={e => { if (duration && !e.target.paused && e.target.currentTime >= end && end < duration) e.target.pause(); }}/></div>}
      <div className="md-fileinfo"><span className="md-fileicon"><Glyph name={kind === 'video' ? 'play' : 'file'}/></span><span><strong>{file.name}</strong><small>{formatSize(file.size)}</small></span>
      {kind === 'image' && dimensions && <button type="button" className="md-cropbutton" aria-pressed={crop} onClick={() => setCrop(!crop)} disabled={busy}><Glyph name="crop"/>{crop ? 'Kesishni bekor qilish' : 'Kesish'}</button>}</div>
      <fieldset disabled={busy} className="md-fields">
      {kind === 'image' && crop && <section className="md-cropcontrols">
        <div className="md-choice">{[['1:1',1],['4:3',4/3],['16:9',16/9],['9:16',9/16]].map(([title,r]) => <button type="button" key={title} aria-pressed={ratio === r} onClick={() => setRatio(r)}>{title}</button>)}</div>
        <label className="md-range">Yaqinlashtirish<input type="range" min="1" max="4" step="0.05" value={zoom} onChange={e => setZoom(+e.target.value)}/></label>
        <div className="md-pan" tabIndex="0" role="group" aria-label="Kesish joyi" onKeyDown={e => {
          const delta = {ArrowLeft:[-.05,0], ArrowRight:[.05,0], ArrowUp:[0,-.05], ArrowDown:[0,.05]}[e.key];
          if (delta) { e.preventDefault(); setPos(p => ({x:bound(p.x+delta[0],0,1), y:bound(p.y+delta[1],0,1)})); }
        }}>Kesish joyini suring yoki yo‘nalish tugmalaridan foydalaning.</div>
      </section>}
      {kind === 'video' && duration > 0 && <section className="md-trim"><div className="md-trimtitle"><strong>Videoni qisqartirish</strong><span>{shortTime(end - start)}</span></div>
        <label className="md-range">Boshlanishi <output>{shortTime(start)}</output><input type="range" min="0" max={duration} step="0.01" value={start} onChange={e => { const t=bound(+e.target.value,0, Math.max(0,end-.1)); setStart(t); preview.current.currentTime=t; }}/></label>
        <label className="md-range">Tugashi <output>{shortTime(end)}</output><input type="range" min="0" max={duration} step="0.01" value={end} onChange={e => { const t=bound(+e.target.value, Math.min(duration,start+.1),duration); setEnd(t); preview.current.currentTime=t; }}/></label>
      </section>}
      <label className="md-caption">Izoh<input maxLength={4000} placeholder="Izoh qo‘shish…" value={caption} onChange={e => setCaption(e.target.value)}/></label>
      {kind !== 'file' && <label className="md-oncelabel"><Glyph name="once"/><span><strong>Bir marta ko‘rish</strong><small>{kind === 'image' ? 'Ochilgach, rasm 10 soniya ko‘rinadi.' : 'Video bir marta ijro etiladi.'}</small></span><input type="checkbox" checked={once} onChange={e => setOnce(e.target.checked)}/></label>}
      {once && <p className="md-privacy">Tizim skrinshoti va ekran yozuvini brauzer to‘liq to‘sa olmaydi. Administrator ko‘rilgan yoki o‘chirilgan mediani keyin ham ochishi mumkin.</p>}
      </fieldset>
      {error && <p className="md-error" role="alert">{error}</p>}
    </div>
    <footer className="md-footer"><button type="button" className="md-secondary" onClick={close} disabled={busy && progress === null}>Bekor qilish</button><button className="md-send" disabled={busy}>{progress !== null ? 'Qisqartirilmoqda · '+progress+'%' : busy ? 'Yuborilmoqda…' : 'Yuborish'}</button></footer>
  </form></MediaDialog>;
}

function OnceViewer({ src, kind, onFinish }) {
  const closeRef = useRef(onFinish);
  closeRef.current = onFinish;
  const videoRef = useRef(null);
  const deadline = useRef(null);
  const [seconds, setSeconds] = useState(10);
  const [needsPlay, setNeedsPlay] = useState(false);
  const [started, setStarted] = useState(false);
  useEffect(() => {
    const close = () => closeRef.current();
    const visibility = () => { if (document.hidden) close(); };
    const block = event => event.preventDefault();
    window.addEventListener('blur', close);
    window.addEventListener('pagehide', close);
    window.addEventListener('beforeprint', close);
    document.addEventListener('visibilitychange', visibility);
    document.addEventListener('copy', block);
    const timer = setInterval(() => {
      if (deadline.current === null) return;
      const remaining = Math.ceil((deadline.current - Date.now())/1000);
      if (remaining <= 0) close();
      else setSeconds(remaining);
    }, 100);
    if (document.hidden) close();
    return () => {
      window.removeEventListener('blur', close);
      window.removeEventListener('pagehide', close);
      window.removeEventListener('beforeprint', close);
      document.removeEventListener('visibilitychange', visibility);
      document.removeEventListener('copy', block);
      clearInterval(timer);
    };
  }, []);
  const play = () => { videoRef.current?.play().catch(() => setNeedsPlay(true)); };
  return <MediaDialog label="Bir martalik media" viewer onClose={onFinish}>
    <div className="md-viewhead"><span><Glyph name="once"/>Bir marta ko‘rish</span><button type="button" className="md-icon" aria-label="Yopish" onClick={onFinish}><Glyph name="close"/></button></div>
    <div className="md-screen" onContextMenu={e => e.preventDefault()} onDragStart={e => e.preventDefault()}>
      {kind === 'image' ? <img src={src} alt="Bir martalik rasm" draggable="false" onLoad={() => { if (deadline.current === null) deadline.current = Date.now() + 10000; setStarted(true); }} onError={onFinish}/> :
        <video src={src} ref={videoRef} playsInline preload="auto" disablePictureInPicture disableRemotePlayback controlsList="nodownload noremoteplayback nofullscreen"
          onLoadedData={play} onPlaying={() => {setStarted(true); setNeedsPlay(false);}} onSeeking={onFinish} onEnded={onFinish} onError={onFinish} />}
      {kind === 'video' && needsPlay && !started && <button className="md-start" type="button" onClick={play}><Glyph name="play"/> Ijro etish</button>}
    </div>
    <div className="md-viewfoot">{kind === 'image' ? (started ? seconds + ' soniyadan so‘ng o‘chadi' : 'Yuklanmoqda…') : 'Yopilgach yoki tugagach, video o‘chadi.'}</div>
  </MediaDialog>;
}

export function MessageMedia({ media, once = false, retainAfterView = false, consumed = false, own = false, onOpenOnce, onConsumed }) {
  const kind = kindOf(media?.type);
  const [src, setSrc] = useState('');
  const [busy, setBusy] = useState(false);
  const [spent, setSpent] = useState(false);
  const [error, setError] = useState('');
  const [enlarged, setEnlarged] = useState(false);
  const active = useRef(true);
  const acquired = useRef(null);
  const pending = useRef(false);
  const consumedCallback = useRef(onConsumed);
  consumedCallback.current = onConsumed;
  const release = () => {
    if (acquired.current?.startsWith('blob:')) URL.revokeObjectURL(acquired.current);
    acquired.current = null;
  };
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; release(); };
  }, []);
  const close = () => {
    if (!acquired.current) return;
    release();
    setSrc('');
    setSpent(true);
    consumedCallback.current?.();
  };
  const open = async () => {
    if (pending.current || acquired.current || own || consumed || spent) return;
    pending.current = true; setBusy(true); setError('');
    let hidden = false;
    const interrupt = () => { hidden = true; };
    const visibility = () => { if (document.hidden) hidden = true; };
    window.addEventListener('blur', interrupt);
    document.addEventListener('visibilitychange', visibility);
    try {
      let result = await onOpenOnce();
      if (result instanceof Response) {
        if (!result.ok) throw new Error('Bu media endi mavjud emas.');
        result = await result.blob();
      }
      const next = result instanceof Blob ? URL.createObjectURL(result) : typeof result === 'string' ? result : result?.url;
      if (!next) throw new Error('Bir martalik media ochilmadi.');
      if (!active.current || hidden || document.hidden) {
        if (next.startsWith('blob:')) URL.revokeObjectURL(next);
        if (active.current) { setSpent(true); consumedCallback.current?.(); }
        return;
      }
      acquired.current = next;
      setSrc(next);
    } catch (err) { if (active.current) setError(err.message || 'Media ochilmadi.'); }
    finally {
      pending.current = false;
      if (active.current) setBusy(false);
      window.removeEventListener('blur', interrupt);
      document.removeEventListener('visibilitychange', visibility);
    }
  };
  const showRetainedMedia = retainAfterView && (own || consumed || spent) && !src && !busy;
  if (once && !showRetainedMedia) {
    const gone = spent || consumed;
    const title = kind === 'video' ? 'Video' : 'Rasm';
    return <div className="md-once">
      <button type="button" className="md-oncecard" onClick={open} disabled={gone || own || busy || !!src}>
        <span className="md-badge"><Glyph name={gone ? 'gone' : 'once'}/></span>
        <span><strong>{gone ? title + ' o‘chirilgan' : 'Bir martalik ' + title.toLowerCase()}</strong>
        {!gone && <small>{busy ? 'Ochilmoqda…' : own ? 'Qabul qiluvchi uchun' : kind === 'video' ? 'Bir marta ijro etish' : '10 soniyaga ochish'}</small>}</span>
      </button>
      {src && <OnceViewer src={src} kind={kind} onFinish={close}/>}
      {error && !gone && <small className="md-error" role="alert">{error}</small>}
    </div>;
  }
  if (!media?.url) return null;
  if (kind === 'video') return <video className="md-inlinevideo" controls playsInline preload="metadata" src={media.url} aria-label={media.name || 'Video'}/>;
  if (kind === 'image') return <>
    <button className="md-inlineimage" type="button" aria-label="Rasmni kattalashtirish" onClick={() => setEnlarged(true)}><img src={media.url} loading="lazy" alt={media.name || 'Rasm'}/></button>
    {enlarged && <MediaDialog label="Rasm" viewer onClose={() => setEnlarged(false)}><div className="md-viewhead"><span>{media.name}</span><button type="button" className="md-icon" aria-label="Yopish" onClick={() => setEnlarged(false)}><Glyph name="close"/></button></div><div className="md-screen"><img src={media.url} alt={media.name || 'Rasm'}/></div></MediaDialog>}
  </>;
  return <a href={media.url} download={media.name || 'fayl'} className="md-download"><span className="md-badge"><Glyph name="file"/></span><span><strong>{media.name || 'Fayl'}</strong><small>{formatSize(media.size || 0)} · Yuklab olish</small></span></a>;
}
