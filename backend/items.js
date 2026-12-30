const oracledb = require('oracledb');
const { getPool } = require('./db');

async function listItems() {
    const p = await getPool();
    if (!p) return [];
    const conn = await p.getConnection();
    try {
        const result = await conn.execute(
            `SELECT i.id AS "id", i.name AS "name", i.qty_on_hand AS "qtyOnHand",
                    i.avg_cost AS "avgCost", i.min_stock_alert AS "minStockAlert",
                    i.active AS "active",
                    u.id AS "unitId", u.name AS "unitName",
                    c.id AS "categoryId", c.name AS "categoryName",
                    cu.full_name AS "creatorName"
             FROM items i
             LEFT JOIN item_units u ON u.id = i.unit_id
             LEFT JOIN item_categories c ON c.id = i.category_id
             LEFT JOIN users cu ON cu.id = i.created_by
             ORDER BY i.id`
        );
        return result.rows;
    } finally {
        await conn.close();
    }
}

async function createItem(name, unitId, categoryId, minStockAlert, createdBy) {
    const p = await getPool();
    if (!p) throw new Error('Database not available');
    const conn = await p.getConnection();
    try {
        const result = await conn.execute(
          `INSERT INTO items (name, unit_id, category_id, min_stock_alert, created_by)
          VALUES (:name, :unitId, :categoryId, :minStockAlert, :createdBy)
          RETURNING id INTO :newId`,
          {
            name, unitId, categoryId: categoryId || null, minStockAlert: minStockAlert || 0,
            createdBy: createdBy || null,
            newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
          }
        );
        await conn.commit();
        return result.outBinds.newId[0];
    } finally {
        await conn.close();
    }
}

async function updateItem(id, fields) {
    const p = await getPool();
    if (!p) throw new Error('Database not available');
    const conn = await p.getConnection();
    try {
        await conn.execute(
            `UPDATE items SET name = :name, unit_id = :unitId, category_id = :categoryId,
                    min_stock_alert = :minStockAlert, active = :active
             WHERE id = :id`,
            {
                name: fields.name, unitId: fields.unit_id, categoryId: fields.category_id || null,
                minStockAlert: fields.min_stock_alert || 0, active: fields.active ? 1 : 0, id,
            }
        );
        await conn.commit();
    } finally {
        await conn.close();
    }
}

async function createStockIn(itemId, qty, unitCost, note, userId, importerId, quarter, year, importDate) {
    const p = await getPool();
    if(!p) throw new Error('Database is not available');
    const conn = await p.getConnection();
    const importDateValue = importDate ? new Date(importDate) : null;
    try{
        const itemResult = await conn.execute(
            `SELECT id FROM items WHERE id = :id`,
            {id: itemId}
        );
        if (!itemResult.rows.length) throw new Error('Item not found');

        const result = await conn.execute(
            `INSERT INTO stock_in_batches(item_id, qty, unit_cost, received_by, note, status, importer_id, quarter, year, import_date)
            VALUES (:itemId, :qty, :unitCost, :userId, :note, 'pending_approval', :importerId, :quarter, :year, :importDate)
            RETURNING id INTO :newId`,
            {
                itemId, qty, unitCost, userId: userId || null, note: note || null,
                importerId: importerId || null, quarter: quarter || null, year: year || null,
                importDate: importDateValue,
                newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
            }
        );
        
        await conn.commit();
        return result.outBinds.newId[0];
    }catch (e){
        await conn.rollback();
        throw e;
    } finally{
        await conn.close();
    }
}

async function approveStockIn(batchId, approverId) {
    const p = await getPool();
    if (!p) throw new Error('Database is not available');
    const conn = await p.getConnection();
    try{
        const batchResult = await conn.execute(
            `SELECT item_id AS "itemId", qty AS "qty", unit_cost AS "unitCost", status AS "status"
            FROM stock_in_batches WHERE id = :id FOR UPDATE`,
            {id: batchId}
        );
        if(!batchResult.rows.length) throw new Error('Stock-in batch not found');
        const batch = batchResult.rows[0];
        if(batch.status !== 'pending_approval') throw new Error('This stock-in is not pending approval');

        const itemResult = await conn.execute(
            `SELECT qty_on_hand AS "qty", avg_cost AS "avgCost" FROM items WHERE id = :id FOR UPDATE`,
            {id: batch.itemId}
        );
        if (!itemResult.rows.length) throw new Error('Item not found');
        const current = itemResult.rows[0];
        const oldQty = current.qty;
        const oldAvg = current.avgCost;
        const newQty = oldQty + batch.qty;
        const newAvg = newQty > 0 ? ((oldQty * oldAvg) + (batch.qty * batch.unitCost)) / newQty : 0;

        await conn.execute(
            `UPDATE items SET qty_on_hand = :newQty, avg_cost = :newAvg WHERE id = :id`,
            {newQty,newAvg, id: batch.itemId}
        );

        await conn.execute(
                `UPDATE stock_in_batches
                SET status = 'approved', approved_by = :approverId, approved_at = SYSTIMESTAMP
                WHERE id = :id`,
            { approverId, id: batchId}
        );

        await conn.commit();
        return { qtyOnHand: newQty, avgCost: newAvg};
    }catch (e){
        await conn.rollback();
        throw e;
    } finally {
        await conn.close();
    }
}

async function rejectStockIn(batchId, approverId, reason) {
    const p = await getPool();
    if (!p) throw new Error('Database is not available');
    const conn = await p.getConnection();
    try {
        const batchResult = await conn.execute(
            `SELECT status AS "status" FROM stock_in_batches WHERE id = :id FOR UPDATE`,
            { id: batchId }
        );
        if (!batchResult.rows.length) throw new Error('Stock-in batch not found');
        if (batchResult.rows[0].status !== 'pending_approval') throw new Error('This stock-in is not pending approval');

        await conn.execute(
            `UPDATE stock_in_batches 
             SET status = 'rejected', approved_by = :approverId, approved_at = SYSTIMESTAMP, reject_reason = :reason
             WHERE id = :id`,
            { approverId, reason: reason || null, id: batchId }
        );
        await conn.commit();
    } catch (e) {
        await conn.rollback();
        throw e;
    } finally {
        await conn.close();
    }
}

async function listPendingStockIns() {
    const p = await getPool();
    if (!p) return[];
    const conn = await p.getConnection();
        try {
        const result = await conn.execute(
            `SELECT b.id AS "id", b.item_id AS "itemId", i.name AS "itemName",
                    b.qty AS "qty", b.unit_cost AS "unitCost", b.note AS "note",
                    b.received_date AS "receivedDate", u.full_name AS "receivedByName",
                    b.document_name AS "documentName"
             FROM stock_in_batches b
             JOIN items i ON i.id = b.item_id
             LEFT JOIN users u ON u.id = b.received_by
             WHERE b.status = 'pending_approval'
             ORDER BY b.received_date DESC, b.id DESC`
        );
        return result.rows;
    } finally {
        await conn.close();
    }
}

async function listApprovedStockIns() {
    const p = await getPool();
    if (!p) return [];
    const conn = await p.getConnection();
    try {
        const result = await conn.execute(
            `SELECT b.id AS "id", b.item_id AS "itemId", i.name AS "itemName",
                    b.qty AS "qty", b.unit_cost AS "unitCost", b.note AS "note",
                    b.received_date AS "receivedDate", u.full_name AS "receivedByName",
                    b.approved_at AS "approvedAt", a.full_name AS "approvedByName",
                    b.document_name AS "documentName"
             FROM stock_in_batches b
             JOIN items i ON i.id = b.item_id
             LEFT JOIN users u ON u.id = b.received_by
             LEFT JOIN users a ON a.id = b.approved_by
             WHERE b.status = 'approved'
             ORDER BY b.approved_at DESC, b.id DESC`
        );
        return result.rows;
    } finally {
        await conn.close();
    }
}


async function listRejectedStockIns() {
    const p = await getPool();
    if (!p) return [];
    const conn = await p.getConnection();
    try {
        const result = await conn.execute(
            `SELECT b.id AS "id", b.item_id AS "itemId", i.name AS "itemName",
                    b.qty AS "qty", b.unit_cost AS "unitCost", b.note AS "note",
                    b.received_date AS "receivedDate", u.full_name AS "receivedByName",
                    b.approved_at AS "rejectedAt", a.full_name AS "rejectedByName",
                    b.reject_reason AS "rejectReason",
                    b.document_name AS "documentName"
             FROM stock_in_batches b
             JOIN items i ON i.id = b.item_id
             LEFT JOIN users u ON u.id = b.received_by
             LEFT JOIN users a ON a.id = b.approved_by
             WHERE b.status = 'rejected'
             ORDER BY b.approved_at DESC, b.id DESC`
        );
        return result.rows;
    } finally {
        await conn.close();
    }
}


async function listStockInHistory(itemId) {
    const p = await getPool();
    if (!p) return [];
    const conn = await p.getConnection();
    try {
        const result = await conn.execute(
              `SELECT b.id AS "id", b.qty AS "qty", b.unit_cost AS "unitCost",
                    b.received_date AS "receivedDate", b.note AS "note",
                    b.status AS "status", b.reject_reason AS "rejectReason",
                    u.full_name AS "receivedByName"
                FROM stock_in_batches b
                LEFT JOIN users u ON u.id = b.received_by
                WHERE b.item_id = :itemId
                ORDER BY b.received_date DESC, b.id DESC`,
                { itemId }
        );
        return result.rows;
    } finally {
        await conn.close();
    }
}

async function listLowStockItems() {
    const p = await getPool();
    if (!p) return [];
    const conn = await p.getConnection();
    try {
        const result = await conn.execute(
            `SELECT id AS "id", name AS "name", qty_on_hand AS "qtyOnHand", min_stock_alert AS "minStockAlert"
             FROM items
             WHERE active = 1 AND qty_on_hand <= min_stock_alert
             ORDER BY name`
        );
        return result.rows;
    } finally {
        await conn.close();
    }
}

async function removeItem(id) {
    const p = await getPool();
    if (!p) throw new Error('Database not available');
    const conn = await p.getConnection();
    try {
        await conn.execute(`DELETE FROM items WHERE id = :id`, { id });
        await conn.commit();
    } catch (e) {
        await conn.rollback();
        if (e.errorNum === 2292) {
            throw new Error('Cannot delete this item because it has stock-in or request history.');
        }
        throw e;
    } finally {
        await conn.close();
    }
}

async function listAllStockIns() {
    const p = await getPool();
    if (!p) return [];
    const conn = await p.getConnection();
    try {
        const result = await conn.execute(
            `SELECT b.id AS "id", b.item_id AS "itemId", i.name AS "itemName",
                    b.qty AS "qty", b.unit_cost AS "unitCost", b.note AS "note",
                    b.received_date AS "receivedDate", u.full_name AS "receivedByName",
                    b.status AS "status", b.reject_reason AS "rejectReason",
                    imp.name AS "importerName", b.quarter AS "quarter", b.year AS "year",
                    b.import_date AS "importDate",
                    b.document_name AS "documentName"
             FROM stock_in_batches b
             JOIN items i ON i.id = b.item_id
             LEFT JOIN users u ON u.id = b.received_by
             LEFT JOIN importers imp ON imp.id = b.importer_id
             ORDER BY b.received_date DESC, b.id DESC`
        );
        return result.rows;
    } finally {
        await conn.close();
    }
}

async function attachStockInDocument(batchId, storedFilename, originalFilename) {
    const p = await getPool();
    if (!p) throw new Error('Database is not available');
    const conn = await p.getConnection();
    try {
        const result = await conn.execute(
            `UPDATE stock_in_batches
             SET document_path = :storedFilename, document_name = :originalFilename
             WHERE id = :id`,
            { storedFilename, originalFilename, id: batchId }
        );
        if (result.rowsAffected === 0) throw new Error('Stock-in batch not found');
        await conn.commit();
    } catch (e) {
        await conn.rollback();
        throw e;
    } finally {
        await conn.close();
    }
}

async function getStockInDocument(batchId) {
    const p = await getPool();
    if (!p) return null;
    const conn = await p.getConnection();
    try {
        const result = await conn.execute(
            `SELECT document_path AS "documentPath", document_name AS "documentName"
             FROM stock_in_batches WHERE id = :id`,
            { id: batchId }
        );
        return result.rows[0] || null;
    } finally {
        await conn.close();
    }
}

async function getQuarterlySummary(year) {
    const p = await getPool();
    if (!p) return [];
    const conn = await p.getConnection();
    try{
        const result = await conn.execute(
            `SELECT b.quarter AS "quarter",
                    COUNT(*) AS "count",
                    SUM(b.qty) AS "totalQty",
                    SUM(b.qty * b.unit_cost) AS "totalValue"
            FROM stock_in_batches b
            WHERE b.status = 'approved' AND b.year = :year
            GROUP BY b.quarter
            ORDER BY b.quarter`,
            {year}
        );
        return result.rows;
    }finally{
        await conn.close();
    }
}

async function getQuarterlyDetail(year, quarter) {
    const p = await getPool();
    if (!p) return [];
    const conn = await p.getConnection();
    try {
        const result = await conn.execute(
            `SELECT b.id AS "id", b.received_date AS "receivedDate", i.name AS "itemName",
                    b.qty AS "qty", b.unit_cost AS "unitCost",
                    (b.qty * b.unit_cost) AS "value",
                    imp.name AS "importerName"
             FROM stock_in_batches b
             JOIN items i ON i.id = b.item_id
             LEFT JOIN importers imp ON imp.id = b.importer_id
             WHERE b.status = 'approved' AND b.year = :year AND b.quarter = :quarter
             ORDER BY b.received_date`,
            { year, quarter }
        );
        return result.rows;
    } finally {
        await conn.close();
    }
}


module.exports = { listItems, createItem, updateItem, createStockIn, approveStockIn, rejectStockIn, listPendingStockIns, listApprovedStockIns, listRejectedStockIns, listStockInHistory, listAllStockIns, listLowStockItems, removeItem, getQuarterlySummary, getQuarterlyDetail, attachStockInDocument, getStockInDocument };