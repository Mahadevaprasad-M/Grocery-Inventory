/* ============================================================
   inventory.js — product table, search, filters, add/edit
   Registers Views.inventory.
   Loaded after app.js.
   ============================================================ */
(function () {
    'use strict';

    window.Views = window.Views || {};

    // Mirrors the server's allowed units
    var UNITS = ['kg', 'g', 'L', 'ml', 'pcs', 'packet', 'bottle', 'dozen'];

    // Module-level filter state — intentionally survives re-renders
    var filter = { q: '', categoryId: '', status: '' };

    // ---------------------------------------------------------------
    // Data
    // ---------------------------------------------------------------
    function filtered() {
        var q = filter.q.trim().toLowerCase();
        var list = App.activeProducts();

        if (q) {
            list = list.filter(function (p) {
                return p.name.toLowerCase().indexOf(q) !== -1
                    || p.sku.toLowerCase().indexOf(q) !== -1;
            });
        }
        if (filter.categoryId) {
            var cid = Number(filter.categoryId);
            list = list.filter(function (p) { return p.categoryId === cid; });
        }
        if (filter.status) {
            list = list.filter(function (p) {
                return App.status(p).key === filter.status;
            });
        }

        return list.slice().sort(function (a, b) {
            return a.name.localeCompare(b.name);
        });
    }

    // ---------------------------------------------------------------
    // Cell helpers
    // ---------------------------------------------------------------
    function expiryCell(p) {
        if (!p.expiry) return '<span class="muted">—</span>';
        var d = App.daysUntil(p.expiry);
        if (d === null) return '<span class="muted">—</span>';
        var color = d < 0 ? 'var(--bad)' : (d <= 7 ? 'var(--exp)' : '');
        var style = color ? ' style="color:' + color + '"' : '';
        return '<span' + style + '>' + App.esc(App.date(p.expiry)) + '</span>';
    }

    // ---------------------------------------------------------------
    // Rendering
    // ---------------------------------------------------------------
    function shell() {
        var cats = (API.data && API.data.categories) || [];
        var catOpts = '<option value="">All categories</option>'
            + cats.map(function (c) {
                return '<option value="' + c.id + '"'
                    + (filter.categoryId === String(c.id) ? ' selected' : '')
                    + '>' + App.esc(c.name) + '</option>';
            }).join('');

        var statusOpts = [
            ['', 'All statuses'],
            ['ok', 'In stock'],
            ['low', 'Low stock'],
            ['out', 'Out of stock'],
            ['exp', 'Expiry issue']
        ].map(function (pair) {
            return '<option value="' + pair[0] + '"'
                + (filter.status === pair[0] ? ' selected' : '')
                + '>' + pair[1] + '</option>';
        }).join('');

        var admin = App.isAdmin;

        return ''
            + '<h2 class="page-title">Inventory</h2>'
            + '<p class="page-subtitle">All products in your shop. '
            + (admin
                ? 'Search, edit, stock in, or add new items.'
                : 'Search and view products. Only the owner can edit.')
            + '</p>'
            + '<div class="row">'
            + '<input id="invSearch" type="search" placeholder="Search by name or SKU"'
            + ' value="' + App.esc(filter.q) + '" aria-label="Search products"'
            + ' style="max-width:320px">'
            + '<select id="invCat" aria-label="Filter by category" style="max-width:200px">'
            + catOpts
            + '</select>'
            + '<select id="invStatus" aria-label="Filter by status" style="max-width:180px">'
            + statusOpts
            + '</select>'
            + '<div class="spacer"></div>'
            + (admin ? '<button class="btn btn-primary" data-add-product>+ Add product</button>' : '')
            + '</div>'
            + '<div id="invTable"></div>';
    }

    function tableHtml(list) {
        var total = App.activeProducts().length;

        if (!list.length) {
            if (total === 0) {
                return '<div class="card"><div class="empty">'
                    + 'No products yet. '
                    + (App.isAdmin
                        ? 'Click <b>+ Add product</b> to start.'
                        : 'Ask the shop owner to add products.')
                    + '</div></div>';
            }
            return '<div class="card"><div class="empty">'
                + 'No products match your filters.</div></div>';
        }

        var admin = App.isAdmin;

        var rows = list.map(function (p) {
            var st = App.status(p);
            var cat = API.category(p.categoryId);

            var actions = admin
                ? '<button class="btn btn-ghost btn-sm" data-edit="' + p.id + '">Edit</button> '
                + '<button class="btn btn-ghost btn-sm" data-stock-in="' + p.id + '">Stock in</button> '
                + '<button class="btn btn-danger btn-sm" data-del="' + p.id + '">Delete</button>'
                : '<span class="muted" style="font-size:12px">Read-only</span>';

            return ''
                + '<tr>'
                + '<td>'
                + '<div style="font-weight:600">' + App.esc(p.name) + '</div>'
                + '<div class="muted" style="font-size:12px">' + App.esc(p.sku) + '</div>'
                + '</td>'
                + '<td>' + App.esc(cat ? cat.name : '—') + '</td>'
                + '<td class="right num">' + p.qty
                + ' <span class="muted" style="font-size:12px">' + App.esc(p.unit) + '</span></td>'
                + '<td class="right num">' + p.minQty + '</td>'
                + '<td class="right num">' + App.esc(App.money(p.costPrice)) + '</td>'
                + '<td class="right num">' + App.esc(App.money(p.price)) + '</td>'
                + '<td>' + expiryCell(p) + '</td>'
                + '<td><span class="pill ' + st.key + '">' + App.esc(st.label) + '</span></td>'
                + '<td class="right">' + actions + '</td>'
                + '</tr>';
        }).join('');

        var footer = list.length + ' product' + (list.length === 1 ? '' : 's')
            + (list.length !== total
                ? ' (filtered from ' + total + ')'
                : '');

        return ''
            + '<div class="table-wrap">'
            + '<table>'
            + '<thead><tr>'
            + '<th>Product</th>'
            + '<th>Category</th>'
            + '<th class="right">Stock</th>'
            + '<th class="right">Min</th>'
            + '<th class="right">Cost</th>'
            + '<th class="right">Price</th>'
            + '<th>Expiry</th>'
            + '<th>Status</th>'
            + '<th class="right">Actions</th>'
            + '</tr></thead>'
            + '<tbody>' + rows + '</tbody>'
            + '</table>'
            + '</div>'
            + '<p class="muted" style="margin-top:10px;font-size:13px">'
            + App.esc(footer) + '</p>';
    }

    function renderTable() {
        var el = document.getElementById('invTable');
        if (!el) return;
        el.innerHTML = tableHtml(filtered());
        bindTable(el);
    }

    // ---------------------------------------------------------------
    // Add / Edit product form
    // ---------------------------------------------------------------
    function openProductForm(id) {
        var p = id ? API.product(id) : null;
        if (id && !p) { App.toast('Product not found'); return; }

        var data = API.data || {};
        var cats = data.categories || [];
        var sups = data.suppliers || [];

        var catOpts = cats.map(function (c) {
            return '<option value="' + c.id + '"'
                + (p && p.categoryId === c.id ? ' selected' : '')
                + '>' + App.esc(c.name) + '</option>';
        }).join('');

        var unitOpts = UNITS.map(function (u) {
            var sel = p ? (p.unit === u) : (u === 'pcs');
            return '<option value="' + u + '"' + (sel ? ' selected' : '') + '>' + u + '</option>';
        }).join('');

        var supOpts = '<option value="">— No supplier —</option>'
            + sups.map(function (s) {
                return '<option value="' + s.id + '"'
                    + (p && p.supplierId === s.id ? ' selected' : '')
                    + '>' + App.esc(s.name) + '</option>';
            }).join('');

        App.openModal(
            '<h3 style="margin-top:0">' + (p ? 'Edit product' : 'Add product') + '</h3>'
            + '<div class="grid-2" style="gap:14px">'
            + '<div class="field"><label>Product name *</label>'
            + '<input id="pName" value="' + App.esc(p ? p.name : '') + '"></div>'
            + '<div class="field"><label>SKU *</label>'
            + '<input id="pSku" value="' + App.esc(p ? p.sku : '') + '"'
            + ' placeholder="GR-101" style="text-transform:uppercase"></div>'
            + '</div>'
            + '<div class="grid-2" style="gap:14px">'
            + '<div class="field"><label>Category *</label>'
            + '<select id="pCat">' + catOpts + '</select></div>'
            + '<div class="field"><label>Unit *</label>'
            + '<select id="pUnit">' + unitOpts + '</select></div>'
            + '</div>'
            + '<div class="grid-2" style="gap:14px">'
            + '<div class="field"><label>Cost price (₹) *</label>'
            + '<input id="pCost" type="number" min="0" step="0.01" value="'
            + (p ? p.costPrice : '') + '"></div>'
            + '<div class="field"><label>Selling price (₹) *</label>'
            + '<input id="pPrice" type="number" min="0" step="0.01" value="'
            + (p ? p.price : '') + '"></div>'
            + '</div>'
            + '<div class="grid-2" style="gap:14px">'
            + '<div class="field"><label>Quantity in stock *</label>'
            + '<input id="pQty" type="number" min="0" value="'
            + (p ? p.qty : 0) + '"></div>'
            + '<div class="field"><label>Low-stock alert level *</label>'
            + '<input id="pMin" type="number" min="0" value="'
            + (p ? p.minQty : 5) + '"></div>'
            + '</div>'
            + '<div class="grid-2" style="gap:14px">'
            + '<div class="field"><label>Expiry date <span class="muted">(optional)</span></label>'
            + '<input id="pExp" type="date" value="'
            + (p && p.expiry ? p.expiry : '') + '"></div>'
            + '<div class="field"><label>Supplier <span class="muted">(optional)</span></label>'
            + '<select id="pSup">' + supOpts + '</select></div>'
            + '</div>'
            + '<p class="error-msg" id="pErr"></p>'
            + '<div class="row" style="justify-content:flex-end;margin:0">'
            + '<button type="button" class="btn btn-ghost" data-close>Cancel</button>'
            + '<button type="button" class="btn btn-primary" id="pSave">'
            + (p ? 'Save changes' : 'Add product') + '</button>'
            + '</div>'
        );

        document.querySelector('#modalBody [data-close]')
            .addEventListener('click', App.closeModal);
        document.getElementById('pSave')
            .addEventListener('click', function () { submitProduct(id); });

        ['pName', 'pSku', 'pCost', 'pPrice', 'pQty', 'pMin']
            .forEach(function (fid) {
                var el = document.getElementById(fid);
                if (el) el.addEventListener('keydown', function (e) {
                    if (e.key === 'Enter') { e.preventDefault(); submitProduct(id); }
                });
            });
    }

    async function submitProduct(id) {
        var errEl = document.getElementById('pErr');
        errEl.textContent = '';

        var name = document.getElementById('pName').value.trim();
        var sku = document.getElementById('pSku').value.trim().toUpperCase();
        var catId = Number(document.getElementById('pCat').value);
        var unit = document.getElementById('pUnit').value;
        var cost = Number(document.getElementById('pCost').value);
        var price = Number(document.getElementById('pPrice').value);
        var qty = parseInt(document.getElementById('pQty').value, 10);
        var minQty = parseInt(document.getElementById('pMin').value, 10);
        var exp = document.getElementById('pExp').value || null;
        var supRaw = document.getElementById('pSup').value;

        if (!name) { errEl.textContent = 'Product name is required'; return; }
        if (!sku) { errEl.textContent = 'SKU is required'; return; }
        if (!catId) { errEl.textContent = 'Choose a category'; return; }
        if (!unit) { errEl.textContent = 'Choose a unit'; return; }
        if (!isFinite(cost) || cost < 0) { errEl.textContent = 'Cost must be a non-negative number'; return; }
        if (!isFinite(price) || price < 0) { errEl.textContent = 'Selling price must be a non-negative number'; return; }
        if (!Number.isInteger(qty) || qty < 0) { errEl.textContent = 'Quantity must be a non-negative whole number'; return; }
        if (!Number.isInteger(minQty) || minQty < 0) { errEl.textContent = 'Min quantity must be a non-negative whole number'; return; }

        var payload = {
            name: name, sku: sku, categoryId: catId, unit: unit,
            costPrice: cost, price: price, qty: qty, minQty: minQty,
            expiry: exp,
            supplierId: supRaw ? Number(supRaw) : null
        };

        var btn = document.getElementById('pSave');
        var original = btn.textContent;
        btn.disabled = true;
        btn.textContent = 'Saving…';

        try {
            if (id) await API.put('/api/products/' + id, payload);
            else await API.post('/api/products', payload);

            App.closeModal();
            App.toast(id ? 'Product updated' : 'Product added');
            await App.refresh(); // reloads data + re-renders inventory
        } catch (err) {
            errEl.textContent = err.message || 'Could not save';
            btn.disabled = false;
            btn.textContent = original;
        }
    }

    // ---------------------------------------------------------------
    // Delete (soft)
    // ---------------------------------------------------------------
    async function deleteProduct(id) {
        var p = API.product(id);
        if (!p) return;

        if (!confirm(
            'Delete "' + p.name + '"?\n\n'
            + 'Past sales stay in your records — only the product is hidden from the shop.'
        )) return;

        try {
            await API.del('/api/products/' + id);
            App.toast('Product deleted');
            await App.refresh();
        } catch (err) {
            App.toast(err.message || 'Could not delete');
        }
    }

    // ---------------------------------------------------------------
    // Bindings
    // ---------------------------------------------------------------
    function bind(main) {
        var search = document.getElementById('invSearch');
        if (search) {
            search.addEventListener('input', function () {
                filter.q = search.value;
                renderTable(); // only re-renders table, keeps focus in input
            });
        }

        var catSel = document.getElementById('invCat');
        if (catSel) {
            catSel.addEventListener('change', function () {
                filter.categoryId = catSel.value;
                renderTable();
            });
        }

        var statusSel = document.getElementById('invStatus');
        if (statusSel) {
            statusSel.addEventListener('change', function () {
                filter.status = statusSel.value;
                renderTable();
            });
        }

        var add = main.querySelector('[data-add-product]');
        if (add) {
            add.addEventListener('click', function () { openProductForm(null); });
        }
    }

    function bindTable(root) {
        root.querySelectorAll('[data-edit]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                openProductForm(Number(btn.dataset.edit));
            });
        });
        root.querySelectorAll('[data-stock-in]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                App.openStockIn(Number(btn.dataset.stockIn));
            });
        });
        root.querySelectorAll('[data-del]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                deleteProduct(Number(btn.dataset.del));
            });
        });
    }

    // ---------------------------------------------------------------
    // View entry point
    // ---------------------------------------------------------------
    Views.inventory = function (main) {
        main.innerHTML = shell();
        renderTable();
        bind(main);
    };
})();