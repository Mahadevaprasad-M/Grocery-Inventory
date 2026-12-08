/* ============================================================
   dashboard.js — home screen
   Registers Views.dashboard.
   Loaded after app.js.
   ============================================================ */
(function () {
    'use strict';

    window.Views = window.Views || {};

    function escapeCss(str) {
        return String(str).replace(/[^a-zA-Z0-9_-]/g, '');
    }

    // ---------------------------------------------------------------
    // Aggregations
    // ---------------------------------------------------------------
    function summarise() {
        var data = API.data || {};
        var sales = data.sales || [];
        var products = App.activeProducts();

        var todayKey = App.dayKey(new Date());

        var todaySales = sales.filter(function (s) {
            return App.dayKey(s.date) === todayKey;
        });
        var todayTotal = todaySales.reduce(function (a, s) { return a + (s.total || 0); }, 0);
        var todayProfit = todaySales.reduce(function (a, s) { return a + (s.profit || 0); }, 0);
        var todayBills = todaySales.length;

        var stockValue = products.reduce(function (a, p) {
            return a + p.qty * (p.costPrice || 0);
        }, 0);

        var low = App.lowStock();
        var exp = App.expiring();
        var alertSet = new Set();
        low.forEach(function (p) { alertSet.add(p.id); });
        exp.forEach(function (p) { alertSet.add(p.id); });

        return {
            todayTotal: todayTotal,
            todayProfit: todayProfit,
            todayBills: todayBills,
            stockValue: stockValue,
            activeCount: products.length,
            lowCount: low.length,
            expCount: exp.length,
            alertCount: alertSet.size,
            low: low,
            exp: exp,
            sales: sales
        };
    }

    // ---------------------------------------------------------------
    // 7-day sales series (local dates, not UTC)
    // ---------------------------------------------------------------
    function last7Days() {
        var days = [];
        var sales = (API.data && API.data.sales) || [];
        var byDay = {};
        sales.forEach(function (s) {
            var k = App.dayKey(s.date);
            byDay[k] = (byDay[k] || 0) + (s.total || 0);
        });
        for (var i = 6; i >= 0; i--) {
            var d = new Date();
            d.setHours(0, 0, 0, 0);
            d.setDate(d.getDate() - i);
            var key = App.dayKey(d);
            days.push({ date: d, key: key, total: byDay[key] || 0 });
        }
        return days;
    }

    // ---------------------------------------------------------------
    // Top products (by revenue across all time)
    // ---------------------------------------------------------------
    function topProducts(limit) {
        var sales = (API.data && API.data.sales) || [];
        var map = {};
        sales.forEach(function (s) {
            (s.items || []).forEach(function (it) {
                var k = it.productId;
                if (!map[k]) {
                    map[k] = { id: k, name: it.name, qty: 0, revenue: 0 };
                }
                map[k].qty += it.qty;
                map[k].revenue += it.qty * it.price;
            });
        });
        var arr = Object.keys(map).map(function (k) { return map[k]; });
        arr.sort(function (a, b) { return b.revenue - a.revenue; });
        return arr.slice(0, limit || 5);
    }

    // ---------------------------------------------------------------
    // Renderers
    // ---------------------------------------------------------------
    function renderStats(s) {
        var alertColor = s.alertCount > 0 ? 'bad' : 'ok';
        return ''
            + '<div class="stats-grid">'
            + card(App.money(s.todayTotal), 'Sales today', '', '')
            + card(App.money(s.todayProfit), 'Profit today', '', s.todayProfit > 0 ? 'ok' : '')
            + card(App.money(s.stockValue), 'Stock value (cost)', '', '')
            + card(
                String(s.alertCount),
                'Products needing attention',
                '',
                alertColor
            )
            + '</div>';
    }

    function card(value, label, icon, tone) {
        var toneClass = tone ? ' ' + tone : '';
        return ''
            + '<div class="stat-card">'
            + '<span class="stat-value' + toneClass + '">' + App.esc(value) + '</span>'
            + '<span class="stat-label">' + App.esc(label) + '</span>'
            + '</div>';
    }

    function renderChart() {
        var days = last7Days();
        var max = days.reduce(function (m, d) { return Math.max(m, d.total); }, 0);
        if (max <= 0) max = 1;

        var bars = days.map(function (d) {
            var pct = d.total > 0 ? Math.max(4, Math.round((d.total / max) * 100)) : 0;
            var label = d.total > 0
                ? '₹' + Math.round(d.total).toLocaleString('en-IN')
                : '';
            return ''
                + '<div class="chart-bar" title="' + App.esc(App.date(d.date) + ' · ' + App.money(d.total)) + '">'
                + '<span class="chart-value">' + App.esc(label) + '</span>'
                + '<div class="chart-fill" style="height:' + pct + '%"></div>'
                + '<span class="chart-label">' + App.esc(App.weekday(d.date)) + '</span>'
                + '</div>';
        }).join('');

        var weekTotal = days.reduce(function (a, d) { return a + d.total; }, 0);

        return ''
            + '<div class="card">'
            + '<div class="row" style="justify-content:space-between;margin-bottom:6px">'
            + '<h3 style="margin:0">Sales · last 7 days</h3>'
            + '<span class="muted" style="font-size:13px">Total '
            + App.esc(App.money(weekTotal)) + '</span>'
            + '</div>'
            + '<div class="chart">' + bars + '</div>'
            + '</div>';
    }

    function renderTopProducts() {
        var top = topProducts(5);
        if (!top.length) {
            return '<div class="card"><h3>Top products</h3>'
                + '<div class="empty">No sales yet.</div></div>';
        }
        var rows = top.map(function (t, i) {
            return ''
                + '<tr>'
                + '<td>' + (i + 1) + '</td>'
                + '<td>' + App.esc(t.name) + '</td>'
                + '<td class="right num">' + t.qty + '</td>'
                + '<td class="right num">' + App.esc(App.money(t.revenue)) + '</td>'
                + '</tr>';
        }).join('');

        return ''
            + '<div class="card">'
            + '<h3>Top products</h3>'
            + '<div class="table-wrap" style="border:0;box-shadow:none">'
            + '<table>'
            + '<thead><tr>'
            + '<th style="width:36px">#</th>'
            + '<th>Product</th>'
            + '<th class="right">Sold</th>'
            + '<th class="right">Revenue</th>'
            + '</tr></thead>'
            + '<tbody>' + rows + '</tbody>'
            + '</table>'
            + '</div>'
            + '</div>';
    }

    function renderRestock(s) {
        if (!s.low.length) {
            return ''
                + '<div class="card">'
                + '<h3>Restock soon</h3>'
                + '<div class="empty">Every product is above its minimum level. 🎉</div>'
                + '</div>';
        }
        var items = s.low.slice(0, 5).map(function (p) {
            var danger = App.isOut(p) ? ' danger' : '';
            var stateText = App.isOut(p) ? 'Out of stock' : (p.qty + ' left · min ' + p.minQty);
            return ''
                + '<div class="alert-row' + danger + '">'
                + '<div class="alert-info">'
                + '<b>' + App.esc(p.name) + '</b>'
                + '<small>' + App.esc(stateText) + '</small>'
                + '</div>'
                + '<button class="btn btn-sm" data-restock="' + p.id + '">Restock</button>'
                + '</div>';
        }).join('');

        var extra = s.low.length > 5
            ? '<div style="text-align:right;margin-top:4px">'
            + '<button class="btn btn-ghost btn-sm" data-view-alerts>View all '
            + s.low.length + ' →</button></div>'
            : '';

        return ''
            + '<div class="card">'
            + '<h3>Restock soon (' + s.low.length + ')</h3>'
            + items
            + extra
            + '</div>';
    }

    function renderExpiring(s) {
        if (!s.exp.length) {
            return ''
                + '<div class="card">'
                + '<h3>Expiring soon</h3>'
                + '<div class="empty">Nothing expiring in the alert window.</div>'
                + '</div>';
        }
        var items = s.exp.slice(0, 5).map(function (p) {
            var d = App.daysUntil(p.expiry);
            var when = d < 0
                ? 'Expired ' + Math.abs(d) + 'd ago'
                : (d === 0 ? 'Expires today'
                    : d === 1 ? 'Expires tomorrow'
                        : 'In ' + d + ' days');
            return ''
                + '<div class="alert-row' + (d < 0 ? ' danger' : '') + '">'
                + '<div class="alert-info">'
                + '<b>' + App.esc(p.name) + '</b>'
                + '<small>' + App.esc(when + ' · ' + App.date(p.expiry)) + '</small>'
                + '</div>'
                + '</div>';
        }).join('');

        return ''
            + '<div class="card">'
            + '<h3>Expiring soon (' + s.exp.length + ')</h3>'
            + items
            + '</div>';
    }

    function renderQuickActions() {
        return ''
            + '<div class="row" style="margin-bottom:16px">'
            + '<button class="btn btn-primary" data-action="new-bill">+ New bill</button>'
            + '<button class="btn btn-ghost"   data-action="add-product">+ Add product</button>'
            + '<button class="btn btn-ghost"   data-action="view-alerts">View alerts</button>'
            + '</div>';
    }

    // ---------------------------------------------------------------
    // View entry point
    // ---------------------------------------------------------------
    Views.dashboard = function (main) {
        var s = summarise();

        var subtitle = s.todayBills === 0
            ? 'No bills yet today — ready when you are.'
            : (s.todayBills + ' bill' + (s.todayBills === 1 ? '' : 's')
                + ' today from ' + s.activeCount + ' active products.');

        var html = ''
            + '<h2 class="page-title">Dashboard</h2>'
            + '<p class="page-subtitle">' + App.esc(subtitle) + '</p>'
            + renderQuickActions()
            + renderStats(s)
            + '<div class="grid-2">'
            + renderChart()
            + renderRestock(s)
            + '</div>'
            + '<div class="grid-2" style="margin-top:16px">'
            + renderTopProducts()
            + renderExpiring(s)
            + '</div>';

        main.innerHTML = html;
        bind(main);
    };

    // ---------------------------------------------------------------
    // Event wiring
    // ---------------------------------------------------------------
    function bind(main) {
        // Quick action buttons
        main.querySelectorAll('[data-action]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                var a = btn.dataset.action;
                if (a === 'new-bill') App.navigate('billing');
                if (a === 'view-alerts') App.navigate('alerts');
                if (a === 'add-product') {
                    // Inventory view auto-opens the add dialog when this query flag is set
                    App.navigate('inventory');
                    setTimeout(function () {
                        var add = document.querySelector('#main [data-add-product]');
                        if (add) add.click();
                    }, 50);
                }
            });
        });

        // Restock buttons inside the low-stock card
        main.querySelectorAll('[data-restock]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                App.openStockIn(Number(btn.dataset.restock));
            });
        });

        // "View all" inside low-stock card
        var va = main.querySelector('[data-view-alerts]');
        if (va) {
            va.addEventListener('click', function () { App.navigate('alerts'); });
        }
    }

    // ---------------------------------------------------------------
    // Small helper to keep unused code out of lint warnings
    // ---------------------------------------------------------------
    void escapeCss;
})();