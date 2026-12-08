/* ============================================================
   reports.js — sales analytics, bill history, CSV export
   Registers Views.reports.
   Loaded after app.js.
   ============================================================ */
(function () {
    'use strict';

    window.Views = window.Views || {};

    // ---------------------------------------------------------------
    // State — survives navigation and refresh, resets only on reload
    // ---------------------------------------------------------------
    var state = {
        from: '',
        to: '',
        search: '',
        product: ''
    };

    // Default range = last 30 days (covers the seed data on any demo day)
    (function () {
        var to = new Date();
        var from = new Date();
        from.setDate(from.getDate() - 29);
        state.to = App.dayKey(to);
        state.from = App.dayKey(from);
    })();

    // ---------------------------------------------------------------
    // Helpers
    // ---------------------------------------------------------------
    function userOf(id) {
        var users = (API.data && API.data.users) || [];
        for (var i = 0; i < users.length; i++) if (users[i].id === id) return users[i];
        return null;
    }

    function allProducts() {
        return (API.data && API.data.products) || [];
    }

    function csvCell(v) {
        var s = String(v == null ? '' : v);
        if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
        return s;
    }

    function downloadCSV(filename, csv) {
        // BOM so Excel opens ₹ and Indian characters correctly
        var blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    }

    // ---------------------------------------------------------------
    // Filtering + aggregation
    // ---------------------------------------------------------------
    function getFilteredSales() {
        var sales = (API.data && API.data.sales) || [];
        var q = state.search.trim().toLowerCase();
        var productId = state.product ? Number(state.product) : null;

        return sales.filter(function (s) {
            var k = App.dayKey(s.date);
            if (state.from && k < state.from) return false;
            if (state.to && k > state.to) return false;

            if (productId) {
                var hasProduct = false;
                for (var i = 0; i < s.items.length; i++) {
                    if (s.items[i].productId === productId) { hasProduct = true; break; }
                }
                if (!hasProduct) return false;
            }

            if (q) {
                var hay = (s.invoiceNo + ' ' + s.customer).toLowerCase();
                if (hay.indexOf(q) === -1) {
                    var found = false;
                    for (var j = 0; j < s.items.length; j++) {
                        if (s.items[j].name.toLowerCase().indexOf(q) !== -1) { found = true; break; }
                    }
                    if (!found) return false;
                }
            }

            return true;
        }).sort(function (a, b) {
            return new Date(b.date) - new Date(a.date); // newest first
        });
    }

    function aggregate(sales) {
        var revenue = 0, profit = 0, subtotal = 0, discount = 0, itemCount = 0;
        sales.forEach(function (s) {
            revenue += s.total || 0;
            profit += s.profit || 0;
            subtotal += s.subtotal || 0;
            discount += s.discount || 0;
            (s.items || []).forEach(function (it) { itemCount += it.qty; });
        });
        return {
            revenue: revenue,
            profit: profit,
            subtotal: subtotal,
            discount: discount,
            itemCount: itemCount,
            billCount: sales.length,
            avgBill: sales.length ? revenue / sales.length : 0
        };
    }

    function topProducts(sales) {
        var map = {};
        sales.forEach(function (s) {
            (s.items || []).forEach(function (it) {
                var k = it.productId;
                if (!map[k]) {
                    map[k] = { id: k, name: it.name, qty: 0, revenue: 0, cost: 0 };
                }
                map[k].qty += it.qty;
                map[k].revenue += it.qty * it.price;
                map[k].cost += it.qty * (it.cost || 0);
            });
        });
        var arr = Object.keys(map).map(function (k) { return map[k]; });
        arr.sort(function (a, b) { return b.revenue - a.revenue; });
        return arr;
    }

    // ---------------------------------------------------------------
    // Static shell — built once per view mount
    // ---------------------------------------------------------------
    function shell() {
        var products = allProducts().slice().sort(function (a, b) {
            return a.name.localeCompare(b.name);
        });

        var prodOpts = '<option value="">All products</option>'
            + products.map(function (p) {
                return '<option value="' + p.id + '"'
                    + (state.product === String(p.id) ? ' selected' : '')
                    + '>' + App.esc(p.name)
                    + (p.active === false ? ' (hidden)' : '') + '</option>';
            }).join('');

        return ''
            + '<h2 class="page-title">Reports</h2>'
            + '<p class="page-subtitle">Filter bills, see revenue and profit, export to CSV.</p>'

            + '<div class="card" style="margin-bottom:16px">'
            + '<div class="row" style="margin-bottom:0">'
            + '<div class="field" style="margin-bottom:0;flex:0 1 160px">'
            + '<label for="repFrom">From</label>'
            + '<input id="repFrom" type="date" value="' + App.esc(state.from) + '">'
            + '</div>'
            + '<div class="field" style="margin-bottom:0;flex:0 1 160px">'
            + '<label for="repTo">To</label>'
            + '<input id="repTo" type="date" value="' + App.esc(state.to) + '">'
            + '</div>'
            + '<div class="field" style="margin-bottom:0;flex:1 1 200px">'
            + '<label for="repSearch">Search</label>'
            + '<input id="repSearch" type="search" autocomplete="off"'
            + ' placeholder="Invoice no, customer or product…"'
            + ' value="' + App.esc(state.search) + '">'
            + '</div>'
            + '<div class="field" style="margin-bottom:0;flex:1 1 200px">'
            + '<label for="repProd">Product</label>'
            + '<select id="repProd">' + prodOpts + '</select>'
            + '</div>'
            + '</div>'
            + '<div class="row" style="margin:14px 0 0">'
            + '<button class="btn btn-ghost btn-sm" data-range="today">Today</button>'
            + '<button class="btn btn-ghost btn-sm" data-range="7">Last 7 days</button>'
            + '<button class="btn btn-ghost btn-sm" data-range="30">Last 30 days</button>'
            + '<button class="btn btn-ghost btn-sm" data-range="month">This month</button>'
            + '<button class="btn btn-ghost btn-sm" data-range="all">All time</button>'
            + '<div class="spacer"></div>'
            + '<button class="btn btn-ghost btn-sm" data-action="refresh">↻ Refresh</button>'
            + '<button class="btn btn-primary btn-sm" data-action="csv">Download CSV</button>'
            + '</div>'
            + '</div>'

            + '<div id="repStats"></div>'

            + '<div class="grid-2" style="margin-top:16px">'
            + '<div class="card"><h3>Top products in range</h3><div id="repTop"></div></div>'
            + '<div class="card"><h3>Bill history</h3><div id="repBills"></div></div>'
            + '</div>';
    }

    // ---------------------------------------------------------------
    // Dynamic sections
    // ---------------------------------------------------------------
    function renderStats() {
        var sales = getFilteredSales();
        var agg = aggregate(sales);
        var el = document.getElementById('repStats');
        if (!el) return;

        el.innerHTML = '<div class="stats-grid">'
            + card(App.money(agg.revenue), 'Revenue', agg.revenue > 0 ? 'ok' : '')
            + card(App.money(agg.profit), 'Profit', agg.profit >= 0 ? 'ok' : 'bad')
            + card(String(agg.billCount), 'Bills', '')
            + card(App.money(agg.avgBill), 'Average bill', '')
            + '</div>';
    }

    function card(value, label, tone) {
        return '<div class="stat-card">'
            + '<span class="stat-value' + (tone ? ' ' + tone : '') + '">'
            + App.esc(value) + '</span>'
            + '<span class="stat-label">' + App.esc(label) + '</span>'
            + '</div>';
    }

    function renderTop() {
        var sales = getFilteredSales();
        var top = topProducts(sales).slice(0, 10);
        var el = document.getElementById('repTop');
        if (!el) return;

        if (!top.length) {
            el.innerHTML = '<div class="empty">No sales in this range.</div>';
            return;
        }

        var rows = top.map(function (t, i) {
            var profit = t.revenue - t.cost;
            return '<tr>'
                + '<td>' + (i + 1) + '</td>'
                + '<td>' + App.esc(t.name) + '</td>'
                + '<td class="right num">' + t.qty + '</td>'
                + '<td class="right num">' + App.esc(App.money(t.revenue)) + '</td>'
                + '<td class="right num">' + App.esc(App.money(profit)) + '</td>'
                + '</tr>';
        }).join('');

        el.innerHTML = '<div class="table-wrap" style="border:0;box-shadow:none">'
            + '<table>'
            + '<thead><tr>'
            + '<th>#</th><th>Product</th>'
            + '<th class="right">Sold</th>'
            + '<th class="right">Revenue</th>'
            + '<th class="right">Profit</th>'
            + '</tr></thead>'
            + '<tbody>' + rows + '</tbody>'
            + '</table>'
            + '</div>';
    }

    function renderBills() {
        var sales = getFilteredSales();
        var el = document.getElementById('repBills');
        if (!el) return;

        if (!sales.length) {
            el.innerHTML = '<div class="empty">No bills match your filters.</div>';
            return;
        }

        var rows = sales.map(function (s) {
            var itemQty = s.items.reduce(function (a, it) { return a + it.qty; }, 0);
            var user = userOf(s.userId);
            return '<tr data-bill="' + s.id + '" style="cursor:pointer">'
                + '<td><b>' + App.esc(s.invoiceNo) + '</b></td>'
                + '<td>' + App.esc(App.date(s.date)) + '</td>'
                + '<td>' + App.esc(s.customer) + '</td>'
                + '<td>' + App.esc(s.paymentMode) + '</td>'
                + '<td class="right num">' + itemQty + '</td>'
                + '<td class="right num">' + App.esc(App.money(s.total)) + '</td>'
                + '<td class="muted" style="font-size:12px">'
                + (user ? App.esc(user.name) : '—') + '</td>'
                + '</tr>';
        }).join('');

        el.innerHTML = '<div class="table-wrap" style="border:0;box-shadow:none;max-height:560px">'
            + '<table>'
            + '<thead><tr>'
            + '<th>Invoice</th><th>Date</th><th>Customer</th><th>Pay</th>'
            + '<th class="right">Items</th>'
            + '<th class="right">Total</th>'
            + '<th>Cashier</th>'
            + '</tr></thead>'
            + '<tbody>' + rows + '</tbody>'
            + '</table>'
            + '</div>'
            + '<p class="muted" style="margin-top:8px;font-size:12px">'
            + 'Click any bill to view the invoice.'
            + '</p>';
    }

    // ---------------------------------------------------------------
    // Bill detail modal
    // ---------------------------------------------------------------
    function showBillDetail(saleId) {
        var sales = (API.data && API.data.sales) || [];
        var sale = null;
        for (var i = 0; i < sales.length; i++) {
            if (sales[i].id === saleId) { sale = sales[i]; break; }
        }
        if (!sale) return;

        var s = (API.data && API.data.settings) || {};
        var user = userOf(sale.userId);

        var items = sale.items.map(function (it) {
            return '<tr>'
                + '<td>' + App.esc(it.name)
                + '<br><small class="muted">× ' + it.qty
                + ' @ ' + App.money(it.price) + '</small></td>'
                + '<td class="right num">' + App.money(it.qty * it.price) + '</td>'
                + '</tr>';
        }).join('');

        var discountRow = sale.discount > 0
            ? '<div class="total-row"><span>Discount</span><b>− '
            + App.money(sale.discount) + '</b></div>'
            : '';

        var profitRow = '<div class="total-row" '
            + 'style="color:var(--mute);font-size:13px">'
            + '<span>Profit (this bill)</span><b>' + App.money(sale.profit) + '</b></div>';

        App.openModal(
            '<div class="invoice-head">'
            + '<h3>' + App.esc(s.shopName || 'StockLedger') + '</h3>'
            + '<small>' + App.esc(s.address || '') + '<br>'
            + App.esc(s.phone || '') + '</small>'
            + '</div>'
            + '<div style="display:flex;justify-content:space-between;gap:14px;'
            + 'margin-bottom:12px;font-size:13px">'
            + '<div>'
            + '<b>' + App.esc(sale.invoiceNo) + '</b><br>'
            + '<small class="muted">' + App.dateTime(sale.date) + '</small><br>'
            + '<small class="muted">By '
            + App.esc(user ? user.name : '—') + '</small>'
            + '</div>'
            + '<div style="text-align:right">'
            + '<small class="muted">Customer</small><br>'
            + '<b>' + App.esc(sale.customer) + '</b><br>'
            + '<small class="muted">' + App.esc(sale.paymentMode) + '</small>'
            + '</div>'
            + '</div>'
            + '<table style="width:100%">'
            + '<thead><tr><th>Item</th>'
            + '<th class="right">Amount</th></tr></thead>'
            + '<tbody>' + items + '</tbody>'
            + '</table>'
            + '<div class="total-row"><span>Subtotal</span><b>'
            + App.money(sale.subtotal) + '</b></div>'
            + discountRow
            + '<div class="total-row grand"><span>Total</span><b>'
            + App.money(sale.total) + '</b></div>'
            + profitRow
            + '<div class="row noprint" '
            + 'style="justify-content:flex-end;margin-top:16px;margin-bottom:0">'
            + '<button type="button" class="btn btn-ghost" data-print>Print</button>'
            + '<button type="button" class="btn btn-primary" data-close>Close</button>'
            + '</div>'
        );

        var body = document.getElementById('modalBody');
        body.querySelector('[data-print]').addEventListener('click', function () {
            try { window.print(); } catch (e) { App.toast('Print not available'); }
        });
        body.querySelector('[data-close]').addEventListener('click', App.closeModal);
    }

    // ---------------------------------------------------------------
    // CSV export — oldest bill first so Excel reads chronologically
    // ---------------------------------------------------------------
    function exportCSV() {
        var sales = getFilteredSales();
        if (!sales.length) { App.toast('No bills to export'); return; }

        var lines = [];
        lines.push([
            'Invoice', 'Date', 'Customer', 'Payment',
            'Items', 'Subtotal', 'Discount', 'Total', 'Profit'
        ].map(csvCell).join(','));

        sales.slice().reverse().forEach(function (s) {
            var qty = s.items.reduce(function (a, it) { return a + it.qty; }, 0);
            lines.push([
                s.invoiceNo,
                App.dateTime(s.date),
                s.customer,
                s.paymentMode,
                qty,
                s.subtotal,
                s.discount,
                s.total,
                s.profit
            ].map(csvCell).join(','));
        });

        var nameFrom = state.from || 'start';
        var nameTo = state.to || 'today';
        downloadCSV('sales_' + nameFrom + '_to_' + nameTo + '.csv',
            lines.join('\r\n'));
        App.toast('Exported ' + sales.length + ' bill'
            + (sales.length === 1 ? '' : 's'));
    }

    // ---------------------------------------------------------------
    // Quick ranges
    // ---------------------------------------------------------------
    function applyRange(kind) {
        var today = new Date();
        var toKey = App.dayKey(today);

        if (kind === 'today') {
            state.from = toKey;
            state.to = toKey;
        } else if (kind === '7') {
            var f7 = new Date(); f7.setDate(f7.getDate() - 6);
            state.from = App.dayKey(f7);
            state.to = toKey;
        } else if (kind === '30') {
            var f30 = new Date(); f30.setDate(f30.getDate() - 29);
            state.from = App.dayKey(f30);
            state.to = toKey;
        } else if (kind === 'month') {
            var fm = new Date(today.getFullYear(), today.getMonth(), 1);
            state.from = App.dayKey(fm);
            state.to = toKey;
        } else if (kind === 'all') {
            state.from = '';
            state.to = '';
        }

        var fromEl = document.getElementById('repFrom');
        var toEl = document.getElementById('repTo');
        if (fromEl) fromEl.value = state.from;
        if (toEl) toEl.value = state.to;

        rerenderAll();
    }

    // ---------------------------------------------------------------
    // Re-render the three dynamic sections only
    // ---------------------------------------------------------------
    function rerenderAll() {
        renderStats();
        renderTop();
        renderBills();
    }

    // ---------------------------------------------------------------
    // Delegated bill-row click — named so it is idempotent
    // ---------------------------------------------------------------
    function handleMainClick(e) {
        var row = e.target.closest('[data-bill]');
        if (!row) return;
        showBillDetail(Number(row.dataset.bill));
    }

    // ---------------------------------------------------------------
    // Bindings — safe to call multiple times
    // ---------------------------------------------------------------
    function bindAll(main) {
        var fromEl = document.getElementById('repFrom');
        var toEl = document.getElementById('repTo');
        var searchEl = document.getElementById('repSearch');
        var prodEl = document.getElementById('repProd');

        fromEl.addEventListener('change', function () {
            state.from = fromEl.value;
            if (state.from && state.to && state.from > state.to) {
                state.to = state.from;
                if (toEl) toEl.value = state.to;
            }
            rerenderAll();
        });
        toEl.addEventListener('change', function () {
            state.to = toEl.value;
            if (state.from && state.to && state.from > state.to) {
                state.from = state.to;
                if (fromEl) fromEl.value = state.from;
            }
            rerenderAll();
        });
        searchEl.addEventListener('input', function () {
            state.search = searchEl.value;
            rerenderAll();
        });
        prodEl.addEventListener('change', function () {
            state.product = prodEl.value;
            rerenderAll();
        });

        main.querySelectorAll('[data-range]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                applyRange(btn.dataset.range);
            });
        });

        main.querySelector('[data-action="csv"]')
            .addEventListener('click', exportCSV);

        main.querySelector('[data-action="refresh"]')
            .addEventListener('click', async function () {
                try {
                    await API.reload();  // fires 'data' → nav badge updates
                    rerenderAll();
                    App.toast('Data refreshed');
                } catch (e) {
                    App.toast(e.message || 'Refresh failed');
                }
            });

        // Idempotent delegation on the persistent <main> element
        main.removeEventListener('click', handleMainClick);
        main.addEventListener('click', handleMainClick);
    }

    // ---------------------------------------------------------------
    // View entry point
    // ---------------------------------------------------------------
    Views.reports = function (main) {
        main.innerHTML = shell();
        bindAll(main);
        rerenderAll();
    };
})();