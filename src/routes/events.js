const express = require('express');
const router = express.Router();
const fs = require('fs');
const path = require('path');
const eventsPath = path.join(__dirname, '../../data/events.json');
const savesPath = path.join(__dirname, '../../data/saves.json');

router.get('/zufaellig', (req, res) => {
  const events = JSON.parse(fs.readFileSync(eventsPath));
  res.json(events[Math.floor(Math.random() * events.length)]);
});

router.post('/anwenden', (req, res) => {
  const { eventId } = req.body;
  const events = JSON.parse(fs.readFileSync(eventsPath));
  const data = JSON.parse(fs.readFileSync(savesPath));
  const event = events.find(e => e.id === eventId);
  if (!event) return res.status(404).json({ error: 'Nicht gefunden' });
  const s = data.spielstand;
  const e = event.effekt;
  if (e.geld) s.geld += e.geld;
  if (e.nutzer) s.nutzer = Math.max(0, s.nutzer + e.nutzer);
  if (e.moral) s.moral = Math.min(100, Math.max(0, s.moral + e.moral));
  if (e.wachstum) s.wachstum += e.wachstum;
  if (e.bewertung) s.bewertung = Math.max(0, s.bewertung + e.bewertung);
  if (e.umsatz) s.umsatz += e.umsatz;
  s.log.unshift('⚡ Event: ' + event.titel.replace(/^\S+\s*/, ''));
  fs.writeFileSync(savesPath, JSON.stringify(data, null, 2));
  res.json({ success: true, spielstand: s, event });
});

module.exports = router;
