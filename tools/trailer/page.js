// Runs inside the game page (capture mode). Overlay cards + camera overrides for trailer shots.
(() => {
  const back = (t) => (t >= 1 ? 1 : 1 + 2.70158 * Math.pow(t - 1, 3) + 1.70158 * Math.pow(t - 1, 2)), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), expo = (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
  function big(c, txt, x, y, size, fill, o = {}) {
    c.save(); c.translate(x, y); c.rotate(o.rot ?? -0.035); c.transform(1, 0, o.skew ?? -0.12, 1, 0, 0); c.font = `${size}px ${o.font || 'Bangers'}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    const max = o.max || 1720, w = c.measureText(txt).width; if (w > max) c.scale(max / w, max / w); c.scale(o.s ?? 1, o.s ?? 1);
    for (let i = 10; i > 0; i--) { c.fillStyle = o.ext || '#140a1e'; c.fillText(txt, i * size * 0.011, i * size * 0.011); }
    c.strokeStyle = '#140a1e'; c.lineWidth = size * 0.16; c.strokeText(txt, 0, 0); c.fillStyle = fill; c.fillText(txt, 0, 0); c.restore();
  }
  const T = { shot: null, t: 0 };
  T.overlay = (c, view) => {
    const s = view.H / 1080; c.save(); c.scale(s, s); const W = view.W / s, H = 1080;
    for (const k of T.shot.cards || []) {
      const q = T.t - k.at; if (q < 0 || q > k.dur) continue; const inn = clamp(q / 0.22, 0, 1), out = clamp((k.dur - q) / 0.14, 0, 1);
      if (k.kind === 'black') {              // full-bleed ink card with halftone + slam text
        c.globalAlpha = 1; c.fillStyle = k.bg || '#140a1e'; c.fillRect(0, 0, W, H); c.fillStyle = k.dot || 'rgba(255,46,136,.22)'; for (let y = 0; y < 30; y++) for (let x = 0; x < 52; x++) { const r = clamp((y / 30 - 0.35 + Math.sin(x * 0.18 + T.t * 2) * 0.08) * 26, 0, 17); if (r > 1) { c.beginPath(); c.arc(x * 40 + (y % 2) * 20 - 20, y * 38, r, 0, 6.3); c.fill(); } }
        const lines = k.text.split('|'), z = k.size || 190; lines.forEach((l, i) => big(c, l, W / 2 + (q - k.dur / 2) * 26, H / 2 + (i - (lines.length - 1) / 2) * z * 1.02, z, (k.fills || [])[i] || k.fill || '#fff6e0', { s: 2.2 - 1.2 * back(clamp((q - i * 0.09) / 0.2, 0, 1)) }));
      } else if (k.kind === 'slam') {        // text over gameplay
        c.globalAlpha = out; big(c, k.text, W / 2 + (k.x || 0) + (q - k.dur / 2) * 18, k.y ?? 880, k.size || 150, k.fill || '#ffe600', { s: 2.4 - 1.4 * back(inn) });
      } else if (k.kind === 'logo') {        // end card
        const a = clamp(q / 0.25, 0, 1); c.globalAlpha = a * (k.dim ?? 0.35); c.fillStyle = '#140a1e'; c.fillRect(0, 0, W, H); c.globalAlpha = 1;
        const ui = window.__game.ui; if (ui?.drawLogo) ui.drawLogo(c, W / 2, k.y ?? 430, 1.15 * (1.8 - 0.8 * back(clamp(q / 0.35, 0, 1))), q); else big(c, 'MAXIMUM NAN', W / 2, 430, 300, '#ff2e88');
        if (q > 0.9) big(c, k.text, W / 2, k.ty ?? 800, 84, '#fff6e0', { rot: 0, s: back(clamp((q - 0.9) / 0.25, 0, 1)) }); if (k.sub && q > 1.3) big(c, k.sub, W / 2, (k.ty ?? 800) + 105, 60, '#ffb52e', { rot: 0, s: back(clamp((q - 1.3) / 0.25, 0, 1)) });
      }
      c.globalAlpha = 1;
    }
    if (T.shot.fadeIn && T.t < T.shot.fadeIn) { c.fillStyle = `rgba(8,4,14,${1 - T.t / T.shot.fadeIn})`; c.fillRect(0, 0, W, H); }
    const fo = T.shot.fadeOut; if (fo && T.t > T.shot.dur - fo) { c.fillStyle = `rgba(8,4,14,${clamp((T.t - (T.shot.dur - fo)) / fo, 0, 1)})`; c.fillRect(0, 0, W, H); }
    c.restore();
  };
  window.__trailer = T;
})();
