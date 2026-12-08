/* ============================================================
   api.js — network layer, session token, data cache
   Exposes window.API. Loaded first among the JS modules.
   ============================================================ */
(function () {
    'use strict';

    var TOKEN_KEY = 'sl_token';
    var listeners = new Set();

    var _token = null;
    var _data = null;

    // Try to restore a token from the current browser session.
    try { _token = sessionStorage.getItem(TOKEN_KEY) || null; } catch (e) { }

    function setToken(t) {
        _token = t || null;
        try {
            if (_token) sessionStorage.setItem(TOKEN_KEY, _token);
            else sessionStorage.removeItem(TOKEN_KEY);
        } catch (e) { }
    }

    function emit(reason) {
        listeners.forEach(function (fn) {
            try { fn(reason); }
            catch (e) { console.error('[api listener]', e); }
        });
    }

    // --------------------------------------------------------------
    // Core request wrapper
    // --------------------------------------------------------------
    async function request(method, path, body) {
        var headers = { 'Content-Type': 'application/json' };
        if (_token) headers['Authorization'] = 'Bearer ' + _token;

        var opts = { method: method, headers: headers };
        if (body !== undefined) opts.body = JSON.stringify(body);

        var res;
        try {
            res = await fetch(path, opts);
        } catch (e) {
            throw new Error('Cannot reach the server. Is it running?');
        }

        var text = await res.text();
        var json = null;
        if (text) {
            try { json = JSON.parse(text); }
            catch (e) { json = { error: text.slice(0, 200) }; }
        }

        if (!res.ok) {
            // Session expired or server was restarted — clear locally.
            if (res.status === 401 && _token) {
                setToken(null);
                _data = null;
                emit('auth');
            }
            var err = new Error((json && json.error) || ('Request failed (' + res.status + ')'));
            err.status = res.status;
            throw err;
        }

        return json;
    }

    // --------------------------------------------------------------
    // Public API
    // --------------------------------------------------------------
    window.API = {
        get token() { return _token; },
        get data() { return _data; },

        /** Register a listener: fn(reason) where reason is 'data' or 'auth'. */
        onChange: function (fn) {
            listeners.add(fn);
            return function () { listeners.delete(fn); };
        },

        // HTTP shorthands
        get: function (path) { return request('GET', path); },
        post: function (path, body) { return request('POST', path, body === undefined ? {} : body); },
        put: function (path, body) { return request('PUT', path, body === undefined ? {} : body); },
        del: function (path) { return request('DELETE', path); },

        // ------------------------------------------------------------
        // Auth
        // ------------------------------------------------------------
        async login(username, password) {
            var r = await request('POST', '/api/login', { username: username, password: password });
            if (!r || !r.token) throw new Error('Unexpected response from server');
            setToken(r.token);
            return r.user;
        },

        logout() {
            setToken(null);
            _data = null;
        },

        // ------------------------------------------------------------
        // Data cache
        // ------------------------------------------------------------
        async loadData() {
            var d = await request('GET', '/api/data');
            _data = d;
            emit('data');
            return d;
        },

        /** Alias — semantically nicer to call after a mutation. */
        reload() { return this.loadData(); },

        // ------------------------------------------------------------
        // Convenience lookups (safe even before first load — return null)
        // ------------------------------------------------------------
        product: function (id) {
            if (!_data) return null;
            return _data.products.find(function (p) { return p.id === Number(id); }) || null;
        },
        products: function () {
            return _data ? _data.products.filter(function (p) { return p.active !== false; }) : [];
        },
        category: function (id) {
            if (!_data) return null;
            return _data.categories.find(function (c) { return c.id === Number(id); }) || null;
        },
        supplier: function (id) {
            if (!_data) return null;
            return _data.suppliers.find(function (s) { return s.id === Number(id); }) || null;
        }
    };
})();