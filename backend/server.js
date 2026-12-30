const http = require('http');
const url = require('url');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const formidable = require('formidable');
const { loadConfig, verifyPassword, getUserByUsername } = require('./db');
const masterdata = require('./masterdata');
const items = require('./items');
const requests = require('./requests');

const sessions = new Map();
const SESSION_HOURS = 8;

const STOCK_IN_UPLOAD_DIR = path.join(__dirname, 'uploads', 'stock-in');
fs.mkdirSync(STOCK_IN_UPLOAD_DIR, { recursive: true });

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
    try {
        await handleRequest(req, res);
    } catch (e) {
        console.error('Unhandled error:', e);
        if (!res.headersSent) {
            sendJson(res, 500, { error: 'internal server error' });
        }
    }
});

async function handleRequest(req, res) {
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
            user: { id: user.id, username: user.username, displayName: user.full_name, role: user.role, department_id: user.department_id },
        });
        return sendJson(res, 200, { ok: true, token, user: { id: user.id, username: user.username, displayName: user.full_name, role: user.role, department_id: user.department_id } });

    }

    const masterMatch = pathname.match(/^\/api\/(departments|branches|units|categories|importers)(?:\/(\d+))?$/);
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
            const newId = await masterdata.create(key, body.name.trim(), body.active);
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
            await masterdata.update(key, id, body.name.trim(), body.active);
            return sendJson(res, 200, { ok: true });
        }

            if (req.method === 'DELETE' && id) {
            if (!requireAdmin(req, res)) return;
            try {
                await masterdata.remove(key, id);
                return sendJson(res, 200, { ok: true });
            } catch (e) {
                return sendJson(res, 400, { error: e.message || 'Failed to delete' });
            }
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
            const session = requireAdmin(req, res);
            if (!session) return;
            let body;
            try { body = JSON.parse((await readBody(req)) || '{}'); }
            catch (e) { return sendJson(res, 400, { error: 'invalid JSON body' }); }
            if (!body.name || !body.unit_id) {
                return sendJson(res, 400, { error: 'name and unit_id are required' });
            }
            const newId = await items.createItem(body.name.trim(), body.unit_id, body.category_id, body.min_stock_alert, session.user.id);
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

        if (req.method === 'DELETE' && id) {
            if (!requireAdmin(req, res)) return;
            try {
                await items.removeItem(id);
                return sendJson(res, 200, { ok: true });
            } catch (e) {
                return sendJson(res, 400, { error: e.message || 'Failed to delete item' });
            }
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


        if(req.method === 'POST'){
            const session = requireRole(req, res, ['admin', 'warehouse_staff']);
            if(!session) return;
            let body;
            try { body = JSON.parse((await readBody(req)) || '{}');}
            catch (e) {return sendJson(res, 400,{error: 'invalid JSON body'}); }
            if(!body.qty || body.qty <= 0 || body.unit_cost == null || body.unit_cost < 0) {
                return sendJson(res,400, {error: 'qty and unit_cost are required and must br valid'});
            }
            const newId = await items.createStockIn(
                 itemId, body.qty, body.unit_cost, body.note, session.user.id,
                body.importer_id || null, body.quarter || null, body.year || null, body.import_date || null
            );
            return sendJson(res, 200,{ok:true, id:newId, pending:true});
        }
    }


    const stockInDocMatch = pathname.match(/^\/api\/stock-in\/(\d+)\/document$/);
    if(stockInDocMatch) {
        const batcjId = Number(stockInActionMatch[1]);

        if(req.method === 'POST') {
            const session = requireRole(req, res, ['admin','warehouse_staff']);
            if (!session) return;
            const form = new formidable.IncomingForm({ uploadDir: STOCK_IN_UPLOAD_DIR, keepExtensions: true});
            form.parse(req, async (err, fields, files) => {
                if (err) return sendJson(res,400, {error: 'Upload failed'});
                const file = files.document && files.document[0];
                if (!file) return sendJson(res,400 ,{error:'No file received'});
                try{
                    await items.attachStockInDocument(batcjId, file.newFilename, file.originalFilename);
                    return sendJson (res,200, {ok : true});
                } catch (e) {
                    return sendJson (res,400,{error: e.message || 'Failed to save document'});
                }
            });
            return;
        }
        if (req.method === 'GET') {
            const headerToken = (req.headers['authorization'] || '').startsWith('Bearer')
                ? req.headers['authorization'].slice(7)
                : null;
            const token = headerToken || parsed.query.token;
            const session = token ? sessions.get(token) : null;
            if (!session || session.expires < Date.now()) {
                return sendJson(res, 401, { error: 'not logged in' });
            }
            const doc = await items.getStockInDocument(batchId);
            if (!doc || !doc.documentPath) return sendJson(res, 404, { error: 'No document attached' });
            const fullPath = path.join(STOCK_IN_UPLOAD_DIR, doc.documentPath);
            if (!fs.existsSync(fullPath)) return sendJson(res, 404, { error: 'File not found' });
            res.writeHead(200, {
                'Content-Type': 'application/octet-stream',
                'Content-Disposition': `attachment; filename="${encodeURIComponent(doc.documentName || doc.documentPath)}"`,
                'Access-Control-Allow-Origin': '*',
            });
            fs.createReadStream(fullPath).pipe(res);
            return;
        }
    }

    if(req.method === 'GET' && pathname === '/api/stock-in/all'){
        if(!requireRole(req, res, ['admin', 'warehouse_staff'])) return;
        const rows = await items.listAllStockIns();
        return sendJson(res,200,{rows});
    }

     if (req.method === 'GET' && pathname === '/api/stock-in/pending') {
        if (!requireRole(req, res, ['admin', 'warehouse_head'])) return;
        const rows = await items.listPendingStockIns();
        return sendJson(res, 200, { rows });
    }

    if (req.method === 'GET' && pathname === '/api/stock-in/approved') {
        if (!requireRole(req, res, ['admin','warehouse_head','warehouse_staff'])) return;
        const rows = await items.listApprovedStockIns();
        return sendJson(res,200,{rows});
    }

    if (req.method === 'GET' && pathname === '/api/stock-in/rejected') {
        if (!requireRole(req, res, ['admin', 'warehouse_head', 'warehouse_staff'])) return;
        const rows = await items.listRejectedStockIns();
        return sendJson(res, 200, { rows });
    }

    if(req.method === 'GET' && pathname === '/api/reports/quarterly-summary') {
        if (!requireAuth(req,res)) return;
        const year = Number(parsed.query.year);
        if(!year) return sendJson(res,400, {error: 'year is required '});
        const rows = await items.getQuarterlySummary(year);
        return sendJson(res,200, { rows });
    }

    if(req.method === 'GET' && pathname === '/api/reports/quarterly-summary/detail') {
        if (!requireAuth(req,res)) return;
        const year = Number(parsed.query.year);
        const quarter = Number(parsed.query.quarter);
        if (!year || !quarter) return sendJson(res,400,{error: 'year and quarter are required'});
        const rows = await items.getQuarterlyDetail(year,quarter);
        return sendJson(res, 200, { rows });
    }


    const stockInActionMatch = pathname.match(/^\/api\/stock-in\/(\d+)\/(approve|reject)$/);
    if (req.method === 'POST' && stockInActionMatch) {
        const batchId = Number(stockInActionMatch[1]);
        const action = stockInActionMatch[2];
        const session = requireRole(req, res, ['admin', 'warehouse_head']);
        if (!session) return;
        let body;
        try { body = JSON.parse((await readBody(req)) || '{}'); }
        catch (e) { return sendJson(res, 400, { error: 'invalid JSON body' }); }

        try {
            if (action === 'approve') {
                const result = await items.approveStockIn(batchId, session.user.id);
                return sendJson(res, 200, { ok: true, ...result });
            }
            if (action === 'reject') {
                await items.rejectStockIn(batchId, session.user.id, body.reason);
                return sendJson(res, 200, { ok: true });
            }
        } catch (e) {
            return sendJson(res, 400, { error: e.message || 'Failed to process stock-in' });
        }
    }



    if (req.method === 'POST' && pathname === '/api/requests') {
        const session = requireAuth(req, res);
        if (!session) return;
        let body;
        try { body = JSON.parse((await readBody(req)) || '{}'); }
        catch (e) { return sendJson(res, 400, { error: 'invalid JSON body' }); }
        if (!Array.isArray(body.items) || body.items.length === 0) {
            return sendJson(res, 400, { error: 'items are required' });
        }
        const newId = await requests.createRequest(session.user.id, body.branch_id, body.note, body.items);
        return sendJson(res, 200, { ok: true, id: newId });
    }

    if (req.method === 'GET' && pathname === '/api/requests') {
        if (!requireAuth(req, res)) return;
        const rows = await requests.listRequests();
        return sendJson(res, 200, { rows });
    }

    const requestDetailMatch = pathname.match(/^\/api\/requests\/(\d+)$/);
    if (req.method === 'GET' && requestDetailMatch) {
        if (!requireAuth(req, res)) return;
        const detail = await requests.getRequestById(Number(requestDetailMatch[1]));
        if (!detail) return sendJson(res, 404, { error: 'request not found' });
        return sendJson(res, 200, detail);
    }

        const requestActionMatch = pathname.match(/^\/api\/requests\/(\d+)\/(approve|reject|fulfill|confirm|reject-warehouse|pickup)$/);
    if (req.method === 'POST' && requestActionMatch) {
        const requestId = Number(requestActionMatch[1]);
        const action = requestActionMatch[2];
        let body;
        try { body = JSON.parse((await readBody(req)) || '{}'); }
        catch (e) { return sendJson(res, 400, { error: 'invalid JSON body' }); }

        if (action === 'approve') {
            const session = requireRole(req, res, ['admin', 'dept_head']);
            if (!session) return;
            await requests.approveByDept(requestId, session.user.id);
            return sendJson(res, 200, { ok: true });
        }

        if (action === 'reject') {
            const session = requireRole(req, res, ['admin', 'dept_head']);
            if (!session) return;
            await requests.rejectByDept(requestId, session.user.id, body.reason);
            return sendJson(res, 200, { ok: true });
        }

        if (action === 'fulfill') {
            const session = requireRole(req, res, ['admin', 'warehouse_staff']);
            if (!session) return;
            if (!Array.isArray(body.fulfillments) || body.fulfillments.length === 0) {
                return sendJson(res, 400, { error: 'fulfillments are required' });
            }
            await requests.fulfillItems(requestId, session.user.id, body.fulfillments);
            return sendJson(res, 200, { ok: true });
        }

        if (action === 'confirm') {
            const session = requireRole(req, res, ['admin', 'warehouse_head']);
            if (!session) return;
            await requests.confirmByWarehouseHead(requestId, session.user.id);
            return sendJson(res, 200, { ok: true });
        }

        if (action === 'reject-warehouse') {
            const session = requireRole(req, res, ['admin' , 'warehouse_head']);
            if (!session) return;
            await requests.rejectByWarehouseHead(requestId,session.user.id);
            return sendJson(res, 200, {ok: true});
        }
         if (action === 'pickup') {
            const session = requireRole(req, res, ['admin', 'picker']);
            if (!session) return;
            await requests.confirmPickup(requestId, session.user.id);
            return sendJson(res, 200, { ok: true });
        }
    }

    return sendJson(res, 400, { error: 'not found' });
}

const cfg = loadConfig();
server.listen(cfg.port || 3100, () => {
    console.log(`✅ Stock-request backend running at http://localhost:${cfg.port || 3100}`);
});