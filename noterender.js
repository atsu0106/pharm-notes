// Shared renderer for まとめノート (site + print)
// v2 unit = { goal:[], themes:[{h,key,fig,svg,cap,why,tbl,vs,trap,tip}], check:[[q,a]] }
(function () {
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // inline: **重要語**（赤シートで消える色）
  const md = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b class="rk">$1</b>');
  const NUM = /^([①-⑳])\s*/;
  function box(s) {
    let cls = 'nb';
    const m = { '#': ' adv', '!': ' res', '$': ' tgt', '%': ' src' };
    while (m[s[0]]) { cls += m[s[0]]; s = s.slice(1); }
    let num = '';
    const n = s.match(NUM); if (n) { num = `<i class="no">${n[1]}</i>`; s = s.slice(n[0].length); }
    const [h, ...rest] = s.split('\n');
    return `<div class="${cls}">${num}<b>${md(h)}</b>${rest.length ? `<small>${rest.map(md).join('<br>')}</small>` : ''}</div>`;
  }
  // ">ラベル|薬A、+薬B~そばに書くメモ"
  function arrow(s) {
    let [main, note] = s.slice(1).split('~');
    let [lab, drugs] = main.split('|');
    if (drugs === undefined && lab[0] === '+') { drugs = lab; lab = ''; }
    const pins = (drugs || '').split('、').filter(Boolean).map(d => d[0] === '+'
      ? `<span class="pin up">↑ ${md(d.slice(1))}</span>` : `<span class="pin">⊣ ${md(d)}</span>`).join('');
    return `<div class="na"><div class="nn">${note ? md(note) : ''}</div><div class="nc"><span class="nl">↓</span>${lab ? `<span class="nt">${md(lab)}</span>` : ''}</div><div class="np">${pins}</div></div>`;
  }
  function flow(arr) {
    return `<div class="nf">${arr.map(it => {
      if (Array.isArray(it)) {
        if (it[0] === 'S') return `<div class="ns">${it.slice(1).map(br => `<div class="nr">${flow(Array.isArray(br) ? br : [br])}</div>`).join('')}</div>`;
        return flow(it);
      }
      if (typeof it === 'string' && it[0] === '>') return arrow(it);
      return box(String(it));
    }).join('')}</div>`;
  }
  function table(t, cls) {
    return `<table class="ntab ${cls || ''}">${t.cap ? `<caption>${md(t.cap)}</caption>` : ''}<thead><tr>${t.h.map(x => `<th>${md(x)}</th>`).join('')}</tr></thead><tbody>${t.r.map(r => `<tr>${r.map((c, i) => `<td${i === 0 ? ' class="k"' : ''}>${md(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  }
  function why(ls) {
    return `<ol class="why">${ls.map(l => { const n = l.match(NUM); return n ? `<li><i class="no">${n[1]}</i><span>${md(l.slice(n[0].length))}</span></li>` : `<li><i class="dot">•</i><span>${md(l.replace(/^[•・]s*/, ''))}</span></li>`; }).join('')}</ol>`;
  }
  function trap(ts) {
    return `<div class="trap"><div class="trh">過去問ではこう問われる（○×を自分で判断してから右を見る）</div><table><tbody>${ts.map(([s, ok, r]) =>
      `<tr><td class="ts">${md(s)}</td><td class="ta ${ok ? 'ok' : 'ng'}">${ok ? '○' : '×'}</td><td class="tr">${md(r || '')}</td></tr>`).join('')}</tbody></table></div>`;
  }
  function maxBr(a) { let m = 0; for (const it of a) if (Array.isArray(it)) { if (it[0] === 'S') { m = Math.max(m, it.length - 1); for (const b of it.slice(1)) if (Array.isArray(b)) m = Math.max(m, maxBr(b)); } else m = Math.max(m, maxBr(it)); } return m; }
  function theme(t, i) {
    const hasFig = t.fig || t.svg;
    const wide = t.wide || t.svg || (t.fig && maxBr(t.fig) >= 2);
    return `<section class="th"><h3 class="thh"><span class="thn">${i + 1}</span>${md(t.h)}</h3>
      ${t.key ? `<p class="key"><span>ひとことで</span>${md(t.key)}</p>` : ''}
      ${hasFig || t.why ? `<div class="fw${hasFig && t.why && !wide ? ' two' : ''}">
        ${hasFig ? `<figure class="nfig">${t.svg ? `<div class="svg">${t.svg}</div>` : ''}${t.fig ? flow(t.fig) : ''}${t.cap ? `<figcaption>${md(t.cap)}</figcaption>` : ''}</figure>` : ''}
        ${t.why ? `<div class="wy"><div class="wyh">なぜそうなる？</div>${why(t.why)}</div>` : ''}</div>` : ''}
      ${t.tbl ? table(t.tbl, 'drug') : ''}
      ${t.vs ? `<div class="vs"><div class="vsh">まぎらわしいものを並べる</div>${table(t.vs, 'cmp')}</div>` : ''}
      ${t.tip ? `<p class="tip">${md(t.tip)}</p>` : ''}
      ${t.trap ? trap(t.trap) : ''}</section>`;
  }
  function legacy(sections) {
    return (sections || []).map(s => `<section class="nsec"><h3 class="nh">◎ ${esc(s.h)}</h3>
      ${s.fig ? `<div class="nfig">${flow(s.fig)}</div>` : ''}${s.note ? `<p class="nnote">${esc(s.note)}</p>` : ''}
      ${s.table ? table(s.table) : ''}${s.terms ? `<dl class="nterm">${s.terms.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : ''}</section>`).join('');
  }
  window.renderNotes = function (n, opt) {
    if (!n) return '';
    if (Array.isArray(n)) return legacy(n);
    opt = opt || {};
    let h = opt.print ? '' : '<div class="nhbar"><button type="button" class="btn small ghost nhbtn">○×と答えを隠す（タップで1行ずつ表示）</button></div>';
    if (n.goal) h += `<div class="goal"><div class="gh">この単元のゴール（これが言えれば合格）</div><ul>${n.goal.map(g => `<li>${md(g)}</li>`).join('')}</ul></div>`;
    h += (n.themes || []).map(theme).join('');
    if (n.check && n.check.length) h += `<section class="chk"><h3 class="thh"><span class="thn">✓</span>一問一答（右の赤字を赤シートや手で隠して答える）</h3><table><tbody>${n.check.map(([q, a]) => `<tr><td class="cq">${md(q)}</td><td class="ca">${md(a)}</td></tr>`).join('')}</tbody></table></section>`;
    return h;
  };
  if (typeof document !== 'undefined') document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('.nhbtn');
    if (b) { const on = document.body.classList.toggle('nhid'); b.textContent = on ? '答えを全部表示する' : '○×と答えを隠す（タップで1行ずつ表示）'; return; }
    const tr = e.target.closest && e.target.closest('.nhid .trap tr, .nhid .chk tr'); if (tr) tr.classList.toggle('show');
  });
})();
