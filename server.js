require('dotenv').config();
const express = require('express'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const { PORT = 3000, RESTAURANT_NAME = 'Marsel Kitchen', OWNER_PHONE = '', ARKESEL_API_KEY = '', SMS_SENDER = 'Restaurant', ADMIN_KEY = 'change-me' } = process.env;
const SMS_PROVIDER = (process.env.SMS_PROVIDER || 'arkesel').toLowerCase();
const SMS_KEY = SMS_PROVIDER === 'mnotify' ? process.env.MNOTIFY_API_KEY : ARKESEL_API_KEY;
const NOTIFY_STATUS_SMS = process.env.NOTIFY_STATUS_SMS === 'true';   // text the customer when you change the status
const STATUSES = ['Pending', 'Order accepted', 'Order preparing', 'Order transported', 'Order received'];  // order stages, in order

// ---- tiny JSON "database" (db.json) ----
const DB = path.join(__dirname, 'db.json');
const db = fs.existsSync(DB) ? JSON.parse(fs.readFileSync(DB)) : { users: [], sessions: {}, carts: {}, orders: [], sms: [] };
const OLD = { Preparing: 'Order preparing', 'On the way': 'Order transported', Received: 'Order received' };
db.orders.forEach(o => { if (OLD[o.status]) o.status = OLD[o.status]; if (!STATUSES.includes(o.status)) o.status = 'Pending'; });   // fix orders saved by older versions
const save = () => fs.writeFileSync(DB, JSON.stringify(db, null, 2));

const MENU = JSON.parse(fs.readFileSync(path.join(__dirname, 'menu.json'), 'utf8'));

const hash = (pw, salt) => crypto.scryptSync(pw, salt, 32).toString('hex');
const ghPhone = p => { p = String(p || '').replace(/\D/g, ''); return p.startsWith('233') ? p : '233' + p.replace(/^0/, ''); };

// ---- SMS: mNotify or Arkesel. Without an API key it only logs, so you can test for free ----
async function sendSMS(to, message) {
  const entry = { id: crypto.randomUUID(), to: ghPhone(to), message, time: new Date().toISOString(), status: 'simulated' };
  if (SMS_KEY && to) {
    try {
      let r, j;
      if (SMS_PROVIDER === 'mnotify') {
        r = await fetch('https://api.mnotify.com/api/sms/quick?key=' + encodeURIComponent(SMS_KEY), {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ recipient: [entry.to], sender: SMS_SENDER, message, is_schedule: false, schedule_date: '' }),
        });
      } else {
        r = await fetch('https://sms.arkesel.com/api/v2/sms/send', {
          method: 'POST', headers: { 'api-key': SMS_KEY, 'Content-Type': 'application/json' },
          body: JSON.stringify({ sender: SMS_SENDER, message, recipients: [entry.to] }),
        });
      }
      j = await r.json().catch(() => ({}));
      console.log('SMS provider reply:', JSON.stringify(j));
      entry.status = r.ok && j.status !== 'error' && j.status !== 'failed' ? 'sent' : 'failed: ' + (j.message || r.status);
    } catch (e) { entry.status = 'failed: ' + e.message; }
  }
  console.log(`[SMS ${entry.status}] to ${entry.to}: ${message}`);
  db.sms.unshift(entry); db.sms = db.sms.slice(0, 200); save();
}

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const auth = (req, res, next) => {
  const uid = db.sessions[(req.headers.authorization || '').replace('Bearer ', '')];
  const user = db.users.find(u => u.id === uid);
  if (!user) return res.status(401).json({ error: 'Please log in.' });
  req.user = user; next();
};
const adminOnly = (req, res, next) => req.headers['x-admin-key'] === ADMIN_KEY ? next() : res.status(403).json({ error: 'Wrong owner key.' });
const pub = u => ({ id: u.id, name: u.name, phone: u.phone });
const session = u => { const t = crypto.randomBytes(24).toString('hex'); db.sessions[t] = u.id; save(); return { token: t, user: pub(u) }; };

app.get('/api/config', (_, res) => res.json({ name: RESTAURANT_NAME, menu: MENU, statuses: STATUSES }));

app.post('/api/register', (req, res) => {
  const { name = '', phone = '', password = '' } = req.body;
  if (!name.trim() || phone.replace(/\D/g, '').length < 9 || password.length < 6) return res.status(400).json({ error: 'Enter a name, a valid phone and a password of 6+ characters.' });
  if (db.users.some(u => u.phone === ghPhone(phone))) return res.status(409).json({ error: 'That phone number already has an account.' });
  const salt = crypto.randomBytes(16).toString('hex');
  const user = { id: crypto.randomUUID(), name: name.trim(), phone: ghPhone(phone), salt, hash: hash(password, salt) };
  db.users.push(user); res.json(session(user));
});

app.post('/api/login', (req, res) => {
  const u = db.users.find(x => x.phone === ghPhone(req.body.phone));
  if (!u || hash(req.body.password || '', u.salt) !== u.hash) return res.status(401).json({ error: 'Wrong phone number or password.' });
  res.json(session(u));
});

app.get('/api/me', auth, (req, res) => res.json({ user: pub(req.user), cart: db.carts[req.user.id] || {} }));
app.put('/api/cart', auth, (req, res) => { db.carts[req.user.id] = req.body.cart || {}; save(); res.json({ ok: true }); });
app.get('/api/orders', auth, (req, res) => res.json(db.orders.filter(o => o.userId === req.user.id)));

app.post('/api/orders', auth, async (req, res) => {
  const { cart = {}, phone = req.user.phone, note = '', address = '' } = req.body;
  if (String(address).trim().length < 5) return res.status(400).json({ error: 'Please enter your delivery address.' });
  const lines = Object.entries(cart).map(([id, q]) => {
    const m = MENU.find(x => x.id === id); q = Math.min(parseInt(q) || 0, 50);
    return m && q > 0 ? { id, name: m.name, qty: q, price: m.price } : null;
  }).filter(Boolean);
  if (!lines.length) return res.status(400).json({ error: 'Your cart is empty.' });
  const total = lines.reduce((s, l) => s + l.qty * l.price, 0);
  const order = { id: 'ORD-' + Date.now().toString(36).toUpperCase(), userId: req.user.id, name: req.user.name, phone: ghPhone(phone), lines, total, note, address: String(address).trim().slice(0, 300), payment: 'DEMO - simulated, no money charged', status: 'Pending', time: new Date().toISOString() };
  db.orders.unshift(order); db.carts[req.user.id] = {}; save();

  const when = new Date().toLocaleString('en-GB', { timeZone: 'Africa/Accra', hour: '2-digit', minute: '2-digit', day: '2-digit', month: 'short' });
  const priced = lines.map(l => `${l.qty}x ${l.name} (GHS ${l.price})`).join(', ');
  sendSMS(OWNER_PHONE, `NEW ORDER ${order.id} at ${when}: ${priced}. Total GHS ${total.toFixed(2)}. DELIVER TO: ${order.address}. ${order.name} ${order.phone}${note ? '. Note: ' + note : ''}`);
  sendSMS(phone, `${RESTAURANT_NAME}: order ${order.id} placed, total GHS ${total.toFixed(2)}. We will update you as it is prepared. [DEMO] Payment simulated - no money was charged.`);
  res.json(order);
});

app.get('/api/admin', adminOnly, (req, res) => res.json({ users: db.users.map(pub), carts: db.carts, orders: db.orders, sms: db.sms, statuses: STATUSES }));

// Owner changes an order's status: Pending -> Preparing -> On the way -> Received
app.patch('/api/admin/orders/:id', adminOnly, (req, res) => {
  const o = db.orders.find(x => x.id === req.params.id);
  if (!o) return res.status(404).json({ error: 'Order not found.' });
  if (!STATUSES.includes(req.body.status)) return res.status(400).json({ error: 'Unknown status.' });
  o.status = req.body.status; o.updated = new Date().toISOString(); save();
  if (NOTIFY_STATUS_SMS && o.status !== 'Pending') {
    const t = { 'Order accepted': 'has been accepted', 'Order preparing': 'is now being prepared', 'Order transported': 'is on its way to you', 'Order received': 'has been received. Thank you for ordering!' }[o.status];
    sendSMS(o.phone, `${RESTAURANT_NAME}: your order ${o.id} ${t}`);
  }
  res.json(o);
});

app.listen(PORT, () => console.log(`\n${RESTAURANT_NAME} is running → http://localhost:${PORT}\nSMS mode: ${SMS_KEY ? 'REAL (' + SMS_PROVIDER + ')' : 'SIMULATED (no API key set)'}\nStatus SMS to customers: ${NOTIFY_STATUS_SMS ? 'ON' : 'OFF'}\n`));
