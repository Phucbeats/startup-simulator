const express = require('express');
const path = require('path');
const fs = require('fs');
const gameRoutes = require('./routes/game');
const eventRoutes = require('./routes/events');

const app = express();
const PORT = 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, '../public')));
app.use('/api/game', gameRoutes);
app.use('/api/events', eventRoutes);

app.get('/api/actions', (req, res) => {
  const actions = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/actions.json')));
  res.json(actions);
});

app.listen(PORT, () => console.log('Startup Simulator v3 auf http://localhost:' + PORT));
