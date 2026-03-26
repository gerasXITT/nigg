const express = require('express');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;

// ─── Database simples em JSON ───────────────────────────────────────────────
const DB_FILE = path.join(__dirname, 'data', 'db.json');

function loadDB() {
  if (!fs.existsSync(path.join(__dirname, 'data'))) {
    fs.mkdirSync(path.join(__dirname, 'data'));
  }
  if (!fs.existsSync(DB_FILE)) {
    const initial = {
      users: [],
      keys: [],
      plans: [
        { id: 1, name: 'Básico', duration: 30, maxKeys: 1, price: 'R$ 10,00', active: true },
        { id: 2, name: 'Pro', duration: 90, maxKeys: 3, price: 'R$ 25,00', active: true },
        { id: 3, name: 'Premium', duration: 365, maxKeys: 10, price: 'R$ 60,00', active: true }
      ]
    };
    fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2));
    return initial;
  }
  return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
}

function saveDB(data) {
  fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));
}

// ─── Middlewares ─────────────────────────────────────────────────────────────
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));
app.use(session({
  secret: process.env.SESSION_SECRET || 'hwid_secret_2025',
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 24 * 60 * 60 * 1000 }
}));

const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin123';

// ─── Helpers ─────────────────────────────────────────────────────────────────
function generateHWID() {
  const part = () => crypto.randomBytes(4).toString('hex').toUpperCase();
  return `HWID-${part()}-${part()}-${part()}-${part()}`;
}

function getHWID(req) {
  return req.headers['x-hwid'] ||
         req.ip.replace(/[^a-zA-Z0-9]/g, '') ||
         crypto.createHash('md5').update(req.headers['user-agent'] || 'unknown').digest('hex').toUpperCase().slice(0, 16);
}

// ─── ROTAS HTML ───────────────────────────────────────────────────────────────
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
app.get('/paineladmDOtheGERAS', (req, res) => res.sendFile(path.join(__dirname, 'public', 'admin.html')));

// ─── API AUTH ─────────────────────────────────────────────────────────────────
app.post('/api/register', async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.json({ ok: false, msg: 'Preencha todos os campos.' });
  if (username.length < 3) return res.json({ ok: false, msg: 'Nome muito curto (mín. 3 caracteres).' });
  if (password.length < 6) return res.json({ ok: false, msg: 'Senha muito curta (mín. 6 caracteres).' });

  const db = loadDB();
  if (db.users.find(u => u.username.toLowerCase() === username.toLowerCase())) {
    return res.json({ ok: false, msg: 'Nome de usuário já existe.' });
  }

  const hash = await bcrypt.hash(password, 10);
  db.users.push({
    id: Date.now(),
    username,
    password: hash,
    plan: null,
    planExpiry: null,
    maxKeys: 0,
    createdAt: new Date().toISOString()
  });
  saveDB(db);
  res.json({ ok: true, msg: 'Conta criada com sucesso!' });
});

app.post('/api/login', async (req, res) => {
  const { username, password } = req.body;
  const db = loadDB();
  const user = db.users.find(u => u.username.toLowerCase() === username.toLowerCase());
  if (!user) return res.json({ ok: false, msg: 'Usuário não encontrado.' });
  const match = await bcrypt.compare(password, user.password);
  if (!match) return res.json({ ok: false, msg: 'Senha incorreta.' });
  req.session.userId = user.id;
  req.session.username = user.username;
  res.json({ ok: true, msg: 'Login realizado!', username: user.username });
});

app.post('/api/logout', (req, res) => {
  req.session.destroy();
  res.json({ ok: true });
});

app.get('/api/me', (req, res) => {
  if (!req.session.userId) return res.json({ ok: false });
  const db = loadDB();
  const user = db.users.find(u => u.id === req.session.userId);
  if (!user) return res.json({ ok: false });

  const now = new Date();
  const expired = user.planExpiry && new Date(user.planExpiry) < now;
  const userKeys = db.keys.filter(k => k.userId === user.id);

  res.json({
    ok: true,
    username: user.username,
    plan: expired ? null : user.plan,
    planExpiry: user.planExpiry,
    expired,
    maxKeys: expired ? 0 : user.maxKeys,
    keysGenerated: userKeys.length,
    keys: userKeys
  });
});

// ─── PUBLIC PLANS ────────────────────────────────────────────────────────────
app.get('/api/plans', (req, res) => {
  const db = loadDB();
  res.json({ plans: db.plans.filter(p => p.active) });
});

// ─── API KEYS ─────────────────────────────────────────────────────────────────
app.post('/api/generate', (req, res) => {
  if (!req.session.userId) return res.json({ ok: false, msg: 'Não autenticado.' });

  const db = loadDB();
  const user = db.users.find(u => u.id === req.session.userId);
  if (!user) return res.json({ ok: false, msg: 'Usuário não encontrado.' });

  const now = new Date();
  if (!user.plan || !user.planExpiry || new Date(user.planExpiry) < now) {
    return res.json({ ok: false, msg: 'NOPLAN' });
  }

  const userKeys = db.keys.filter(k => k.userId === user.id);
  if (userKeys.length >= user.maxKeys) {
    return res.json({ ok: false, msg: `Limite de ${user.maxKeys} key(s) atingido para seu plano.` });
  }

  const hwid = getHWID(req);
  const key = generateHWID();
  const entry = {
    id: Date.now(),
    userId: user.id,
    username: user.username,
    key,
    hwid,
    createdAt: new Date().toISOString()
  };
  db.keys.push(entry);
  saveDB(db);

  res.json({ ok: true, key, hwid });
});

// ─── API ADMIN ────────────────────────────────────────────────────────────────
app.post('/api/admin/login', (req, res) => {
  const { password } = req.body;
  if (password === ADMIN_PASSWORD) {
    req.session.isAdmin = true;
    return res.json({ ok: true });
  }
  res.json({ ok: false, msg: 'Senha incorreta.' });
});

app.post('/api/admin/logout', (req, res) => {
  req.session.isAdmin = false;
  res.json({ ok: true });
});

function adminAuth(req, res, next) {
  if (!req.session.isAdmin) return res.json({ ok: false, msg: 'Não autorizado.' });
  next();
}

app.get('/api/admin/data', adminAuth, (req, res) => {
  const db = loadDB();
  res.json({ ok: true, users: db.users.map(u => ({ ...u, password: undefined })), keys: db.keys, plans: db.plans });
});

app.post('/api/admin/user/plan', adminAuth, (req, res) => {
  const { userId, planId } = req.body;
  const db = loadDB();
  const user = db.users.find(u => u.id === Number(userId));
  if (!user) return res.json({ ok: false, msg: 'Usuário não encontrado.' });

  if (planId === null || planId === 'remove') {
    user.plan = null;
    user.planExpiry = null;
    user.maxKeys = 0;
    saveDB(db);
    return res.json({ ok: true, msg: 'Plano removido.' });
  }

  const plan = db.plans.find(p => p.id === Number(planId));
  if (!plan) return res.json({ ok: false, msg: 'Plano não encontrado.' });

  const expiry = new Date();
  expiry.setDate(expiry.getDate() + plan.duration);

  user.plan = plan.name;
  user.planExpiry = expiry.toISOString();
  user.maxKeys = plan.maxKeys;
  saveDB(db);

  res.json({ ok: true, msg: `Plano ${plan.name} atribuído a ${user.username}.` });
});

app.post('/api/admin/plan/save', adminAuth, (req, res) => {
  const { id, name, duration, maxKeys, price, active } = req.body;
  const db = loadDB();

  if (id) {
    const plan = db.plans.find(p => p.id === Number(id));
    if (!plan) return res.json({ ok: false, msg: 'Plano não encontrado.' });
    plan.name = name;
    plan.duration = Number(duration);
    plan.maxKeys = Number(maxKeys);
    plan.price = price;
    plan.active = active;
  } else {
    db.plans.push({
      id: Date.now(),
      name, duration: Number(duration),
      maxKeys: Number(maxKeys),
      price, active: true
    });
  }
  saveDB(db);
  res.json({ ok: true, msg: 'Plano salvo.' });
});

app.post('/api/admin/plan/delete', adminAuth, (req, res) => {
  const { id } = req.body;
  const db = loadDB();
  db.plans = db.plans.filter(p => p.id !== Number(id));
  saveDB(db);
  res.json({ ok: true, msg: 'Plano deletado.' });
});

app.post('/api/admin/key/delete', adminAuth, (req, res) => {
  const { id } = req.body;
  const db = loadDB();
  db.keys = db.keys.filter(k => k.id !== Number(id));
  saveDB(db);
  res.json({ ok: true, msg: 'Key deletada.' });
});


// catch-all
app.use((req, res) => {
  res.sendFile(require('path').join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, "0.0.0.0", () => console.log("Servidor rodando na porta " + PORT));
