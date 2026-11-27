// Shared renderer for まとめノート (site + print)
(function () {
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function box(s) {
    let cls = 'nb';
    if (s[0] === '#') { cls += ' adv'; s = s.slice(1); }
    const [h, ...rest] = s.split('\n');
    return `<div class="${cls}"><b>${esc(h)}</b>${rest.length ? `<small>${rest.map(esc).join('<br>')}</small>` : ''}</div>`;
  }
  function arrow(s) {
    const [lab, drug] = s.slice(1).split('|');
    return `<div class="na"><span class="nl">↓</span>${lab ? `<span class="nt">${esc(lab)}</span>` : ''}${drug ? `<span class="nd">${esc(drug)}</span>` : ''}</div>`;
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
  function table(t) {
    return `<table class="ntab"><thead><tr>${t.h.map(x => `<th>${esc(x)}</th>`).join('')}</tr></thead><tbody>${t.r.map(r => `<tr>${r.map((c, i) => `<td${i === 0 ? ' class="k"' : ''}>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  }
  function terms(ts) {
    return `<dl class="nterm">${ts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`;
  }
  window.renderNotes = function (sections) {
    return (sections || []).map(s => `<section class="nsec"><h3 class="nh">◎ ${esc(s.h)}</h3>
      ${s.fig ? `<div class="nfig">${flow(s.fig)}</div>` : ''}
      ${s.note ? `<p class="nnote">${esc(s.note)}</p>` : ''}
      ${s.table ? table(s.table) : ''}
      ${s.terms ? terms(s.terms) : ''}</section>`).join('');
  };
})();
