let spielstand = null;
let alleAktionen = [];
let aktienDaten = [];
let chart = null;
let chartTyp = 'geld';
let aktiverFilter = 'alle';
let kaufMenge = 1;

const AKTIEN = [
  {symbol:'AAPL',name:'Apple',basis:182},
  {symbol:'TSLA',name:'Tesla',basis:225},
  {symbol:'NVDA',name:'Nvidia',basis:460},
  {symbol:'AMZN',name:'Amazon',basis:178},
  {symbol:'MSFT',name:'Microsoft',basis:385},
  {symbol:'META',name:'Meta',basis:320},
  {symbol:'GOOG',name:'Google',basis:155},
  {symbol:'NFLX',name:'Netflix',basis:490}
];

window.onload = async () => {
  await ladeStatus();
  await ladeAktionen();
  genPreise();
  renderAktionen();
  renderAktien();
  renderPortfolio();
  renderLog();
};

// ===== STATUS =====
async function ladeStatus() {
  const r = await fetch('/api/game/status');
  spielstand = await r.json();
  updateUI();
}

function updateUI() {
  const s = spielstand;
  document.getElementById('nav-name').textContent = s.name || '—';
  document.getElementById('nav-runde').textContent = s.runde;
  document.getElementById('geld').textContent = fmt(s.geld, true);
  document.getElementById('umsatz').textContent = fmt(s.umsatz, true);
  document.getElementById('nutzer').textContent = s.nutzer.toLocaleString();
  document.getElementById('mitarbeiter').textContent = s.mitarbeiter || 0;
  document.getElementById('moral').textContent = s.moral;
  document.getElementById('wachstum').textContent = (s.wachstum || 0) + '%';
  document.getElementById('bewertung').textContent = fmt(s.bewertung);
  const phasen = {early:'Early Stage',growth:'Growth Stage',scale:'Scale Stage'};
  document.getElementById('phase-badge').textContent = phasen[s.phase] || 'Early Stage';
  const mult = s.runde >= 12 ? 8 : s.runde >= 9 ? 5 : s.runde >= 6 ? 3 : s.runde >= 4 ? 1.8 : 1;
  document.getElementById('mult-info').textContent = 'Multiplikator: ×' + mult + (s.runde >= 5 ? ' 🔥' : '');
  updateChart();
  renderPortfolio();
  renderLog();
  renderAktionen();
}

function fmt(v, euro) {
  if (v === undefined || v === null) return euro ? '€0' : '0';
  const abs = Math.abs(v);
  let str;
  if (abs >= 1000000000) str = (v/1000000000).toFixed(1) + 'Mrd';
  else if (abs >= 1000000) str = (v/1000000).toFixed(1) + 'M';
  else if (abs >= 1000) str = (v/1000).toFixed(0) + 'k';
  else str = v.toLocaleString();
  return euro ? '€' + str : str;
}

// ===== CHART =====
function updateChart() {
  if (!spielstand) return;
  const map = {geld:spielstand.geldHistorie||[],umsatz:spielstand.umsatzHistorie||[],nutzer:spielstand.nutzerHistorie||[],bewertung:spielstand.bewertungHistorie||[]};
  const daten = map[chartTyp] || [];
  const labels = daten.map((_,i) => 'R'+(i+1));
  const canvas = document.getElementById('myChart');
  const ctx = canvas.getContext('2d');
  if (chart) chart.destroy();
  chart = new Chart(ctx, {
    type:'line',
    data:{labels,datasets:[{data:daten,borderColor:'#e8a87c',backgroundColor:'rgba(232,168,124,0.08)',borderWidth:2,pointRadius:2,pointBackgroundColor:'#e8a87c',fill:true,tension:0.45}]},
    options:{responsive:true,plugins:{legend:{display:false},tooltip:{callbacks:{label:ctx=>fmt(ctx.raw,chartTyp==='nutzer'?false:true)}}},scales:{x:{grid:{display:false},ticks:{font:{size:9},color:'#5c5b70'}},y:{grid:{color:'#2a2a32'},ticks:{font:{size:9},color:'#5c5b70',callback:v=>fmt(v,chartTyp!=='nutzer')}}}}
  });
}

function wechselChart(typ, btn) {
  chartTyp = typ;
  document.querySelectorAll('.ctab').forEach(t => t.classList.remove('active'));
  btn.classList.add('active');
  updateChart();
}

// ===== PANEL TABS =====
function showPanel(id, btn) {
  document.querySelectorAll('.panel-content').forEach(p => p.classList.remove('active-panel'));
  document.querySelectorAll('.ptab').forEach(b => b.classList.remove('active'));
  document.getElementById('panel-' + id).classList.add('active-panel');
  btn.classList.add('active');
  if (id === 'aktien') renderAktien();
  if (id === 'portfolio') renderPortfolio();
  if (id === 'log') renderLog();
}

// ===== AKTIONEN =====
async function ladeAktionen() {
  const r = await fetch('/api/actions');
  alleAktionen = await r.json();
}

function renderAktionen() {
  const el = document.getElementById('aktionen-liste');
  if (!el || !spielstand || !alleAktionen.length) return;
  const liste = aktiverFilter === 'alle' ? alleAktionen : alleAktionen.filter(a => a.kat === aktiverFilter);
  const verfuegbar = liste.filter(a => {
    const benutzt = spielstand.verwendeteAktionen.includes(a.id);
    const zuFruh = a.minRunde && spielstand.runde < a.minRunde;
    const keinGeld = spielstand.geld < a.kosten;
    return !benutzt && !zuFruh && !keinGeld;
  }).length;
  document.getElementById('actions-count').textContent = verfuegbar + ' verfügbar';

  el.innerHTML = liste.map(a => {
    const benutzt = spielstand.verwendeteAktionen.includes(a.id);
    const zuFruh = a.minRunde && spielstand.runde < a.minRunde;
    const keinGeld = spielstand.geld < a.kosten;
    const dis = benutzt || zuFruh || keinGeld;
    const isRisiko = a.kat === 'risiko';

    const effekte = [];
    const e = a.effekt;
    if (e.geld > 0) effekte.push('+' + fmt(e.geld, true));
    if (e.nutzer > 0) effekte.push('+' + e.nutzer + ' Nutzer');
    if (e.umsatz > 0) effekte.push('+' + fmt(e.umsatz, true) + '/Runde');
    if (e.wachstum > 0) effekte.push('+' + e.wachstum + '% W.');
    if (e.bewertung > 0) effekte.push('+' + e.bewertung + ' Bew.');
    if (e.mitarbeiter > 0) effekte.push('+' + e.mitarbeiter + ' MA');
    if (a.investition) effekte.push('×' + a.investition.faktor.min + '–×' + a.investition.faktor.max);

    let badge = '';
    if (benutzt) badge = '<span class="ak-badge">✓ Erledigt</span>';
    else if (zuFruh) badge = '<span class="ak-badge">Ab R.' + a.minRunde + '</span>';
    else if (keinGeld) badge = '<span class="ak-badge">Kein Kapital</span>';
    else if (a.einmalig) badge = '<span class="ak-badge">Einmalig</span>';
    if (isRisiko) badge += '<span class="ak-badge risk">⚠️ Riskant</span>';

    return '<div class="aktion-card ' + (dis ? (benutzt ? 'used' : 'disabled') : '') + '">'
      + '<div class="ak-icon">' + a.icon + '</div>'
      + '<div class="ak-body">'
      + '<div class="ak-titel">' + a.titel + '</div>'
      + '<div class="ak-desc">' + a.beschreibung + '</div>'
      + '<div class="ak-meta">'
      + '<span class="ak-cost">' + (a.kosten > 0 ? '💸 ' + fmt(a.kosten, true) : '✅ Kostenlos') + '</span>'
      + (effekte.length ? '<span class="ak-eff">→ ' + effekte.join(' · ') + '</span>' : '')
      + badge
      + '</div></div>'
      + (!dis ? '<button class="btn-run" onclick="fuehreAus(\'' + a.id + '\')">Ausführen</button>' : '')
      + '</div>';
  }).join('');
}

async function fuehreAus(id) {
  const r = await fetch('/api/game/aktion', {
    method:'POST', headers:{'Content-Type':'application/json'},
    body:JSON.stringify({aktionId:id})
  });
  const d = await r.json();
  if (d.success) {
    spielstand = d.spielstand;
    updateUI();
    const a = alleAktionen.find(x => x.id === id);
    if (a) toast(a.icon + ' ' + a.titel, 'positiv');
  } else {
    toast('❌ ' + d.error, 'negativ');
  }
}

function filterKat(kat, btn) {
  aktiverFilter = kat;
  document.querySelectorAll('.ktab').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  renderAktionen();
}

// ===== AKTIEN =====
function genPreise() {
  aktienDaten = AKTIEN.map(a => {
    const c = +(Math.random() * 12 - 6).toFixed(2);
    return Object.assign({}, a, {preis:+(a.basis*(1+c/100)).toFixed(2), change:c});
  });
}

function setMenge(m, btn) {
  kaufMenge = m;
  document.querySelectorAll('.mq').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
}

function renderAktien() {
  const el = document.getElementById('aktien-liste');
  if (!el) return;
  el.innerHTML = aktienDaten.map(a =>
    '<div class="aktie-row">'
    + '<div><div class="aktie-sym">' + a.symbol + '</div><div class="aktie-name">' + a.name + '</div></div>'
    + '<div><div class="aktie-price">$' + a.preis + '</div><span class="' + (a.change>=0?'badge-up':'badge-dn') + '">' + (a.change>=0?'+':'') + a.change + '%</span></div>'
    + '<div class="aktie-btns">'
    + '<button class="btn-kauf" onclick="kaufAktie(\'' + a.symbol + '\',' + a.preis + ')">Kaufen ×' + kaufMenge + '</button>'
    + '<button class="btn-verk" onclick="verkaufAktie(\'' + a.symbol + '\',' + a.preis + ')">Verkaufen</button>'
    + '</div></div>'
  ).join('');
}

async function kaufAktie(sym, preis) {
  const r = await fetch('/api/game/aktie/kaufen',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({symbol:sym,preis,menge:kaufMenge})});
  const d = await r.json();
  if (d.success) { spielstand=d.spielstand; updateUI(); toast('✅ '+sym+' ×'+kaufMenge+' gekauft @ $'+preis,'info'); }
  else toast('❌ '+d.error,'negativ');
}

async function verkaufAktie(sym, preis) {
  const r = await fetch('/api/game/aktie/verkaufen',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({symbol:sym,preis,menge:kaufMenge})});
  const d = await r.json();
  if (d.success) { spielstand=d.spielstand; updateUI(); toast('💰 '+sym+' verkauft @ $'+preis,'info'); }
  else toast('❌ '+d.error,'negativ');
}

// ===== PORTFOLIO =====
function renderPortfolio() {
  if (!spielstand) return;
  const s = spielstand;

  // Team
  const team = document.getElementById('porto-team');
  if (team) {
    const ma = s.mitarbeiter || 0;
    team.innerHTML = ma > 0
      ? '<div class="porto-row"><span>Mitarbeiter gesamt</span><span class="porto-pos">' + ma + ' MA</span></div>'
        + '<div class="porto-row"><span>Moralindex</span><span class="' + (s.moral>=60?'porto-pos':'porto-neg') + '">' + s.moral + '/100</span></div>'
      : '<div class="porto-empty">Noch keine Mitarbeiter eingestellt.</div>';
  }

  // Aktien
  const aktienEl = document.getElementById('porto-aktien');
  if (aktienEl) {
    if (!s.aktien || s.aktien.length === 0) {
      aktienEl.innerHTML = '<div class="porto-empty">Kein Aktienportfolio.</div>';
    } else {
      aktienEl.innerHTML = s.aktien.map(a => {
        const aktuell = aktienDaten.find(x => x.symbol === a.symbol);
        const p = aktuell ? aktuell.preis : a.kaufpreis;
        const g = Math.floor((p - a.kaufpreis) * a.menge);
        return '<div class="porto-row"><span><strong>' + a.symbol + '</strong> ×' + a.menge + ' (Kauf: $' + a.kaufpreis + ')</span>'
          + '<span class="' + (g>=0?'porto-pos':'porto-neg') + '">' + (g>=0?'+':'') + fmt(g,true) + '</span></div>';
      }).join('');
    }
  }

  // PE
  const peEl = document.getElementById('porto-pe');
  if (peEl) {
    const pe = s.peInvestments || [];
    if (pe.length === 0) {
      peEl.innerHTML = '<div class="porto-empty">Keine PE-Investments aktiv.</div>';
    } else {
      peEl.innerHTML = pe.map(inv =>
        '<div class="porto-row"><span><strong>' + inv.name + '</strong> (noch ' + (inv.rundenVerbleibend||'?') + ' Runden)</span>'
        + '<span style="color:var(--text2)">' + fmt(inv.kaufpreis,true) + ' investiert</span></div>'
      ).join('');
    }
  }
}

// ===== LOG =====
function renderLog() {
  const el = document.getElementById('log-liste');
  if (!el || !spielstand || !spielstand.log) return;
  el.innerHTML = spielstand.log.map(l => '<div class="log-entry">' + l + '</div>').join('');
}

// ===== EVENT =====
async function ladeEvent() {
  const r = await fetch('/api/events/zufaellig');
  const ev = await r.json();
  const box = document.getElementById('event-box');
  box.className = 'event-box ' + ev.typ;
  const emoji = (ev.titel.match(/^\S+/)||['⚡'])[0];
  const titel = ev.titel.replace(/^\S+\s*/,'');
  box.innerHTML = '<div class="ev-icon">' + emoji + '</div><div><div class="ev-titel">' + titel + '</div><div class="ev-text">' + ev.beschreibung + '</div></div>';
  box.classList.remove('hidden');
  const r2 = await fetch('/api/events/anwenden',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({eventId:ev.id})});
  const d2 = await r2.json();
  if (d2.success) { spielstand=d2.spielstand; updateUI(); }
}

// ===== NÄCHSTE RUNDE =====
async function naechsteRunde() {
  const r = await fetch('/api/game/runde',{method:'POST'});
  const d = await r.json();
  spielstand = d.spielstand;

  if (spielstand.geld <= 0 && spielstand.runde >= 8) { gameOver(true); return; }
  if (spielstand.runde > 15) { gameOver(false); return; }

  genPreise();
  updateUI();
  renderAktien();
  document.getElementById('event-box').classList.add('hidden');
  await ladeEvent();

  let msg = '📅 Runde ' + spielstand.runde + ' — Einnahmen: ' + fmt(d.rundenEinnahmen,true);
  if (d.aufgeloest && d.aufgeloest.length > 0) {
    d.aufgeloest.forEach(inv => {
      toast('💼 ' + inv.name + ' aufgelöst: ' + fmt(inv.rendite,true) + ' (' + (inv.gewinn>=0?'+':'') + fmt(inv.gewinn,true) + ')', inv.gewinn>=0?'positiv':'negativ');
    });
  }
  toast(msg, 'info');
}

// ===== GAME OVER =====
function gameOver(bankrott) {
  const s = spielstand;
  document.getElementById('go-emoji').textContent = bankrott ? '💸' : '🏆';
  document.getElementById('go-titel').textContent = bankrott ? 'Bankrott!' : 'Glückwunsch!';
  document.getElementById('go-text').textContent = bankrott
    ? s.name + ' ist leider pleite gegangen. Beim nächsten Versuch besser finanzieren!'
    : s.name + ' hat alle 15 Runden überlebt — ein echtes Unicorn!';
  document.getElementById('go-grid').innerHTML = [
    {val:fmt(s.geld,true),lbl:'Endkapital'},
    {val:s.nutzer.toLocaleString(),lbl:'Nutzer'},
    {val:fmt(s.bewertung),lbl:'Bewertung'},
    {val:s.runde,lbl:'Runden gespielt'}
  ].map(i=>'<div class="go-item"><span class="go-val">'+i.val+'</span><span class="go-lbl">'+i.lbl+'</span></div>').join('');
  document.getElementById('gameover').classList.remove('hidden');
}

// ===== TOAST =====
function toast(text, typ) {
  const t = document.createElement('div');
  t.className = 'toast ' + (typ||'info');
  t.textContent = text;
  document.body.appendChild(t);
  setTimeout(() => { t.style.opacity='0'; t.style.transform='translateY(10px)'; setTimeout(()=>t.remove(),400); }, 3200);
}
