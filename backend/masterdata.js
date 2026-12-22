// backend/masterdata.js
// Generic CRUD for simple master-data tables that have id + name + active.

const oracledb = require('oracledb');
const { getPool } = require('./db');

const TABLES = {
    departments: 'departments',
    branches: 'branches',
    units: 'item_units',
    categories: 'item_categories',
    importers: 'importers',
};

function getTable(key) {
    const t = TABLES[key];
    if (!t) throw new Error('Unknow master data type: ' + key);
    return t;
}

async function list(key) {
    const table = getTable(key);
    const p = await getPool();
    if (!p) return [];
    const conn = await p.getConnection();
    try {
        const result = await conn.execute(
            `SELECT id AS "id", name AS "name", active AS "active" FROM ${table} ORDER BY name`
        );
        return result.rows;
    } finally {
        await conn.close();
    }
}

async function create(key, name, active) {
    const table = getTable(key);
    const p = await getPool();
    if (!p) throw new Error('Database not available');
    const conn = await p.getConnection();
    try {
        const result = await conn.execute(
            `INSERT INTO ${table} (name, active) VALUES (:name, :active) RETURNING id INTO :newId`,
            { name, active: active != null ? active : 1, newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER } }
        );
        await conn.commit();
        return result.outBinds.newId[0];
    } finally {
        await conn.close();
    }
}

async function update(key, id, name, active) {
    const table = getTable(key);
    const p = await getPool();
    if (!p) throw new Error('Database not available');
    const conn = await p.getConnection();
    try {
        await conn.execute(
            `UPDATE ${table} SET name = :name, active = :active WHERE id = :id`,
            { name, active: active != null ? active : 1, id }
        );
        await conn.commit();
    } finally {
        await conn.close();
    }
}

async function remove(key, id) {
    const table = getTable(key);
    const p = await getPool();
    if (!p) throw new Error('Database not available');
    const conn = await p.getConnection();
    try {
        await conn.execute(`DELETE FROM ${table} WHERE id = :id`, { id });
        await conn.commit();
    } catch (e) {
        await conn.rollback();
        if (e.errorNum === 2292) {
            throw new Error('Cannot delete this item because it is still in use.');
        }
        throw e;
    } finally {
        await conn.close();
    }
}

module.exports = { list, create, update, remove };