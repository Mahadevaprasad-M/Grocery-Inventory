/* ============================================================
   billing.js — counter / POS screen
   Registers Views.billing.
   Loaded after app.js.
   ============================================================ */
(function () {
    'use strict';

    window.Views = window.Views || {};

    // Module-level state — survives view navigation
    var cart = [];                                       // [{productId, name, price, qty, unit, maxQty}]
    var meta = { customer: '', discount: 0, paymentMode: 'Cash' };
    var HELD_KEY = 'sl_held_bills';
    var busy = false;

    // ---------------------------------------------------------------
    // Held-bill storage
    // ---------------------------------------------------------------
    function loadHeld() {
        try { return JSON.parse(localStorage.getItem(HELD_KEY) || '[]'); }
        catch (e) { return []; }
    }
    function saveHeld(arr) {
        try { localStorage.setItem(HELD_KEY, JSON.stringify(arr)); } catch (e) { }
    }

    // ---------------------------------------------------------------
    // Cart mutations
    // ---------------------------------------------------------------
    function addById(productId, qty) {
        var p = API.product(productId);
        if (!p || p.active === false) { App.toast('Product not found'); return; }
        if (p.qty <= 0) { App.toast(p.name + ' is out of stock'); return; }

        var existing = cart.find(function (c) { return c.productId === p.id; });
        var newQty = (existing ? existing.qty : 0) + qty;
        if (newQty > p.qty) {
            App.toast('Only ' + p.qty + ' ' + (p.unit || 'units') + ' of ' + p.name + ' in stock');
            return;
        }

        if (existing) {
            existing.qty = newQty;
            existing.maxQty = p.qty;
        } else {
            cart.push({
                productId: p.id,
                name: p.name,
                price: p.price,
                qty: qty,
                unit: p.unit,
                maxQty: p.qty
            });
        }
        renderCart();
        renderTotals();
        clearSearchAndRefocus();
    }

    function setQty(idx, newQty) {
        var item = cart[idx];
        if (!item) return;
        var p = API.product(item.productId);
        var max = p ? p.qty : item.maxQty;
        var q = parseInt(newQty, 10);
        if (!Number.isInteger(q) || q < 1) q = 1;
        if (q > max) {
            q = max;
            App.toast('Only ' + max + ' in stock');
        }
        item.qty = q;
        item.maxQty = max;
        renderCart();
        renderTotals();
    }

    function removeItem(idx) {
        if (idx < 0 || idx >= cart.length) return;
        cart.splice(idx, 1);
        renderCart();
        renderTotals();
    }

    function clearCart() {
        if (!cart.length && !meta.customer && !meta.discount) return;
        if (!confirm('Clear the current bill?')) return;
        cart = [];
        meta = { customer: '', discount: 0, paymentMode: 'Cash' };
        var c = document.getElementById('billCust');
        var p = document.getElementById('billPay');
        var d = document.getElementById('billDisc');
        if (c) c.value = '';
        if (p) p.value = 'Cash';
        if (d) d.value = '0';
        renderCart();
        renderTotals();
        App.toast('Bill cleared');
    }

    // ---------------------------------------------------------------
    // Render — search results
    // ---------------------------------------------------------------
    function renderResults(query) {
        var el = document.getElementById('billResults');
        if (!el) return;
        var q = String(query || '').trim().toLowerCase();
        if (!q) { el.innerHTML = ''; return; }

        var matches = App.activeProducts()
            .filter(function (p) {
                return p.qty > 0 && (
                    p.name.toLowerCase().indexOf(q) !== -1 ||
                    p.sku.toLowerCase().indexOf(q) !== -1
                );
            })
            .slice(0, 8);

        if (!matches.length) {
            el.innerHTML = '<div class="muted" style="font-size:13px;padding:8px 4px">'
                + 'No matching products in stock.</div>';
            return;
        }

        el.innerHTML = '<div style="background:var(--surf-2);border:1px solid var(--line);'
            + 'border-radius:var(--radius);padding:6px">'
            + matches.map(function (p) {
                var lowTag = App.isLow(p) ? ' <span class="pill low" style="font-size:10px">low</span>' : '';
                return '<button type="button" class="btn btn-ghost btn-sm" data-add="' + p.id + '"'
                    + ' style="display:flex;justify-content:space-between;width:100%;'
                    + 'text-align:left;margin:2px 0;border-color:transparent;gap:10px">'
                    + '<span><b>' + App.esc(p.name) + '</b>' + lowTag
                    + '<br><small class="muted">' + App.esc(p.sku) + '</small></span>'
                    + '<span style="text-align:right;white-space:nowrap">'
                    + App.money(p.price)
                    + '<br><small class="muted">' + p.qty + ' ' + App.esc(p.unit || '') + '</small>'
                    + '</span>'
                    + '</button>';
            }).join('')
            + '</div>';
    }

    // ---------------------------------------------------------------
    // Render — cart table
    // ---------------------------------------------------------------
    function renderCart() {
        var el = document.getElementById('billCart');
        if (!el) return;

        if (!cart.length) {
            el.innerHTML = '<div class="empty" style="padding:18px">'
                + 'No items yet. Search a product above and press <b>Enter</b> to add.</div>';
            return;
        }

        var rows = cart.map(function (item, idx) {
            var subtotal = item.qty * item.price;
            return '<tr>'
                + '<td>'
                + '<div style="font-weight:600">' + App.esc(item.name) + '</div>'
                + '<div class="muted" style="font-size:12px">'
                + App.money(item.price) + ' × ' + item.qty
                + ' ' + App.esc(item.unit || '') + '</div>'
                + '</td>'
                + '<td class="right" style="white-space:nowrap">'
                + '<button type="button" class="btn btn-ghost btn-sm" data-dec="' + idx + '"'
                + ' aria-label="Decrease quantity">−</button> '
                + '<input type="number" min="1" max="' + item.maxQty + '" value="' + item.qty + '"'
                + ' data-qty="' + idx + '"'
                + ' style="width:64px;text-align:center;padding:4px 6px;display:inline-block"> '
                + '<button type="button" class="btn btn-ghost btn-sm" data-inc="' + idx + '"'
                + ' aria-label="Increase quantity">+</button>'
                + '</td>'
                + '<td class="right num" style="font-weight:600">' + App.money(subtotal) + '</td>'
                + '<td class="right">'
                + '<button type="button" class="btn btn-danger btn-sm" data-remove="' + idx + '"'
                + ' aria-label="Remove item">✕</button>'
                + '</td>'
                + '</tr>';
        }).join('');

        el.innerHTML = '<div class="table-wrap" style="border:0;box-shadow:none">'
            + '<table><thead><tr>'
            + '<th>Item</th><th class="right">Qty</th>'
            + '<th class="right">Amount</th><th></th>'
            + '</tr></thead><tbody>' + rows + '</tbody></table></div>';
    }

    // ---------------------------------------------------------------
    // Render — totals + checkout button state
    // ---------------------------------------------------------------
    function renderTotals() {
        var el = document.getElementById('billTotals');
        if (!el) return;

        var subtotal = cart.reduce(function (a, c) { return a + c.qty * c.price; }, 0);
        var itemCount = cart.reduce(function (a, c) { return a + c.qty; }, 0);
        var discRaw = Number(meta.discount) || 0;
        var discount = Math.max(0, Math.min(discRaw, subtotal));
        var total = subtotal - discount;

        el.innerHTML = ''
            + '<div class="sep"></div>'
            + '<div class="total-row"><span>Items</span><b>' + itemCount + '</b></div>'
            + '<div class="total-row"><span>Subtotal</span><b>' + App.money(subtotal) + '</b></div>'
            + (discount > 0
                ? '<div class="total-row"><span>Discount</span><b>− ' + App.money(discount) + '</b></div>'
                : '')
            + '<div class="total-row grand"><span>Total</span><b>' + App.money(total) + '</b></div>';

        var btn = document.getElementById('billCheckout');
        if (btn) {
            btn.disabled = busy || !cart.length;
            btn.textContent = busy ? 'Processing…' : 'Generate bill';
        }
    }

    function updateHeldCount() {
        var el = document.getElementById('billHeldCount');
        if (!el) return;
        var n = loadHeld().length;
        el.textContent = n > 0 ? ' (' + n + ')' : '';
    }

    // ---------------------------------------------------------------
    // Search helpers
    // ---------------------------------------------------------------
    function readQtyInput() {
        var el = document.getElementById('billQty');
        var q = parseInt(el.value, 10);
        if (!Number.isInteger(q) || q < 1) q = 1;
        return q;
    }

    function clearSearchAndRefocus() {
        var s = document.getElementById('billSearch');
        var q = document.getElementById('billQty');
        if (s) { s.value = ''; s.focus(); }
        if (q) q.value = '1';
        renderResults('');
    }

    // ---------------------------------------------------------------
    // Invoice modal
    // ---------------------------------------------------------------
    function showInvoice(sale) {
        var s = (API.data && API.data.settings) || {};
        var items = sale.items.map(function (it) {
            return '<tr>'
                + '<td>' + App.esc(it.name)
                + '<br><small class="muted">× ' + it.qty + ' @ ' + App.money(it.price) + '</small></td>'
                + '<td class="right num">' + App.money(it.qty * it.price) + '</td>'
                + '</tr>';
        }).join('');

        var discountRow = sale.discount > 0
            ? '<div class="total-row"><span>Discount</span><b>− ' + App.money(sale.discount) + '</b></div>'
            : '';

        App.openModal(
            '<div class="invoice-head">'
            + '<h3>' + App.esc(s.shopName || 'StockLedger') + '</h3>'
            + '<small>' + App.esc(s.address || '') + '<br>' + App.esc(s.phone || '') + '</small>'
            + '</div>'
            + '<div style="display:flex;justify-content:space-between;gap:14px;'
            + 'margin-bottom:12px;font-size:13px">'
            + '<div>'
            + '<b>' + App.esc(sale.invoiceNo) + '</b><br>'
            + '<small class="muted">' + App.dateTime(sale.date) + '</small>'
            + '</div>'
            + '<div style="text-align:right">'
            + '<small class="muted">Customer</small><br>'
            + '<b>' + App.esc(sale.customer) + '</b><br>'
            + '<small class="muted">' + App.esc(sale.paymentMode) + '</small>'
            + '</div>'
            + '</div>'
            + '<table style="width:100%">'
            + '<thead><tr><th>Item</th><th class="right">Amount</th></tr></thead>'
            + '<tbody>' + items + '</tbody>'
            + '</table>'
            + '<div class="total-row"><span>Subtotal</span><b>' + App.money(sale.subtotal) + '</b></div>'
            + discountRow
            + '<div class="total-row grand"><span>Total</span><b>' + App.money(sale.total) + '</b></div>'
            + '<div class="row noprint" style="justify-content:flex-end;margin-top:16px;margin-bottom:0">'
            + '<button type="button" class="btn btn-ghost" data-print>Print</button>'
            + '<button type="button" class="btn btn-primary" data-done>Done</button>'
            + '</div>'
        );

        document.querySelector('#modalBody [data-print]').addEventListener('click', function () {
            try { window.print(); } catch (e) { App.toast('Print is not available'); }
        });
        document.querySelector('#modalBody [data-done]').addEventListener('click', App.closeModal);
    }

    // ---------------------------------------------------------------
    // Checkout
    // ---------------------------------------------------------------
    function preflight() {
        if (!cart.length) return 'Add at least one item to the bill';
        var subtotal = cart.reduce(function (a, c) { return a + c.qty * c.price; }, 0);
        var disc = Number(meta.discount) || 0;
        if (disc < 0) return 'Discount cannot be negative';
        if (disc > subtotal) return 'Discount cannot exceed the subtotal';

        var errors = [];
        cart.forEach(function (item) {
            var p = API.product(item.productId);
            if (!p || p.active === false) {
                errors.push(item.name + ' is no longer available');
            } else if (item.qty > p.qty) {
                errors.push(p.name + ' only has ' + p.qty + ' in stock');
            }
        });
        if (errors.length) return errors.join('. ');
        return null;
    }

    async function checkout() {
        if (busy) return;
        var err = preflight();
        if (err) { App.toast(err); return; }

        busy = true;
        renderTotals();

        try {
            var payload = {
                customer: meta.customer || 'Walk-in',
                paymentMode: meta.paymentMode || 'Cash',
                discount: Number(meta.discount) || 0,
                items: cart.map(function (c) {
                    return { productId: c.productId, qty: c.qty };
                })
            };

            var resp = await API.post('/api/sales', payload);
            var sale = resp.sale;

            // Reset before re-rendering so the new bill starts empty
            cart = [];
            meta = { customer: '', discount: 0, paymentMode: 'Cash' };
            busy = false;

            showInvoice(sale);
            App.toast('Bill generated · ' + sale.invoiceNo);

            // Reload data (updates nav badge + stock), re-renders current view
            await App.refresh();
        } catch (e) {
            busy = false;
            renderTotals();
            App.toast(e.message || 'Checkout failed');
        }
    }

    // ---------------------------------------------------------------
    // Hold / resume
    // ---------------------------------------------------------------
    function holdBill() {
        if (!cart.length) { App.toast('Cart is empty'); return; }
        var held = loadHeld();
        held.push({
            id: Date.now(),
            customer: meta.customer || 'Walk-in',
            items: cart.slice(),
            discount: Number(meta.discount) || 0,
            paymentMode: meta.paymentMode || 'Cash',
            heldAt: new Date().toISOString()
        });
        saveHeld(held);

        cart = [];
        meta = { customer: '', discount: 0, paymentMode: 'Cash' };
        var c = document.getElementById('billCust');
        var d = document.getElementById('billDisc');
        if (c) c.value = '';
        if (d) d.value = '0';

        renderCart();
        renderTotals();
        updateHeldCount();
        App.toast('Bill held — click Resume to bring it back');
        clearSearchAndRefocus();
    }

    function showHeld() {
        var held = loadHeld();
        if (!held.length) { App.toast('No held bills'); return; }

        var rows = held.map(function (h, i) {
            var total = h.items.reduce(function (a, c) { return a + c.qty * c.price; }, 0) - (h.discount || 0);
            return '<tr>'
                + '<td>'
                + '<b>' + App.esc(h.customer) + '</b><br>'
                + '<small class="muted">' + App.dateTime(h.heldAt) + '</small>'
                + '</td>'
                + '<td class="right">' + h.items.length + ' item' + (h.items.length === 1 ? '' : 's') + '</td>'
                + '<td class="right num">' + App.money(total) + '</td>'
                + '<td class="right" style="white-space:nowrap">'
                + '<button class="btn btn-primary btn-sm" data-resume="' + i + '">Resume</button> '
                + '<button class="btn btn-danger btn-sm" data-del-held="' + i + '"'
                + ' aria-label="Delete held bill">✕</button>'
                + '</td>'
                + '</tr>';
        }).join('');

        App.openModal(
            '<h3 style="margin-top:0">Held bills (' + held.length + ')</h3>'
            + '<div class="table-wrap" style="border:0;box-shadow:none">'
            + '<table><tbody>' + rows + '</tbody></table>'
            + '</div>'
            + '<div class="row" style="justify-content:flex-end;margin-top:14px;margin-bottom:0">'
            + '<button type="button" class="btn btn-ghost" data-close>Close</button>'
            + '</div>'
        );

        document.querySelector('#modalBody [data-close]')
            .addEventListener('click', App.closeModal);

        document.querySelectorAll('#modalBody [data-resume]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                resumeHeld(Number(btn.dataset.resume));
            });
        });
        document.querySelectorAll('#modalBody [data-del-held]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                var idx = Number(btn.dataset.delHeld);
                var arr = loadHeld();
                arr.splice(idx, 1);
                saveHeld(arr);
                App.closeModal();
                updateHeldCount();
                App.toast('Held bill removed');
            });
        });
    }

    function resumeHeld(idx) {
        var arr = loadHeld();
        var h = arr[idx];
        if (!h) return;
        if (cart.length && !confirm(
            'You already have items in the current bill. Replace them with the held bill?'
        )) return;

        // Re-validate against current stock (held bill may be stale)
        var cleaned = [];
        var dropped = 0;
        h.items.forEach(function (it) {
            var p = API.product(it.productId);
            if (!p || p.active === false || p.qty <= 0) { dropped++; return; }
            var q = Math.min(it.qty, p.qty);
            if (q < it.qty) dropped += it.qty - q;
            cleaned.push({
                productId: p.id, name: p.name, price: p.price,
                qty: q, unit: p.unit, maxQty: p.qty
            });
        });

        cart = cleaned;
        meta.customer = h.customer === 'Walk-in' ? '' : h.customer;
        meta.discount = h.discount || 0;
        meta.paymentMode = h.paymentMode || 'Cash';

        arr.splice(idx, 1);
        saveHeld(arr);

        var c = document.getElementById('billCust');
        var p2 = document.getElementById('billPay');
        var d = document.getElementById('billDisc');
        if (c) c.value = meta.customer;
        if (p2) p2.value = meta.paymentMode;
        if (d) d.value = String(meta.discount);

        App.closeModal();
        renderCart();
        renderTotals();
        updateHeldCount();
        App.toast(dropped > 0
            ? 'Resumed — ' + dropped + ' unit(s) removed (out of stock)'
            : 'Held bill resumed');
    }

    // ---------------------------------------------------------------
    // Bindings (set up once)
    // ---------------------------------------------------------------
    function bindAll(main) {
        var search = document.getElementById('billSearch');

        // Search input — live results
        search.addEventListener('input', function () {
            renderResults(search.value);
        });

        // Enter on search → add exact SKU or top match
        search.addEventListener('keydown', function (e) {
            if (e.key === 'Escape') { search.value = ''; renderResults(''); return; }
            if (e.key !== 'Enter') return;
            e.preventDefault();

            var text = search.value.trim();
            var qty = readQtyInput();
            if (!text) return;

            var exact = App.activeProducts().find(function (p) {
                return p.qty > 0 && p.sku.toLowerCase() === text.toLowerCase();
            });
            if (exact) { addById(exact.id, qty); return; }

            var first = document.querySelector('#billResults [data-add]');
            if (first) { addById(Number(first.dataset.add), qty); return; }

            App.toast('No product found for "' + text + '"');
        });

        // Qty input — Enter moves focus to search and stays handy
        document.getElementById('billQty').addEventListener('keydown', function (e) {
            if (e.key === 'Enter') { e.preventDefault(); search.focus(); }
        });

        // Click a search result
        document.getElementById('billResults').addEventListener('click', function (e) {
            var btn = e.target.closest('[data-add]');
            if (!btn) return;
            addById(Number(btn.dataset.add), readQtyInput());
        });

        // Cart table — delegated so re-renders don't need re-binding
        var cartEl = document.getElementById('billCart');
        cartEl.addEventListener('click', function (e) {
            var btn = e.target.closest('button');
            if (!btn) return;
            if (btn.dataset.dec !== undefined) {
                var i = Number(btn.dataset.dec);
                setQty(i, cart[i].qty - 1);
            } else if (btn.dataset.inc !== undefined) {
                var j = Number(btn.dataset.inc);
                setQty(j, cart[j].qty + 1);
            } else if (btn.dataset.remove !== undefined) {
                removeItem(Number(btn.dataset.remove));
            }
        });
        cartEl.addEventListener('change', function (e) {
            var input = e.target;
            if (input.dataset && input.dataset.qty !== undefined) {
                setQty(Number(input.dataset.qty), input.value);
            }
        });

        // Summary fields — read into meta on change (never re-render these inputs)
        document.getElementById('billCust').addEventListener('input', function (e) {
            meta.customer = e.target.value;
        });
        document.getElementById('billPay').addEventListener('change', function (e) {
            meta.paymentMode = e.target.value;
        });
        document.getElementById('billDisc').addEventListener('input', function (e) {
            meta.discount = Number(e.target.value) || 0;
            renderTotals();
        });

        // Action buttons
        document.getElementById('billCheckout').addEventListener('click', checkout);
        document.getElementById('billHold').addEventListener('click', holdBill);
        document.getElementById('billResume').addEventListener('click', showHeld);
        document.getElementById('billClear').addEventListener('click', clearCart);
    }

    // ---------------------------------------------------------------
    // View entry point
    // ---------------------------------------------------------------
    Views.billing = function (main) {
        main.innerHTML = ''
            + '<h2 class="page-title">Billing</h2>'
            + '<p class="page-subtitle">Search a product, press Enter to add, then generate the bill.</p>'
            + '<div class="grid-2">'

            // LEFT — search + cart
            + '<div class="card">'
            + '<div class="row" style="margin-bottom:10px;align-items:flex-end">'
            + '<div class="field" style="flex:1 1 220px;margin-bottom:0">'
            + '<label for="billSearch">Search product</label>'
            + '<input id="billSearch" type="search" placeholder="Name or SKU…"'
            + ' autocomplete="off" autocapitalize="none">'
            + '</div>'
            + '<div class="field" style="width:90px;margin-bottom:0">'
            + '<label for="billQty">Qty</label>'
            + '<input id="billQty" type="number" min="1" value="1">'
            + '</div>'
            + '</div>'
            + '<div id="billResults"></div>'
            + '<div id="billCart" style="margin-top:10px"></div>'
            + '</div>'

            // RIGHT — summary
            + '<div class="card">'
            + '<h3 style="margin-top:0">Bill summary</h3>'
            + '<div class="field">'
            + '<label for="billCust">Customer name</label>'
            + '<input id="billCust" placeholder="Walk-in">'
            + '</div>'
            + '<div class="grid-2" style="gap:12px">'
            + '<div class="field">'
            + '<label for="billPay">Payment mode</label>'
            + '<select id="billPay">'
            + '<option>Cash</option><option>UPI</option><option>Card</option>'
            + '</select>'
            + '</div>'
            + '<div class="field">'
            + '<label for="billDisc">Discount (₹)</label>'
            + '<input id="billDisc" type="number" min="0" step="0.01" value="0">'
            + '</div>'
            + '</div>'
            + '<div id="billTotals"></div>'
            + '<button class="btn btn-primary btn-block" id="billCheckout"'
            + ' style="margin-top:14px">Generate bill</button>'
            + '<div class="row" style="margin-top:10px;margin-bottom:0">'
            + '<button class="btn btn-ghost btn-sm" id="billHold" style="flex:1">Hold</button>'
            + '<button class="btn btn-ghost btn-sm" id="billResume" style="flex:1">'
            + 'Resume<span id="billHeldCount"></span></button>'
            + '<button class="btn btn-danger btn-sm" id="billClear" style="flex:1">Clear</button>'
            + '</div>'
            + '</div>'

            + '</div>';

        // Restore previously entered customer/discount if user navigated away and back
        var c = document.getElementById('billCust');
        var p = document.getElementById('billPay');
        var d = document.getElementById('billDisc');
        if (c) c.value = meta.customer;
        if (p) p.value = meta.paymentMode;
        if (d) d.value = String(meta.discount);

        bindAll(main);
        renderCart();
        renderTotals();
        updateHeldCount();

        setTimeout(function () {
            var s = document.getElementById('billSearch');
            if (s) s.focus();
        }, 30);
    };
})();