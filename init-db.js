const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(path.join(__dirname, 'model_portfolio.db'));

// Enable WAL mode for better performance
db.pragma('journal_mode = WAL');

// Create tables
db.exec(`
  CREATE TABLE IF NOT EXISTS clients (
    client_id TEXT PRIMARY KEY,
    client_name TEXT NOT NULL,
    total_invested REAL NOT NULL
  );

  CREATE TABLE IF NOT EXISTS model_funds (
    fund_id TEXT PRIMARY KEY,
    fund_name TEXT NOT NULL,
    asset_class TEXT NOT NULL,
    allocation_pct REAL NOT NULL
  );

  CREATE TABLE IF NOT EXISTS client_holdings (
    holding_id INTEGER PRIMARY KEY AUTOINCREMENT,
    client_id TEXT NOT NULL,
    fund_id TEXT NOT NULL,
    fund_name TEXT NOT NULL,
    current_value REAL NOT NULL,
    FOREIGN KEY (client_id) REFERENCES clients(client_id)
  );

  CREATE TABLE IF NOT EXISTS rebalance_sessions (
    session_id INTEGER PRIMARY KEY AUTOINCREMENT,
    client_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    portfolio_value REAL NOT NULL,
    total_to_buy REAL NOT NULL,
    total_to_sell REAL NOT NULL,
    net_cash_needed REAL NOT NULL,
    status TEXT NOT NULL DEFAULT 'PENDING',
    FOREIGN KEY (client_id) REFERENCES clients(client_id)
  );

  CREATE TABLE IF NOT EXISTS rebalance_items (
    item_id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id INTEGER NOT NULL,
    fund_id TEXT NOT NULL,
    fund_name TEXT NOT NULL,
    action TEXT NOT NULL,
    amount REAL NOT NULL,
    current_pct REAL NOT NULL,
    target_pct REAL,
    post_rebalance_pct REAL,
    is_model_fund INTEGER NOT NULL DEFAULT 1,
    FOREIGN KEY (session_id) REFERENCES rebalance_sessions(session_id)
  );
`);

// Seed data - Clients
const insertClient = db.prepare('INSERT OR REPLACE INTO clients (client_id, client_name, total_invested) VALUES (?, ?, ?)');
insertClient.run('C001', 'Amit Sharma', 500000);
insertClient.run('C002', 'Priya Nair', 300000);
insertClient.run('C003', 'Rohan Mehta', 750000);

// Seed data - Model Funds (the advisor's recommended plan)
const insertFund = db.prepare('INSERT OR REPLACE INTO model_funds (fund_id, fund_name, asset_class, allocation_pct) VALUES (?, ?, ?, ?)');
insertFund.run('F001', 'Mirae Asset Large Cap Fund', 'EQUITY', 30);
insertFund.run('F002', 'Parag Parikh Flexi Cap Fund', 'EQUITY', 25);
insertFund.run('F003', 'HDFC Mid Cap Opportunities Fund', 'EQUITY', 20);
insertFund.run('F004', 'ICICI Prudential Bond Fund', 'DEBT', 15);
insertFund.run('F005', 'Nippon India Gold ETF', 'GOLD', 10);

// Seed data - Client Holdings
const insertHolding = db.prepare('INSERT OR REPLACE INTO client_holdings (client_id, fund_id, fund_name, current_value) VALUES (?, ?, ?, ?)');

// Amit Sharma's holdings
insertHolding.run('C001', 'F001', 'Mirae Asset Large Cap Fund', 90000);
insertHolding.run('C001', 'F002', 'Parag Parikh Flexi Cap Fund', 155000);
insertHolding.run('C001', 'F003', 'HDFC Mid Cap Opportunities Fund', 0);
insertHolding.run('C001', 'F004', 'ICICI Prudential Bond Fund', 110000);
insertHolding.run('C001', 'F005', 'Nippon India Gold ETF', 145000);
insertHolding.run('C001', 'F006', 'Axis Bluechip Fund', 80000);

// Priya Nair's holdings
insertHolding.run('C002', 'F001', 'Mirae Asset Large Cap Fund', 60000);
insertHolding.run('C002', 'F002', 'Parag Parikh Flexi Cap Fund', 90000);
insertHolding.run('C002', 'F004', 'ICICI Prudential Bond Fund', 80000);
insertHolding.run('C002', 'F005', 'Nippon India Gold ETF', 70000);

// Rohan Mehta's holdings
insertHolding.run('C003', 'F001', 'Mirae Asset Large Cap Fund', 200000);
insertHolding.run('C003', 'F002', 'Parag Parikh Flexi Cap Fund', 175000);
insertHolding.run('C003', 'F003', 'HDFC Mid Cap Opportunities Fund', 150000);
insertHolding.run('C003', 'F004', 'ICICI Prudential Bond Fund', 100000);
insertHolding.run('C003', 'F005', 'Nippon India Gold ETF', 125000);

console.log('Database initialized successfully!');
console.log('Clients:', db.prepare('SELECT * FROM clients').all());
console.log('Model Funds:', db.prepare('SELECT * FROM model_funds').all());
console.log('Holdings:', db.prepare('SELECT * FROM client_holdings').all());

db.close();
