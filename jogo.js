'use strict';
const parado = matchMedia('(prefers-reduced-motion:reduce)').matches;
const num = (n, c = 0) => n.toLocaleString('pt-PT', {maximumFractionDigits: c});

/* ------------------------------------------------ abertura */
const abre = document.querySelector('.abertura-video');
if (parado) { abre.removeAttribute('autoplay'); abre.pause(); }

/* ------------------------------------------------ descarga
   O GitHub nao aceita ficheiros com mais de 100 MB, por isso o instalador
   esta em partes. Juntam-se aqui e confirma-se a soma antes de guardar. */
const botoes = [...document.querySelectorAll('[data-baixar]')], notas = [...document.querySelectorAll('[data-nota]')];
const diz = t => notas.forEach(n => n.textContent = t);
const rotulo = (t, f, ocupado) => botoes.forEach(b => { b.querySelector('[data-rotulo]').textContent = t; b.style.setProperty('--feito', f); b.setAttribute('aria-busy', ocupado); });
let info = null, feitas = [], aBaixar = false, pronto = null;
fetch('baixar/partes.json').then(r => r.json()).then(q => {
  info = q;
  document.querySelector('[data-peso]').textContent = `São ${num(q.bytes / 1e6)} MB.`;
  document.querySelector('[data-soma]').textContent = q.sha256;
  diz(`Gratuito, em português. Windows 10 ou 11, ${num(q.bytes / 1e6)} MB.`);
}).catch(() => {});
function guarda() {
  const a = document.createElement('a'); a.href = pronto; a.download = info.nome; document.body.append(a); a.click(); a.remove();
  rotulo('Guardar outra vez', 0, false);
  diz('Já está. Abre o ficheiro na pasta das transferências. Se o Windows avisar, "Mais informações" e "Executar mesmo assim".');
}
async function baixa() {
  if (aBaixar) return;
  if (pronto) return guarda();
  aBaixar = true;
  try {
    if (!info) info = await (await fetch('baixar/partes.json')).json();
    for (let i = feitas.length; i < info.partes.length; i++) {
      const p = info.partes[i], r = await fetch('baixar/' + p.f);
      if (!r.ok) throw new Error(r.status);
      const antes = info.partes.slice(0, i).reduce((s, q) => s + q.b, 0), le = r.body.getReader(), pedacos = [];
      let n = 0;
      for (;;) {
        const {done, value} = await le.read(); if (done) break;
        pedacos.push(value); n += value.length;
        const f = (antes + n) / info.bytes;
        rotulo(`A baixar, ${Math.floor(f * 100)}%`, f, true);
        diz(`${num((antes + n) / 1e6)} de ${num(info.bytes / 1e6)} MB. Deixa esta página aberta.`);
      }
      if (n !== p.b) throw new Error('parte incompleta');
      feitas.push(new Blob(pedacos));
    }
    rotulo('A confirmar', 1, true);
    const tudo = new Blob(feitas, {type: 'application/octet-stream'});
    if (crypto.subtle) {
      const s = [...new Uint8Array(await crypto.subtle.digest('SHA-256', await tudo.arrayBuffer()))].map(b => b.toString(16).padStart(2, '0')).join('');
      if (s !== info.sha256) { feitas = []; throw new Error('soma'); }
    }
    pronto = URL.createObjectURL(tudo); feitas = []; guarda();
  } catch (e) {
    rotulo(feitas.length ? 'Continuar a baixar' : 'Tentar outra vez', 0, false);
    diz(e.message === 'soma' ? 'O ficheiro chegou estragado. Carrega no botão para o baixar de novo.' : 'A ligação caiu a meio. Carrega no botão para continuar de onde ficou.');
  } finally { aBaixar = false; }
}
botoes.forEach(b => b.addEventListener('click', baixa));

/* ------------------------------------------------ mapa */
const KX = Math.cos(40 * Math.PI / 180), tela = document.getElementById('mapa'), D = tela.getContext('2d'), ficha = document.getElementById('ficha');
// folha: ficheiro, latitudes, longitudes, pixeis por grau a partir dos quais aparece
const FOLHAS = [['mapa_mundo', -58, 80, -180, 180, 0], ['mapa_america', -24, 42, -116, -52, 24], ['mapa_extremo', -12, 50, 90, 148, 24], ['mapa_oriente', 5, 48, 34, 102, 24], ['mapa_europa', 26, 66, -14, 48, 24], ['iberia', 35.55, 44.25, -10.15, 4.75, 70]].map(q => ({f: q[0], a0: q[1], a1: q[2], o0: q[3], o1: q[4], z: q[5]}));
let W = 0, H = 0, R = 1, cx = 8 * KX, cy = -38, z = 9, T = [], rei = {}, viz = [], onde = 0, rota = null, sel = -1, pede = false, voo = 0;
const X = lo => (lo * KX - cx) * z + W / 2, Y = la => (-la - cy) * z + H / 2;
function folha(q) { if (!q.i) { q.i = new Image(); q.i.onload = () => { q.ok = true; pinta(); }; q.i.src = `img/${q.f}.webp`; } return q.ok; }
function limita() {
  z = Math.min(170, Math.max(z, W / (360 * KX), H / 138));
  cx = Math.min(180 * KX - W / 2 / z, Math.max(-180 * KX + W / 2 / z, cx)); cy = Math.min(58 - H / 2 / z, Math.max(-80 + H / 2 / z, cy));
}
function pinta() { if (!pede) { pede = true; requestAnimationFrame(desenha); } }
function desenha() {
  pede = false; if (!W) return; limita();
  D.setTransform(R, 0, 0, R, 0, 0); D.fillStyle = '#c2c8b4'; D.fillRect(0, 0, W, H); D.imageSmoothingQuality = 'high';
  for (const q of FOLHAS) {
    if (z < q.z) continue;
    const x0 = X(q.o0), x1 = X(q.o1), y0 = Y(q.a1), y1 = Y(q.a0);
    if (x1 < 0 || x0 > W || y1 < 0 || y0 > H || !folha(q)) continue;
    D.drawImage(q.i, x0, y0, x1 - x0, y1 - y0);
  }
  if (rota) {
    D.lineJoin = D.lineCap = 'round'; const P = rota.p; let resta = rota.u * rota.t;
    D.strokeStyle = '#a8392a'; D.lineWidth = 3; D.beginPath(); let ux = X(P[0][0]), uy = Y(P[0][1]); D.moveTo(ux, uy);
    for (let i = 1; i < P.length && resta > 0; i++) {
      const L = rota.l[i - 1], f = Math.min(1, L ? resta / L : 1), a = P[i - 1], b = P[i]; resta -= L;
      ux = X(a[0] + (b[0] - a[0]) * f); uy = Y(a[1] + (b[1] - a[1]) * f);
      if (Math.abs(b[0] - a[0]) > 180) D.moveTo(X(b[0]), Y(b[1])); else D.lineTo(ux, uy);
    }
    D.stroke(); D.fillStyle = '#fff'; D.beginPath(); D.arc(ux, uy, 6, 0, 7); D.fill(); D.stroke();
  }
  // terras: primeiro as grandes, e os nomes que couberem
  const min = z < 12 ? 5 : z < 20 ? 4 : z < 34 ? 3 : z < 60 ? 2 : 0, oc = []; D.textBaseline = 'middle';
  for (const c of T) if (c.t >= min) { const x = X(c.lo), y = Y(c.la); if (x > -9 && x < W + 9 && y > -9 && y < H + 9) oc.push([x - 3, y - 3, x + 3, y + 3]); }
  const cabe = q => oc.every(o => q[2] < o[0] || q[0] > o[2] || q[3] < o[1] || q[1] > o[3]);
  for (const i of ordem) {
    const c = T[i], fixo = i === sel || i === onde; if (c.t < min && !fixo) continue;
    const x = X(c.lo), y = Y(c.la); if (x < -60 || x > W + 60 || y < -20 || y > H + 20) continue;
    const g = c.t >= 4, r = fixo ? 5.5 : g ? 4 : 2.8;
    if (c.l) { D.beginPath(); D.arc(x, y, r + 3.2, 0, 7); D.fillStyle = '#4f8fc7'; D.fill(); }
    D.beginPath(); D.arc(x, y, r, 0, 7); D.fillStyle = fixo ? '#a8392a' : g ? '#1b2740' : '#f6f7f3'; D.fill(); D.lineWidth = 1.2; D.strokeStyle = g || fixo ? '#f6f7f3' : '#1b2740'; D.stroke();
    D.font = `${g || fixo ? 700 : 500} ${fixo ? 18 : g ? 16 : 14.5}px "Alegreya Sans",sans-serif`;
    const w = D.measureText(c.n).width;
    for (const tx of [x + r + 4, x - r - 4 - w]) {
      const q = [tx - .5, y - 7, tx + w + 2, y + 7]; if (!fixo && !cabe(q)) continue;
      oc.push(q); D.lineWidth = 3.5; D.strokeStyle = 'rgba(240,241,232,.88)'; D.strokeText(c.n, tx, y); D.fillStyle = '#1b2740'; D.fillText(c.n, tx, y); break;
    }
  }
}
let ordem = [];
function caminho(a, b) { // Dijkstra pelas estradas do jogo
  const d = Array(T.length).fill(1e9), de = Array(T.length).fill(-1), m = [], ab = new Set([a]); d[a] = 0;
  while (ab.size) {
    let u = -1; for (const i of ab) if (u < 0 || d[i] < d[u]) u = i;
    ab.delete(u); if (u === b) break;
    for (const [v, k, t] of viz[u]) if (d[u] + k < d[v]) { d[v] = d[u] + k; de[v] = u; m[v] = t; ab.add(v); }
  }
  const P = [b]; let km = [0, 0, 0]; const tp = {t: 0, m: 1, n: 2};
  for (let u = b; de[u] >= 0; u = de[u]) { km[tp[m[u]]] += d[u] - d[de[u]]; P.unshift(de[u]); }
  return {P, km, total: d[b]};
}
const texto = (e, t, c) => { const n = document.createElement(e); n.textContent = t; if (c) n.className = c; return n; };
function vai(i) {
  const c = T[i]; sel = i; ficha.hidden = false; ficha.replaceChildren(texto('h3', c.n));
  const r = rei[c.k]; ficha.append(texto('p', `${c.h !== c.n ? `Hoje ${c.h}. ` : ''}${r[0]}, no tempo de ${r[1]}.`));
  if (c.no) ficha.append(texto('p', c.no));
  if (i !== onde) {
    const q = caminho(onde, i), n = q.P.length - 2;
    ficha.append(texto('p', `De ${T[onde].n}: ${num(q.total)} km, ${n < 1 ? 'sem terras pelo meio' : n === 1 ? 'com uma terra pelo meio' : `por ${n} terras`}${q.km[1] > 1 ? `, ${num(q.km[1])} km deles de barco` : ''}.`, 'viagem'));
    const p = q.P.map(k => [T[k].lo, T[k].la]), l = p.slice(1).map((b, k) => Math.hypot((b[0] - p[k][0]) * KX, b[1] - p[k][1]));
    rota = {p, l, t: l.reduce((a, b) => a + b, 0), u: parado ? 1 : 0};
    const xs = p.map(q => q[0] * KX), ys = p.map(q => -q[1]), lx = Math.max(...xs) - Math.min(...xs), ly = Math.max(...ys) - Math.min(...ys), larga = W > 760 ? 420 : 0;
    const nz = Math.min(80, Math.max(W / (360 * KX), Math.min((W - larga - 120) / Math.max(lx, .6), (H - (larga ? 120 : 260)) / Math.max(ly, .6)))), nx = (Math.max(...xs) + Math.min(...xs)) / 2 - larga / 2 / nz, ny = (Math.max(...ys) + Math.min(...ys)) / 2 + (larga ? 0 : 80 / nz);
    voa(nx, ny, nz, Math.min(5200, 1300 + q.P.length * 130));
  } else { rota = null; pinta(); }
  if (c.l) { const d = document.createElement('details'); d.append(texto('summary', `A lenda: ${c.l[0]}`), texto('p', c.l[1]), texto('p', c.l[2])); ficha.append(d); }
  ficha.scrollTop = 0; onde = i;
}
function voa(nx, ny, nz, dur) {
  const v = ++voo, a = [cx, cy, z], t0 = performance.now();
  if (parado) { cx = nx; cy = ny; z = nz; return pinta(); }
  const passo = t => {
    if (v !== voo) { if (rota) rota.u = 1; return pinta(); }
    const u = Math.min(1, (t - t0) / 900), s = u * u * (3 - 2 * u); z = a[2] * (nz / a[2]) ** s; cx = a[0] + (nx - a[0]) * s; cy = a[1] + (ny - a[1]) * s;
    if (rota) rota.u = Math.min(1, Math.max(0, (t - t0 - 500) / dur));
    pinta(); if (u < 1 || rota && rota.u < 1) requestAnimationFrame(passo);
  };
  requestAnimationFrame(passo);
}
function mede() { const b = tela.getBoundingClientRect(); W = b.width; H = b.height; R = Math.min(2, devicePixelRatio || 1); tela.width = W * R; tela.height = H * R; pinta(); }
function zoom(f, x = W / 2, y = H / 2) { voo++; const a = z; z *= f; limita(); const k = 1 / a - 1 / z; cx += (x - W / 2) * k; cy += (y - H / 2) * k; pinta(); }
fetch('dados/mundo.json').then(r => r.json()).then(q => {
  T = q.terras.map(c => ({n: c[0], h: c[1], la: c[2], lo: c[3], k: c[4], t: c[5], no: c[6], l: q.lendas[q.terras.indexOf(c)]})); rei = q.reinos; viz = T.map(() => []);
  for (const [a, b, k, m] of q.caminhos) { viz[a].push([b, k, m]); viz[b].push([a, k, m]); }
  ordem = T.map((_, i) => i).sort((a, b) => T[b].t - T[a].t);
  document.getElementById('terras').append(...T.map(c => { const o = document.createElement('option'); o.value = c.n; if (c.h !== c.n) o.label = `${c.n}, hoje ${c.h}`; return o; }));
  mede(); new ResizeObserver(mede).observe(tela); document.fonts?.ready.then(pinta);
});
const dedos = new Map(); let mexeu = 0;
tela.addEventListener('pointerdown', e => { dedos.set(e.pointerId, [e.offsetX, e.offsetY]); mexeu = 0; tela.setPointerCapture(e.pointerId); });
tela.addEventListener('pointermove', e => {
  const a = dedos.get(e.pointerId);
  if (!a) { tela.style.cursor = perto(e.offsetX, e.offsetY) >= 0 ? 'pointer' : ''; return; }
  const n = [e.offsetX, e.offsetY];
  if (dedos.size === 2) {
    const o = [...dedos].find(q => q[0] !== e.pointerId)[1], d0 = Math.hypot(a[0] - o[0], a[1] - o[1]), d1 = Math.hypot(n[0] - o[0], n[1] - o[1]);
    zoom(d1 / Math.max(1, d0), (n[0] + o[0]) / 2, (n[1] + o[1]) / 2); mexeu = 99;
  } else { voo++; cx -= (n[0] - a[0]) / z; cy -= (n[1] - a[1]) / z; mexeu += Math.abs(n[0] - a[0]) + Math.abs(n[1] - a[1]); pinta(); }
  dedos.set(e.pointerId, n);
});
function perto(x, y) { const min = z < 12 ? 5 : z < 20 ? 4 : z < 34 ? 3 : z < 60 ? 2 : 0; let m = 16, r = -1; T.forEach((c, i) => { if (c.t < min) return; const d = Math.hypot(X(c.lo) - x, Y(c.la) - y); if (d < m) { m = d; r = i; } }); return r; }
const larga = e => { if (!dedos.delete(e.pointerId)) return; if (e.type === 'pointerup' && mexeu < 8) { tela.classList.add('ativo'); const i = perto(e.offsetX, e.offsetY); if (i >= 0) vai(i); } };
tela.addEventListener('pointerup', larga); tela.addEventListener('pointercancel', larga);
tela.addEventListener('pointerleave', () => dedos.size || tela.classList.remove('ativo'));
tela.addEventListener('wheel', e => { if (!tela.classList.contains('ativo') && !e.ctrlKey) return; e.preventDefault(); zoom(Math.exp(-e.deltaY * (e.deltaMode ? .05 : .0016)), e.offsetX, e.offsetY); }, {passive: false});
tela.addEventListener('dblclick', e => zoom(1.8, e.offsetX, e.offsetY));
tela.addEventListener('keydown', e => { const p = 70 / z, k = {ArrowLeft: [-p, 0], ArrowRight: [p, 0], ArrowUp: [0, -p], ArrowDown: [0, p]}[e.key]; if (k) { voo++; cx += k[0]; cy += k[1]; pinta(); } else if (e.key === '+' || e.key === '=') zoom(1.35); else if (e.key === '-') zoom(1 / 1.35); else return; e.preventDefault(); });
document.querySelectorAll('[data-z]').forEach(b => b.addEventListener('click', () => zoom(b.dataset.z > 0 ? 1.6 : 1 / 1.6)));
const simples = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/['’‘]/g, '').toLowerCase().trim();
document.querySelector('.procura').addEventListener('submit', e => {
  e.preventDefault(); const s = simples(document.getElementById('procura').value); if (!s || !T.length) return;
  const nomes = c => [simples(c.n), simples(c.h)]; let i = -1;
  for (const f of [n => n === s, n => n.startsWith(s), n => n.includes(s)]) { i = ordem.find(k => nomes(T[k]).some(f)) ?? -1; if (i >= 0) break; }
  if (i >= 0) vai(i); else { ficha.hidden = false; ficha.replaceChildren(texto('h3', 'Não está no mapa'), texto('p', 'O jogo tem 710 terras, mas não essa. Experimenta uma cidade próxima.')); }
});
