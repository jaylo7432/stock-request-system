const http = require('http');
const url = require('url');
const crypto = require('crypto');
const { loadConfig, verifyPassword, getUserByUsername } = require('./db');
const masterdata = require('./masterdata');
const items = require('./items');

const sessions = new Map(); // token -> { user, expires }
const SESSION_HOURS = 8;

function readBody(req) {
    return new Promise((resolve, reject) => {
        let data = '';
        req.on('data', (chunk) => { data += chunk; });
        req.on('end', () => resolve(data));
        req.on('error', reject);
    });
}

function sendJson(res, status, obj) {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*' });
    res.end(JSON.stringify(obj));
}

function getSessionFromReq(req) {
    const auth = req.headers['authorization'] || '';
    const token = auth.startsWith('Bearer') ? auth.slice(7) : null;
    if (!token) return null;
    const s = sessions.get(token);
    if (!s) return null;
    if (s.expires < Date.now()) { sessions.delete(token); return null; }
    return s;
}

function requireAuth(req, res) {
    const session = getSessionFromReq(req);
    if (!session) {
        sendJson(res, 401, { error: 'not logged in' });
        return null;
    }
    return session;
}

function requireAdmin(req, res) {
    const session = requireAuth(req, res);
    if (!session) return null;
    if (session.user.role !== 'admin') {
        sendJson(res, 403, { error: 'admin only' });
        return null;
    }
    return session;
}

function requireRole(req, res, roles) {
    const session = requireAuth(req, res);
    if (!session) return null;
    if (!roles.includes(session.user.role)) {
        sendJson(res, 403, { error: 'forbidden' });
        return null;
    }
    return session;
}

const server = http.createServer(async (req, res) => {
    let parsed, pathname;
    try {
        parsed = url.parse(req.url, true);
        pathname = decodeURIComponent(parsed.pathname);
    } catch (e) {
        return sendJson(res, 400, { error: 'bad request URL' });
    }

    if (req.method === 'GET' && pathname === '/api/auth-config') {
        const cfg = loadConfig();
        return sendJson(res, 200, { requireLogin: !!cfg.requireLogin });
    }

    if (req.method === 'POST' && pathname === '/api/login') {
        let body;
        try {
            body = JSON.parse((await readBody(req)) || '{}');
        } catch (e) {
            return sendJson(res, 400, { error: 'invalid JSON body' });
        }
        const { username, password } = body;
        const user = await getUserByUsername(username || '');
        if (!user || !user.active) {
            return sendJson(res, 401, { ok: false, error: 'invalid username or password' });
        }
        if (!verifyPassword(password || '', user.password_hash)) {
            return sendJson(res, 401, { ok: false, error: 'invalid username or password' });
        }
        const token = crypto.randomBytes(24).toString('hex');
        sessions.set(token, {
            expires: Date.now() + SESSION_HOURS * 3600 * 1000,
            user: { id: user.id, username: user.username, displayName: user.full_name, role: user.role },
        });
        return sendJson(res, 200, { ok: true, token, user: { id: user.id, username: user.username, displayName: user.full_name, role: user.role } });
    }

    const masterMatch = pathname.match(/^\/api\/(departments|branches|units|categories)(?:\/(\d+))?$/);
    if (masterMatch) {
        const key = masterMatch[1];
        const id = masterMatch[2] ? Number(masterMatch[2]) : null;

        if (req.method === 'GET' && !id) {
            if (!requireAuth(req, res)) return;
            const rows = await masterdata.list(key);
            return sendJson(res, 200, { rows });
        }

        if (req.method === 'POST' && !id) {
            if (!requireAdmin(req, res)) return;
            let body;
            try { body = JSON.parse((await readBody(req)) || '{}'); }
            catch (e) { return sendJson(res, 400, { error: 'invalid JSON body' }); }
            if (!body.name || !body.name.trim()) {
                return sendJson(res, 400, { error: 'name is required' });
            }
            const newId = await masterdata.create(key, body.name.trim());
            return sendJson(res, 200, { ok: true, id: newId });
        }

        if (req.method === 'PUT' && id) {
            if (!requireAdmin(req, res)) return;
            let body;
            try { body = JSON.parse((await readBody(req)) || '{}'); }
            catch (e) { return sendJson(res, 400, { error: 'invalid JSON body' }); }
            if (!body.name || !body.name.trim()) {
                return sendJson(res, 400, { error: 'name is required' });
            }
            await masterdata.update(key, id, body.name.trim());
            return sendJson(res, 200, { ok: true });
        }

        if (req.method === 'DELETE' && id) {
            if (!requireAdmin(req, res)) return;
            await masterdata.remove(key, id);
            return sendJson(res, 200, { ok: true });
        }
    }

    const itemsMatch = pathname.match(/^\/api\/items(?:\/(\d+))?$/);
    if (itemsMatch) {
        const id = itemsMatch[1] ? Number(itemsMatch[1]) : null;

        if (req.method === 'GET' && !id) {
            if (!requireAuth(req, res)) return;
            const rows = await items.listItems();
            return sendJson(res, 200, { rows });
        }

        if (req.method === 'POST' && !id) {
            if (!requireAdmin(req, res)) return;
            let body;
            try { body = JSON.parse((await readBody(req)) || '{}'); }
            catch (e) { return sendJson(res, 400, { error: 'invalid JSON body' }); }
            if (!body.name || !body.unit_id) {
                return sendJson(res, 400, { error: 'name and unit_id are required' });
            }
            const newId = await items.createItem(body.name.trim(), body.unit_id, body.category_id, body.min_stock_alert);
            return sendJson(res, 200, { ok: true, id: newId });
        }

        if (req.method === 'PUT' && id) {
            if (!requireAdmin(req, res)) return;
            let body;
            try { body = JSON.parse((await readBody(req)) || '{}'); }
            catch (e) { return sendJson(res, 400, { error: 'invalid JSON body' }); }
            if (!body.name || !body.unit_id) {
                return sendJson(res, 400, { error: 'name and unit_id are required' });
            }
            await items.updateItem(id, body);
            return sendJson(res, 200, { ok: true });
        }
    }

    const stockInMatch = pathname.match(/^\/api\/items\/(\d+)\/stock-in$/);
    if (stockInMatch) {
        const itemId = Number(stockInMatch[1]);

        if (req.method === 'GET') {
            if (!requireAuth(req, res)) return;
            const rows = await items.listStockInHistory(itemId);
            return sendJson(res, 200, { rows });
        }

        if (req.method === 'POST') {
            const session = requireRole(req, res, ['admin', 'warehouse_staff']);
            if (!session) return;
            let body;
            try { body = JSON.parse((await readBody(req)) || '{}'); }
            catch (e) { return sendJson(res, 400, { error: 'invalid JSON body' }); }
            if (!body.qty || body.qty <= 0 || body.unit_cost == null || body.unit_cost < 0) {
                return sendJson(res, 400, { error: 'qty and unit_cost are required and must be valid' });
            }
            const result = await items.stockIn(itemId, body.qty, body.unit_cost, body.note, session.user.id);
            return sendJson(res, 200, { ok: true, ...result });
        }
    }

    return sendJson(res, 400, { error: 'not found' });
});

const cfg = loadConfig();
server.listen(cfg.port || 3100, () => {
    console.log(`✅ Stock-request backend running at http://localhost:${cfg.port || 3100}`);
});