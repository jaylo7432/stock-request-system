const oracledb = require('oracledb');
const {getPool, getUserByUsername} = require('./db');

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
                     u.department_id AS "departmentId",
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

async function getRequestById(requestId){
    const p = await getPool();
    if (!p) return null;
    const conn = await p.getConnection();
    try{

        const headResult = await conn.execute(
             `SELECT r.id AS "id", r.status AS "status", r.note AS "note",
                     r.created_at AS "createdAt", r.requester_id AS "requesterId",
                     u.full_name AS "requesterName", b.name AS "branchName",
                     d.name AS "departmentName",
                     r.dept_reject_reason AS "deptRejectReason",
                     r.dept_approved_by AS "deptApprovedBy",
                     da.full_name AS "deptApprovedByName",
                     r.dept_approved_at AS "deptApprovedAt",
                     r.warehouse_confirmed_by AS "warehouseConfirmedBy",
                     wc.full_name AS "warehouseConfirmedByName",
                     r.warehouse_confirmed_at AS "warehouseConfirmedAt"
              FROM requests r
              LEFT JOIN users u ON u.id = r.requester_id
              LEFT JOIN branches b ON b.id = r.branch_id
              LEFT JOIN departments d ON d.id = u.department_id
              LEFT JOIN users da ON da.id = r.dept_approved_by
              LEFT JOIN users wc ON wc.id = r.warehouse_confirmed_by
              WHERE r.id = :requestId`,
            { requestId }
        );

        if(!headResult.rows.length) return null;
        const request = headResult.rows[0];

                const itemResult = await conn.execute(

            `SELECT ri.id AS "requestItemId", ri.item_id AS "itemId", i.name AS "itemName",
                     ri.qty_requested AS "qtyRequested",
                     NVL(f.total_fulfilled, 0) AS "qtyFulfilled",
                     f.reason_text AS "reason",
                     fb.full_name AS "fulfilledByName",
                     f.fulfilled_at AS "fulfilledAt"
              FROM request_items ri
              JOIN items i ON i.id = ri.item_id
              LEFT JOIN (
                 SELECT request_item_id,
                        SUM(qty_fulfilled) AS total_fulfilled,
                        MAX(reason) AS reason_text,
                        MAX(fulfilled_by) AS fulfilled_by,
                        MAX(fulfilled_at) AS fulfilled_at
                   FROM request_item_fulfillment
                  GROUP BY request_item_id
              ) f ON f.request_item_id = ri.id
              LEFT JOIN users fb ON fb.id = f.fulfilled_by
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

async function rejectByDept(requestId, approverId, reason) {
    const p = await getPool();
    if (!p) throw new Error('Database not available');
    const conn = await p.getConnection();
    try{
        await conn.execute(
             `UPDATE requests SET status = 'rejected_by_dept', dept_approved_by = :approverId,
              dept_approved_at = SYSTIMESTAMP, dept_reject_reason = :reason
              WHERE id = :requestId AND status = 'pending_dept_approval'`,
                {approverId, requestId, reason: reason || null }
        );

        await conn.commit();
    } finally {
        await conn.close()
    }
}


 async function fulfillItems(requestId, fulfillerId, fulfillments) {
     const p = await getPool();
     if (!p) throw new Error('Database not available');
     const conn = await p.getConnection();
    try {
         for (const f of fulfillments) {
             const itemResult = await conn.execute(
                 `SELECT i.avg_cost AS "avgCost"
                  FROM request_items ri JOIN items i ON i.id = ri.item_id
                  WHERE ri.id = :requestItemId`,
                 { requestItemId: f.requestItemId }
             );
             const avgCost = itemResult.rows.length ? itemResult.rows[0].avgCost : 0;
 
             await conn.execute(
                 `INSERT INTO request_item_fulfillment (request_item_id, qty_fulfilled, unit_cost_snapshot, reason, fulfilled_by)
                  VALUES (:requestItemId, :qtyFulfilled, :avgCost, :reason, :fulfillerId)`,
                 { requestItemId: f.requestItemId, qtyFulfilled: f.qtyFulfilled, avgCost, reason: f.reason || null, fulfillerId }
             );
         }
 
         await conn.execute(
             `UPDATE requests SET status = 'pending_warehouse_approval' WHERE id = :requestId AND status = 'pending_fulfillment'`,
             { requestId }
         );
 
         await conn.commit();
     } catch (e) {
         await conn.rollback();
         throw e;
     } finally {
         await conn.close();
     }
 }

  async function confirmByWarehouseHead(requestId, confirmerId) {
    const p = await getPool();
    if (!p) throw new Error('Database not available');
    const conn = await p.getConnection();
    try{

        const fulfillResult = await conn.execute(
            `SELECT ri.item_id AS "itemId", f.qty_fulfilled AS "qtyFulfilled"
             FROM request_items ri
             JOIN request_item_fulfillment f ON f.request_item_id = ri.id
             WHERE ri.request_id = :requestId`,
            { requestId }
        );

        for (const row of fulfillResult.rows) {
            await conn.execute(
                `UPDATE items SET qty_on_hand = qty_on_hand - :qty WHERE id = :itemId`,
                {qty: row.qtyFulfilled, itemId: row.itemId }
            );
        }
        await conn.execute(
            `UPDATE requests SET status = 'awaiting_pickup' , warehouse_confirmed_by = :confirmerId, warehouse_confirmed_at = SYSTIMESTAMP
            WHERE id = :requestId AND status = 'pending_warehouse_approval'`,
            { confirmerId, requestId }
        );
        await conn.commit();
    }catch (e) {
        await conn.rollback();
        throw e;
    }finally {
        await conn.close();
    }
 }

async function rejectByWarehouseHead(requestId, approverId){
    const p = await getPool();
    if (!p) throw new Error('Database not available');
    const conn = await p.getConnection();
    try{
        await conn.execute(
            `UPDATE requests SET status ='reject_by_warehouse',
            warehouse_confirmed_by = :approverId, warehouse_confirmed_at = SYSTIMESTAMP
            WHERE ID = :requestId AND status = 'pending_warehouse_approval'`,
            { approverId, requestId}
        );
        await conn.commit();
    }finally{
        await conn.close();
    }
}

async function confirmPickup(requestId, pickerId) {
    const p = await getPool();
    if (!p) throw new Error('Database not available');
    const conn = await p.getConnection();
    try{
        await conn.execute(
            `UPDATE requests SET status = 'completed',
            picked_up_by = :pickerId, picked_up_at = SYSTIMESTAMP
            WHERE id = :requestId AND status = 'awaiting_pickup'`,
            { pickerId, requestId}
        );
        await conn.commit();
    }finally{
        await conn.close();
    }
}

module.exports = { createRequest, listRequests, getRequestById, approveByDept, rejectByDept, fulfillItems, confirmByWarehouseHead, rejectByWarehouseHead, confirmPickup };