/* recorder.js — تسجيل الـ canvas + الصوت (MediaRecorder: MP4 إن أمكن وإلا WebM) */
(function (g) {
  'use strict';
  const MIMES = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  function pickMime() { if (!g.MediaRecorder) return ''; return MIMES.find((m) => MediaRecorder.isTypeSupported(m)) || ''; }
  function start(canvas, audioStream, o) {
    const mime = pickMime(), fps = (o && o.fps) || 30;
    const vs = canvas.captureStream(fps);
    audioStream.getAudioTracks().forEach((t) => vs.addTrack(t));
    const rec = new MediaRecorder(vs, Object.assign({ videoBitsPerSecond: (o && o.bps) || 5e6, audioBitsPerSecond: 128000 }, mime ? { mimeType: mime } : {}));
    const chunks = []; rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    rec.start(1000);
    const type = (rec.mimeType || mime || 'video/webm').split(';')[0];
    return {
      mime: type, ext: type.includes('mp4') ? 'mp4' : 'webm',
      stop: () => new Promise((res) => { rec.onstop = () => res(new Blob(chunks, { type })); try { rec.stop(); } catch (e) { res(new Blob(chunks, { type })); } }),
    };
  }
  g.Recorder = { start, pickMime };
})(window);
