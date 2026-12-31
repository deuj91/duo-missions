import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './lib.js';
import { Avatar } from './ui.jsx';
import { playMelody, myRing } from './ringtones.js';

/* Calls between two people, audio or video, straight in Balisou (WebRTC: voice and image go from phone to phone,
   the server only passes the messages that connect them). One call at a time. */

// a ring made with the phone's own audio (nothing to download): incoming = two-tone, outgoing = long beeps
function useTone() {
  const ctx = useRef(null), timer = useRef(null);
  const stop = useCallback(() => { clearInterval(timer.current); timer.current = null; try { ctx.current?.close(); } catch { /* closed */ } ctx.current = null; }, []);
  const play = useCallback(kind => {
    stop();
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      const c = new AC(); ctx.current = c;
      const beep = (f, t0, d) => { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = f; o.type = 'sine'; g.gain.setValueAtTime(0, c.currentTime + t0); g.gain.linearRampToValueAtTime(0.12, c.currentTime + t0 + 0.02); g.gain.linearRampToValueAtTime(0, c.currentTime + t0 + d); o.connect(g).connect(c.destination); o.start(c.currentTime + t0); o.stop(c.currentTime + t0 + d + 0.05); };
      const ring = () => (kind === 'in' ? playMelody(myRing(), { c }) : beep(440, 0, 1.1)); // incoming: the ringtone chosen in the shop
      ring(); timer.current = setInterval(ring, kind === 'in' ? 2200 : 3000);
    } catch { /* no sound here */ }
  }, [stop]);
  useEffect(() => stop, [stop]);
  return { play, stop };
}
const fmt = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export default function CallLayer({ who }) {
  const [call, setCall] = useState(null); // { id, conv, other, video, dir: in|out, state: ring|connecting|on|end, why }
  const [mute, setMute] = useState(false);
  const [cam, setCam] = useState(true);
  const [secs, setSecs] = useState(0);
  const [hasRemote, setHasRemote] = useState(false);
  const pc = useRef(null), local = useRef(null), pendingIce = useRef([]), callRef = useRef(null), facing = useRef('user');
  const remoteV = useRef(null), localV = useRef(null), remoteA = useRef(null), remote = useRef(null);
  const attachRemote = () => {
    const st = remote.current; if (!st) return;
    for (const el of [remoteV.current, remoteA.current]) {
      if (el && el.srcObject !== st) { el.srcObject = st; el.play?.().catch(() => {}); }
    }
  };
  const tone = useTone();
  callRef.current = call;

  const cleanup = useCallback(() => {
    tone.stop();
    try { pc.current?.close(); } catch { /* closed */ }
    pc.current = null; pendingIce.current = []; remote.current = null;
    local.current?.getTracks().forEach(t => t.stop()); local.current = null;
    setHasRemote(false);
    try { navigator.vibrate?.(0); } catch { /* none */ }
  }, [tone]);
  const finish = useCallback(why => {
    cleanup();
    setCall(c => (c ? { ...c, state: 'end', why } : c));
    setTimeout(() => setCall(c => (c?.state === 'end' ? null : c)), 1800);
  }, [cleanup]);
  const signal = (id, type, data) => api('POST', `/calls/${id}/signal`, { type, ...(data !== undefined ? { data } : {}) });

  async function media(video) {
    window.dispatchEvent(new Event('dm-mic')); // the music stops: the microphone needs the sound
    const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true }, video: video ? { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } } : false });
    local.current = s;
    if (localV.current) localV.current.srcObject = s;
    return s;
  }
  async function peer(id) {
    const { iceServers } = await api('GET', '/calls/ice').catch(() => ({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] }));
    const p = new RTCPeerConnection({ iceServers });
    pc.current = p;
    local.current?.getTracks().forEach(t => p.addTrack(t, local.current));
    p.onicecandidate = e => { if (e.candidate) signal(id, 'ice', e.candidate.toJSON()).catch(() => {}); };
    p.ontrack = e => {
      // keep the other's stream: the screen may be redrawn after it arrives, it is put back on each draw
      const st = e.streams[0] || remote.current || new MediaStream();
      if (!e.streams[0] && !st.getTracks().includes(e.track)) st.addTrack(e.track);
      remote.current = st;
      attachRemote();
      setHasRemote(true);
    };
    p.onconnectionstatechange = () => {
      if (p.connectionState === 'connected') { tone.stop(); setCall(c => (c && c.state !== 'on' ? { ...c, state: 'on' } : c)); }
      if (p.connectionState === 'failed') { signal(id, 'end').catch(() => {}); finish('failed'); }
    };
    return p;
  }
  const flushIce = async () => { for (const c of pendingIce.current.splice(0)) await pc.current?.addIceCandidate(c).catch(() => {}); };

  // start a call (from a conversation's header)
  useEffect(() => {
    const go = async e => {
      if (callRef.current) return;
      const { conv, video, otherId } = e.detail;
      setMute(false); setCam(!!video); setSecs(0);
      setCall({ id: null, conv, other: otherId, video, dir: 'out', state: 'ring' });
      try {
        await media(video);
        const k = await api('POST', '/calls', { conv, video });
        setCall(c => c && { ...c, id: k.id });
        tone.play('out');
      } catch (err) {
        cleanup();
        setCall(c => c && { ...c, state: 'end', why: err.name === 'NotAllowedError' ? 'perm' : 'error', msg: err.message });
        setTimeout(() => setCall(null), 2600);
      }
    };
    window.addEventListener('dm-call-start', go);
    return () => window.removeEventListener('dm-call-start', go);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // what comes from the other phone
  useEffect(() => {
    const on = async e => {
      const ev = e.detail, c = callRef.current;
      if (ev.kind === 'call_ring') {
        if (c) return; // already busy: it keeps ringing for them until they give up
        setMute(false); setCam(!!ev.call.video); setSecs(0);
        setCall({ id: ev.call.id, conv: ev.call.conv, other: ev.call.from, video: ev.call.video, dir: 'in', state: 'ring' });
        tone.play('in'); try { navigator.vibrate?.([400, 300, 400, 300, 400]); } catch { /* none */ }
        return;
      }
      if (!c || ev.id !== c.id) return;
      if (ev.type === 'end') { finish(ev.why); return; }
      if (ev.type === 'accept' && c.dir === 'out') { // they answered: I send the offer
        tone.stop(); setCall(x => x && { ...x, state: 'connecting' });
        const p = await peer(c.id);
        const offer = await p.createOffer(); await p.setLocalDescription(offer);
        signal(c.id, 'offer', { type: offer.type, sdp: offer.sdp }).catch(() => {});
      }
      if (ev.type === 'offer' && c.dir === 'in') {
        const p = pc.current || await peer(c.id);
        await p.setRemoteDescription(ev.data); await flushIce();
        const ans = await p.createAnswer(); await p.setLocalDescription(ans);
        signal(c.id, 'answer', { type: ans.type, sdp: ans.sdp }).catch(() => {});
      }
      if (ev.type === 'answer' && pc.current) { await pc.current.setRemoteDescription(ev.data); await flushIce(); }
      if (ev.type === 'ice' && ev.data) { if (pc.current?.remoteDescription) await pc.current.addIceCandidate(ev.data).catch(() => {}); else pendingIce.current.push(ev.data); }
    };
    window.addEventListener('dm-call', on);
    // opened from the notification: is someone calling right now?
    api('GET', '/calls/active').then(d => d.call && on({ detail: { kind: 'call_ring', call: d.call } })).catch(() => {});
    return () => window.removeEventListener('dm-call', on);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (call?.state !== 'on') return undefined; const t = setInterval(() => setSecs(s => s + 1), 1000); return () => clearInterval(t); }, [call?.state]);
  useEffect(() => { if (localV.current && local.current) localV.current.srcObject = local.current; attachRemote(); });

  async function accept() {
    const c = callRef.current; if (!c) return;
    tone.stop(); try { navigator.vibrate?.(0); } catch { /* none */ }
    setCall(x => x && { ...x, state: 'connecting' });
    try {
      await media(c.video);
      await peer(c.id);
      await signal(c.id, 'accept');
    } catch (err) { signal(c.id, 'end').catch(() => {}); finish(err.name === 'NotAllowedError' ? 'perm' : 'error'); }
  }
  function hang() {
    const c = callRef.current; if (!c) return;
    if (c.id) signal(c.id, c.dir === 'in' && c.state === 'ring' ? 'decline' : 'end').catch(() => {});
    finish(c.dir === 'in' && c.state === 'ring' ? 'declined' : 'hangup');
  }
  function toggleMute() { const m = !mute; local.current?.getAudioTracks().forEach(t => { t.enabled = !m; }); setMute(m); }
  function toggleCam() { const v = !cam; local.current?.getVideoTracks().forEach(t => { t.enabled = v; }); setCam(v); }
  async function flip() {
    try {
      facing.current = facing.current === 'user' ? 'environment' : 'user';
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing.current } });
      const nt = s.getVideoTracks()[0], old = local.current.getVideoTracks()[0];
      pc.current?.getSenders().find(x => x.track?.kind === 'video')?.replaceTrack(nt);
      local.current.removeTrack(old); old.stop(); local.current.addTrack(nt);
      if (localV.current) localV.current.srcObject = local.current;
    } catch { /* one camera only */ }
  }

  if (!call) return null;
  const other = who(call.other) || { id: call.other, name: 'Ton proche' };
  const status = call.state === 'end' ? ({ declined: 'Appel refusé', missed: 'Pas de réponse', perm: 'Autorise le micro et la caméra pour appeler', failed: 'La connexion a échoué', error: 'Appel impossible' }[call.why] || 'Appel terminé')
    : call.state === 'on' ? fmt(secs) : call.state === 'connecting' ? 'Connexion…' : call.dir === 'in' ? (call.video ? 'Appel vidéo…' : 'Appel audio…') : 'Ça sonne…';
  const showVideo = call.video && hasRemote && call.state !== 'end';
  return (
    <div className={`call${showVideo ? ' video' : ''}`} role="dialog" aria-modal="true" aria-label={`Appel avec ${other.name}`} data-testid="call">
      <video ref={remoteV} className="call-remote" autoPlay playsInline style={{ display: showVideo ? '' : 'none' }} />
      <audio ref={remoteA} autoPlay />
      {!showVideo && (
        <div className="call-who">
          <div className={`call-face${call.state === 'ring' || call.state === 'connecting' ? ' ringing' : ''}`}><Avatar user={other} size={118} /></div>
          <b>{other.name}</b>
          <span data-testid="call-status">{status}</span>
        </div>
      )}
      {showVideo && <div className="call-top"><b>{other.name}</b><span data-testid="call-status">{status}</span></div>}
      {call.video && call.state !== 'end' && <video ref={localV} className={`call-self${cam ? '' : ' off'}`} autoPlay playsInline muted />}
      <div className="call-bar">
        {call.dir === 'in' && call.state === 'ring' ? (<>
          <button className="call-btn no" onClick={hang} aria-label="Refuser l'appel" data-testid="call-decline">✕</button>
          <button className="call-btn yes" onClick={accept} aria-label="Répondre" data-testid="call-accept">{call.video ? '🎥' : '📞'}</button>
        </>) : call.state !== 'end' && (<>
          <button className={`call-btn${mute ? ' on' : ''}`} onClick={toggleMute} aria-pressed={mute} aria-label={mute ? 'Remettre le micro' : 'Couper le micro'}>{mute ? '🔇' : '🎙️'}</button>
          {call.video && <button className={`call-btn${cam ? '' : ' on'}`} onClick={toggleCam} aria-pressed={!cam} aria-label={cam ? 'Couper la caméra' : 'Remettre la caméra'}>{cam ? '📷' : '🚫'}</button>}
          {call.video && <button className="call-btn" onClick={flip} aria-label="Changer de caméra">🔄</button>}
          <button className="call-btn no" onClick={hang} aria-label="Raccrocher" data-testid="call-hang">✕</button>
        </>)}
      </div>
    </div>
  );
}
