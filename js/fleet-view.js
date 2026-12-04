/* fleet-view.js -- ONE drawing of the fleet for every screen (surfacing round 2, 12/3): her map's Working panel, the Mittens desk,
 * the public map. Data: loop/fleet.mjs (hers: /api/voice/working .fleet or /api/voice/fleet; public: /activity .fleet, already cut to
 * generic labels, bare counts and fixed state words). A Mac or device added to the inventory draws here with no change.
 * Look: dev-hub/manual/howto/ui-style.md -- black / white / greys, line icons, no emoji; amber only for a Mac that is not answering.
 *   NSFleet.html(fleet, { public: false })  -> HTML string        NSFleet.css()  -> injected once */
(function () {
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  // 16 px line icons, stroke currentColor (the same set as public-presence.js)
  const ICON = {
    glasses: '<circle cx="4.5" cy="9" r="2.6"/><circle cx="11.5" cy="9" r="2.6"/><path d="M7.1 8.6c.6-.4 1.2-.4 1.8 0M1.9 8.4 1.2 5.5M14.1 8.4l.7-2.9"/>',
    phone: '<rect x="4.5" y="1.75" width="7" height="12.5" rx="1.6"/><path d="M7 12h2"/>',
    tablet: '<rect x="2.75" y="1.75" width="10.5" height="12.5" rx="1.6"/><path d="M7 12h2"/>',
    laptop: '<rect x="3" y="3" width="10" height="7" rx="1"/><path d="M1.5 12.5h13"/>',
    mini: '<rect x="2" y="5.5" width="12" height="5" rx="1.6"/><path d="M4.5 12.5h7M4.5 8h.01"/>',
    pendant: '<path d="M4 2.5 8 7l4-4.5"/><circle cx="8" cy="10.5" r="3"/>',
    ring: '<circle cx="8" cy="9.5" r="4.5"/><path d="M6.5 3.5 8 2l1.5 1.5"/>',
    device: '<rect x="3" y="3" width="10" height="10" rx="2.5"/><circle cx="8" cy="8" r="1.4"/>',
  };
  const ICO_OF = { iphone: 'phone', phone: 'phone', ipad: 'tablet', glasses: 'glasses', pendant: 'pendant', ring: 'ring', laptop: 'laptop', 'mac-mini': 'mini' };
  const TYPE_WORD = { iphone: 'iPhone', ipad: 'iPad', phone: 'Phone', glasses: 'Glasses', pendant: 'Pendant', ring: 'Ring', device: 'Device' };
  const svg = k => `<svg class="fl-ico" viewBox="0 0 16 16" aria-hidden="true">${ICON[k] || ICON.device}</svg>`;
  const macIco = m => /macbook|laptop/i.test(m.key || m.label || '') ? 'laptop' : 'mini';

  function css() {
    if (document.getElementById('fleet-css')) return;
    const st = document.createElement('style'); st.id = 'fleet-css';
    st.textContent = `
.fleet{margin:4px 0 14px;font-family:var(--font,Inter,sans-serif);color:var(--text,#000)}
.fleet .fl-h{font-family:var(--mono,monospace);font-size:11px;letter-spacing:.06em;color:var(--text-muted,#999);margin:10px 0 6px}
.fleet .fl-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(128px,1fr));gap:6px}
.fleet .fl-cell{border:1px solid var(--border,#E5E5E5);border-radius:var(--radius-sm,8px);padding:8px 10px;min-width:0;background:var(--bg,#fff)}
.fleet .fl-cell.on{border-color:var(--text,#000);box-shadow:inset 0 0 0 1px var(--text,#000)}
.fleet .fl-cell.down{border-color:var(--wait,#B7791F)}
.fleet .fl-top{display:flex;align-items:center;gap:6px;font-size:12px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.fleet .fl-n{font-family:var(--font-heading,'Archivo Black',sans-serif);font-size:22px;line-height:1.1;margin-top:4px}
.fleet .fl-n small{font-family:var(--mono,monospace);font-size:11px;font-weight:400;color:var(--text-secondary,#555);margin-left:4px}
.fleet .fl-st{font-family:var(--mono,monospace);font-size:11px;color:var(--text-secondary,#555);margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.fleet .fl-cell.down .fl-st{color:var(--wait,#B7791F)}
.fleet .fl-cell.dim .fl-st,.fleet .fl-cell.dim .fl-top{color:var(--text-muted,#999)}
.fleet .fl-ico{width:14px;height:14px;flex:none;fill:none;stroke:currentColor;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round}
.fleet .fl-using{font-size:13px;margin:2px 0 2px}
.fleet .fl-using b{font-weight:600}`;
    document.head.appendChild(st);
  }

  /** hers: f.machines [{key,name,agents,company,up,state,inUse}], f.devices [{name,type,state,inUse,battery,stale}], f.using [names] */
  function herHtml(f) {
    const macs = (f.machines || []).map(m => {
      const down = m.up === false, n = (m.agents || 0) + (m.company || 0);
      const st = [m.inUse ? 'you are on it' : m.state, m.company ? `${m.company} company` : ''].filter(Boolean).join(' · ');
      return `<div class="fl-cell${m.inUse ? ' on' : ''}${down ? ' down' : ''}${m.up == null ? ' dim' : ''}" title="${esc(m.name)}: ${n} agent${n === 1 ? '' : 's'} working; ${esc(m.state)}">
        <div class="fl-top">${svg(macIco(m))}${esc(m.name)}</div><div class="fl-n">${n}<small>agent${n === 1 ? '' : 's'}</small></div><div class="fl-st">${esc(st)}</div></div>`;
    }).join('');
    const devs = (f.devices || []).map(d => {
      const dim = /no live signal|unknown|not connected|away/.test(d.state) || d.stale;
      const st = [d.inUse ? (d.state === 'worn' ? 'worn now' : 'in use now') : d.state, d.battery != null ? `${d.battery}%` : '', d.stale ? 'not fresh' : ''].filter(Boolean).join(' · ');
      return `<div class="fl-cell${d.inUse ? ' on' : ''}${dim ? ' dim' : ''}" title="${esc(d.name)}: ${esc(d.why || d.state)}">
        <div class="fl-top">${svg(ICO_OF[d.type] || 'device')}${esc(d.name)}</div><div class="fl-st">${esc(st)}</div></div>`;
    }).join('');
    const using = (f.using || []).length ? `<div class="fl-using">You are on <b>${(f.using || []).map(esc).join('</b> and <b>')}</b> now</div>` : '<div class="fl-using">Not on any device right now</div>';
    return `<div class="fleet">${using}<div class="fl-h">AGENTS ON EACH MAC</div><div class="fl-grid">${macs}</div><div class="fl-h">DEVICES</div><div class="fl-grid">${devs}</div></div>`;
  }
  /** public: f.machines [{label,agents,up}], f.devices [{type,state,inUse}] -- counts and fixed words only */
  function publicHtml(f) {
    const macs = (f.machines || []).map(m => `<div class="fl-cell${m.up === false ? ' down' : ''}"><div class="fl-top">${svg(m.label === 'Laptop' ? 'laptop' : 'mini')}${esc(m.label)}</div>
      <div class="fl-n">${m.agents | 0}<small>agent${m.agents === 1 ? '' : 's'}</small></div></div>`).join('');
    const devs = (f.devices || []).map(d => `<div class="fl-cell${d.inUse ? ' on' : ''}${/no live signal|unknown|not connected|away/.test(d.state) ? ' dim' : ''}">
      <div class="fl-top">${svg(ICO_OF[d.type] || 'device')}${esc(TYPE_WORD[d.type] || 'Device')}</div><div class="fl-st">${esc(d.inUse ? (d.state === 'worn' ? 'worn now' : 'in use now') : d.state)}</div></div>`).join('');
    return `<div class="fleet"><div class="fl-h">AGENTS ON EACH MAC</div><div class="fl-grid">${macs}</div>${devs ? `<div class="fl-h">SUSANNA'S DEVICES</div><div class="fl-grid">${devs}</div>` : ''}</div>`;
  }
  window.NSFleet = { css, html: (f, o = {}) => { if (!f || !(f.machines || []).length) return ''; css(); return o.public ? publicHtml(f) : herHtml(f); } };
})();
