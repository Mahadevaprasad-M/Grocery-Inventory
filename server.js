// server.js  —  StockLedger Grocery backend
// Zero dependencies. Run with:  node server.js
// Serves the site on http://localhost:3000  and persists to data/db.json

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const ROOT = path.resolve(__dirname);
const DB_PATH = path.join(ROOT, 'data', 'db.json');
const MAX_BODY = 1024 * 1024; // 1 MB max request body

// ----------------------------------------------------------------
// MIME types for static files
// ----------------------------------------------------------------
const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.gif': 'image/gif',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
    '.webp': 'image/webp',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2',
    '.ttf': 'font/ttf',
};

// ----------------------------------------------------------------
// Sessions  —  in-memory. Restarting the server just logs users out.
// ----------------------------------------------------------------
const sessions = new Map(); // token -> { userId, username, name, role, createdAt }

// ----------------------------------------------------------------
// Load & save database
// ----------------------------------------------------------------
function readDB() {
    return JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
}

function writeDB() {
    const tmp = DB_PATH + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(db, null, 2), 'utf8');
    fs.renameSync(tmp, DB_PATH);
}

let db;
try {
    db = readDB();
} catch (err) {
    console.error('\n[FATAL] Could not read data/db.json: ' + err.message);
    console.error('Make sure the file data/db.json exists (paste the seed file again).\n');
    process.exit(1);
}

// ----------------------------------------------------------------
// Small helpers
// ----------------------------------------------------------------
function json(res, status, body) {
    const data = JSON.stringify(body);
    res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
    });
    res.end(data);
}

function readBody(req) {
    return new Promise((resolve, reject) => {
        let size = 0;
        const chunks = [];
        req.on('data', (c) => {
            size += c.length;
            if (size > MAX_BODY) {
                reject(new Error('Request body too large'));
                req.destroy();
                return;
            }
            chunks.push(c);
        });
        req.on('end', () => {
            const s = Buffer.concat(chunks).toString('utf8');
            if (!s) return resolve({});
            try {
                resolve(JSON.parse(s));
            } catch (e) {
                reject(new Error('Invalid JSON in request body'));
            }
        });
        req.on('error', reject);
    });
}

function authUser(req) {
    const h = req.headers['authorization'] || '';
    const token = h.startsWith('Bearer ') ? h.slice(7) : '';
    return sessions.get(token) || null;
}

function requireAuth(req, res) {
    const u = authUser(req);
    if (!u) {
        json(res, 401, { error: 'Please sign in first' });
        return null;
    }
    return u;
}

function requireAdmin(req, res) {
    const u = requireAuth(req, res);
    if (!u) return null;
    if (u.role !== 'admin') {
        json(res, 403, { error: 'Only the shop owner can do this' });
        return null;
    }
    return u;
}

// ----------------------------------------------------------------
// Product validation
// ----------------------------------------------------------------
const UNITS = ['kg', 'g', 'L', 'ml', 'pcs', 'packet', 'bottle', 'dozen'];

function normaliseProduct(body, existing) {
    const name = String(body.name || '').trim();
    const sku = String(body.sku || '').trim().toUpperCase();

    if (!name) return 'Product name is required';
    if (!sku) return 'SKU is required';

    const cat = db.categories.find((c) => c.id === Number(body.categoryId));
    if (!cat) return 'Choose a valid category';

    const unit = String(body.unit || '');
    if (!UNITS.includes(unit)) return 'Choose a valid unit';

    const costPrice = Number(body.costPrice);
    const price = Number(body.price);
    if (!isFinite(costPrice) || costPrice < 0) return 'Cost price must be a non-negative number';
    if (!isFinite(price) || price < 0) return 'Selling price must be a non-negative number';

    const qty = parseInt(body.qty, 10);
    const minQty = parseInt(body.minQty, 10);
    if (!Number.isInteger(qty) || qty < 0) return 'Quantity must be a non-negative whole number';
    if (!Number.isInteger(minQty) || minQty < 0) return 'Minimum quantity must be a non-negative whole number';

    let expiry = body.expiry ? String(body.expiry).slice(0, 10) : null;
    if (expiry && !/^\d{4}-\d{2}-\d{2}$/.test(expiry)) return 'Expiry must be in YYYY-MM-DD format';

    let supplierId = body.supplierId ? Number(body.supplierId) : null;
    if (supplierId !== null && !db.suppliers.find((s) => s.id === supplierId)) supplierId = null;

    // SKU must be unique among active products (excluding self on edit)
    const dup = db.products.find(
        (x) => x.sku === sku && x.active !== false && (!existing || x.id !== existing.id)
    );
    if (dup) return 'Another product already uses SKU ' + sku;

    return {
        name,
        sku,
        categoryId: cat.id,
        unit,
        costPrice,
        price,
        qty,
        minQty,
        expiry,
        supplierId,
        active: existing ? existing.active : true,
    };
}

// ----------------------------------------------------------------
// Route handlers
// ----------------------------------------------------------------
function handleData(req, res) {
    // Public read. Never leaks passwords.
    const users = db.users.map((u) => ({
        id: u.id,
        username: u.username,
        name: u.name,
        role: u.role,
    }));
    json(res, 200, {
        settings: db.settings,
        categories: db.categories,
        suppliers: db.suppliers,
        products: db.products,
        purchases: db.purchases,
        sales: db.sales,
        counters: db.counters,
        users,
    });
}

function handleLogin(req, res, body) {
    const username = String(body.username || '').trim();
    const password = String(body.password || '');
    const user = db.users.find((u) => u.username === username && u.password === password);
    if (!user) return json(res, 401, { error: 'Username or password is incorrect' });

    const token = crypto.randomBytes(24).toString('hex');
    sessions.set(token, {
        userId: user.id,
        username: user.username,
        name: user.name,
        role: user.role,
        createdAt: Date.now(),
    });

    json(res, 200, {
        token,
        user: { id: user.id, username: user.username, name: user.name, role: user.role },
    });
}

function handleAddProduct(req, res, body) {
    const u = requireAdmin(req, res);
    if (!u) return;
    const p = normaliseProduct(body, null);
    if (typeof p === 'string') return json(res, 400, { error: p });
    p.id = db.counters.product++;
    db.products.push(p);
    writeDB();
    json(res, 201, { product: p });
}

function handleUpdateProduct(req, res, id, body) {
    const u = requireAdmin(req, res);
    if (!u) return;
    const p = db.products.find((x) => x.id === id && x.active !== false);
    if (!p) return json(res, 404, { error: 'Product not found' });
    const norm = normaliseProduct(body, p);
    if (typeof norm === 'string') return json(res, 400, { error: norm });
    Object.assign(p, norm);
    writeDB();
    json(res, 200, { product: p });
}

function handleDeleteProduct(req, res, id) {
    const u = requireAdmin(req, res);
    if (!u) return;
    const p = db.products.find((x) => x.id === id && x.active !== false);
    if (!p) return json(res, 404, { error: 'Product not found' });
    p.active = false; // soft delete — old sales still reference it
    writeDB();
    json(res, 200, { ok: true });
}

// ----------------------------------------------------------------
// Sales / checkout
// ----------------------------------------------------------------
function handleSale(req, res, body) {
    const u = requireAuth(req, res);
    if (!u) return;

    const items = Array.isArray(body.items) ? body.items : null;
    if (!items || !items.length) {
        return json(res, 400, { error: 'Add at least one item to the bill' });
    }

    // First pass: validate each line against current stock
    const errors = [];
    const lines = [];
    for (const raw of items) {
        const productId = Number(raw.productId);
        const qty = parseInt(raw.qty, 10);
        const p = db.products.find((x) => x.id === productId && x.active !== false);
        if (!p) {
            errors.push('Product #' + productId + ' no longer exists');
            continue;
        }
        if (!Number.isInteger(qty) || qty <= 0) {
            errors.push('Invalid quantity for ' + p.name);
            continue;
        }
        if (qty > p.qty) {
            errors.push(p.name + ' only has ' + p.qty + ' in stock (you asked for ' + qty + ')');
            continue;
        }
        lines.push({ product: p, qty });
    }
    if (errors.length) return json(res, 400, { error: errors.join('. ') });

    // Merge duplicates (same product added twice)
    const merged = new Map();
    for (const l of lines) {
        const cur = merged.get(l.product.id);
        if (cur) {
            if (cur.qty + l.qty > l.product.qty) {
                return json(res, 400, {
                    error: l.product.name + ' only has ' + l.product.qty + ' in stock',
                });
            }
            cur.qty += l.qty;
        } else {
            merged.set(l.product.id, { product: l.product, qty: l.qty });
        }
    }

    // Build sale lines and totals
    const saleItems = [];
    let subtotal = 0;
    let cost = 0;
    for (const { product, qty } of merged.values()) {
        subtotal += qty * product.price;
        cost += qty * product.costPrice;
        saleItems.push({
            productId: product.id,
            name: product.name,
            qty,
            price: product.price,
            cost: product.costPrice,
        });
    }

    let discount = Number(body.discount) || 0;
    if (discount < 0) discount = 0;
    if (discount > subtotal) {
        return json(res, 400, { error: 'Discount cannot be greater than the subtotal' });
    }
    const total = subtotal - discount;
    const profit = subtotal - cost - discount;

    // Apply stock changes only after everything is validated
    for (const { product, qty } of merged.values()) {
        product.qty -= qty;
    }

    const sale = {
        id: db.counters.sale++,
        invoiceNo: 'INV-' + db.counters.invoice++,
        date: new Date().toISOString(),
        customer: String(body.customer || '').trim() || 'Walk-in',
        paymentMode: ['Cash', 'UPI', 'Card'].includes(body.paymentMode) ? body.paymentMode : 'Cash',
        items: saleItems,
        subtotal,
        discount,
        total,
        profit,
        userId: u.userId,
    };
    db.sales.push(sale);
    writeDB();

    json(res, 201, { sale });
}

// ----------------------------------------------------------------
// Stock-in purchase
// ----------------------------------------------------------------
function handlePurchase(req, res, body) {
    const u = requireAdmin(req, res);
    if (!u) return;

    const supplierId = Number(body.supplierId);
    if (!db.suppliers.find((s) => s.id === supplierId)) {
        return json(res, 400, { error: 'Choose a valid supplier' });
    }

    const rawItems = Array.isArray(body.items) ? body.items : [];
    if (!rawItems.length) {
        return json(res, 400, { error: 'Add at least one product to the purchase' });
    }

    const errors = [];
    const lines = [];
    for (const raw of rawItems) {
        const productId = Number(raw.productId);
        const qty = parseInt(raw.qty, 10);
        const cost = Number(raw.cost);
        const p = db.products.find((x) => x.id === productId && x.active !== false);
        if (!p) {
            errors.push('Product #' + productId + ' not found');
            continue;
        }
        if (!Number.isInteger(qty) || qty <= 0) {
            errors.push('Invalid quantity for ' + p.name);
            continue;
        }
        if (!isFinite(cost) || cost < 0) {
            errors.push('Invalid cost price for ' + p.name);
            continue;
        }
        lines.push({ product: p, qty, cost });
    }
    if (errors.length) return json(res, 400, { error: errors.join('. ') });

    let total = 0;
    for (const l of lines) {
        l.product.qty += l.qty;
        l.product.costPrice = l.cost; // latest purchase price becomes the current cost
        total += l.qty * l.cost;
    }

    const purchase = {
        id: db.counters.purchase++,
        date: new Date().toISOString(),
        supplierId,
        items: lines.map((l) => ({ productId: l.product.id, qty: l.qty, cost: l.cost })),
        total,
        userId: u.userId,
    };
    db.purchases.push(purchase);
    writeDB();

    json(res, 201, { purchase });
}

// ----------------------------------------------------------------
// Shop settings
// ----------------------------------------------------------------
function handleSettings(req, res, body) {
    const u = requireAdmin(req, res);
    if (!u) return;

    const s = db.settings;
    if (body.shopName !== undefined) s.shopName = String(body.shopName).trim() || s.shopName;
    if (body.address !== undefined) s.address = String(body.address).trim();
    if (body.phone !== undefined) s.phone = String(body.phone).trim();

    if (body.expiryAlertDays !== undefined) {
        const d = parseInt(body.expiryAlertDays, 10);
        if (Number.isInteger(d) && d >= 0 && d <= 90) s.expiryAlertDays = d;
    }
    if (body.lowStockBuffer !== undefined) {
        const d = parseInt(body.lowStockBuffer, 10);
        if (Number.isInteger(d) && d >= 0 && d <= 100) s.lowStockBuffer = d;
    }

    writeDB();
    json(res, 200, { settings: s });
}

// ----------------------------------------------------------------
// Static file serving (index.html, css/*, js/*)
// ----------------------------------------------------------------
function notFound(res) {
    json(res, 404, { error: 'Not found' });
}

function serveStatic(req, res, pathname) {
    const rel = pathname === '/' ? '/index.html' : pathname;

    // Block server-only paths from being fetched by the browser
    if (rel.startsWith('/data/') || rel === '/server.js' || rel.startsWith('/.')) {
        return notFound(res);
    }

    const full = path.resolve(ROOT, '.' + rel);
    if (full !== ROOT && !full.startsWith(ROOT + path.sep)) {
        return notFound(res);
    }

    fs.stat(full, (err, st) => {
        if (err || !st.isFile()) return notFound(res);
        const ext = path.extname(full).toLowerCase();
        const headers = { 'Content-Type': MIME[ext] || 'application/octet-stream' };
        if (ext === '.html' || ext === '.css' || ext === '.js') {
            headers['Cache-Control'] = 'no-cache';
        }
        res.writeHead(200, headers);
        fs.createReadStream(full).pipe(res);
    });
}

// ----------------------------------------------------------------
// HTTP server
// ----------------------------------------------------------------
const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const pathname = decodeURIComponent(url.pathname);
    const method = req.method;

    // Simple CORS (helps if you demo from a different port later)
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (method === 'OPTIONS') {
        res.writeHead(204);
        return res.end();
    }

    try {
        // --- API ---
        if (pathname === '/api/data' && method === 'GET') {
            return handleData(req, res);
        }
        if (pathname === '/api/login' && method === 'POST') {
            return handleLogin(req, res, await readBody(req));
        }
        if (pathname === '/api/products' && method === 'POST') {
            return handleAddProduct(req, res, await readBody(req));
        }
        const mProd = pathname.match(/^\/api\/products\/(\d+)$/);
        if (mProd && method === 'PUT') {
            return handleUpdateProduct(req, res, Number(mProd[1]), await readBody(req));
        }
        if (mProd && method === 'DELETE') {
            return handleDeleteProduct(req, res, Number(mProd[1]));
        }
        if (pathname === '/api/purchases' && method === 'POST') {
            return handlePurchase(req, res, await readBody(req));
        }
        if (pathname === '/api/sales' && method === 'POST') {
            return handleSale(req, res, await readBody(req));
        }
        if (pathname === '/api/settings' && method === 'PUT') {
            return handleSettings(req, res, await readBody(req));
        }

        if (pathname.startsWith('/api/')) {
            return json(res, 404, { error: 'Unknown API route' });
        }

        // --- Static ---
        return serveStatic(req, res, pathname);
    } catch (err) {
        console.error('[ERROR]', err.message);
        json(res, 500, { error: err.message || 'Server error' });
    }
});

server.listen(PORT, () => {
    console.log('===========================================');
    console.log('  StockLedger Grocery  —  server running');
    console.log('  Local:   http://localhost:' + PORT);
    console.log('');
    console.log('  Login:   admin / admin123   (shop owner)');
    console.log('           staff / staff123   (billing staff)');
    console.log('');
    console.log('  Tunnel:  cloudflared tunnel --url http://localhost:' + PORT);
    console.log('===========================================');
});