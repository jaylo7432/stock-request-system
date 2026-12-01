// backend/masterdata.js
// Generic CRUD for simple master-data tables that only have id + name.


const oracledb = require('oracledb');
const { getPool } = require('./db');

const TABLES = {
    departments : 'departments',
    branches : 'branches',
    units : 'item_units',
    categories : 'item_categories',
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
            `SELECT id AS "id", name AS "name" FROM ${table} ORDER BY name`
        );
        return result.rows;
    }finally {
        await conn.close();
    }
}

async function create(key, name) {
    const table = getTable(key);
    const p = await getPool();
    if(!p) throw new Error('Database not available');
    const conn = await p.getConnection();
    try{
        const result = await conn.execute(
            `INSERT INTO ${table} (name) VALUES (:name) RETURNING id INTO :newId`,
            {name, newId:{ dir: oracledb.BIND_OUT, type: oracledb.NUMBER}}
        );
        await conn.commit();
        return result.outBinds.newId[0];
    }finally {
        await conn.close();
    }
}

async function update(key, id, name){
    const table = getTable(key);
    const p = await getPool();
    if (!p) throw new Error('Database not available');
    const conn = await p.getConnection();
    try{
        await conn.execute(`UPDATE ${table} SET name = :name WHERE id = :id`, { name, id });
        await conn.commit();
    }finally {
        await conn.close();
    }
}

async function remove(key, id) {
    const table = getTable(key);
    const p = await getPool();
    if (!p) throw new Error('Database not available');
    const conn = await p.getConnection();
    try{
        await conn.execute(`DELETE FROM ${table} WHERE id = :id`, { id });
        await conn.commit();
  } finally {
    await conn.close();
  }
}

module.exports = { list, create, update, remove };