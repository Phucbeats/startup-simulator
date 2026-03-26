const express = require('express');
const router = express.Router();
const fs = require('fs');
const path = require('path');
const savesPath = path.join(__dirname, '../../data/saves.json');
const actionsPath = path.join(__dirname, '../../data/actions.json');

function load() { return JSON.parse(fs.readFileSync(savesPath)); }
function save(data) { fs.writeFileSync(savesPath, JSON.stringify(data, null, 2)); }

router.get('/status', (req, res) => res.json(load().spielstand));

router.post('/start', (req, res) => {
  const { name } = req.body;
  const data = load();
  data.spielstand = {
    name, geld: 50000, nutzer: 0, moral: 70, wachstum: 0,
    bewertung: 0, umsatz: 0, phase: 'early', runde: 1,
    aktien: [], peInvestments: [], mitarbeiter: 0,
    log: ['🚀 ' + name + ' gegründet! Startkapital: €50.000'],
    verwendeteAktionen: [],
    umsatzHistorie: [0], nutzerHistorie: [0],
    bewertungHistorie: [0], geldHistorie: [50000]
  };
  save(data);
  res.json({ success: true, spielstand: data.spielstand });
});

router.post('/runde', (req, res) => {
  const data = load();
  const s = data.spielstand;

  // Scaling multiplier — ab Runde 5 exponentiell
  const mult = s.runde >= 12 ? 8 : s.runde >= 9 ? 5 : s.runde >= 6 ? 3 : s.runde >= 4 ? 1.8 : 1;
  const basisUmsatz = Math.floor((s.umsatz + s.nutzer * 2) * mult);
  const rundenEinnahmen = basisUmsatz;

  s.geld += rundenEinnahmen;
  s.runde += 1;

  // PE investments auflösen (zufällig nach 2-4 Runden)
  const aufgeloest = [];
  s.peInvestments = s.peInvestments.filter(inv => {
    inv.rundenVerbleibend = (inv.rundenVerbleibend || 3) - 1;
    if (inv.rundenVerbleibend <= 0) {
      const faktor = inv.faktor.min + Math.random() * (inv.faktor.max - inv.faktor.min);
      const rendite = Math.floor(inv.kaufpreis * faktor);
      s.geld += rendite;
      const gewinn = rendite - inv.kaufpreis;
      s.log.unshift('💼 ' + inv.name + ' aufgelöst: €' + rendite.toLocaleString() + ' (' + (gewinn >= 0 ? '+' : '') + '€' + gewinn.toLocaleString() + ')');
      aufgeloest.push({ name: inv.name, rendite, gewinn });
      return false;
    }
    return true;
  });

  // Historien
  s.umsatzHistorie.push(rundenEinnahmen);
  s.nutzerHistorie.push(s.nutzer);
  s.bewertungHistorie.push(s.bewertung);
  s.geldHistorie.push(s.geld);
  ['umsatzHistorie','nutzerHistorie','bewertungHistorie','geldHistorie'].forEach(k => {
    if (s[k].length > 14) s[k].shift();
  });

  if (s.runde > 5) s.phase = 'growth';
  if (s.runde > 10) s.phase = 'scale';

  s.log.unshift('📅 Runde ' + s.runde + ' — Einnahmen: €' + rundenEinnahmen.toLocaleString() + ' (×' + mult + ' Multiplikator)');
  if (s.log.length > 40) s.log = s.log.slice(0, 40);

  save(data);
  res.json({ success: true, spielstand: s, rundenEinnahmen, aufgeloest });
});

router.post('/aktion', (req, res) => {
  const { aktionId } = req.body;
  const actions = JSON.parse(fs.readFileSync(actionsPath));
  const data = load();
  const s = data.spielstand;
  const aktion = actions.find(a => a.id === aktionId);
  if (!aktion) return res.status(404).json({ error: 'Nicht gefunden' });
  if (aktion.einmalig && s.verwendeteAktionen.includes(aktionId)) return res.status(400).json({ error: 'Bereits verwendet' });
  if (aktion.minRunde && s.runde < aktion.minRunde) return res.status(400).json({ error: 'Ab Runde ' + aktion.minRunde });
  if (s.geld < aktion.kosten) return res.status(400).json({ error: 'Nicht genug Kapital (€' + aktion.kosten.toLocaleString() + ' benötigt)' });

  s.geld -= aktion.kosten;
  const e = aktion.effekt;
  if (e.geld) s.geld += e.geld;
  if (e.nutzer) s.nutzer = Math.max(0, s.nutzer + e.nutzer);
  if (e.moral) s.moral = Math.min(100, Math.max(0, s.moral + e.moral));
  if (e.wachstum) s.wachstum += e.wachstum;
  if (e.bewertung) s.bewertung = Math.max(0, s.bewertung + e.bewertung);
  if (e.umsatz) s.umsatz += e.umsatz;
  if (e.mitarbeiter) s.mitarbeiter += e.mitarbeiter;

  // PE Investment anlegen
  if (aktion.investition) {
    s.peInvestments.push({
      ...aktion.investition,
      rundenVerbleibend: Math.floor(Math.random() * 3) + 2
    });
  }

  if (aktion.einmalig) s.verwendeteAktionen.push(aktionId);
  s.log.unshift(aktion.icon + ' ' + aktion.log);
  if (s.log.length > 40) s.log = s.log.slice(0, 40);

  save(data);
  res.json({ success: true, spielstand: s });
});

router.post('/aktie/kaufen', (req, res) => {
  const { symbol, preis, menge } = req.body;
  const data = load();
  const s = data.spielstand;
  const kosten = preis * menge;
  if (s.geld < kosten) return res.status(400).json({ error: 'Nicht genug Kapital' });
  s.geld -= kosten;
  const ex = s.aktien.find(a => a.symbol === symbol);
  if (ex) ex.menge += menge;
  else s.aktien.push({ symbol, menge, kaufpreis: preis });
  s.log.unshift('📊 ' + symbol + ' ×' + menge + ' @ $' + preis + ' — Kosten: €' + kosten.toLocaleString());
  save(data);
  res.json({ success: true, spielstand: s });
});

router.post('/aktie/verkaufen', (req, res) => {
  const { symbol, preis, menge } = req.body;
  const data = load();
  const s = data.spielstand;
  const aktie = s.aktien.find(a => a.symbol === symbol);
  if (!aktie || aktie.menge < menge) return res.status(400).json({ error: 'Nicht genug Aktien' });
  aktie.menge -= menge;
  const erloese = preis * menge;
  s.geld += erloese;
  if (aktie.menge === 0) s.aktien = s.aktien.filter(a => a.symbol !== symbol);
  const gewinn = (preis - aktie.kaufpreis) * menge;
  s.log.unshift('💰 ' + symbol + ' ×' + menge + ' verkauft @ $' + preis + ' (' + (gewinn >= 0 ? '+' : '') + '€' + Math.floor(gewinn).toLocaleString() + ')');
  save(data);
  res.json({ success: true, spielstand: s });
});

module.exports = router;
