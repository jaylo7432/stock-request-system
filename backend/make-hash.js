const { hashPassword } = require('./db');
const password = process.argv[2];
console.log(hashPassword(password));