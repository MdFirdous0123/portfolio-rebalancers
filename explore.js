const db = require('better-sqlite3')('./model_portfolio.db');
console.log('Tables:', db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all());
console.log('\nClients:', db.prepare('SELECT * FROM clients').all());
console.log('\nModel Funds:', db.prepare('SELECT * FROM model_funds').all());
console.log('\nHoldings:', db.prepare('SELECT * FROM client_holdings').all());
console.log('\nSessions:', db.prepare('SELECT * FROM rebalance_sessions').all());
console.log('\nItems:', db.prepare('SELECT * FROM rebalance_items').all());
db.close();
