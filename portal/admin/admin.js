/* Seas AI — owner console
   One console for every section: users, orders/payments, staff, products,
   pricing, projects, company accounts, payouts, reviews, posts, quotes,
   monthly sales, features, product files, tickets, audit and settings. */
(() => {
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const esc = (v) =>
    String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (v) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  };

  const ALL_PERMS = ['dashboard', 'orders', 'users', 'staff', 'products', 'pricing', 'projects', 'payments', 'payouts', 'moderation', 'posts', 'quotes', 'reports', 'features', 'files', 'tickets', 'audit', 'settings', 'security'];

  const NAV = [
    ['Executive', [['dashboard', 'Executive Dashboard', 'fa-chart-simple'], ['orders', 'Orders & Payments', 'fa-receipt'], ['users', 'Users Control', 'fa-users'], ['staff', 'Create New & Staff', 'fa-user-shield']]],
    ['Catalog', [['products', 'Products & Code', 'fa-box'], ['pricing', 'AI & Web Pricing', 'fa-tags'], ['files', 'Products Filemanager', 'fa-folder-open']]],
    ['Services', [['projects', 'Web & App Services', 'fa-diagram-project'], ['quotes', 'Live & Quotes', 'fa-message'], ['reports', 'Monthly Sales Report', 'fa-chart-column']]],
    ['Money', [['payments', 'Company Accounts', 'fa-building-columns'], ['payouts', 'Finance & Payouts', 'fa-money-bill-transfer']]],
    ['Content', [['posts', 'Posts & Articles', 'fa-newspaper'], ['moderation', 'Moderation & Reviews', 'fa-star-half-stroke'], ['features', 'Features & Updates', 'fa-rocket']]],
    ['System', [['tickets', 'Support Tickets', 'fa-headset'], ['audit', 'Audit Log', 'fa-clock-rotate-left'], ['settings', 'Settings', 'fa-gear'], ['security', 'Security', 'fa-key']]],
  ];

  const TITLES = {
    dashboard: ['Executive Dashboard', 'Users, approvals, revenue aur aaj ka kaam'],
    orders: ['Orders & Payments', 'Payment proof verify karein, licence aur download deliver karein'],
    users: ['Users Control', 'Approved users, unke contact cards, credentials aur roles'],
    staff: ['Create New & Staff', 'Staff accounts, roles aur permissions'],
    products: ['Products & Code', 'Vendor listings ka approval queue aur marketplace control'],
    pricing: ['AI & Web Pricing', 'USD prices, exchange rates, add-ons aur batch fees'],
    files: ['Products Filemanager', 'Setup files upload karein — website par download ke liye publish honge'],
    projects: ['Web & App Services', 'Client / agency projects, progress aur handler'],
    quotes: ['Live & Quotes', 'Homepage cards aur website quote inquiries'],
    reports: ['Monthly Sales Report', 'Mahine ki sales, plans aur performance'],
    payments: ['Company Accounts', 'EasyPaisa, JazzCash, bank accounts — active/inactive'],
    payouts: ['Finance & Payouts', 'Buyer / vendor payout accounts verify, approve ya reject karein'],
    posts: ['Posts & Articles', 'Blog posts aur articles manage karein'],
    moderation: ['Moderation & Reviews', 'Reviews approve, reject ya remove karein'],
    features: ['Features & Updates', 'Platform features aur update notes'],
    tickets: ['Support Tickets', 'Customer queries, refund requests aur replies'],
    audit: ['Audit Log', 'Kis admin ne kab kya kiya — poora record'],
    settings: ['Settings', 'Sign-up, app link, support contacts aur homepage cards'],
    security: ['Security', 'Admin credentials, email codes aur login protection'],
  };

  const RES = {
    staff: {
      sing: 'Staff member',
      fields: [
        { k: 'name', label: 'Full name', req: true },
        { k: 'username', label: 'Login username', req: true, help: 'Staff isi username se console mein sign in karega.' },
        { k: 'email', label: 'Email' },
        { k: 'phone', label: 'Phone / WhatsApp' },
        { k: 'role', label: 'Role', type: 'select', options: ['Manager', 'Finance', 'Support', 'Courier', 'Writer', 'Vendor Manager'] },
        { k: 'status', label: 'Status', type: 'select', options: ['active', 'blocked'] },
        { k: 'password', label: 'Password', type: 'password', help: 'Naya staff: 8+ characters zaroori. Edit mein khali chhorein to purana rahega.' },
        { k: 'perms', label: 'Extra permissions (role ke upar)', type: 'perms', full: true },
        { k: 'note', label: 'Notes', type: 'textarea', full: true },
      ],
      cols: [{ k: 'name', label: 'Name', sub: 'username' }, { k: 'role', label: 'Role' }, { k: 'phone', label: 'Contact' }, { k: 'status', label: 'Status', tag: true }],
    },
    products: {
      sing: 'Product',
      fields: [
        { k: 'title', label: 'Product title', req: true },
        { k: 'type', label: 'Type', type: 'select', options: ['SaaS', 'Website', 'Mobile App', 'POS', 'ERP', 'CRM', 'AI Tool', 'Template'] },
        { k: 'vendor', label: 'Vendor / seller' },
        { k: 'price', label: 'Price', type: 'number' },
        { k: 'currency', label: 'Currency', type: 'select', options: ['USD', 'PKR'] },
        { k: 'status', label: 'Approval', type: 'select', options: ['pending', 'approved', 'rejected'] },
        { k: 'featured', label: 'Featured on homepage', type: 'checkbox' },
        { k: 'url', label: 'Live URL' },
        { k: 'file', label: 'Product file / screenshot', type: 'file', full: true, help: 'Upload hone par file manager mein aa jayegi aur yahan link ban jayega.' },
        { k: 'description', label: 'Description', type: 'textarea', full: true },
      ],
      cols: [{ k: 'title', label: 'Product', sub: 'vendor' }, { k: 'type', label: 'Type' }, { k: 'price', label: 'Price', money: true }, { k: 'status', label: 'Status', tag: true }, { k: 'featured', label: 'Featured', check: true }],
    },
    projects: {
      sing: 'Project',
      fields: [
        { k: 'client', label: 'Client', req: true },
        { k: 'agency', label: 'Agency / company' },
        { k: 'service', label: 'Service', type: 'select', options: ['Website', 'Mobile App', 'POS', 'ERP', 'CRM', 'AI Automation', 'Other'] },
        { k: 'budget', label: 'Budget', type: 'number' },
        { k: 'status', label: 'Status', type: 'select', options: ['new', 'in-progress', 'review', 'delivered', 'on-hold'] },
        { k: 'progress', label: 'Progress %', type: 'number' },
        { k: 'handler', label: 'Assigned handler' },
        { k: 'deadline', label: 'Deadline', type: 'date' },
        { k: 'requirement', label: 'Requirement', type: 'textarea', full: true },
      ],
      cols: [{ k: 'client', label: 'Client', sub: 'agency' }, { k: 'service', label: 'Service' }, { k: 'status', label: 'Status', tag: true }, { k: 'progress', label: 'Progress', pct: true }, { k: 'handler', label: 'Handler' }, { k: 'deadline', label: 'Deadline', date: true }],
    },
    payments: {
      sing: 'Payment method',
      fields: [
        { k: 'name', label: 'Display name', req: true, help: 'Jaise: JazzCash — Bukhari Brothers' },
        { k: 'type', label: 'Type', type: 'select', options: ['Easypaisa', 'JazzCash', 'Bank', 'Raast', 'Card', 'Crypto', 'Other'] },
        { k: 'accountTitle', label: 'Account title' },
        { k: 'accountNumber', label: 'Account / wallet number' },
        { k: 'iban', label: 'IBAN' },
        { k: 'active', label: 'Active (checkout par dikhe)', type: 'checkbox' },
        { k: 'note', label: 'Note', type: 'textarea', full: true },
      ],
      cols: [{ k: 'name', label: 'Method', sub: 'type' }, { k: 'accountTitle', label: 'Title' }, { k: 'accountNumber', label: 'Number', mono: true }, { k: 'active', label: 'Active', check: true }],
    },
    payouts: {
      sing: 'Payout account',
      fields: [
        { k: 'user', label: 'User email', req: true },
        { k: 'name', label: 'Account holder' },
        { k: 'method', label: 'Method', type: 'select', options: ['Easypaisa', 'JazzCash', 'Bank', 'Raast', 'Other'] },
        { k: 'accountNumber', label: 'Account / wallet number' },
        { k: 'iban', label: 'IBAN' },
        { k: 'status', label: 'Verification', type: 'select', options: ['pending', 'approved', 'rejected'] },
        { k: 'note', label: 'Note', type: 'textarea', full: true },
      ],
      cols: [{ k: 'user', label: 'User', sub: 'name' }, { k: 'method', label: 'Method' }, { k: 'accountNumber', label: 'Account', mono: true }, { k: 'status', label: 'Status', tag: true }],
    },
    reviews: {
      sing: 'Review',
      fields: [
        { k: 'product', label: 'Product / service', req: true },
        { k: 'reviewer', label: 'Reviewer' },
        { k: 'rating', label: 'Rating (1–5)', type: 'number' },
        { k: 'status', label: 'Status', type: 'select', options: ['pending', 'approved', 'rejected'] },
        { k: 'text', label: 'Review text', type: 'textarea', full: true },
        { k: 'reply', label: 'Public reply', type: 'textarea', full: true },
      ],
      cols: [{ k: 'product', label: 'Product', sub: 'reviewer' }, { k: 'rating', label: 'Rating' }, { k: 'status', label: 'Status', tag: true }],
    },
    posts: {
      sing: 'Post',
      fields: [
        { k: 'title', label: 'Title', req: true },
        { k: 'slug', label: 'Slug' },
        { k: 'category', label: 'Category' },
        { k: 'status', label: 'Status', type: 'select', options: ['draft', 'published'] },
        { k: 'date', label: 'Date', type: 'date' },
        { k: 'excerpt', label: 'Excerpt', type: 'textarea', full: true },
        { k: 'body', label: 'Body', type: 'textarea', full: true },
      ],
      cols: [{ k: 'title', label: 'Title', sub: 'category' }, { k: 'status', label: 'Status', tag: true }, { k: 'date', label: 'Date', date: true }],
    },
    features: {
      sing: 'Feature',
      fields: [
        { k: 'title', label: 'Feature / update', req: true },
        { k: 'version', label: 'Version' },
        { k: 'status', label: 'Status', type: 'select', options: ['planned', 'shipped'] },
        { k: 'date', label: 'Date', type: 'date' },
        { k: 'description', label: 'Description', type: 'textarea', full: true },
      ],
      cols: [{ k: 'title', label: 'Feature', sub: 'version' }, { k: 'status', label: 'Status', tag: true }, { k: 'date', label: 'Date', date: true }],
    },
    quotes: {
      sing: 'Quote request',
      fields: [
        { k: 'name', label: 'Name', req: true },
        { k: 'email', label: 'Email' },
        { k: 'phone', label: 'WhatsApp / phone' },
        { k: 'service', label: 'Service' },
        { k: 'budget', label: 'Budget' },
        { k: 'status', label: 'Status', type: 'select', options: ['new', 'contacted', 'quoted', 'won', 'lost'] },
        { k: 'priority', label: 'Priority', type: 'select', options: ['low', 'normal', 'high'] },
        { k: 'message', label: 'Requirement', type: 'textarea', full: true },
        { k: 'notes', label: 'Internal notes', type: 'textarea', full: true },
      ],
      cols: [{ k: 'name', label: 'Name', sub: 'email' }, { k: 'phone', label: 'Phone' }, { k: 'service', label: 'Service' }, { k: 'status', label: 'Status', tag: true }, { k: 'priority', label: 'Priority' }],
    },
    tickets: {
      sing: 'Ticket',
      fields: [
        { k: 'subject', label: 'Subject', req: true },
        { k: 'user', label: 'User' },
        { k: 'contact', label: 'Email / phone' },
        { k: 'channel', label: 'Channel', type: 'select', options: ['email', 'whatsapp', 'phone'] },
        { k: 'priority', label: 'Priority', type: 'select', options: ['low', 'normal', 'high'] },
        { k: 'status', label: 'Status', type: 'select', options: ['open', 'pending', 'closed'] },
        { k: 'message', label: 'Message', type: 'textarea', full: true },
        { k: 'thread', label: 'Replies (thread)', type: 'textarea', full: true },
      ],
      cols: [{ k: 'subject', label: 'Ticket', sub: 'user' }, { k: 'channel', label: 'Channel' }, { k: 'priority', label: 'Priority' }, { k: 'status', label: 'Status', tag: true }, { k: 'updated', label: 'Updated', date: true }],
    },
    orders: {
      sing: 'Order',
      fields: [
        { k: 'buyer', label: 'Buyer name', req: true },
        { k: 'buyerEmail', label: 'Buyer email' },
        { k: 'buyerPhone', label: 'Buyer WhatsApp' },
        { k: 'plan', label: 'Plan', type: 'select', options: ['Starter', 'Basic', 'Power', 'Lifetime'] },
        { k: 'amount', label: 'Amount', type: 'number' },
        { k: 'currency', label: 'Currency', type: 'select', options: ['USD', 'PKR', 'INR', 'AED', 'SAR', 'EUR', 'GBP'] },
        { k: 'method', label: 'Payment method', type: 'select', options: ['Easypaisa', 'JazzCash', 'Bank', 'Raast', 'Card', 'Crypto', 'Other'] },
        { k: 'txnRef', label: 'Transaction / reference' },
        { k: 'proof', label: 'Payment proof screenshot', type: 'file', full: true, help: 'Screenshot upload karein — order ke sath file manager mein mehfooz rahega.' },
        { k: 'note', label: 'Notes', type: 'textarea', full: true },
      ],
      cols: [],
    },
    addons: {
      sing: 'Add-on',
      fields: [
        { k: 'name', label: 'Add-on name', req: true },
        { k: 'priceUSD', label: 'Price (USD)', type: 'number' },
        { k: 'active', label: 'Active', type: 'checkbox' },
        { k: 'note', label: 'Note', type: 'textarea', full: true },
      ],
      cols: [{ k: 'name', label: 'Add-on' }, { k: 'priceUSD', label: 'Price', usd: true }, { k: 'active', label: 'Active', check: true }],
    },
  };

  const NEW_DEFAULTS = {
    staff: { role: 'Support', status: 'active' },
    products: { type: 'SaaS', currency: 'USD', status: 'pending', featured: false },
    projects: { service: 'Website', status: 'new', progress: 0 },
    payments: { type: 'Bank', active: true },
    payouts: { status: 'pending', method: 'Easypaisa' },
    reviews: { status: 'pending', rating: 5 },
    posts: { status: 'draft', date: new Date().toISOString().slice(0, 10) },
    features: { status: 'planned', date: new Date().toISOString().slice(0, 10) },
    quotes: { status: 'new', priority: 'normal' },
    tickets: { status: 'open', priority: 'normal', channel: 'whatsapp' },
    orders: { plan: 'Basic', currency: 'USD', method: 'Easypaisa' },
    addons: { active: true, priceUSD: 0 },
  };

  const S = {
    me: { perms: ['*'], owner: true, role: 'Owner' },
    settings: { pricing: {}, rates: {}, homeStats: [], support: {}, batchFees: {} },
    members: [],
    collections: {},
    files: [],
    audit: [],
    view: 'dashboard',
    q: '',
    focusSearch: false,
    reportMonth: new Date().toISOString().slice(0, 7),
    otp: null,
  };

  const rowsOf = (col) => S.collections[col] || [];
  const can = (perm) => (S.me.perms || []).includes('*') || (S.me.perms || []).includes(perm);

  /* ────────────────────────────── helpers ────────────────────────────── */
  async function api(path, options = {}) {
    const res = await fetch(path, {
      method: options.method || 'GET',
      credentials: 'same-origin',
      headers: options.body ? { 'content-type': 'application/json' } : undefined,
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
    let data = {};
    try {
      data = await res.json();
    } catch {
      data = {};
    }
    if (!res.ok || data.ok === false) {
      const err = new Error(data.error || `Request failed (${res.status})`);
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  function toast(message, kind = '') {
    const el = document.createElement('div');
    el.className = `toast ${kind}`.trim();
    el.textContent = message;
    $('#toastHost').appendChild(el);
    setTimeout(() => el.remove(), 4200);
  }

  const date = (iso) => {
    if (!iso) return '—';
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  };
  const dateTime = (iso) => {
    if (!iso) return '—';
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  };
  const bytes = (n) => {
    const v = num(n);
    if (v >= 1048576) return `${(v / 1048576).toFixed(1)} MB`;
    if (v >= 1024) return `${Math.round(v / 1024)} KB`;
    return `${v} B`;
  };
  const fmtMoney = (amount, currency = 'USD') => {
    const value = num(amount);
    try {
      return new Intl.NumberFormat('en-US', { style: 'currency', currency: currency || 'USD', maximumFractionDigits: 0 }).format(value);
    } catch {
      return `${currency} ${value}`;
    }
  };
  const tag = (value) => {
    const v = String(value || '').toLowerCase();
    return `<span class="tag ${esc(v)}">${esc(value || '—')}</span>`;
  };
  const usdOf = (order) => {
    const amount = num(order.amount);
    const cur = String(order.currency || 'USD').toUpperCase();
    if (cur === 'USD') return amount;
    const rate = num((S.settings.rates || {})[cur]);
    return rate > 0 ? amount / rate : amount;
  };
  const waLink = (phone, text = '') => {
    const digits = String(phone || '').replace(/[^0-9]/g, '').replace(/^0+/, '92');
    return digits ? `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(text)}` : ''}` : '';
  };

  /* ─────────────────────────────── data ─────────────────────────────── */
  async function refresh() {
    const data = await api('/api/admin/all');
    S.me = data.me || S.me;
    S.settings = data.settings || S.settings;
    S.members = data.members || [];
    S.collections = data.collections || {};
    S.files = data.files || [];
    S.audit = data.audit || [];
    paintNav();
    render();
  }

  async function save(col, item) {
    const out = await api('/api/admin/save', { method: 'POST', body: { col, item } });
    await refresh();
    return out.item;
  }

  async function remove(col, id) {
    await api('/api/admin/remove', { method: 'POST', body: { col, id } });
    await refresh();
  }

  async function uploadFile(file, extra = {}) {
    const data = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(',')[1]);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
    const out = await api('/api/admin/file', {
      method: 'POST',
      body: { name: extra.name || file.name, type: file.type, data, folder: extra.folder || 'Products', platform: extra.platform || '', version: extra.version || '', public: extra.public !== false, notes: extra.notes || '' },
    });
    return out.file;
  }

  /* ─────────────────────────────── modal ─────────────────────────────── */
  let modalOnSave = null;

  function openModal({ title, html, saveLabel = 'Save', wide = false, hideSave = false, onSave = null }) {
    $('#modalTitle').textContent = title;
    $('#modalBody').innerHTML = html;
    $('#modalBack').classList.remove('hidden');
    $('#modalBack').querySelector('.modal').classList.toggle('wide', wide);
    const btn = $('#modalSave');
    btn.style.display = hideSave ? 'none' : '';
    btn.textContent = saveLabel;
    btn.disabled = false;
    modalOnSave = onSave;
  }

  function closeModal() {
    $('#modalBack').classList.add('hidden');
    $('#modalBody').innerHTML = '';
    modalOnSave = null;
  }

  function fieldHtml(f, item) {
    const value = item[f.k] != null ? item[f.k] : '';
    const id = `f_${f.k}`;
    const help = f.help ? `<span class="mini-note">${esc(f.help)}</span>` : '';
    const cls = `field${f.full ? ' full' : ''}`;
    if (f.type === 'textarea') {
      return `<label class="${cls}"><span class="lbl">${esc(f.label)}</span><textarea id="${id}" name="${f.k}">${esc(value)}</textarea>${help}</label>`;
    }
    if (f.type === 'select') {
      return `<label class="${cls}"><span class="lbl">${esc(f.label)}</span><select id="${id}" name="${f.k}">${(f.options || [])
        .map((o) => `<option value="${esc(o)}"${String(value) === String(o) ? ' selected' : ''}>${esc(o)}</option>`)
        .join('')}</select>${help}</label>`;
    }
    if (f.type === 'checkbox') {
      return `<label class="${cls}"><span class="row" style="gap:8px"><input id="${id}" name="${f.k}" type="checkbox"${value === true || value === 'true' || value === 1 ? ' checked' : ''}> <span>${esc(f.label)}</span></span>${help}</label>`;
    }
    if (f.type === 'perms') {
      const current = Array.isArray(item.perms) ? item.perms : [];
      return `<div class="${cls}"><span class="lbl">${esc(f.label)}</span><div class="perm-grid">${ALL_PERMS.map(
        (p) => `<label><input type="checkbox" name="perms" value="${p}"${current.includes(p) ? ' checked' : ''}> ${p}</label>`,
      ).join('')}</div>${help}</div>`;
    }
    if (f.type === 'file') {
      return `<label class="${cls}"><span class="lbl">${esc(f.label)}</span>
        <input id="${id}" name="${f.k}" type="file" data-file>
        ${item.fileName || item.proofName ? `<span class="mini-note">Mojooda: ${esc(item.fileName || item.proofName)}</span>` : ''}${help}</label>`;
    }
    const type = f.type === 'number' ? 'number' : f.type === 'password' ? 'password' : f.type === 'date' ? 'date' : f.type === 'email' ? 'email' : 'text';
    return `<label class="${cls}"><span class="lbl">${esc(f.label)}${f.req ? ' *' : ''}</span><input id="${id}" name="${f.k}" type="${type}" value="${esc(value)}"${type === 'number' ? ' step="any"' : ''} autocomplete="off">${help}</label>`;
  }

  function collect(form, fields) {
    const out = {};
    for (const f of fields) {
      const els = form.querySelectorAll(`[name="${f.k}"]`);
      if (!els.length || f.type === 'file') continue;
      if (f.type === 'checkbox') out[f.k] = els[0].checked;
      else if (f.type === 'perms') out[f.k] = [...els].filter((e) => e.checked).map((e) => e.value);
      else if (f.type === 'number') out[f.k] = els[0].value === '' ? '' : Number(els[0].value);
      else out[f.k] = els[0].value.trim();
    }
    return out;
  }

  function openResourceForm(key, item = null) {
    const res = RES[key];
    const base = item || { ...(NEW_DEFAULTS[key] || {}) };
    openModal({
      title: `${item && item.id ? 'Edit' : 'New'} ${res.sing}`,
      html: `<form id="resForm" class="form-grid">${res.fields.map((f) => fieldHtml(f, base)).join('')}</form>`,
      wide: res.fields.length > 7,
      saveLabel: item && item.id ? 'Save changes' : `Create ${res.sing}`,
      onSave: async () => {
        const form = $('#resForm');
        const values = collect(form, res.fields);
        for (const f of res.fields) {
          if (f.req && !String(values[f.k] || '').trim()) throw new Error(`${f.label} zaroori hai.`);
        }
        const fileField = res.fields.find((f) => f.type === 'file');
        if (fileField) {
          const input = form.querySelector(`#f_${fileField.k}`);
          if (input && input.files && input.files[0]) {
            const meta = await uploadFile(input.files[0], { folder: key === 'orders' ? 'Payment proofs' : 'Products', name: input.files[0].name });
            values.fileId = meta.id;
            values.fileName = meta.name;
            values[`${fileField.k}File`] = meta.id;
            values[`${fileField.k}Name`] = meta.name;
          }
        }
        await save(key, { ...(item || {}), ...values });
        closeModal();
        toast(`${res.sing} saved.`, 'ok');
      },
    });
  }

  /* ─────────────────────────── shared renderers ─────────────────────── */
  function cellHtml(col, item) {
    const value = item[col.k];
    if (col.tag) return `<td>${tag(value)}</td>`;
    if (col.money) return `<td>${fmtMoney(value, item.currency || 'USD')}</td>`;
    if (col.usd) return `<td>${fmtMoney(value, 'USD')}</td>`;
    if (col.date) return `<td class="muted">${date(value)}</td>`;
    if (col.pct) return `<td>${Math.max(0, Math.min(100, num(value)))}%</td>`;
    if (col.check) {
      return `<td><button class="btn-mini ${value ? 'ok' : ''}" data-toggle="${esc(item._col)}" data-id="${esc(item.id)}" data-field="${esc(col.k)}">${value ? 'Active' : 'Off'}</button></td>`;
    }
    const sub = col.sub ? item[col.sub] : '';
    return `<td>${col.mono ? `<span class="id-chip">${esc(value || '—')}</span>` : esc(value == null || value === '' ? '—' : value)}${
      sub ? `<span class="sub">${esc(sub)}</span>` : ''
    }</td>`;
  }

  function actionsFor(key, item) {
    const out = [`<button class="btn-mini" data-edit="${key}" data-id="${esc(item.id)}">Edit</button>`];
    if (key === 'products') {
      if (item.status !== 'approved') out.unshift(`<button class="btn-mini ok" data-set="${key}" data-id="${esc(item.id)}" data-field="status" data-value="approved">Approve</button>`);
      if (item.status !== 'rejected') out.push(`<button class="btn-mini bad" data-set="${key}" data-id="${esc(item.id)}" data-field="status" data-value="rejected">Reject</button>`);
    }
    if (key === 'payouts') {
      out.unshift(`<button class="btn-mini ok" data-set="${key}" data-id="${esc(item.id)}" data-field="status" data-value="approved">Approve</button>`);
      out.unshift(`<button class="btn-mini bad" data-set="${key}" data-id="${esc(item.id)}" data-field="status" data-value="rejected">Reject</button>`);
      if (item.user || item.accountNumber) out.push(`<button class="btn-mini" data-act="notify" data-id="${esc(item.id)}" data-col="payouts">Notify</button>`);
    }
    if (key === 'reviews') {
      if (item.status !== 'approved') out.unshift(`<button class="btn-mini ok" data-set="${key}" data-id="${esc(item.id)}" data-field="status" data-value="approved">Approve</button>`);
      if (item.status !== 'rejected') out.push(`<button class="btn-mini bad" data-set="${key}" data-id="${esc(item.id)}" data-field="status" data-value="rejected">Reject</button>`);
    }
    if (key === 'posts' && item.status !== 'published') {
      out.unshift(`<button class="btn-mini ok" data-set="${key}" data-id="${esc(item.id)}" data-field="status" data-value="published">Publish</button>`);
    }
    if (key === 'quotes' && (item.phone || item.email)) {
      const link = item.phone ? waLink(item.phone, `Assalam o Alaikum ${item.name || ''}, Seas AI quote ke bare mein baat karni hai.`) : '';
      if (link) out.unshift(`<a class="btn-mini ok" href="${esc(link)}" target="_blank" rel="noopener">WhatsApp</a>`);
    }
    if (key === 'tickets') out.unshift(`<button class="btn-mini" data-act="ticket-reply" data-id="${esc(item.id)}">Reply</button>`);
    out.push(`<button class="btn-mini bad" data-del="${key}" data-id="${esc(item.id)}">Delete</button>`);
    return out.join('');
  }

  function resourceView(key, extra = '') {
    const res = RES[key];
    const q = S.q.trim().toLowerCase();
    const items = rowsOf(key)
      .map((it) => ({ ...it, _col: key }))
      .filter((it) => !q || JSON.stringify(it).toLowerCase().includes(q));
    return `<div class="panel">
      <div class="panel-head">
        <h2>${esc(TITLES[key] ? TITLES[key][0] : res.sing)} <span class="pill">${items.length}</span></h2>
        <div class="toolbar">
          <input class="search" id="searchBox" type="text" placeholder="Search…" value="${esc(S.q)}" aria-label="Search">
          <button class="btn btn-small" data-new="${key}"><i class="fa-solid fa-plus"></i> New ${esc(res.sing)}</button>
        </div>
      </div>
      <div class="table-wrap"><table class="data">
        <thead><tr>${res.cols.map((c) => `<th>${esc(c.label)}</th>`).join('')}<th></th></tr></thead>
        <tbody>${
          items.length
            ? items.map((it) => `<tr>${res.cols.map((c) => cellHtml(c, it)).join('')}<td><div class="acts">${actionsFor(key, it)}</div></td></tr>`).join('')
            : `<tr><td colspan="${res.cols.length + 1}" class="dim">Koi record nahi — “New ${esc(res.sing)}” se pehla add karein.</td></tr>`
        }</tbody>
      </table></div>
    </div>${extra}`;
  }

  /* ─────────────────────────────── views ─────────────────────────────── */
  function viewDashboard() {
    const orders = rowsOf('orders');
    const paid = orders.filter((o) => o.paymentStatus === 'paid');
    const revenue = paid.reduce((sum, o) => sum + usdOf(o), 0);
    const pending = S.members.filter((m) => (m.status || 'active') === 'pending');
    const awaiting = orders.filter((o) => (o.paymentStatus || 'pending') === 'pending');
    const quotes = rowsOf('quotes').filter((q) => (q.status || 'new') === 'new');
    const tickets = rowsOf('tickets').filter((t) => t.status !== 'closed');
    const verified = S.members.filter((m) => m.verified).length;

    const kpi = (label, value, note) => `<div class="kpi"><span>${esc(label)}</span><b>${esc(value)}</b><em>${esc(note)}</em></div>`;

    const pendingRows = pending.length
      ? pending
          .slice(0, 8)
          .map(
            (m) => `<tr>
              <td><span class="id-chip">${esc(m.id)}</span></td>
              <td>${esc(m.name)}<span class="sub">${esc(m.email)}</span></td>
              <td class="muted">${date(m.joined)}</td>
              <td>${tag(m.status)}</td>
              <td><div class="acts">
                <button class="btn-mini ok" data-act="member" data-id="${esc(m.email)}" data-op="activate">Approve</button>
                <button class="btn-mini bad" data-act="member" data-id="${esc(m.email)}" data-op="delete">Reject</button>
              </div></td>
            </tr>`,
          )
          .join('')
      : '<tr><td colspan="5" class="dim">Koi approval pending nahi.</td></tr>';

    const recent = S.members
      .slice(0, 6)
      .map(
        (m) => `<tr><td><span class="id-chip">${esc(m.id)}</span></td><td>${esc(m.name)}<span class="sub">${esc(m.email)}</span></td><td>${tag(m.status)}</td><td class="muted">${date(m.joined)}</td></tr>`,
      )
      .join('');

    const activity = S.audit
      .slice(0, 8)
      .map((a) => `<div class="setting-row"><div><div class="t">${esc(a.action)}</div><div class="d">${esc(a.detail || '')}</div></div><span class="mini-note">${esc(dateTime(a.at))}<br>${esc(a.actor)}</span></div>`)
      .join('');

    const memberOptions = S.members.map((m) => `<option value="${esc(m.email)}" data-phone="${esc(m.phone || m.whatsapp || '')}">${esc(m.name)} · ${esc(m.email)}</option>`).join('');

    return `
      <div class="kpis">
        ${kpi('Total members', S.members.length, `${verified} OTP verified`)}
        ${kpi('Pending approvals', pending.length, 'Naye signups')}
        ${kpi('Revenue (paid)', fmtMoney(revenue, 'USD'), `${paid.length} paid orders`)}
        ${kpi('Payments to verify', awaiting.length, 'Proof check karein')}
        ${kpi('New quote requests', quotes.length, 'Website se aaye')}
        ${kpi('Open tickets', tickets.length, 'Support queue')}
        ${kpi('Product files', S.files.length, bytes(S.files.reduce((s, f) => s + num(f.size), 0)))}
        ${kpi('Published downloads', S.files.filter((f) => f.public !== false).length, 'Site par live')}
      </div>

      <div class="grid-2" style="margin-top:14px">
        <div class="panel">
          <div class="panel-head"><h2>Pending approvals</h2><span class="small dim">Naye vendor / members</span></div>
          <div class="table-wrap"><table class="data">
            <thead><tr><th>ID</th><th>Member</th><th>Joined</th><th>Status</th><th></th></tr></thead>
            <tbody>${pendingRows}</tbody>
          </table></div>
        </div>
        <div class="panel">
          <div class="panel-head"><h2>Manual OTP dispatch</h2><span class="small dim">Email only</span></div>
          <div class="panel-body">
            <form id="otpForm" class="stack" style="gap:10px">
              <label class="field"><span class="lbl">Member</span>
                <select id="otpMember" name="email"><option value="">— choose member —</option>${memberOptions}</select>
              </label>
              <p class="small dim" style="margin:0">Code usi email par jayega jo member ne ID banate waqt di — koi phone number nahi chahiye.</p>
              <button class="btn btn-small btn-gold" type="submit"><i class="fa-solid fa-paper-plane"></i> Generate &amp; send OTP</button>
            </form>
            <div id="otpResult" class="otp-result">${S.otp ? otpResultHtml() : ''}</div>
          </div>
        </div>
      </div>

      <div class="grid-2" style="margin-top:14px">
        <div class="panel">
          <div class="panel-head"><h2>Latest joiners</h2><span class="small dim">${S.members.length} total</span></div>
          <div class="table-wrap"><table class="data">
            <thead><tr><th>ID</th><th>Member</th><th>Status</th><th>Joined</th></tr></thead>
            <tbody>${recent || '<tr><td colspan="4" class="dim">Abhi koi member nahi.</td></tr>'}</tbody>
          </table></div>
        </div>
        <div class="panel">
          <div class="panel-head"><h2>Recent activity</h2><a class="small" href="#" data-view="audit">Full log →</a></div>
          <div class="panel-body">${activity || '<p class="dim small">Koi activity nahi.</p>'}</div>
        </div>
      </div>`;
  }

  function otpResultHtml() {
    const o = S.otp;
    if (!o) return '';
    return `<div class="quote-box">
      <b>${esc(o.note || 'OTP ready')}</b>
      ${o.code ? `<div class="code-line" style="margin:8px 0">${esc(o.code)}</div>` : ''}
      <div class="mini-note">To: ${esc(o.sentTo || '')} · email · 10 min</div>
      <form id="otpCheck" class="row" style="margin-top:10px;gap:8px">
        <input name="code" placeholder="6-digit code" style="flex:1" inputmode="numeric" maxlength="6">
        <button class="btn btn-small" type="submit">Verify</button>
      </form>
    </div>`;
  }

  function viewUsers() {
    const q = S.q.trim().toLowerCase();
    const filter = S.userFilter || 'all';
    const items = S.members.filter((m) => (filter === 'all' ? true : (m.status || 'active') === filter)).filter((m) => !q || JSON.stringify(m).toLowerCase().includes(q));
    const rows = items
      .map(
        (m) => `<tr>
          <td><span class="id-chip">${esc(m.id)}</span>${m.verified ? ' <span class="tag ok">OTP</span>' : ''}</td>
          <td>${esc(m.name)}<span class="sub">${esc(m.email)}</span></td>
          <td class="muted">${esc(m.phone || m.whatsapp || '—')}</td>
          <td>${esc(m.plan || '—')}<span class="sub">${esc(m.role || 'member')}</span></td>
          <td>${tag(m.status)}</td>
          <td class="muted">${date(m.joined)}</td>
          <td><div class="acts">
            <button class="btn-mini" data-act="member-edit" data-id="${esc(m.email)}">Edit</button>
            <button class="btn-mini" data-act="member-otp" data-id="${esc(m.email)}">OTP</button>
            ${
              (m.status || 'active') === 'pending'
                ? `<button class="btn-mini ok" data-act="member" data-id="${esc(m.email)}" data-op="activate">Approve</button><button class="btn-mini bad" data-act="member" data-id="${esc(m.email)}" data-op="delete">Reject</button>`
                : `<button class="btn-mini ${m.status === 'suspended' ? 'ok' : 'warn'}" data-act="member" data-id="${esc(m.email)}" data-op="${m.status === 'suspended' ? 'activate' : 'suspend'}">${m.status === 'suspended' ? 'Activate' : 'Block'}</button>
                   <button class="btn-mini" data-act="member" data-id="${esc(m.email)}" data-op="reissue">New ID</button>`
            }
          </div></td>
        </tr>`,
      )
      .join('');
    return `<div class="panel">
      <div class="panel-head">
        <h2>Users Control <span class="pill">${items.length}</span></h2>
        <div class="toolbar">
          <input class="search" id="searchBox" placeholder="Search name, email, phone, ID…" value="${esc(S.q)}">
          <select id="userFilter" style="width:auto">
            ${['all', 'pending', 'active', 'suspended'].map((f) => `<option value="${f}"${filter === f ? ' selected' : ''}>${f === 'all' ? 'All statuses' : f}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="table-wrap"><table class="data">
        <thead><tr><th>Access ID</th><th>User</th><th>Phone</th><th>Plan / role</th><th>Status</th><th>Joined</th><th></th></tr></thead>
        <tbody>${rows || '<tr><td colspan="7" class="dim">No users match this filter.</td></tr>'}</tbody>
      </table></div>
    </div>`;
  }

  function viewOrders() {
    const q = S.q.trim().toLowerCase();
    const items = rowsOf('orders')
      .filter((o) => !q || JSON.stringify(o).toLowerCase().includes(q))
      .map((o) => {
        const verified = o.paymentStatus === 'paid' ? '<span class="tag ok">verified</span>' : `<span class="tag ${esc(o.paymentStatus || 'pending')}">${esc(o.paymentStatus || 'pending')}</span>`;
        return `<tr>
          <td><span class="id-chip">${esc(o.invoiceNo || o.id)}</span><span class="sub">${date(o.createdAt)}</span></td>
          <td>${esc(o.buyer)}<span class="sub">${esc(o.buyerEmail || '')}</span></td>
          <td>${esc(o.plan || '—')}</td>
          <td>${fmtMoney(o.amount, o.currency || 'USD')}<span class="sub">${esc(o.method || '')}${o.txnRef ? ' · ' + esc(o.txnRef) : ''}</span></td>
          <td>${verified}</td>
          <td>${o.licenseKey ? `<span class="id-chip">${esc(o.licenseKey)}</span>` : '<span class="dim">—</span>'}</td>
          <td><div class="acts">
            ${o.paymentStatus !== 'paid' ? `<button class="btn-mini ok" data-act="order" data-id="${esc(o.id)}" data-op="verify">Verify payment</button>` : `<button class="btn-mini" data-act="order" data-id="${esc(o.id)}" data-op="deliver">Deliver</button>`}
            <button class="btn-mini" data-act="order" data-id="${esc(o.id)}" data-op="reject">Reject</button>
            <button class="btn-mini warn" data-act="order" data-id="${esc(o.id)}" data-op="refund">Refund</button>
            <button class="btn-mini" data-act="invoice" data-id="${esc(o.id)}">Invoice</button>
            <button class="btn-mini" data-edit="orders" data-id="${esc(o.id)}">Edit</button>
            <button class="btn-mini bad" data-act="order" data-id="${esc(o.id)}" data-op="delete">Delete</button>
          </div></td>
        </tr>`;
      })
      .join('');
    const paid = rowsOf('orders').filter((o) => o.paymentStatus === 'paid');
    return `<div class="kpis" style="margin-bottom:14px">
      <div class="kpi"><span>Paid orders</span><b>${paid.length}</b><em>${fmtMoney(paid.reduce((s, o) => s + usdOf(o), 0), 'USD')}</em></div>
      <div class="kpi"><span>Awaiting verification</span><b>${rowsOf('orders').filter((o) => (o.paymentStatus || 'pending') === 'pending').length}</b><em>Proof screenshots</em></div>
      <div class="kpi"><span>Refunded</span><b>${rowsOf('orders').filter((o) => o.paymentStatus === 'refunded').length}</b><em>Money returned</em></div>
      <div class="kpi"><span>Disputed</span><b>${rowsOf('orders').filter((o) => o.paymentStatus === 'disputed').length}</b><em>Needs attention</em></div>
    </div>
    <div class="panel">
      <div class="panel-head"><h2>Orders, invoices &amp; payment verification</h2>
        <div class="toolbar"><input class="search" id="searchBox" placeholder="Search buyer, invoice, licence…" value="${esc(S.q)}">
        <button class="btn btn-small" data-new="orders"><i class="fa-solid fa-plus"></i> New order</button></div>
      </div>
      <div class="table-wrap"><table class="data">
        <thead><tr><th>Invoice</th><th>Buyer</th><th>Plan</th><th>Amount</th><th>Payment</th><th>Licence</th><th></th></tr></thead>
        <tbody>${items || '<tr><td colspan="7" class="dim">Koi order nahi — “New order” se add karein.</td></tr>'}</tbody>
      </table></div>
    </div>
    <p class="mini-note" style="margin-top:10px">Verify payment karne par licence key aur download access khud ban jata hai; buyer ka plan bhi update ho jata hai. Invoice print window se PDF save kar sakte hain.</p>`;
  }

  function viewPricing() {
    const pricing = S.settings.pricing || {};
    const rates = S.settings.rates || {};
    const rateCodes = Object.keys(rates).sort();
    const pkr = num(rates.PKR);
    const preview = ['starter', 'basic', 'power', 'lifetime']
      .map((p) => {
        const usd = num(pricing[p]);
        const local = pkr > 0 ? Math.round((usd * pkr) / 100) * 100 : 0;
        return `<tr><td>${esc(p)}</td><td>${fmtMoney(usd, 'USD')}</td><td>${pkr > 0 ? fmtMoney(local, 'PKR') : '—'}</td></tr>`;
      })
      .join('');

    return `<div class="grid-2">
      <div class="panel"><div class="panel-head"><h2>Plan prices (USD)</h2><span class="small dim">Website live yahan se padhti hai</span></div>
        <div class="panel-body">
          <form id="pricingForm" class="form-grid">
            ${['starter', 'basic', 'power', 'lifetime']
              .map((p) => `<label class="field"><span class="lbl">${p[0].toUpperCase() + p.slice(1)} (USD)</span><input name="${p}" type="number" step="0.01" min="0" value="${num(pricing[p])}"></label>`)
              .join('')}
            <label class="field full"><span class="lbl">Exchange rates (1 USD = ?) — har line: CODE=RATE</span>
              <textarea name="rates" placeholder="PKR=279&#10;INR=84">${esc(rateCodes.map((c) => `${c}=${rates[c]}`).join('\n'))}</textarea>
              <span class="mini-note">Website ke 45 currencies isi table se override hote hain. USD always 1.</span>
            </label>
            <div class="full"><button class="btn btn-small btn-gold" type="submit"><i class="fa-solid fa-floppy-disk"></i> Save pricing &amp; rates</button></div>
          </form>
        </div>
      </div>
      <div class="panel"><div class="panel-head"><h2>Live preview</h2><span class="small dim">PKR indicative</span></div>
        <div class="table-wrap"><table class="data"><thead><tr><th>Plan</th><th>USD</th><th>PKR</th></tr></thead><tbody>${preview}</tbody></table></div>
      </div>
    </div>
    ${resourceView('addons')}`;
  }

  function viewQuotes() {
    const stats = S.settings.homeStats || [];
    const cards = stats.length
      ? stats
      : [
          { label: 'Active projects', value: '24' },
          { label: 'Client success', value: '98%' },
          { label: 'Websites built', value: '120+' },
          { label: 'Verified vendors', value: '40+' },
        ];
    const cardEditor = cards
      .slice(0, 4)
      .map(
        (c, i) => `<div class="form-grid" style="margin-bottom:10px">
          <label class="field"><span class="lbl">Card ${i + 1} title</span><input name="stat-label-${i}" value="${esc(c.label || '')}"></label>
          <label class="field"><span class="lbl">Value</span><input name="stat-value-${i}" value="${esc(c.value || '')}"></label>
        </div>`,
      )
      .join('');
    return `<div class="panel"><div class="panel-head"><h2>Homepage “Business Dashboard” cards</h2><span class="small dim">Live values</span></div>
      <div class="panel-body">
        <form id="homeStatsForm">
          ${cardEditor}
          <button class="btn btn-small btn-gold" type="submit">Save homepage cards</button>
        </form>
      </div>
    </div>
    ${resourceView('quotes')}`;
  }

  function viewReports() {
    const month = S.reportMonth;
    const orders = rowsOf('orders');
    const inMonth = orders.filter((o) => String(o.createdAt || '').slice(0, 7) === month);
    const paid = inMonth.filter((o) => o.paymentStatus === 'paid');
    const revenue = paid.reduce((s, o) => s + usdOf(o), 0);
    const plans = ['Starter', 'Basic', 'Power', 'Lifetime'].map((p) => {
      const list = paid.filter((o) => o.plan === p);
      return { plan: p, count: list.length, usd: list.reduce((s, o) => s + usdOf(o), 0) };
    });
    const max = Math.max(1, ...plans.map((p) => p.usd));
    const bars = plans
      .map((p) => `<div class="bar"><span>${esc(p.plan)}</span><i style="width:${Math.max(2, Math.round((p.usd / max) * 100))}%"></i><b>${fmtMoney(p.usd, 'USD')}</b></div>`)
      .join('');
    const table = plans
      .map((p) => `<tr><td>${esc(p.plan)}</td><td>${p.count}</td><td>${fmtMoney(p.usd, 'USD')}</td></tr>`)
      .join('');
    return `<div class="grid-2">
      <div class="panel"><div class="panel-head"><h2>Monthly sales</h2>
        <div class="toolbar"><input type="month" id="reportMonth" value="${esc(month)}" style="width:auto"><button class="btn btn-small btn-ghost" data-act="report-csv">Export CSV</button></div>
      </div>
      <div class="panel-body">
        <div class="kpis" style="grid-template-columns:1fr 1fr">
          <div class="kpi"><span>Revenue</span><b>${fmtMoney(revenue, 'USD')}</b><em>${paid.length} paid orders</em></div>
          <div class="kpi"><span>Orders</span><b>${inMonth.length}</b><em>${month}</em></div>
        </div>
        <div class="bars" style="margin-top:16px">${bars}</div>
      </div></div>
      <div class="panel"><div class="panel-head"><h2>By plan</h2></div>
        <div class="table-wrap"><table class="data"><thead><tr><th>Plan</th><th>Orders</th><th>Revenue</th></tr></thead><tbody>${table}</tbody></table></div>
      </div>
    </div>
    <div class="panel" style="margin-top:14px"><div class="panel-head"><h2>Orders this month</h2></div>
      <div class="table-wrap"><table class="data"><thead><tr><th>Invoice</th><th>Buyer</th><th>Plan</th><th>Amount</th><th>Status</th><th>Date</th></tr></thead>
      <tbody>${
        inMonth
          .map((o) => `<tr><td>${esc(o.invoiceNo || o.id)}</td><td>${esc(o.buyer)}</td><td>${esc(o.plan)}</td><td>${fmtMoney(o.amount, o.currency)}</td><td>${tag(o.paymentStatus || 'pending')}</td><td class="muted">${date(o.createdAt)}</td></tr>`)
          .join('') || '<tr><td colspan="6" class="dim">Is mahine koi order nahi.</td></tr>'
      }</tbody></table></div>
    </div>`;
  }

  function viewFiles() {
    const total = S.files.reduce((s, f) => s + num(f.size), 0);
    const rows = S.files
      .map(
        (f) => `<tr>
          <td><div class="file-cell"><b>${esc(f.name)}</b><span class="sub">${esc(f.folder || '—')}${f.version ? ' · v' + esc(f.version) : ''}${f.platform ? ' · ' + esc(f.platform) : ''}</span></div></td>
          <td>${bytes(f.size)}</td>
          <td class="muted">${esc((f.type || '').replace('application/', ''))}</td>
          <td><button class="btn-mini ${f.public !== false ? 'ok' : ''}" data-act="file" data-id="${esc(f.id)}" data-op="pub">${f.public !== false ? 'Public' : 'Private'}</button></td>
          <td><div class="acts">
            <a class="btn-mini" href="/download/${esc(f.id)}" target="_blank" rel="noopener">Download</a>
            <button class="btn-mini" data-act="file" data-id="${esc(f.id)}" data-op="rename">Rename</button>
            <button class="btn-mini bad" data-act="file" data-id="${esc(f.id)}" data-op="del">Delete</button>
          </div></td>
        </tr>`,
      )
      .join('');
    return `<div class="grid-2">
      <div class="panel"><div class="panel-head"><h2>Upload a setup / product file</h2><span class="small dim">Max 9 MB each</span></div>
        <div class="panel-body">
          <form id="fileForm" class="stack" style="gap:10px">
            <label class="file-drop"><span class="lbl">File</span><input id="fileInput" name="file" type="file" required></label>
            <div class="form-grid">
              <label class="field"><span class="lbl">Display name (optional)</span><input name="name" placeholder="Seas-AI-Setup-3.7.0.zip"></label>
              <label class="field"><span class="lbl">Folder</span><input name="folder" value="Products"></label>
              <label class="field"><span class="lbl">Platform</span><input name="platform" placeholder="Windows / macOS / Linux"></label>
              <label class="field"><span class="lbl">Version</span><input name="version" placeholder="3.7.0"></label>
            </div>
            <label class="field"><span class="row" style="gap:8px"><input type="checkbox" name="public" checked> <span>Website ke download section par publish karein</span></span></label>
            <label class="field"><span class="lbl">Notes</span><textarea name="notes"></textarea></label>
            <button class="btn btn-small btn-gold" type="submit"><i class="fa-solid fa-upload"></i> Upload file</button>
          </form>
        </div>
      </div>
      <div class="panel"><div class="panel-head"><h2>Storage</h2><button class="btn btn-small btn-ghost" data-act="refresh-storage">Refresh</button></div>
        <div class="panel-body">
          <div class="kpis" style="grid-template-columns:1fr 1fr">
            <div class="kpi"><span>Files</span><b>${S.files.length}</b><em>${bytes(total)} stored</em></div>
            <div class="kpi"><span>Public</span><b>${S.files.filter((f) => f.public !== false).length}</b><em>Site par live</em></div>
          </div>
          <p class="mini-note" style="margin-top:12px">Upload hone wali file turant <code>/download/&lt;id&gt;</code> par live ho jati hai aur website ke Download section mein khud dikhti hai. Wahi name/version neeche manage karein.</p>
        </div>
      </div>
    </div>
    <div class="panel" style="margin-top:14px"><div class="panel-head"><h2>Products Filemanager</h2><span class="small dim">Rename, download, remove ya public/private toggle</span></div>
      <div class="table-wrap"><table class="data"><thead><tr><th>File</th><th>Size</th><th>Type</th><th>Visibility</th><th></th></tr></thead>
      <tbody>${rows || '<tr><td colspan="5" class="dim">Abhi koi file upload nahi hui.</td></tr>'}</tbody></table></div>
    </div>`;
  }

  function viewSettings() {
    const s = S.settings;
    const support = s.support || {};
    return `<div class="grid-2">
      <div class="panel"><div class="panel-head"><h2>Portal settings</h2></div>
        <div class="panel-body">
          <form id="settingsForm" class="stack" style="gap:12px">
            <div class="setting-row"><div><div class="t">Open for new IDs</div><div class="d">Band karne par naye signups ruk jate hain.</div></div>
              <button class="switch ${s.signupOpen !== false ? 'on' : ''}" id="signupSwitch" type="button" aria-label="Toggle sign-up"></button></div>
            <label class="field"><span class="lbl">Seas AI app link</span><input name="aiUrl" value="${esc(s.aiUrl || '')}"></label>
            <div class="form-grid">
              <label class="field"><span class="lbl">WhatsApp</span><input name="wa" value="${esc(support.whatsapp || '')}"></label>
              <label class="field"><span class="lbl">Support email</span><input name="email" value="${esc(support.email || '')}"></label>
              <label class="field"><span class="lbl">Calls (comma separated)</span><input name="calls" value="${esc((support.calls || []).join(', '))}"></label>
              <label class="field"><span class="lbl">Company site</span><input name="site" value="${esc(support.site || '')}"></label>
            </div>
            <div><button class="btn btn-small btn-gold" type="submit">Save settings</button></div>
          </form>
        </div>
      </div>
      <div class="panel"><div class="panel-head"><h2>Delivery &amp; security</h2></div>
        <div class="panel-body">
          <div class="setting-row"><div><div class="t">Email provider</div><div class="d">${s.mailReady ? 'OTP aur notifications email se ja rahi hain.' : 'RESEND_API_KEY set nahi — OTP code console par dikhega, aap khud bhej dein.'}</div></div><span class="pill ${s.mailReady ? 'green' : ''}">${s.mailReady ? 'Connected' : 'Manual'}</span></div>
          <div class="setting-row"><div><div class="t">Owner email</div><div class="d mono">${esc(s.ownerEmail || '—')}</div></div><span class="pill gold">OTP</span></div>
          <div class="setting-row"><div><div class="t">Batch fees</div><div class="d">${esc((s.batchFees && s.batchFees.title) || 'Set nahi')} · ${esc(String((s.batchFees && s.batchFees.amount) || 0))} ${esc((s.batchFees && s.batchFees.currency) || 'PKR')}</div></div><button class="btn btn-small" data-act="batch">Manage</button></div>
          <div class="setting-row"><div><div class="t">Storage</div><div class="d">KV namespace <span class="mono">PORTAL</span> — members, orders, files, audit.</div></div><span class="pill green">Connected</span></div>
        </div>
      </div>
    </div>`;
  }

  function viewSecurity() {
    const s = S.settings;
    return `<div class="grid-2">
      <div class="panel"><div class="panel-head"><h2><i class="fa-solid fa-key" style="color:var(--gold);margin-right:8px"></i>Change credentials</h2></div>
        <div class="panel-body">
          <p class="small muted" style="margin-top:0">Username ya password badalne ke liye pehle owner email par 6-digit code mangwayein. Code 10 minute mein expire hota hai.</p>
          <div class="row" style="margin-bottom:16px;flex-wrap:wrap">
            <button class="btn btn-small" id="sendOtp" type="button"><i class="fa-regular fa-envelope"></i> Send code to owner email</button>
            <span class="small dim" id="otpState"></span>
          </div>
          <div id="credAlert" class="alert error hidden" role="alert"></div>
          <form id="credsForm" novalidate>
            <label class="field"><span class="lbl">6-digit code</span><input id="credCode" type="text" inputmode="numeric" maxlength="6" placeholder="123456"></label>
            <label class="field"><span class="lbl">New username (optional)</span><input id="credUser" type="text" spellcheck="false" placeholder="Leave blank to keep current"></label>
            <label class="field"><span class="lbl">New password (optional)</span>
              <span class="pw-wrap"><input id="credPass" type="password" placeholder="Kam az kam 8 characters"><button class="eye" type="button" data-eye="credPass"><i class="fa-solid fa-eye"></i></button></span>
            </label>
            <button class="btn btn-gold btn-block" id="credBtn" type="submit"><i class="fa-solid fa-floppy-disk"></i> Save new credentials</button>
          </form>
        </div>
      </div>
      <div class="stack">
        <div class="card">
          <h3 style="margin-top:0"><i class="fa-solid fa-shield-halved" style="color:var(--gold);margin-right:8px"></i>Security posture</h3>
          <div class="setting-row"><div><div class="t">Password storage</div><div class="d">PBKDF2-SHA256, 100,000 iterations, per-credential salt.</div></div><span class="pill green">Strong</span></div>
          <div class="setting-row"><div><div class="t">Login throttling</div><div class="d">8 attempts per IP per 15 minutes.</div></div><span class="pill green">On</span></div>
          <div class="setting-row"><div><div class="t">RBAC</div><div class="d">Staff ko sirf us ke role ki sections milti hain.</div></div><span class="pill green">Active</span></div>
          <div class="setting-row"><div><div class="t">Audit log</div><div class="d">Har approve, reject, edit aur delete record hota hai.</div></div><span class="pill green">On</span></div>
          <div class="setting-row"><div><div class="t">Email delivery</div><div class="d">${s.mailReady ? 'Connected.' : 'RESEND_API_KEY add karein.'}</div></div><span class="pill ${s.mailReady ? 'green' : ''}">${s.mailReady ? 'Connected' : 'Manual'}</span></div>
        </div>
        <div class="card">
          <h3 style="margin-top:0">Rules</h3>
          <ul class="small muted" style="margin:12px 0 0;padding-left:18px;line-height:1.9">
            <li>Code aik dafa hi chalta hai.</li>
            <li>Credential badalne par saare admin sessions sign out ho jate hain.</li>
            <li>Staff password 8+ characters; owner email: <span class="mono">${esc(s.ownerEmail || '—')}</span></li>
          </ul>
        </div>
      </div>
    </div>`;
  }

  function viewAudit() {
    const rows = S.audit
      .map(
        (a) => `<tr><td class="muted">${esc(dateTime(a.at))}</td><td>${esc(a.actor)}</td><td><span class="id-chip">${esc(a.action)}</span></td><td class="muted">${esc(a.detail || '')}</td></tr>`,
      )
      .join('');
    return `<div class="panel"><div class="panel-head"><h2>Audit log</h2><span class="small dim">${S.audit.length} recent actions</span></div>
      <div class="table-wrap"><table class="data"><thead><tr><th>When</th><th>Who</th><th>Action</th><th>Detail</th></tr></thead>
      <tbody>${rows || '<tr><td colspan="4" class="dim">Koi activity nahi.</td></tr>'}</tbody></table></div>
    </div>`;
  }

  function render() {
    const host = $('#viewHost');
    const [title, sub] = TITLES[S.view] || TITLES.dashboard;
    $('#viewTitle').textContent = title;
    $('#viewSub').textContent = sub;
    $$('[data-view]').forEach((b) => b.classList.toggle('active', b.dataset.view === S.view));

    const views = {
      dashboard: viewDashboard,
      orders: viewOrders,
      users: viewUsers,
      staff: () => resourceView('staff', '<p class="mini-note">Roles: Manager (sab kuch), Finance (orders/payments/payouts), Support (users/tickets/quotes), Courier (orders), Writer (posts/features), Vendor Manager (products/payments). Extra permissions upar se add ho sakti hain.</p>'),
      products: () => resourceView('products'),
      pricing: viewPricing,
      files: viewFiles,
      projects: () => resourceView('projects'),
      quotes: viewQuotes,
      reports: viewReports,
      payments: () => resourceView('payments'),
      payouts: () => resourceView('payouts'),
      posts: () => resourceView('posts'),
      moderation: () => resourceView('reviews'),
      features: () => resourceView('features'),
      tickets: () => resourceView('tickets'),
      audit: viewAudit,
      settings: viewSettings,
      security: viewSecurity,
    };
    const fn = views[S.view] || viewDashboard;
    host.innerHTML = fn();
    const search = $('#searchBox');
    if (search && S.focusSearch) {
      search.focus();
      search.selectionStart = search.value.length;
      S.focusSearch = false;
    }
  }

  function paintNav() {
    const nav = $('#nav');
    if (!nav.dataset.built) {
      nav.innerHTML = NAV.map(
        ([head, items]) =>
          `<div class="nav-group">${esc(head)}</div>` +
          items.map(([key, label, icon]) => `<button class="side-link" data-view="${key}" type="button"><i class="fa-solid ${icon}"></i> ${esc(label)}</button>`).join(''),
      ).join('');
      nav.dataset.built = '1';
    }
    $$('[data-view]').forEach((btn) => {
      const key = btn.dataset.view;
      const visible = can(key);
      btn.classList.toggle('hidden', !visible);
    });
    $('#sideRole').textContent = S.me.owner ? 'Owner Console' : `${S.me.role} Console`;
    $('#sideWho').textContent = `${S.me.owner ? 'Owner' : S.me.role} · 15m idle`;
    $('#storageState').textContent = `Members: ${S.members.length} · Storage connected`;
    $$('[data-view]').forEach((b) => b.classList.toggle('active', b.dataset.view === S.view));
  }

  function setView(view) {
    if (!can(view)) return toast('Aap ke role ko is section ki ijazat nahi.', 'err');
    S.view = view;
    S.q = '';
    render();
  }

  /* ─────────────────────────────── actions ───────────────────────────── */
  async function memberAction(email, op, extra = {}) {
    await api('/api/admin/member', { method: 'POST', body: { email, action: op, ...extra } });
    const MSG = {
      activate: 'Approved — ab sign in par AI khul jaye ga.',
      suspend: 'User block ho gaya.',
      delete: 'User remove kar diya.',
      reissue: 'Nayi access ID issue ho gayi.',
      verify: 'User OTP-verified mark ho gaya.',
      password: 'Password update ho gaya.',
      details: 'Contact details save ho gayi.',
    };
    toast(MSG[op] || 'Updated.', 'ok');
    await refresh();
  }

  function memberModal(email) {
    const m = S.members.find((x) => x.email === email);
    if (!m) return;
    openModal({
      title: `Edit user · ${m.email}`,
      wide: true,
      html: `<form id="memberForm" class="form-grid">
        <label class="field"><span class="lbl">Name</span><input name="name" value="${esc(m.name)}"></label>
        <label class="field"><span class="lbl">Plan</span><select name="plan">${['Founder', 'Starter', 'Basic', 'Power', 'Lifetime'].map((p) => `<option${m.plan === p ? ' selected' : ''}>${p}</option>`).join('')}</select></label>
        <label class="field"><span class="lbl">Phone</span><input name="phone" value="${esc(m.phone || '')}"></label>
        <label class="field"><span class="lbl">WhatsApp</span><input name="whatsapp" value="${esc(m.whatsapp || '')}"></label>
        <label class="field"><span class="lbl">Company</span><input name="company" value="${esc(m.company || '')}"></label>
        <label class="field"><span class="lbl">Role</span><select name="role">${['member', 'buyer', 'vendor', 'admin', 'staff'].map((r) => `<option${m.role === r ? ' selected' : ''}>${r}</option>`).join('')}</select></label>
        <label class="field full"><span class="lbl">Notes</span><textarea name="note">${esc(m.note || '')}</textarea></label>
        <label class="field full"><span class="lbl">New password (credentials reset — optional)</span><input name="password" type="password" placeholder="8+ characters, khali = purana password"></label>
        <label class="field full"><span class="lbl">Access ID / credentials</span><div class="quote-box mono">${esc(m.id)} · ${esc(m.email)} · ${esc(m.status)}${m.verified ? ' · OTP verified' : ''}<br>Last login: ${esc(dateTime(m.lastLogin))}</div></label>
      </form>`,
      saveLabel: 'Save user',
      onSave: async () => {
        const f = $('#memberForm');
        const data = Object.fromEntries([...new FormData(f).entries()]);
        const password = String(data.password || '').trim();
        delete data.password;
        await memberAction(m.email, 'details', data);
        if (password) await memberAction(m.email, 'password', { password });
        closeModal();
      },
    });
  }

  function otpModal(email) {
    const m = S.members.find((x) => x.email === email) || {};
    openModal({
      title: `Send OTP · ${m.email || email}`,
      html: `<form id="otpForm2" class="stack" style="gap:10px">
        <p class="small dim" style="margin:0">Code <b>${esc(m.email || email)}</b> par bheja jayega (email only).</p>
        <button class="btn btn-small btn-gold" type="submit">Send code</button>
      </form>
      <div id="otpModalResult" class="otp-result"></div>`,
      hideSave: true,
    });
    $('#otpForm2').addEventListener('submit', async (event) => {
      event.preventDefault();
      try {
        const out = await api('/api/admin/otp/send', { method: 'POST', body: { email: m.email || email } });
        $('#otpModalResult').innerHTML = `<div class="quote-box">
          <b>${esc(out.note || '')}</b>
          ${out.code ? `<div class="code-line" style="margin:8px 0">${esc(out.code)}</div>` : ''}
          <form id="otpVerify2" class="row" style="margin-top:10px;gap:8px"><input name="code" placeholder="6-digit code" style="flex:1" maxlength="6"><button class="btn btn-small" type="submit">Verify</button></form>
        </div>`;
        $('#otpVerify2').addEventListener('submit', async (e2) => {
          e2.preventDefault();
          const code = e2.target.querySelector('input').value.trim();
          try {
            await api('/api/admin/otp/check', { method: 'POST', body: { email: m.email || email, code } });
            toast('OTP verified — user ke contact card par OTP badge lag gaya.', 'ok');
            closeModal();
            await refresh();
          } catch (err) {
            toast(err.message, 'err');
          }
        });
      } catch (err) {
        toast(err.message, 'err');
      }
    });
  }

  async function orderAction(id, op) {
    try {
      const out = await api('/api/admin/order', { method: 'POST', body: { id, action: op } });
      const MSG = {
        verify: `Payment verified — licence ${out.order.licenseKey} ban gayi.`,
        deliver: 'Order delivered.',
        reject: 'Order reject ho gaya.',
        refund: 'Refund record ho gaya.',
        dispute: 'Dispute mark ho gaya.',
        delete: 'Order delete ho gaya.',
      };
      toast(MSG[op] || 'Updated.', 'ok');
      await refresh();
    } catch (err) {
      toast(err.message, 'err');
    }
  }

  function invoice(order) {
    const win = window.open('', '_blank', 'width=780,height=920');
    if (!win) return toast('Popup block hua — browser mein allow karein.', 'err');
    const rows = order.plan ? `<tr><td>${esc(order.plan)} plan — Seas AI</td><td style="text-align:right">${fmtMoney(order.amount, order.currency || 'USD')}</td></tr>` : '';
    win.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Invoice ${esc(order.invoiceNo || order.id)}</title>
      <style>body{font-family:system-ui,Segoe UI,sans-serif;padding:40px;color:#111}table{width:100%;border-collapse:collapse;margin-top:20px}td,th{padding:10px;border-bottom:1px solid #e5e7eb}h1{font-size:22px;margin:0}.muted{color:#6b7280}.mono{font-family:ui-monospace,monospace}</style></head><body>
      <table style="border:0"><tr><td style="border:0"><h1>SEAS AI</h1><p class="muted" style="margin:4px 0">Bukhari Brothers Tech Solutions<br>Pakistan · 0312-6417088</p></td>
      <td style="border:0;text-align:right"><b>Invoice</b><br><span class="mono">${esc(order.invoiceNo || order.id)}</span><br>${date(order.createdAt)}</td></tr></table>
      <p><b>Bill to:</b> ${esc(order.buyer || '—')}<br>${esc(order.buyerEmail || '')} ${esc(order.buyerPhone || '')}</p>
      <table><thead><tr><th style="text-align:left">Item</th><th style="text-align:right">Amount</th></tr></thead><tbody>${rows}</tbody></table>
      <p style="margin-top:14px"><b>Total:</b> ${fmtMoney(order.amount, order.currency || 'USD')} · Payment: ${esc(order.paymentStatus || 'pending')} (${esc(order.method || '—')})</p>
      ${order.licenseKey ? `<p>Licence key: <span class="mono">${esc(order.licenseKey)}</span></p>` : ''}
      <p class="muted" style="margin-top:40px;font-size:12px">Thank you for choosing Seas AI. Support: infobukharibrothertechsolution@gmail.com</p>
      <script>window.onload=()=>{window.print()}<\/script></body></html>`);
    win.document.close();
  }

  function batchFeesModal() {
    const bf = S.settings.batchFees || {};
    openModal({
      title: 'Manage batch fees',
      html: `<form id="batchForm" class="form-grid">
        <label class="field full"><span class="lbl">Title</span><input name="title" value="${esc(bf.title || 'Batch fee')}"></label>
        <label class="field"><span class="lbl">Amount</span><input name="amount" type="number" step="any" value="${num(bf.amount)}"></label>
        <label class="field"><span class="lbl">Currency</span><select name="currency">${['PKR', 'USD', 'INR', 'AED'].map((c) => `<option${(bf.currency || 'PKR') === c ? ' selected' : ''}>${c}</option>`).join('')}</select></label>
        <label class="field full"><span class="lbl">Note</span><textarea name="note">${esc(bf.note || '')}</textarea></label>
      </form>`,
      saveLabel: 'Save batch fees',
      onSave: async () => {
        const data = Object.fromEntries(new FormData($('#batchForm')).entries());
        data.amount = Number(data.amount) || 0;
        await api('/api/admin/settings', { method: 'POST', body: { batchFees: data } });
        toast('Batch fees saved.', 'ok');
        closeModal();
        await refresh();
      },
    });
  }

  function notifyModal(col, id) {
    const item = rowsOf(col).find((r) => r.id === id) || {};
    const to = item.user || item.contact || item.phone || item.email || '';
    openModal({
      title: 'Send notification',
      html: `<form id="notifyForm" class="form-grid">
        <label class="field full"><span class="lbl">To (email or WhatsApp)</span><input name="to" value="${esc(to)}"></label>
        <label class="field full"><span class="lbl">Subject</span><input name="subject" value="Seas AI payout update"></label>
        <label class="field full"><span class="lbl">Message</span><textarea name="message">Assalam o Alaikum, aap ke payout account ki details verify kar li gayi hain.</textarea></label>
      </form>`,
      saveLabel: 'Send',
      onSave: async () => {
        const data = Object.fromEntries(new FormData($('#notifyForm')).entries());
        const out = await api('/api/admin/notify', { method: 'POST', body: data });
        if (out.mailed) toast('Email bhej di gayi.', 'ok');
        else if (out.waLink) {
          window.open(out.waLink, '_blank', 'noopener');
          toast('WhatsApp link khula — message bhej dein.', 'ok');
        } else toast('Notification record ho gayi (email provider set nahi).', 'ok');
        closeModal();
        await refresh();
      },
    });
  }

  function ticketReply(id) {
    const t = rowsOf('tickets').find((r) => r.id === id);
    if (!t) return;
    openModal({
      title: `Reply · ${t.subject || t.id}`,
      html: `<div class="quote-box" style="margin-bottom:12px">${esc(t.message || '')}</div>
        <form id="replyForm" class="stack"><label class="field"><span class="lbl">Reply</span><textarea name="reply" rows="4"></textarea></label></form>`,
      saveLabel: 'Send reply',
      onSave: async () => {
        const reply = String(new FormData($('#replyForm')).get('reply') || '').trim();
        if (!reply) throw new Error('Reply likhein.');
        const stamp = `[${new Date().toISOString().slice(0, 16).replace('T', ' ')}] ${S.me.actor}: ${reply}`;
        await save('tickets', { ...t, thread: `${t.thread || ''}\n${stamp}`.trim(), status: 'pending' });
        const to = t.contact || '';
        if (to && (t.channel === 'email' || t.channel === 'whatsapp')) {
          try {
            const out = await api('/api/admin/notify', { method: 'POST', body: { to, subject: `Re: ${t.subject || 'Seas AI support'}`, message: reply } });
            if (out.waLink) window.open(out.waLink, '_blank', 'noopener');
          } catch {
            /* reply is saved even if delivery fails */
          }
        }
        closeModal();
        toast('Reply save ho gaya.', 'ok');
      },
    });
  }

  function renameFile(id) {
    const f = S.files.find((x) => x.id === id);
    if (!f) return;
    openModal({
      title: 'Rename / edit file',
      html: `<form id="fileMeta" class="form-grid">
        <label class="field full"><span class="lbl">Name</span><input name="name" value="${esc(f.name)}"></label>
        <label class="field"><span class="lbl">Folder</span><input name="folder" value="${esc(f.folder || '')}"></label>
        <label class="field"><span class="lbl">Version</span><input name="version" value="${esc(f.version || '')}"></label>
        <label class="field"><span class="lbl">Platform</span><input name="platform" value="${esc(f.platform || '')}"></label>
        <label class="field full"><span class="row" style="gap:8px"><input type="checkbox" name="public" ${f.public !== false ? 'checked' : ''}> <span>Website par publish</span></span></label>
      </form>`,
      saveLabel: 'Save file',
      onSave: async () => {
        const data = Object.fromEntries(new FormData($('#fileMeta')).entries());
        data.public = $('#fileMeta').querySelector('[name="public"]').checked;
        await api('/api/admin/file', { method: 'POST', body: { id, ...data } });
        toast('File update ho gayi.', 'ok');
        closeModal();
        await refresh();
      },
    });
  }

  function printReportCsv() {
    const orders = rowsOf('orders').filter((o) => String(o.createdAt || '').slice(0, 7) === S.reportMonth);
    const lines = [['Invoice', 'Buyer', 'Email', 'Plan', 'Amount', 'Currency', 'Payment', 'Date']]
      .concat(orders.map((o) => [o.invoiceNo || o.id, o.buyer || '', o.buyerEmail || '', o.plan || '', o.amount || 0, o.currency || 'USD', o.paymentStatus || 'pending', String(o.createdAt || '').slice(0, 10)]))
      .map((row) => row.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const url = URL.createObjectURL(new Blob([lines], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `seas-sales-${S.reportMonth}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast('CSV download ho gayi.', 'ok');
  }

  /* ─────────────────────────────── wiring ─────────────────────────────── */
  async function unlock(event) {
    event.preventDefault();
    const host = $('#lockAlert');
    const btn = $('#lockBtn');
    host.classList.add('hidden');
    btn.disabled = true;
    btn.textContent = 'Checking…';
    try {
      await api('/api/admin/login', { method: 'POST', body: { username: $('#lockUser').value, password: $('#lockPass').value } });
      $('#lockPass').value = '';
      await openConsole();
    } catch (err) {
      host.className = 'alert error';
      host.textContent = err.message;
      host.classList.remove('hidden');
      btn.disabled = false;
      btn.textContent = 'Unlock console';
    }
  }

  /* ── admin session guards: 15 min idle + single console tab ─────────── */
  const IDLE_MS = 15 * 60 * 1000;
  const TAB_KEY = 'seas.admin.tab';
  const TAB_TTL = 12000;
  let idleTimer = null;
  let beatTimer = null;
  let guardOn = false;
  let tabId = `${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;

  function readTab() {
    try {
      return JSON.parse(localStorage.getItem(TAB_KEY) || 'null');
    } catch {
      return null;
    }
  }
  function writeTab() {
    try {
      localStorage.setItem(TAB_KEY, JSON.stringify({ id: tabId, beat: Date.now() }));
    } catch {
      /* storage blocked */
    }
  }
  function releaseTab() {
    const t = readTab();
    if (t && t.id === tabId) {
      try {
        localStorage.removeItem(TAB_KEY);
      } catch {
        /* ignore */
      }
    }
  }
  function otherTabActive() {
    const t = readTab();
    return Boolean(t && t.id !== tabId && Date.now() - num(t.beat) < TAB_TTL);
  }
  function showTabGuard() {
    const g = $('#tabGuard');
    if (g) g.classList.remove('hidden');
  }
  function hideTabGuard() {
    const g = $('#tabGuard');
    if (g) g.classList.add('hidden');
  }
  function bumpIdle() {
    if (!guardOn) return;
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => autoSignOut('15 minute tak koi activity nahi hui — security ke liye console sign out ho gaya. Dobara sign in karein.'), IDLE_MS);
  }
  function startGuards() {
    stopGuards();
    guardOn = true;
    writeTab();
    beatTimer = setInterval(writeTab, 4000);
    bumpIdle();
  }
  function stopGuards() {
    clearTimeout(idleTimer);
    clearInterval(beatTimer);
    idleTimer = null;
    beatTimer = null;
    guardOn = false;
  }
  async function autoSignOut(message) {
    stopGuards();
    releaseTab();
    try {
      await api('/api/admin/logout', { method: 'POST', body: {} });
    } catch {
      /* session already gone */
    }
    lockConsole();
    const host = $('#lockAlert');
    if (host) {
      host.className = 'alert error';
      host.textContent = message;
      host.classList.remove('hidden');
    }
  }

  async function openConsole() {
    if (otherTabActive()) {
      showTabGuard();
      return;
    }
    hideTabGuard();
    $('#lockScreen').classList.add('hidden');
    $('#console').classList.remove('hidden');
    startGuards();
    await refresh();
    const first = ALL_PERMS.find((p) => p === S.view && can(p)) || 'dashboard';
    if (!can(S.view)) setView(first);
  }

  function lockConsole() {
    stopGuards();
    releaseTab();
    $('#console').classList.add('hidden');
    $('#lockScreen').classList.remove('hidden');
    const btn = $('#lockBtn');
    if (btn) {
      btn.disabled = false;
      btn.textContent = 'Unlock console';
    }
  }

  document.addEventListener('DOMContentLoaded', async () => {
    $$('[data-eye]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const input = document.getElementById(btn.dataset.eye);
        if (!input) return;
        const show = input.type === 'password';
        input.type = show ? 'text' : 'password';
        btn.innerHTML = show ? '<i class="fa-solid fa-eye-slash"></i>' : '<i class="fa-solid fa-eye"></i>';
      });
    });

    $('#lockForm').addEventListener('submit', unlock);
    $('#modalClose').addEventListener('click', closeModal);
    $('#modalCancel').addEventListener('click', closeModal);
    $('#modalBack').addEventListener('click', (event) => {
      if (event.target.id === 'modalBack') closeModal();
    });
    $('#modalSave').addEventListener('click', async () => {
      if (!modalOnSave) return;
      const btn = $('#modalSave');
      btn.disabled = true;
      try {
        await modalOnSave();
      } catch (err) {
        if (err.status === 401) return lockConsole();
        toast(err.message, 'err');
      } finally {
        btn.disabled = false;
      }
    });

    $('#adminSignOut').addEventListener('click', async () => {
      try {
        await api('/api/admin/logout', { method: 'POST', body: {} });
      } catch {
        /* session already gone */
      }
      lockConsole();
    });

    $('#exportBtn').addEventListener('click', () => {
      window.open('/api/admin/export', '_blank');
      toast('Export shuru — JSON download hogi.', 'ok');
    });
    $('#batchBtn').addEventListener('click', batchFeesModal);

    /* clicks: navigation, rows, member/order/file actions */
    document.addEventListener('click', async (event) => {
      const nav = event.target.closest('[data-view]');
      if (nav) {
        event.preventDefault();
        setView(nav.dataset.view);
        return;
      }
      const add = event.target.closest('[data-new]');
      if (add) {
        openResourceForm(add.dataset.new);
        return;
      }
      const edit = event.target.closest('[data-edit]');
      if (edit) {
        const key = edit.dataset.edit;
        const item = rowsOf(key).find((r) => r.id === edit.dataset.id);
        if (item) openResourceForm(key, item);
        return;
      }
      const del = event.target.closest('[data-del]');
      if (del && confirm('Yeh record delete karna hai?')) {
        try {
          await remove(del.dataset.del, del.dataset.id);
          toast('Deleted.', 'ok');
        } catch (err) {
          toast(err.message, 'err');
        }
        return;
      }
      const set = event.target.closest('[data-set]');
      if (set) {
        const key = set.dataset.set;
        const item = rowsOf(key).find((r) => r.id === set.dataset.id);
        if (item) {
          try {
            await save(key, { ...item, [set.dataset.field]: set.dataset.value });
            toast('Updated.', 'ok');
          } catch (err) {
            toast(err.message, 'err');
          }
        }
        return;
      }
      const toggle = event.target.closest('[data-toggle]');
      if (toggle) {
        const key = toggle.dataset.toggle;
        const item = rowsOf(key).find((r) => r.id === toggle.dataset.id);
        if (item) {
          try {
            await save(key, { ...item, [toggle.dataset.field]: !item[toggle.dataset.field] });
            toast('Updated.', 'ok');
          } catch (err) {
            toast(err.message, 'err');
          }
        }
        return;
      }
      const act = event.target.closest('[data-act]');
      if (!act) return;
      const { act: name, id, op, col } = act.dataset;
      try {
        if (name === 'member') await memberAction(id, op);
        else if (name === 'member-edit') memberModal(id);
        else if (name === 'member-otp') otpModal(id);
        else if (name === 'order') await orderAction(id, op);
        else if (name === 'invoice') invoice(rowsOf('orders').find((o) => o.id === id));
        else if (name === 'notify') notifyModal(col || 'payouts', id);
        else if (name === 'ticket-reply') ticketReply(id);
        else if (name === 'file') {
          const file = S.files.find((f) => f.id === id);
          if (!file) return;
          if (op === 'pub') {
            await api('/api/admin/file', { method: 'POST', body: { id, public: file.public === false } });
            await refresh();
            toast(file.public === false ? 'File website par publish ho gayi.' : 'File private ho gayi.', 'ok');
          } else if (op === 'rename') renameFile(id);
          else if (op === 'del' && confirm('File delete karni hai?')) {
            await api('/api/admin/file/delete', { method: 'POST', body: { id } });
            await refresh();
            toast('File delete ho gayi.', 'ok');
          }
        } else if (name === 'refresh-storage') {
          const out = await api('/api/admin/file/refresh', { method: 'POST', body: {} });
          toast(`Storage refreshed — ${out.files} files, ${bytes(out.bytes)}.`, 'ok');
          await refresh();
        } else if (name === 'batch') batchFeesModal();
        else if (name === 'report-csv') printReportCsv();
      } catch (err) {
        if (err.status === 401) return lockConsole();
        toast(err.message, 'err');
      }
    });

    document.addEventListener('input', (event) => {
      if (event.target.id !== 'searchBox') return;
      S.q = event.target.value;
      S.focusSearch = true;
      render();
    });

    document.addEventListener('change', (event) => {
      if (event.target.id === 'userFilter') {
        S.userFilter = event.target.value;
        render();
      }
      if (event.target.id === 'reportMonth') {
        S.reportMonth = event.target.value;
        render();
      }
      if (event.target.id === 'otpMember') {
        /* email-only OTP: nothing to prefill */
      }
    });

    document.addEventListener('submit', async (event) => {
      const form = event.target;
      event.preventDefault();
      try {
        if (form.id === 'otpForm') {
          const data = Object.fromEntries(new FormData(form).entries());
          const out = await api('/api/admin/otp/send', { method: 'POST', body: { email: data.email } });
          S.otp = out;
          $('#otpResult').innerHTML = otpResultHtml();
          toast(out.note || 'OTP ready.', 'ok');
        } else if (form.id === 'otpForm2') {
          /* handled after render */
        } else if (form.id === 'settingsForm') {
          const data = Object.fromEntries(new FormData(form).entries());
          await api('/api/admin/settings', {
            method: 'POST',
            body: { aiUrl: data.aiUrl, support: { whatsapp: data.wa, email: data.email, site: data.site, calls: String(data.calls || '').split(',').map((s) => s.trim()).filter(Boolean) } },
          });
          toast('Settings saved.', 'ok');
          await refresh();
        } else if (form.id === 'pricingForm') {
          const data = Object.fromEntries(new FormData(form).entries());
          const rates = {};
          String(data.rates || '')
            .split('\n')
            .forEach((line) => {
              const [code, rate] = line.split('=');
              if (code && rate && String(code).trim().length === 3) rates[String(code).trim().toUpperCase()] = Number(rate);
            });
          await api('/api/admin/settings', {
            method: 'POST',
            body: { pricing: { starter: data.starter, basic: data.basic, power: data.power, lifetime: data.lifetime }, rates },
          });
          toast('Pricing aur rates live ho gaye.', 'ok');
          await refresh();
        } else if (form.id === 'homeStatsForm') {
          const data = Object.fromEntries(new FormData(form).entries());
          const homeStats = [0, 1, 2, 3].map((i) => ({ label: data[`stat-label-${i}`] || '', value: data[`stat-value-${i}`] || '', note: '' })).filter((s) => s.label || s.value);
          await api('/api/admin/settings', { method: 'POST', body: { homeStats } });
          toast('Homepage cards save ho gaye.', 'ok');
          await refresh();
        } else if (form.id === 'fileForm') {
          const input = $('#fileInput');
          if (!input.files || !input.files[0]) throw new Error('Pehle file choose karein.');
          const data = Object.fromEntries(new FormData(form).entries());
          const meta = await uploadFile(input.files[0], {
            name: data.name || input.files[0].name,
            folder: data.folder,
            platform: data.platform,
            version: data.version,
            notes: data.notes,
            public: form.querySelector('[name="public"]').checked,
          });
          toast(`${meta.name} upload ho gayi — website par live.`, 'ok');
          await refresh();
        } else if (form.id === 'otpCheck') {
          const code = new FormData(form).get('code');
          const member = $('#otpMember').value;
          await api('/api/admin/otp/check', { method: 'POST', body: { email: member, code } });
          S.otp = null;
          toast('OTP verify ho gaya.', 'ok');
          await refresh();
        } else if (form.id === 'credsForm') {
          await api('/api/admin/creds', {
            method: 'POST',
            body: { code: $('#credCode').value.trim(), username: $('#credUser').value.trim(), password: $('#credPass').value },
          });
          toast('Credentials update ho gayi — dobara sign in karein.', 'ok');
          lockConsole();
        }
      } catch (err) {
        if (err.status === 401) return lockConsole();
        toast(err.message, 'err');
      }
    });

    document.addEventListener('click', async (event) => {
      const sw = event.target.closest('#signupSwitch');
      if (sw) {
        const next = !sw.classList.contains('on');
        try {
          await api('/api/admin/settings', { method: 'POST', body: { signupOpen: next } });
          sw.classList.toggle('on', next);
          toast(next ? 'Sign-up open.' : 'Sign-up closed.', 'ok');
        } catch (err) {
          toast(err.message, 'err');
        }
        return;
      }
      if (event.target.id !== 'sendOtp') return;
      (async () => {
        const btn = $('#sendOtp');
        btn.disabled = true;
        try {
          const out = await api('/api/admin/otp', { method: 'POST', body: {} });
          $('#otpState').textContent = `Code bheja gaya ${out.sentTo} par · 10 min`;
          toast('6-digit code email par bhej diya.', 'ok');
        } catch (err) {
          toast(err.message, 'err');
        } finally {
          btn.disabled = false;
        }
      })();
    });

    ['pointerdown', 'keydown', 'touchstart', 'wheel'].forEach((type) => {
      document.addEventListener(type, bumpIdle, { passive: true });
    });

    window.addEventListener('storage', (event) => {
      if (event.key !== TAB_KEY) return;
      const t = readTab();
      if (guardOn && t && t.id !== tabId) {
        lockConsole();
        showTabGuard();
      }
    });

    const takeover = $('#tabTakeover');
    if (takeover) {
      takeover.addEventListener('click', async () => {
        tabId = `${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
        writeTab();
        hideTabGuard();
        await openConsole();
      });
    }

    // Duplicate tab: never auto-open the console in a second tab.
    if (otherTabActive()) {
      lockConsole();
      showTabGuard();
      return;
    }

    try {
      await api('/api/admin/session');
      await openConsole();
    } catch {
      lockConsole();
    }
  });
})();
