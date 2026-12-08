/* ============================================================
   app.js — boot, router, login, nav, toast, modal, shared helpers
   Registers built-in views: alerts, settings.
   Loaded after api.js. Views dashboard/inventory/billing/reports
   register themselves in their own files.
   ============================================================ */
(function () {
    'use strict';

    window.Views = window.Views || {};

    // ---------------------------------------------------------------
    // State
    // ---------------------------------------------------------------
    var state = {
        user: null,       // { id, username, name, role }
        view: 'dashboard'
    };

    // ---------------------------------------------------------------
    // DOM + storage helpers
    // ---------------------------------------------------------------
    var $ = function (sel, root) { return (root || document).querySelector(sel); };
    var $$ = function (sel, root) {
        return Array.prototype.slice.call((root || document).querySelectorAll(sel));
    };

    function saveUser(u) {
        try { sessionStorage.setItem('sl_user', JSON.stringify(u)); } catch (e) { }
    }
    function readUser() {
        try { return JSON.parse(sessionStorage.getItem('sl_user') || 'null'); }
        catch (e) { return null; }
    }
    function clearUser() {
        try { sessionStorage.removeItem('sl_user'); } catch (e) { }
    }

    // ---------------------------------------------------------------
    // Display helpers
    // ---------------------------------------------------------------
    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }

    function money(n) {
        var num = Number(n);
        if (!isFinite(num)) num = 0;
        return '₹' + num.toLocaleString('en-IN', { maximumFractionDigits: 2 });
    }

    function pad2(n) { return n < 10 ? '0' + n : String(n); }

    // LOCAL date key — intentionally not toISOString() (which is UTC and wrong for IST)
    function dayKey(input) {
        var d = input instanceof Date ? input : new Date(input);
        if (isNaN(d.getTime())) return '';
        return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
    }

    function formatDate(input) {
        var d = input instanceof Date ? input : new Date(input);
        if (isNaN(d.getTime())) return '';
        return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    }

    function formatDateTime(input) {
        var d = input instanceof Date ? input : new Date(input);
        if (isNaN(d.getTime())) return '';
        return d.toLocaleString('en-IN', {
            day: '2-digit', month: 'short', year: 'numeric',
            hour: '2-digit', minute: '2-digit'
        });
    }

    function formatWeekday(input) {
        var d = input instanceof Date ? input : new Date(input);
        if (isNaN(d.getTime())) return '';
        return d.toLocaleDateString('en-IN', { weekday: 'short' });
    }

    function daysUntil(dateStr) {
        if (!dateStr) return null;
        var today = new Date(); today.setHours(0, 0, 0, 0);
        var d = new Date(dateStr + 'T00:00:00');
        if (isNaN(d.getTime())) return null;
        d.setHours(0, 0, 0, 0);
        return Math.round((d - today) / 86400000);
    }

    // ---------------------------------------------------------------
    // Product classification
    // ---------------------------------------------------------------
    function activeProducts() { return API.products(); }

    function isOut(p) { return p.qty <= 0; }
    function isLow(p) { return p.qty > 0 && p.qty <= p.minQty; }

    function isExpired(p) {
        if (!p.expiry) return false;
        var d = daysUntil(p.expiry);
        return d !== null && d < 0;
    }

    function isExpiring(p) {
        if (!p.expiry) return false;
        var d = daysUntil(p.expiry);
        if (d === null || d < 0) return false;
        var s = (API.data && API.data.settings) || {};
        var win = s.expiryAlertDays != null ? s.expiryAlertDays : 7;
        return d <= win;
    }

    // Priority for a single status pill: out > low > expired > expiring > ok
    function status(p) {
        if (isOut(p)) return { key: 'out', label: 'Out of stock' };
        if (isLow(p)) return { key: 'low', label: 'Low stock' };
        if (isExpired(p)) return { key: 'exp', label: 'Expired' };
        if (isExpiring(p)) return { key: 'exp', label: 'Expiring soon' };
        return { key: 'ok', label: 'In stock' };
    }

    function lowStockProducts() {
        return activeProducts()
            .filter(function (p) { return isOut(p) || isLow(p); })
            .sort(function (a, b) { return a.qty - b.qty; });
    }

    function expiringProducts() {
        return activeProducts()
            .filter(function (p) { return isExpiring(p) || isExpired(p); })
            .sort(function (a, b) {
                var da = daysUntil(a.expiry), db = daysUntil(b.expiry);
                if (da == null) da = 9999;
                if (db == null) db = 9999;
                return da - db;
            });
    }

    function alertsCount() {
        var set = new Set();
        lowStockProducts().forEach(function (p) { set.add(p.id); });
        expiringProducts().forEach(function (p) { set.add(p.id); });
        return set.size;
    }

    // ---------------------------------------------------------------
    // Toast
    // ---------------------------------------------------------------
    var toastTimer = null;
    function toast(msg) {
        var el = $('#toast');
        if (!el) return;
        el.textContent = msg;
        el.classList.add('show');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2500);
    }

    // ---------------------------------------------------------------
    // Modal
    // ---------------------------------------------------------------
    function openModal(html) {
        var dlg = $('#modal'), body = $('#modalBody');
        if (!dlg || !body) return;
        body.innerHTML = html;
        if (!dlg.open) dlg.showModal();
    }
    function closeModal() {
        var dlg = $('#modal');
        if (dlg && dlg.open) dlg.close();
    }

    // ---------------------------------------------------------------
    // Navigation definitions
    // ---------------------------------------------------------------
    var NAV = [
        { key: 'dashboard', label: 'Dashboard' },
        { key: 'inventory', label: 'Inventory' },
        { key: 'billing', label: 'Billing' },
        { key: 'reports', label: 'Reports' },
        { key: 'alerts', label: 'Alerts', badge: true },
        { key: 'settings', label: 'Settings', admin: true }
    ];

    function visibleNav() {
        var role = state.user && state.user.role;
        return NAV.filter(function (n) { return !n.admin || role === 'admin'; });
    }

    function renderNav() {
        var navEl = $('#nav');
        if (!navEl) return;
        var badge = alertsCount();
        var html = '<div class="brand">StockLedger</div>';

        visibleNav().forEach(function (n) {
            var active = state.view === n.key ? ' active' : '';
            var badgeHtml = (n.badge && badge > 0)
                ? '<span class="nav-badge">' + badge + '</span>' : '';
            html += '<button class="nav-item' + active + '" data-view="' + n.key + '">'
                + '<span>' + esc(n.label) + '</span>'
                + badgeHtml
                + '</button>';
        });

        var who = state.user
            ? '<b>' + esc(state.user.name) + '</b><br>'
            + (state.user.role === 'admin' ? 'Owner' : 'Staff')
            : '';

        html += '<div class="nav-user">'
            + '<div class="who">' + who + '</div>'
            + '<button class="logout-btn" id="logoutBtn">Sign out</button>'
            + '</div>';

        navEl.innerHTML = html;

        $$('.nav-item', navEl).forEach(function (btn) {
            btn.addEventListener('click', function () { navigate(btn.dataset.view); });
        });
        var lo = $('#logoutBtn');
        if (lo) lo.addEventListener('click', handleLogout);
    }

    // ---------------------------------------------------------------
    // Router
    // ---------------------------------------------------------------
    function renderView(view) {
        var main = $('#main');
        main.innerHTML = '';
        if (typeof Views[view] !== 'function') {
            main.innerHTML = '<div class="card"><h3>' + esc(view) + '</h3>'
                + '<p class="muted">This view has not been loaded yet.</p></div>';
            return;
        }
        try {
            Views[view](main);
        } catch (err) {
            console.error('[render error]', err);
            main.innerHTML = '<div class="card"><h3>Something went wrong</h3>'
                + '<p class="muted">' + esc(err.message || String(err)) + '</p></div>';
        }
    }

    function navigate(view) {
        var meta = NAV.find(function (n) { return n.key === view; });
        if (meta && meta.admin && (!state.user || state.user.role !== 'admin')) {
            view = 'dashboard';
        }
        state.view = view;
        renderNav();
        renderView(view);
        try { $('#main').focus(); } catch (e) { }
    }

    function renderCurrent() {
        if (!state.view) return;
        renderView(state.view);
    }

    // ---------------------------------------------------------------
    // Login / logout / boot
    // ---------------------------------------------------------------
    function showLogin() {
        state.user = null;
        state.view = 'dashboard';
        $('#login').hidden = false;
        $('#app').hidden = true;
        var u = $('#loginUser');
        if (u) u.focus();
    }

    function showApp() {
        $('#login').hidden = true;
        $('#app').hidden = false;
    }

    async function handleLoginSubmit(e) {
        e.preventDefault();
        var uEl = $('#loginUser'), pEl = $('#loginPass'),
            errEl = $('#loginErr'), btn = $('#loginBtn');
        var username = uEl.value.trim();
        var password = pEl.value;
        errEl.textContent = '';

        if (!username || !password) {
            errEl.textContent = 'Enter both your username and password.';
            return;
        }
        btn.disabled = true;
        btn.textContent = 'Signing in…';

        try {
            var user = await API.login(username, password);
            state.user = user;
            saveUser(user);
            await API.loadData();
            showApp();
            navigate('dashboard');
            toast('Welcome, ' + user.name);
        } catch (err) {
            errEl.textContent = err.message || 'Login failed';
            pEl.value = '';
            pEl.focus();
        } finally {
            btn.disabled = false;
            btn.textContent = 'Sign in';
        }
    }

    function handleLogout() {
        API.logout();
        clearUser();
        state.user = null;
        showLogin();
    }

    async function boot() {
        var form = $('#loginForm');
        if (form) form.addEventListener('submit', handleLoginSubmit);

        var closeBtn = $('#modalClose');
        if (closeBtn) closeBtn.addEventListener('click', closeModal);

        var dlg = $('#modal');
        if (dlg) {
            // Click on the backdrop (dialog itself, outside its body) → close
            dlg.addEventListener('click', function (e) {
                if (e.target === dlg) closeModal();
            });
        }

        // React to API events: session loss and data refresh
        API.onChange(function (reason) {
            if (reason === 'auth' && state.user) {
                toast('Session expired. Please sign in again.');
                clearUser();
                showLogin();
            }
            if (reason === 'data') {
                renderNav();
            }
        });

        // Try to resume a session
        if (API.token) {
            var savedUser = readUser();
            if (savedUser) {
                state.user = savedUser;
                try {
                    await API.loadData();
                    showApp();
                    navigate('dashboard');
                    return;
                } catch (err) {
                    // Token is stale — API already fired 'auth' and cleared the token
                    state.user = null;
                }
            } else {
                // Token without user — abandon it and force a fresh login
                API.logout();
            }
        }

        showLogin();
    }

    // ---------------------------------------------------------------
    // Refresh helper — call from views after mutations
    // ---------------------------------------------------------------
    async function refresh() {
        try {
            await API.reload();          // fires 'data' → renderNav
        } catch (err) {
            toast(err.message || 'Could not refresh data');
            return;
        }
        renderCurrent();
    }

    // ---------------------------------------------------------------
    // Shared dialog: stock-in purchase
    // ---------------------------------------------------------------
    function openStockIn(productId) {
        var p = API.product(productId);
        if (!p) { toast('Product not found'); return; }
        var suppliers = (API.data && API.data.suppliers) || [];
        var supplierOpts = suppliers.map(function (s) {
            var sel = p.supplierId === s.id ? ' selected' : '';
            return '<option value="' + s.id + '"' + sel + '>' + esc(s.name) + '</option>';
        }).join('');

        var suggestedQty = Math.max(1, p.minQty * 2 - p.qty);

        openModal(
            '<h3 style="margin-top:0">Stock in — ' + esc(p.name) + '</h3>'
            + '<p class="muted" style="margin-top:0">Currently ' + p.qty
            + ' units · min ' + p.minQty + '</p>'
            + '<div class="field"><label>Supplier</label>'
            + '<select id="siSupplier">' + supplierOpts + '</select></div>'
            + '<div class="field"><label>Quantity to add</label>'
            + '<input id="siQty" type="number" min="1" value="' + suggestedQty + '"></div>'
            + '<div class="field"><label>Cost price per unit (₹)</label>'
            + '<input id="siCost" type="number" min="0" step="0.01" value="' + p.costPrice + '"></div>'
            + '<p class="error-msg" id="siErr"></p>'
            + '<div class="row" style="justify-content:flex-end;margin:0">'
            + '<button type="button" class="btn btn-ghost" data-close>Cancel</button>'
            + '<button type="button" class="btn btn-primary" id="siSave">Add stock</button>'
            + '</div>'
        );

        $('#modalBody').querySelector('[data-close]').addEventListener('click', closeModal);
        $('#siSave').addEventListener('click', async function () {
            var errEl = $('#siErr'); errEl.textContent = '';
            var qty = parseInt($('#siQty').value, 10);
            var cost = Number($('#siCost').value);
            var supplierId = Number($('#siSupplier').value);
            if (!(qty > 0)) { errEl.textContent = 'Quantity must be at least 1'; return; }
            if (!isFinite(cost) || cost < 0) { errEl.textContent = 'Cost must be a non-negative number'; return; }
            if (!supplierId) { errEl.textContent = 'Choose a supplier'; return; }

            var btn = $('#siSave');
            btn.disabled = true; btn.textContent = 'Saving…';
            try {
                await API.post('/api/purchases', {
                    supplierId: supplierId,
                    items: [{ productId: p.id, qty: qty, cost: cost }]
                });
                closeModal();
                toast('Stock updated for ' + p.name);
                await refresh();
            } catch (err) {
                errEl.textContent = err.message || 'Could not save';
                btn.disabled = false; btn.textContent = 'Add stock';
            }
        });
    }

    // ---------------------------------------------------------------
    // Built-in view: Alerts
    // ---------------------------------------------------------------
    Views.alerts = function (main) {
        var low = lowStockProducts();
        var exp = expiringProducts();
        var win = (API.data && API.data.settings && API.data.settings.expiryAlertDays != null)
            ? API.data.settings.expiryAlertDays : 7;

        var html = '<h2 class="page-title">Alerts</h2>'
            + '<p class="page-subtitle">Products that need your attention right now.</p>'
            + '<div class="grid-2">';

        // Low stock
        html += '<div class="card"><h3>Low stock (' + low.length + ')</h3>';
        if (!low.length) {
            html += '<div class="empty">All products are above their minimum level.</div>';
        } else {
            low.forEach(function (p) {
                var danger = isOut(p) ? ' danger' : '';
                html += '<div class="alert-row' + danger + '">'
                    + '<div class="alert-info">'
                    + '<b>' + esc(p.name) + '</b>'
                    + '<small>' + esc(p.sku) + ' · ' + p.qty
                    + ' left · min ' + p.minQty + '</small>'
                    + '</div>'
                    + '<button class="btn btn-sm" data-restock="' + p.id + '">Restock</button>'
                    + '</div>';
            });
        }
        html += '</div>';

        // Expiry
        html += '<div class="card"><h3>Expiring soon (' + exp.length + ')</h3>';
        if (!exp.length) {
            html += '<div class="empty">No products expiring in the next '
                + win + ' days.</div>';
        } else {
            exp.forEach(function (p) {
                var d = daysUntil(p.expiry);
                var when;
                if (d < 0) when = 'Expired ' + Math.abs(d) + ' day' + (Math.abs(d) === 1 ? '' : 's') + ' ago';
                else if (d === 0) when = 'Expires today';
                else if (d === 1) when = 'Expires tomorrow';
                else when = 'Expires in ' + d + ' days';
                html += '<div class="alert-row' + (d < 0 ? ' danger' : '') + '">'
                    + '<div class="alert-info">'
                    + '<b>' + esc(p.name) + '</b>'
                    + '<small>' + esc(when) + ' · ' + formatDate(p.expiry)
                    + ' · ' + p.qty + ' units</small>'
                    + '</div>'
                    + '</div>';
            });
        }
        html += '</div>';
        html += '</div>';

        main.innerHTML = html;

        $$('[data-restock]', main).forEach(function (btn) {
            btn.addEventListener('click', function () {
                openStockIn(Number(btn.dataset.restock));
            });
        });
    };

    // ---------------------------------------------------------------
    // Built-in view: Settings (admin only)
    // ---------------------------------------------------------------
    Views.settings = function (main) {
        var s = (API.data && API.data.settings) || {};
        main.innerHTML =
            '<h2 class="page-title">Settings</h2>'
            + '<p class="page-subtitle">Shop details used on bills and alerts.</p>'
            + '<div class="card" style="max-width:640px">'
            + '<div class="field"><label>Shop name</label>'
            + '<input id="stName" value="' + esc(s.shopName || '') + '"></div>'
            + '<div class="field"><label>Address</label>'
            + '<input id="stAddr" value="' + esc(s.address || '') + '"></div>'
            + '<div class="field"><label>Phone</label>'
            + '<input id="stPhone" value="' + esc(s.phone || '') + '"></div>'
            + '<div class="grid-2" style="gap:14px">'
            + '<div class="field"><label>Expiry alert window (days)</label>'
            + '<input id="stExp" type="number" min="0" max="90" value="'
            + (s.expiryAlertDays != null ? s.expiryAlertDays : 7) + '"></div>'
            + '<div class="field"><label>Low-stock buffer</label>'
            + '<input id="stBuf" type="number" min="0" max="100" value="'
            + (s.lowStockBuffer != null ? s.lowStockBuffer : 0) + '"></div>'
            + '</div>'
            + '<p class="error-msg" id="stErr"></p>'
            + '<button class="btn btn-primary" id="stSave">Save settings</button>'
            + '</div>';

        $('#stSave').addEventListener('click', async function () {
            var errEl = $('#stErr'); errEl.textContent = '';
            var btn = $('#stSave');
            btn.disabled = true; btn.textContent = 'Saving…';
            try {
                await API.put('/api/settings', {
                    shopName: $('#stName').value.trim(),
                    address: $('#stAddr').value.trim(),
                    phone: $('#stPhone').value.trim(),
                    expiryAlertDays: parseInt($('#stExp').value, 10),
                    lowStockBuffer: parseInt($('#stBuf').value, 10)
                });
                toast('Settings saved');
                await refresh();
            } catch (err) {
                errEl.textContent = err.message || 'Could not save settings';
                btn.disabled = false; btn.textContent = 'Save settings';
            }
        });
    };

    // ---------------------------------------------------------------
    // Public surface for view files
    // ---------------------------------------------------------------
    window.App = {
        get user() { return state.user; },
        get view() { return state.view; },
        get isAdmin() { return !!(state.user && state.user.role === 'admin'); },

        navigate: navigate,
        refresh: refresh,
        logout: handleLogout,

        toast: toast,
        openModal: openModal,
        closeModal: closeModal,
        openStockIn: openStockIn,

        esc: esc,
        money: money,
        date: formatDate,
        dateTime: formatDateTime,
        weekday: formatWeekday,
        dayKey: dayKey,
        daysUntil: daysUntil,

        status: status,
        isLow: isLow,
        isOut: isOut,
        isExpired: isExpired,
        isExpiring: isExpiring,
        lowStock: lowStockProducts,
        expiring: expiringProducts,
        activeProducts: activeProducts,
        alertsCount: alertsCount
    };

    // ---------------------------------------------------------------
    // Go
    // ---------------------------------------------------------------
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot);
    } else {
        boot();
    }
})();