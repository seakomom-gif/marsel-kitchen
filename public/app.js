// ===== EDIT YOUR DETAILS HERE (used on every page) =====
const SITE = {
  phone: '02029445501',
  whatsapp: '0202944501',                       // e.g. '233XXXXXXXXX' (no + or spaces). Leave empty to hide the button
  email: 'seakomom@gmail.com',                          // e.g. 'hello@marselkitchen.com'. Leave empty to hide
  address: 'Spintex, Sakumono',
  hours: '8:00am - 9:00pm',
};
// Backup menu: shown if the server cannot send the menu. Real menu comes from menu.json
const DEFAULT_MENU = [
 {
  "id": "f1",
  "cat": "Food",
  "name": "Jollof Rice & Chicken",
  "desc": "Smoky party jollof, grilled chicken, shito",
  "price": 55,
  "img": "images/jollof.jpg",
  "tag": "Bestseller"
 },
 {
  "id": "f2",
  "cat": "Food",
  "name": "Waakye Special",
  "desc": "Egg, fish, gari, spaghetti, shito",
  "price": 45,
  "img": "images/waakye.jpg",
  "tag": "Popular"
 },
 {
  "id": "f3",
  "cat": "Food",
  "name": "Banku & Tilapia",
  "desc": "Fresh grilled tilapia, pepper, onions",
  "price": 80,
  "img": "images/banku.jpg"
 },
 {
  "id": "f4",
  "cat": "Food",
  "name": "Fried Rice & Beef",
  "desc": "Veggie fried rice, spiced beef skewers",
  "price": 60,
  "img": "images/friedrice.jpg"
 },
 {
  "id": "f5",
  "cat": "Food",
  "name": "Kelewele Plate",
  "desc": "Spiced fried plantain with peanuts",
  "price": 25,
  "img": "images/kelewele.jpg",
  "tag": "Snack"
 },
 {
  "id": "d1",
  "cat": "Drinks",
  "name": "Sobolo",
  "desc": "Chilled hibiscus, ginger and cloves",
  "price": 15,
  "img": "images/sobolo.jpg",
  "tag": "Fresh"
 },
 {
  "id": "d2",
  "cat": "Drinks",
  "name": "Mango Smoothie",
  "desc": "Fresh mango, yoghurt, a little honey",
  "price": 25,
  "img": "images/mango.jpg"
 },
 {
  "id": "d3",
  "cat": "Drinks",
  "name": "Soft Drink",
  "desc": "Coke, Fanta or Sprite",
  "price": 10,
  "img": "images/softdrink.jpg"
 },
 {
  "id": "d4",
  "cat": "Drinks",
  "name": "Bottled Water",
  "desc": "750ml",
  "price": 5,
  "img": "images/water.jpg"
 },
 {
  "id": "e1",
  "cat": "Extras",
  "name": "Extra Egg",
  "desc": "Boiled egg",
  "price": 5,
  "img": "images/egg.jpg"
 },
 {
  "id": "e2",
  "cat": "Extras",
  "name": "Extra Shito",
  "desc": "Our house pepper sauce",
  "price": 8,
  "img": "images/shito.jpg"
 },
 {
  "id": "e3",
  "cat": "Extras",
  "name": "Extra Chicken",
  "desc": "One grilled piece",
  "price": 20,
  "img": "images/chicken.jpg"
 }
];
// Shared logic for every page of the site
const $ = id => document.getElementById(id), money = n => 'GH₵' + n.toFixed(2);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let cfg = { name: 'Marsel Kitchen' }, menu = [], cart = {}, token = localStorage.getItem('token'), user = null, signup = false;

const api = async (url, opt = {}) => {
  const r = await fetch(url, { ...opt, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(opt.headers || {}) }, body: opt.body ? JSON.stringify(opt.body) : undefined });
  const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(j.error || 'Something went wrong'), { status: r.status }); return j;
};
const toast = t => { const e = $('toast'); e.textContent = t; e.classList.add('on'); setTimeout(() => e.classList.remove('on'), 2600); };
const count = () => Object.values(cart).reduce((a, b) => a + b, 0);
const find = id => menu.find(m => m.id === id);
const total = () => Object.entries(cart).reduce((s, [id, q]) => s + q * (find(id) ? find(id).price : 0), 0);

function saveCart() { localStorage.setItem('cart', JSON.stringify(cart)); if (token) api('/api/cart', { method: 'PUT', body: { cart } }).catch(() => {}); }
function ctl(id) { return cart[id] ? `<span class="qty"><button data-d="-1" data-id="${id}" aria-label="Remove one">−</button><b>${cart[id]}</b><button data-d="1" data-id="${id}" aria-label="Add one">+</button></span>` : `<button class="btn" data-d="1" data-id="${id}">Add to cart</button>`; }
function card(m, i = 0) {
  return `<article class="item" style="--i:${i}"><div class="ph"><img loading="lazy" src="${esc(m.img || '')}" alt="${esc(m.name)}" onerror="this.remove()">${m.tag ? `<span class="tag">${esc(m.tag)}</span>` : ''}<span class="pr">${money(m.price)}</span></div>
  <div class="body"><h3>${esc(m.name)}</h3><p>${esc(m.desc)}</p><div class="ctl" data-id="${m.id}">${ctl(m.id)}</div></div></article>`;
}
function setQty(id, d) {
  cart[id] = Math.max(0, (cart[id] || 0) + d); if (!cart[id]) delete cart[id]; saveCart();
  document.querySelectorAll(`.ctl[data-id="${id}"]`).forEach(e => e.innerHTML = ctl(id));
  if (d > 0) { const b = $('cartBtn'); b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); }
  head(); if (window.onCart) onCart();
}
function head() { $('cartBtn').textContent = `Cart (${count()})`; $('acct').textContent = user ? `${user.name.split(' ')[0]} · Log out` : 'Log in'; }

document.addEventListener('click', e => { const t = e.target.closest('[data-d]'); if (t) setQty(t.dataset.id, +t.dataset.d); });

// ---- login / sign-up popup ----
function openAuth(su = false) {
  signup = su; $('mAuth').classList.add('on'); $('nameWrap').classList.toggle('hidden', !su);
  $('aTitle').textContent = su ? 'Create your account' : 'Welcome back'; $('aSubmit').textContent = su ? 'Sign up' : 'Log in';
  $('aSwap').textContent = su ? 'Have an account? Log in' : 'New here? Create an account'; $('aMsg').textContent = '';
}
async function submitAuth() {
  try {
    const r = await api(signup ? '/api/register' : '/api/login', { method: 'POST', body: { name: $('aName').value, phone: $('aPhone').value, password: $('aPass').value } });
    token = r.token; user = r.user; localStorage.setItem('token', token);
    const me = await api('/api/me'); if (Object.keys(cart).length) saveCart(); else cart = me.cart;
    $('mAuth').classList.remove('on'); toast('Welcome, ' + user.name.split(' ')[0]);
    document.querySelectorAll('.ctl').forEach(e => e.innerHTML = ctl(e.dataset.id)); head(); if (window.onCart) onCart(); if (window.onAuth) onAuth();
  } catch (e) { $('aMsg').textContent = e.message; }
}
function logout() { token = null; user = null; localStorage.removeItem('token'); toast('Logged out'); head(); if (window.onAuth) onAuth(); }

// ---- header, footer, popups shared by all pages ----
function chrome() {
  const here = location.pathname.split('/').pop() || 'index.html';
  const links = [['index.html', 'Home'], ['menu.html', 'Menu'], ['about.html', 'About & Contact'], ['orders.html', 'My orders']];
  document.body.insertAdjacentHTML('afterbegin', `<header><a class="brand" href="index.html">${esc(cfg.name)}</a>
    <nav id="nav">${links.map(([h, t]) => `<a href="${h}"${h === here ? ' class="on"' : ''}>${t}</a>`).join('')}</nav>
    <button class="btn ghost" id="acct">Log in</button><a class="btn" href="cart.html" id="cartBtn">Cart (0)</a>
    <button class="burger" id="burger" aria-label="Open menu"><i></i><i></i><i></i></button></header>`);
  document.body.insertAdjacentHTML('beforeend', `<footer><div class="wrap fgrid">
    <div><div class="brand" style="margin:0">${esc(cfg.name)}</div><p style="color:var(--mut);max-width:30ch">Freshly cooked meals, ordered online.</p></div>
    <div><b>Explore</b>${links.map(([h, t]) => `<a href="${h}">${t}</a>`).join('')}<a href="cart.html">Cart</a></div>
    <div><b>Order</b><a href="menu.html#Food">Food</a><a href="menu.html#Drinks">Drinks</a><a href="menu.html#Extras">Extras</a></div>
    <div><b>Contact</b><span style="display:block;color:var(--mut)">${esc(SITE.phone)}</span>${SITE.email ? `<span style="display:block;color:var(--mut)">${esc(SITE.email)}</span>` : ''}<span style="display:block;color:var(--mut)">${esc(SITE.address)}</footer>
  <div class="modal" id="mAuth"><div class="panel"><h2 id="aTitle">Welcome back</h2>
    <div id="nameWrap" class="hidden"><label>Your name</label><input id="aName" autocomplete="name"></div>
    <label>Phone number</label><input id="aPhone" inputmode="tel" placeholder="0244123456" autocomplete="tel">
    <label>Password</label><input id="aPass" type="password" autocomplete="current-password"><p class="err" id="aMsg"></p>
    <button class="btn" id="aSubmit" style="width:100%">Log in</button>
    <button class="btn ghost" id="aSwap" style="width:100%;margin-top:8px">New here? Create an account</button>
    <button class="btn ghost" id="aClose" style="width:100%;margin-top:8px">Cancel</button></div></div><div id="toast"></div>`);
  $('burger').onclick = () => $('nav').classList.toggle('open');
  $('acct').onclick = () => user ? logout() : openAuth();
  $('aSwap').onclick = () => openAuth(!signup); $('aClose').onclick = () => $('mAuth').classList.remove('on'); $('aSubmit').onclick = submitAuth;
}
function confetti() { const c = ['#F4B223', '#D6402A', '#14452F', '#6FCF97', '#fff']; for (let i = 0; i < 40; i++) { const s = document.createElement('span'); s.className = 'conf'; s.style.background = c[i % 5]; s.style.left = Math.random() * 100 + 'vw'; s.style.animationDelay = Math.random() * .8 + 's'; document.body.appendChild(s); setTimeout(() => s.remove(), 3500); } }

async function boot(page) {
  try { cfg = await api('/api/config'); menu = cfg.menu; } catch { menu = []; }
  if (!menu || !menu.length) menu = DEFAULT_MENU;
  document.title = (document.title ? document.title + ' · ' : '') + cfg.name;
  try { cart = JSON.parse(localStorage.getItem('cart') || '{}'); } catch { cart = {}; }
  Object.keys(cart).forEach(k => { if (!find(k)) delete cart[k]; });
  chrome();
  if (token) { try { const me = await api('/api/me'); user = me.user; if (!Object.keys(cart).length) cart = me.cart; } catch { token = null; localStorage.removeItem('token'); } }
  head(); page();
}