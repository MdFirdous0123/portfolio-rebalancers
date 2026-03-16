const express = require('express');
const Database = require('better-sqlite3');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = 3000;
const db = new Database(path.join(__dirname, 'model_portfolio.db'));

db.pragma('journal_mode = WAL');

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Serve index.html for root path (Express 5 doesn't auto-serve index from static)
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ============ API ROUTES ============

// GET client info
app.get('/api/clients/:clientId', (req, res) => {
  const client = db.prepare('SELECT * FROM clients WHERE client_id = ?').get(req.params.clientId);
  if (!client) return res.status(404).json({ error: 'Client not found' });
  res.json(client);
});

// GET client holdings
app.get('/api/clients/:clientId/holdings', (req, res) => {
  const holdings = db.prepare('SELECT * FROM client_holdings WHERE client_id = ?').all(req.params.clientId);
  const totalValue = holdings.reduce((sum, h) => sum + h.current_value, 0);
  res.json({ holdings, totalValue });
});

// GET model funds (the recommended plan)
app.get('/api/model-funds', (req, res) => {
  const funds = db.prepare('SELECT * FROM model_funds ORDER BY allocation_pct DESC').all();
  res.json(funds);
});

// GET rebalancing analysis for a client
app.get('/api/clients/:clientId/rebalance', (req, res) => {
  const clientId = req.params.clientId;

  // Get holdings and model funds
  const holdings = db.prepare('SELECT * FROM client_holdings WHERE client_id = ?').all(clientId);
  const modelFunds = db.prepare('SELECT * FROM model_funds').all();

  // Calculate total portfolio value (sum of ALL holdings, including non-model funds)
  const totalValue = holdings.reduce((sum, h) => sum + h.current_value, 0);

  // Build a map of fund_id -> holding
  const holdingsMap = {};
  holdings.forEach(h => { holdingsMap[h.fund_id] = h; });

  // Build a map of fund_id -> model fund
  const modelMap = {};
  modelFunds.forEach(f => { modelMap[f.fund_id] = f; });

  const items = [];
  let totalToBuy = 0;
  let totalToSell = 0;

  // Process all model funds
  modelFunds.forEach(mf => {
    const holding = holdingsMap[mf.fund_id];
    const currentValue = holding ? holding.current_value : 0;
    const currentPct = totalValue > 0 ? (currentValue / totalValue) * 100 : 0;
    const targetPct = mf.allocation_pct;
    const drift = targetPct - currentPct;
    const amount = Math.round((drift / 100) * totalValue);
    const action = amount > 0 ? 'BUY' : amount < 0 ? 'SELL' : 'HOLD';
    const absAmount = Math.abs(amount);

    if (action === 'BUY') totalToBuy += absAmount;
    if (action === 'SELL') totalToSell += absAmount;

    items.push({
      fund_id: mf.fund_id,
      fund_name: mf.fund_name,
      asset_class: mf.asset_class,
      current_value: currentValue,
      current_pct: Math.round(currentPct * 10) / 10,
      target_pct: targetPct,
      drift: Math.round(drift * 10) / 10,
      action: action,
      amount: absAmount,
      post_rebalance_pct: targetPct,
      is_model_fund: 1
    });
  });

  // Process non-model funds (like Axis Bluechip F006)
  holdings.forEach(h => {
    if (!modelMap[h.fund_id]) {
      const currentPct = totalValue > 0 ? (h.current_value / totalValue) * 100 : 0;
      items.push({
        fund_id: h.fund_id,
        fund_name: h.fund_name,
        asset_class: 'N/A',
        current_value: h.current_value,
        current_pct: Math.round(currentPct * 10) / 10,
        target_pct: null,
        drift: null,
        action: 'REVIEW',
        amount: h.current_value,
        post_rebalance_pct: null,
        is_model_fund: 0
      });
    }
  });

  const netCashNeeded = totalToBuy - totalToSell;

  res.json({
    client_id: clientId,
    portfolio_value: totalValue,
    items,
    total_to_buy: totalToBuy,
    total_to_sell: totalToSell,
    net_cash_needed: netCashNeeded
  });
});

// POST save rebalancing session
app.post('/api/clients/:clientId/rebalance/save', (req, res) => {
  const clientId = req.params.clientId;
  const { portfolio_value, total_to_buy, total_to_sell, net_cash_needed, items } = req.body;
  const createdAt = new Date().toISOString();

  const insertSession = db.prepare(`
    INSERT INTO rebalance_sessions (client_id, created_at, portfolio_value, total_to_buy, total_to_sell, net_cash_needed, status)
    VALUES (?, ?, ?, ?, ?, ?, 'PENDING')
  `);

  const insertItem = db.prepare(`
    INSERT INTO rebalance_items (session_id, fund_id, fund_name, action, amount, current_pct, target_pct, post_rebalance_pct, is_model_fund)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const transaction = db.transaction(() => {
    const result = insertSession.run(clientId, createdAt, portfolio_value, total_to_buy, total_to_sell, net_cash_needed);
    const sessionId = result.lastInsertRowid;

    items.forEach(item => {
      insertItem.run(
        sessionId,
        item.fund_id,
        item.fund_name,
        item.action,
        item.amount,
        item.current_pct,
        item.target_pct,
        item.post_rebalance_pct,
        item.is_model_fund
      );
    });

    return sessionId;
  });

  try {
    const sessionId = transaction();
    res.json({ success: true, session_id: sessionId });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET rebalance history for a client
app.get('/api/clients/:clientId/rebalance/history', (req, res) => {
  const sessions = db.prepare(`
    SELECT * FROM rebalance_sessions WHERE client_id = ? ORDER BY created_at DESC
  `).all(req.params.clientId);
  res.json(sessions);
});

// GET rebalance session details
app.get('/api/rebalance/session/:sessionId', (req, res) => {
  const session = db.prepare('SELECT * FROM rebalance_sessions WHERE session_id = ?').get(req.params.sessionId);
  const items = db.prepare('SELECT * FROM rebalance_items WHERE session_id = ?').all(req.params.sessionId);
  res.json({ session, items });
});

// PUT update session status (APPLIED / DISMISSED)
app.put('/api/rebalance/session/:sessionId/status', (req, res) => {
  const { status } = req.body;
  if (!['APPLIED', 'DISMISSED', 'PENDING'].includes(status)) {
    return res.status(400).json({ error: 'Invalid status' });
  }
  db.prepare('UPDATE rebalance_sessions SET status = ? WHERE session_id = ?').run(status, req.params.sessionId);
  res.json({ success: true });
});

// PUT update model fund allocations
app.put('/api/model-funds', (req, res) => {
  const { funds } = req.body;

  // Validate: all percentages must add up to 100
  const total = funds.reduce((sum, f) => sum + parseFloat(f.allocation_pct), 0);
  if (Math.abs(total - 100) > 0.01) {
    return res.status(400).json({ error: `Allocations must add up to 100%. Current total: ${total}%` });
  }

  const updateFund = db.prepare('UPDATE model_funds SET allocation_pct = ? WHERE fund_id = ?');
  const transaction = db.transaction(() => {
    funds.forEach(f => {
      updateFund.run(parseFloat(f.allocation_pct), f.fund_id);
    });
  });

  try {
    transaction();
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Start server
app.listen(PORT, () => {
  console.log(`Portfolio Rebalancer running at http://localhost:${PORT}`);
});
