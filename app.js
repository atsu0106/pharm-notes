'use strict';
let KEY = null, D = null;
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } },
  del(k) { try { localStorage.removeItem(k); } catch { } },
};
const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const ub64 = u => btoa(String.fromCharCode(...new Uint8Array(u)));

async function deriveKey(pw, meta) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: b64(meta.salt), iterations: meta.iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, true, ['decrypt']);
}
async function dec(buf) {
  const u = new Uint8Array(buf);
  return crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.slice(0, 12) }, KEY, u.slice(12));
}
async function fetchDec(path) { const r = await fetch(path, { cache: 'no-cache' }); if (!r.ok) throw new Error(r.status); return dec(await r.arrayBuffer()); }
const imgCache = {};
async function imgURL(id) {
  if (!imgCache[id]) imgCache[id] = fetchDec(`d/i/${id}.bin`).then(b => URL.createObjectURL(new Blob([b], { type: 'image/webp' })));
  return imgCache[id];
}
function hydrateImages(root) {
  root.querySelectorAll('img[data-id]').forEach(async im => { try { im.src = await imgURL(im.dataset.id); } catch { im.alt = '画像を読めませんでした'; } });
}

async function unlock(pw, remember) {
  const meta = await (await fetch('d/meta.json', { cache: 'no-cache' })).json();
  if (pw) KEY = await deriveKey(pw, meta);
  else {
    const saved = store.get('pk');
    if (!saved || saved.salt !== meta.salt) return false;
    KEY = await crypto.subtle.importKey('raw', b64(saved.k), 'AES-GCM', true, ['decrypt']);
  }
  try { D = JSON.parse(new TextDecoder().decode(await fetchDec('d/data.bin'))); }
  catch { KEY = null; store.del('pk'); return false; }
  D.meta = meta;
  if (pw && remember) store.set('pk', { salt: meta.salt, k: ub64(await crypto.subtle.exportKey('raw', KEY)) });
  $('#lock').hidden = true; $('#top').hidden = false; $('#app').hidden = false;
  route();
  return true;
}
$('#lockForm').addEventListener('submit', async e => {
  e.preventDefault(); $('#lockMsg').textContent = '確認中…';
  const ok = await unlock($('#pw').value, $('#remember').checked).catch(() => false);
  $('#lockMsg').textContent = ok ? '' : 'パスワードが違います';
});
unlock(null).catch(() => { });

// ---------- helpers
const U = id => D.units.find(u => u.id === id);
const ansLog = () => store.get('ans', {});
function unitStat(id) {
  const log = ansLog(); const qs = D.questions.filter(q => q.u === id);
  const done = qs.filter(q => log[q.id]); return { n: qs.length, done: done.length, ok: done.filter(q => log[q.id] === 'ok').length };
}
function nodeHTML(n) {
  let cls = 'node', t = n;
  if (n.startsWith('!')) { cls += ' drug'; t = n.slice(1); } else if (n.startsWith('#')) { cls += ' adv'; t = n.slice(1); }
  t = esc(t).replace(/([!#])(?=[^\s])/g, '');
  return `<span class="${cls}">${t}</span>`;
}
function chainsHTML(chains) {
  return chains.map(c => `<div class="chain"><div class="ct">${esc(c.t)}${c.l ? ' <span class="muted" style="font-weight:400;font-size:12px">（並列）</span>' : ''}</div><div class="nodes${c.l ? ' list' : ''}">${c.n.map(nodeHTML).join(c.l ? '' : '<span class="arrow">→</span>')}</div></div>`).join('');
}
function daysLeft() { const t = new Date(D.examDate + 'T09:00:00+09:00') - new Date(); return Math.ceil(t / 86400000); }
function todayKey() { const d = new Date(); return `${d.getMonth() + 1}/${d.getDate()}`; }
const LABEL = { how: '使い方を読む', hub: '横串マップを白紙再現', red: '赤が多い単元を白紙再現', core: '全単元の「幹」を白紙再現', points: 'ひっかけ総復習', exam: '本試験' };
function planItem(x) {
  if (U(x)) return `<a href="#/u/${x}">${esc(U(x).t)}</a>`;
  if (/^y\d{4}$/.test(x)) return `<a href="#/quiz?y=${x.slice(1)}">${x.slice(1)}年度を通しで解く</a>`;
  if (x === 'hub') return `<a href="#/hub">${LABEL[x]}</a>`;
  if (x === 'how') return `<a href="#/how">${LABEL[x]}</a>（今の実力を知るため、最新年度を1回解く）`;
  return esc(LABEL[x] || x);
}

// ---------- pages
function home() {
  const tk = todayKey(); const idx = D.plan.findIndex(p => p[0] === tk);
  const review = [];
  if (idx >= 0) for (const back of [1, 3, 7]) { const p = D.plan[idx - back]; if (p) review.push(...p[2].filter(x => U(x))); }
  const weeks = [1, 2, 3].map(w => `<h2>${w}週目の単元</h2><div class="grid">${D.units.filter(u => u.w === w).map(u => {
    const s = unitStat(u.id); const max = Math.max(...D.units.map(x => x.freq));
    return `<a class="ucard" href="#/u/${u.id}"><div class="t">${esc(u.t)}</div><div class="stat">過去問 ${u.freq}問 ・ ${u.years.length}/7年 出題${s.done ? ` ・ 解答 ${s.ok}/${s.done}` : ''}</div><div class="bar"><i style="width:${u.freq / max * 100}%"></i></div></a>`;
  }).join('')}</div>`).join('');
  return `<h1>薬理学 本試験まで <span class="countdown"><b>${Math.max(daysLeft(), 0)}</b> 日</span></h1>
  <p class="muted">12月15日（火）マークシート50問・60分。範囲は講義・演習・課題問題一覧の全範囲。</p>
  <div class="card"><h3 style="margin-top:0">今日やること（${esc(tk)}）</h3>
   ${idx >= 0 ? `<p>新しく：${D.plan[idx][2].map(planItem).join(' ／ ')}</p>` : '<p class="muted">計画表の期間外です。<a href="#/plan">計画</a>を見てください。</p>'}
   ${review.length ? `<p>白紙再現（1・3・7日前の単元）：${[...new Set(review)].map(planItem).join(' ／ ')}</p>` : ''}
   <p class="muted" style="margin-bottom:0">進め方は <a href="#/how">使い方</a>。1単元 ≒ 20〜25分。</p></div>
  <div class="toolbar">${D.meta.notesPdf ? '<button class="btn" data-pdf="notes" data-name="pharmacology_matome_note.pdf">まとめノートPDF</button>' : ''}${D.meta.pdf ? '<button class="btn" data-pdf="study" data-name="pharmacology_structure_note.pdf">構造ノートPDF（白紙再現用）</button>' : ''}<a class="btn ghost" href="#/quiz?mode=wrong">間違えた問題だけ解く</a></div>
  ${weeks}
  <h2>年度別の過去問（通し）</h2><div class="toolbar">${Object.keys(D.examFiles).map(y => `<a class="btn ghost small" href="#/quiz?y=${y}">${y}年度</a>`).join('')}</div>`;
}
function unitPage(id) {
  const u = U(id); if (!u) return '<p>見つかりません</p>';
  const s = unitStat(id); const tchk = store.get('terms', {});
  const kd = u.kadai.map((k, ki) => `<div class="card kadai"><div><b>課題 ${ki + 1}.</b> ${esc(k.q)} ${k.past.map(y => `<span class="tag red">${y}年 課題試験に出題</span>`).join('')}</div>
     <div class="terms">${k.terms.map((t, ti) => { const key = `${id}_${ki}_${ti}`; return `<label class="${tchk[key] ? 'on' : ''}" data-key="${key}">${esc(t)}</label>`; }).join('')}</div></div>`).join('');
  return `<p class="muted">${u.w}週目 ・ 過去問 ${u.freq}問（${u.years.join('・') || 'なし'}）</p>
  <h1>${esc(u.t)}</h1>
  <div class="core">${esc(u.core || '')}</div>
  <div class="toolbar"><button class="btn small ghost" data-jump="notes">まとめノート</button><button class="btn small ghost" data-jump="map">構造マップ</button><a class="btn small ghost" href="#/quiz?u=${id}">過去問</a></div>
  ${u.notes && (u.notes.length || u.notes.themes) ? `<h2 id="notes">まとめノート（講義を見なくても学べる）</h2>${window.renderNotes(u.notes)}` : ''}
  <h2 id="map">構造マップ（白紙再現用）</h2>
  <div class="toolbar"><button class="btn small" id="blankBtn">白紙モード（タップで1つずつ表示）</button><span class="muted" style="font-size:13px">紫＝薬 ／ 赤＝副作用・注意 ／ 黒＝しくみ</span></div>
  <div id="chains">${chainsHTML(u.chains)}</div>
  <h2>マーク式で差がつく正誤ポイント</h2><ul class="points">${u.points.map(p => `<li>${esc(p)}</li>`).join('')}</ul>
  <h2>手書きワーク</h2><div class="draw">✍ ${esc(u.draw)}</div>
  ${u.kadai.length ? `<h2>課題問題の用語つなぎ（書けた用語をタップで消す）</h2><p class="muted" style="font-size:13px">本試験は記述なし。でも用語を全部つないで書ければ、選択肢の正誤は一瞬で判断できます。</p>${kd}` : ''}
  <h2>過去問（${u.freq}問）</h2>
  <div class="toolbar"><a class="btn" href="#/quiz?u=${id}">この単元の過去問を解く</a>${s.done ? `<span class="stat">これまで ${s.ok}/${s.done} 正解</span>` : ''}</div>
  ${u.slides.length ? `<h2>講義スライド（要点ページ）</h2><div class="slides">${u.slides.map(sl => `<figure><img data-id="${sl.i}" alt="スライド" loading="lazy"><figcaption>${esc(sl.file.replace(/\.pdf$/, ''))} p.${sl.page}</figcaption></figure>`).join('')}</div>` : ''}
  <h2>講義資料（大学のGoogleドライブ）</h2><ul>${u.lec.map(l => `<li><a href="https://drive.google.com/file/d/${l.id}/view" target="_blank" rel="noopener">${esc(l.name)}</a></li>`).join('')}</ul>
  <p class="muted" style="font-size:13px">大学のアカウントでログインしていると開けます。</p>`;
}
function hubPage() {
  return `<h1>横串マップ</h1><p class="muted">単元をまたいで何度も出てくる「ハブ用語」。1枚の紙の真ん中にハブを書き、周りに薬と単元をつなぐ。</p>
  ${D.hubs.map(h => `<div class="card hub"><h3 style="margin-top:0">${esc(h.t)}</h3><div class="muted">${esc(h.s)}</div><ul>${h.up.map(x => `<li class="up">${linkUnits(x)}</li>`).join('')}${h.down.map(x => `<li class="down">${linkUnits(x)}</li>`).join('')}</ul></div>`).join('')}`;
}
const linkUnits = s => esc(s.replace(/^#/, '⚠ ')).replace(/【([u0-9/]+)】/g, (_, g) => ' ' + g.split('/').map(id => U(id) ? `<a class="tag" href="#/u/${id}">${esc(U(id).t)}</a>` : '').join(''));
function planPage() {
  const tk = todayKey();
  return `<h1>本試験までの計画</h1><p class="muted">土日は多め、平日（16:40まで授業）は2〜3単元。毎日、1・3・7日前の単元を白紙再現。</p>
  <table class="plan"><tr><th>日付</th><th>やること</th></tr>${D.plan.map(p => `<tr class="${p[0] === tk ? 'today' : ''}"><td>${p[0]}（${p[1]}）</td><td>${p[2].map(planItem).join(' ／ ')}</td></tr>`).join('')}</table>`;
}
function howPage() {
  return `<h1>使い方：書いて構造で覚える</h1>
  <p>本試験はマーク式50問。ただ覚えるのではなく、<b>用語を矢印でつないだ「チェーン」を紙に書ける</b>状態にすると、選択肢の正誤を理由つきで判断できます。</p>
  ${D.method.map(([t, d]) => `<div class="card"><b>${esc(t)}</b><div>${esc(d)}</div></div>`).join('')}
  <h2>過去問の解き方（マーク式対策）</h2>
  <div class="card">① 選ぶ前に、紙に <b>a〜e すべての正誤と理由を1行ずつ</b>書く（例：「b × ループはヘンレ上行脚」）。<br>② 選んで答え合わせ。<br>③ 理由を間違えた選択肢は、正答でも「切れたチェーン」として単元の紙に赤で書き足す。</div>
  <h2>このサイトのデータ</h2><p class="muted">過去問 ${D.questions.length}問（2019〜2025年度）を単元に振り分け済み。構造マップは講義・課題問題一覧・過去問の解説から作成。講義資料に書かれた内容をそのまま採用しています。作成日 ${esc(D.built)}</p>`;
}
function quizPage(params) {
  const log = ansLog();
  let qs = D.questions;
  if (params.get('u')) qs = qs.filter(q => q.u === params.get('u'));
  if (params.get('y')) qs = qs.filter(q => q.y === +params.get('y'));
  if (params.get('mode') === 'wrong') qs = qs.filter(q => log[q.id] === 'ng');
  if (params.get('mode') === 'new') qs = qs.filter(q => !log[q.id]);
  const title = params.get('u') ? U(params.get('u')).t : params.get('y') ? params.get('y') + '年度 本試験' : params.get('mode') === 'wrong' ? '間違えた問題' : '過去問';
  const opt = (v, l, cur) => `<option value="${v}" ${cur === v ? 'selected' : ''}>${l}</option>`;
  return `<h1>${esc(title)}</h1>
  <div class="filters"><select id="fu"><option value="">単元：すべて</option>${D.units.map(u => opt(u.id, u.t, params.get('u'))).join('')}</select>
  <select id="fy"><option value="">年度：すべて</option>${Object.keys(D.examFiles).map(y => opt(y, y + '年度', params.get('y'))).join('')}</select>
  <select id="fm">${opt('', 'すべて', params.get('mode') || '')}${opt('new', '未解答だけ', params.get('mode'))}${opt('wrong', '間違えただけ', params.get('mode'))}</select></div>
  <p class="stat">${qs.length}問 ・ 正解 ${qs.filter(q => log[q.id] === 'ok').length} ・ 不正解 ${qs.filter(q => log[q.id] === 'ng').length}
  ${params.get('y') ? ` ・ <a href="https://drive.google.com/file/d/${D.examFiles[params.get('y')]}/view" target="_blank" rel="noopener">原本PDF（ドライブ）</a>` : ''}</p>
  <div class="reason">✍ 選ぶ前に、紙に a〜e の正誤と理由を1行ずつ書く</div>
  ${qs.map(qHTML).join('') || '<p class="muted">該当する問題はありません。</p>'}`;
}
function qHTML(q) {
  const log = ansLog(); const st = log[q.id];
  const L = 'abcde';
  const choices = (q.c.length ? q.c : ['', '', '', '', '']).map((c, i) => `<button class="choice" data-q="${q.id}" data-c="${L[i]}">${L[i]}. ${esc(c)}</button>`).join('');
  return `<div class="q" id="q-${q.id}"><div class="meta">${q.y}年度 問${q.n} ・ <a href="#/u/${q.u}">${esc(U(q.u)?.t || '')}</a> ${st ? `<span class="tag ${st === 'ok' ? 'green' : 'red'}">前回${st === 'ok' ? '正解' : '不正解'}</span>` : ''}</div>
   ${q.f.length ? q.f.map(f => `<img class="fig" data-id="${f}" alt="問題の図">`).join('') : `<div class="qt">${esc(q.q)}</div>`}
   <div class="choices">${choices}</div><div class="res"></div></div>`;
}
function answer(btn) {
  const q = D.questions.find(x => x.id === btn.dataset.q); const box = btn.closest('.q');
  if (box.dataset.done) return; box.dataset.done = 1;
  const ok = q.a.includes(btn.dataset.c) && q.a.length === 1;
  box.querySelectorAll('.choice').forEach(b => { if (q.a.includes(b.dataset.c)) b.classList.add('ok'); });
  if (!ok) btn.classList.add('ng');
  const log = ansLog(); log[q.id] = ok ? 'ok' : 'ng'; store.set('ans', log);
  box.querySelector('.res').innerHTML = `<div class="expl"><b>${ok ? '正解' : '不正解'}（正答：${esc(q.a)}）</b>\n${esc(q.e || '解説なし → 単元の構造マップで該当チェーンを確認')}</div>
   <p style="font-size:13px;margin:6px 0 0"><a href="#/u/${q.u}">→ ${esc(U(q.u)?.t || '')} の構造マップへ</a></p>`;
}

// ---------- router & events
function route() {
  if (!D) return;
  const h = location.hash.slice(1) || '/';
  const [p, qs] = h.split('?'); const params = new URLSearchParams(qs || '');
  let html;
  if (p.startsWith('/u/')) html = unitPage(p.slice(3));
  else if (p === '/hub') html = hubPage();
  else if (p === '/plan') html = planPage();
  else if (p === '/how') html = howPage();
  else if (p === '/quiz') html = quizPage(params);
  else html = home();
  const app = $('#app'); app.innerHTML = html; hydrateImages(app); window.scrollTo(0, 0);
}
window.addEventListener('hashchange', route);
document.addEventListener('click', async e => {
  const t = e.target;
  if (t.closest('.choice')) return answer(t.closest('.choice'));
  if (t.dataset && t.dataset.jump) { document.getElementById(t.dataset.jump)?.scrollIntoView({ behavior: 'smooth' }); return; }
  if (t.id === 'blankBtn') { const c = $('#chains'); const on = c.classList.toggle('blank'); c.querySelectorAll('.node').forEach(n => n.classList.remove('show')); t.textContent = on ? '白紙モードを終了' : '白紙モード（タップで1つずつ表示）'; return; }
  if (t.closest('.blank .node')) { t.closest('.node').classList.toggle('show'); return; }
  const lab = t.closest('.terms label');
  if (lab) { const m = store.get('terms', {}); m[lab.dataset.key] = !m[lab.dataset.key]; store.set('terms', m); lab.classList.toggle('on'); return; }
  if (t.matches('.slides img, img.fig')) { const z = document.createElement('div'); z.className = 'zoom'; z.innerHTML = `<img src="${t.src}">`; z.onclick = () => z.remove(); document.body.appendChild(z); return; }
  if (t.dataset && t.dataset.pdf) {
    const label = t.textContent; t.textContent = '準備中…';
    try { const b = await fetchDec(`d/${t.dataset.pdf}.bin`); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([b], { type: 'application/pdf' })); a.download = t.dataset.name; a.click(); t.textContent = label; }
    catch { t.textContent = '読み込めませんでした'; }
  }
});
document.addEventListener('change', e => {
  if (['fu', 'fy', 'fm'].includes(e.target.id)) {
    const p = new URLSearchParams(); const u = $('#fu').value, y = $('#fy').value, m = $('#fm').value;
    if (u) p.set('u', u); if (y) p.set('y', y); if (m) p.set('mode', m);
    location.hash = '/quiz' + (p.toString() ? '?' + p : '');
  }
});
