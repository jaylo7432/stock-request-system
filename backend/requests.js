const oracledb = require('oracledb');
const {getpool} = require('./db');

async function createRequest(requesterId, branchId, note,items) {
    const p = await getPool();
    if(!p) throw new Error('Database not available');
    const conn = await p.getConnection();
    try{
        const result = await conn.execute(
            
           `INSERT INTO requests (requester_id, branch_id, note)
              VALUES (:requesterId, :branchId, :note)
              RETURNING id INTO :newId`,
            {
                requesterId, branchId: branchId || null, note: note || null,
                newId: {dir: oracledb.BIND_OUT, type: oracledb.NUMBER},
            }
        );
        const requestId = result.outBinds.newId[0];

        for (const it of items) {
            await conn.execute(
                 `INSERT INTO request_items (request_id, item_id, qty_requested) VALUES (:requestId, :itemId, :qty)`,
                 {requestId, itemId: it.itemId  , qty: it.qty }
            );
        }
        await conn.commit();
        return requestId;
    } catch(e) {
        await conn.rollback();
        throw e;
    } finally {
        await conn.close();
    }
}

async function listRequests() {
    const p = await getPool();
    if(!p) return[];
    const conn = await p.getConnection();
    try{
        const result = await conn.execute(
            `SELECT r.id AS "id", r.status AS "status", r.note AS "note",
                     r.created_at AS "createdAt",
                     r.requester_id AS "requesterId", u.full_name AS "requesterName",
                     b.name AS "branchName"
             FROM requests r
              LEFT JOIN users u ON u.id = r.requester_id
              LEFT JOIN branches b ON b.id = r.branch_id
             ORDER BY r.created_at DESC`
        );
        return result.rows;
    } finally {
        await conn.close();
    }

}

async function getRequestId(requestId){
    const p = await getPool();
    if (!p) return null;
    const conn = await p.getConnection();
    try{
        const headResult = await conn.execute(

             `SELECT r.id AS "id", r.status AS "status", r.note AS "note",
                     r.created_at AS "createdAt", r.requester_id AS "requesterId",
                     u.full_name AS "requesterName", b.name AS "branchName",
                     r.dept_reject_reason AS "deptRejectReason"
              FROM requests r
              LEFT JOIN users u ON u.id = r.requester_id
              LEFT JOIN branches b ON b.id = r.branch_id
              WHERE r.id = :requestId`,
        );
        if(!headResult.rows.length) return null;
        const request = headResult.rows[0];

        const itemResult = await conn.execute(

            `SELECT ri.id AS "requestItemId", ri.item_id AS "itemId", i.name AS "itemName",
                     ri.qty_requested AS "qtyRequested",
                     NVL(f.total_fulfilled, 0) AS "qtyFulfilled"
              FROM request_items ri
              JOIN items i ON i.id = ri.item_id
              LEFT JOIN (
                 SELECT request_item_id, SUM(qty_fulfilled) AS total_fulfilled
                 FROM request_item_fulfillment
                GROUP BY request_item_id
              ) f ON f.request_item_id = ri.id
              WHERE ri.request_id = :requestId
              ORDER BY ri.id`,
              {requestId}
        );
        request.items = itemResult.rows;
        return request;
    } finally {
        await conn.close();
    }
}


async function approveByDept(requestId, approverId) {
    const p = await getPool();
    if(!p) throw new Error('Database not available');
    const conn = await p.getConnection();
    try{
        await conn.execute(
             `UPDATE requests SET status = 'pending_fulfillment', 
             dept_approved_by = :approverId, dept_approved_at = SYSTIMESTAMP
             WHERE id = :requestId AND status = 'pending_dept_approval'`,
             {approverId, requestId}
        );
        await conn.commit();
    } finally {
        await conn.close();
    }
}

async function rejectByDept(requestId, approveId, reason) {
    const p = await getPool();
    if (!p) throw new Error('Database not available');
    const conn = await p.getConnection();
    try{
        await conn.execute(
             `UPDATE requests SET status = 'rejected_by_dept', dept_approved_by = :approverId,
              dept_approved_at = SYSTIMESTAMP, dept_reject_reason = :reason
              WHERE id = :requestId AND status = 'pending_dept_approval'`,

              {approveId, requestId, reason :reason || null }
        );
        await conn.commit();
    } finally {
        await conn.close()
    }
}

// fulfillments: [{ requestItemId, qtyFulfilled, reason }]
async function fulfillItems(requestId, fulfillerId, fulfillments){
    
}