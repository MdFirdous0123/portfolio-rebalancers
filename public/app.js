// ============ CONFIG ============
const API = '';
const CLIENT_ID = 'C001'; // Amit Sharma
let rebalanceData = null;

// ============ INIT ============
document.addEventListener('DOMContentLoaded', () => {
  initNavigation();
  loadRebalanceScreen();
  loadHoldings();
  loadModelFunds();
});

// ============ NAVIGATION ============
function initNavigation() {
  document.querySelectorAll('.nav-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      const screen = tab.dataset.screen;
      switchScreen(screen);
    });
  });
}

function switchScreen(screenName) {
  document.querySelectorAll('.nav-tab').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  
  document.querySelector(`[data-screen="${screenName}"]`).classList.add('active');
  document.getElementById(`screen-${screenName}`).classList.add('active');

  // Load data on switch
  if (screenName === 'history') loadHistory();
  if (screenName === 'rebalance') loadRebalanceScreen();
  if (screenName === 'holdings') loadHoldings();
  if (screenName === 'edit-plan') loadModelFunds();
}

// ============ FORMATTERS ============
function formatCurrency(amount) {
  return '₹ ' + Math.abs(amount).toLocaleString('en-IN');
}

function formatPct(pct) {
  if (pct === null || pct === undefined) return '—';
  return pct.toFixed(1) + '%';
}

// ============ SCREEN 1: REBALANCE ============
async function loadRebalanceScreen() {
  try {
    const res = await fetch(`${API}/api/clients/${CLIENT_ID}/rebalance`);
    rebalanceData = await res.json();
    renderSummaryCards(rebalanceData);
    renderRebalanceTable(rebalanceData);
  } catch (err) {
    showToast('Failed to load rebalance data', 'error');
  }
}

function renderSummaryCards(data) {
  const container = document.getElementById('summary-cards');
  container.innerHTML = `
    <div class="summary-card blue">
      <div class="summary-card-label">Portfolio Value</div>
      <div class="summary-card-value">${formatCurrency(data.portfolio_value)}</div>
      <div class="summary-card-sub">${data.items.length} funds tracked</div>
    </div>
    <div class="summary-card green">
      <div class="summary-card-label">Total to Buy</div>
      <div class="summary-card-value">${formatCurrency(data.total_to_buy)}</div>
      <div class="summary-card-sub">${data.items.filter(i => i.action === 'BUY').length} funds to buy</div>
    </div>
    <div class="summary-card red">
      <div class="summary-card-label">Total to Sell</div>
      <div class="summary-card-value">${formatCurrency(data.total_to_sell)}</div>
      <div class="summary-card-sub">${data.items.filter(i => i.action === 'SELL').length} funds to sell</div>
    </div>
    <div class="summary-card amber">
      <div class="summary-card-label">Fresh Money Needed</div>
      <div class="summary-card-value">${formatCurrency(data.net_cash_needed)}</div>
      <div class="summary-card-sub">Buy – Sell difference</div>
    </div>
  `;
}

function renderRebalanceTable(data) {
  const tbody = document.getElementById('rebalance-tbody');
  let rows = '';

  data.items.forEach(item => {
    const isNonModel = item.is_model_fund === 0;
    const driftClass = item.drift > 0 ? 'positive' : item.drift < 0 ? 'negative' : '';
    const actionClass = item.action.toLowerCase();
    
    const driftBarHtml = item.drift !== null ? `
      <div class="drift-bar-container">
        <div class="drift-bar">
          <div class="drift-bar-fill ${driftClass}" style="width: ${Math.min(Math.abs(item.drift) * 2, 50)}%"></div>
        </div>
        <span class="drift-value ${driftClass}">${item.drift > 0 ? '+' : ''}${formatPct(item.drift)}</span>
      </div>
    ` : '<span style="color: var(--text-muted)">—</span>';

    rows += `
      <tr class="${isNonModel ? 'non-model-row' : ''}">
        <td>
          <div class="fund-name-cell">
            <span class="name">${item.fund_name}</span>
            <span class="asset-class">${item.fund_id}${isNonModel ? '' : ' · ' + item.asset_class}</span>
            ${isNonModel ? '<span class="not-in-plan-tag">⚠ Not in Plan</span>' : ''}
          </div>
        </td>
        <td class="amount-display">${formatCurrency(item.current_value)}</td>
        <td>${formatPct(item.current_pct)}</td>
        <td>${item.target_pct !== null ? formatPct(item.target_pct) : '—'}</td>
        <td>${driftBarHtml}</td>
        <td><span class="badge badge-${actionClass}">${item.action === 'BUY' ? '▲' : item.action === 'SELL' ? '▼' : '⚠'} ${item.action}</span></td>
        <td class="amount-display ${item.action === 'BUY' ? 'amount-positive' : item.action === 'SELL' ? 'amount-negative' : ''}">${formatCurrency(item.amount)}</td>
      </tr>
    `;
  });

  tbody.innerHTML = rows;
}

async function saveRebalancing() {
  if (!rebalanceData) return;
  
  const btn = document.getElementById('btn-save-rebalance');
  btn.disabled = true;
  btn.innerHTML = '⏳ Saving...';

  try {
    const res = await fetch(`${API}/api/clients/${CLIENT_ID}/rebalance/save`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        portfolio_value: rebalanceData.portfolio_value,
        total_to_buy: rebalanceData.total_to_buy,
        total_to_sell: rebalanceData.total_to_sell,
        net_cash_needed: rebalanceData.net_cash_needed,
        items: rebalanceData.items
      })
    });
    const result = await res.json();
    if (result.success) {
      showToast('Recommendation saved successfully!', 'success');
    } else {
      showToast('Failed to save: ' + result.error, 'error');
    }
  } catch (err) {
    showToast('Network error while saving', 'error');
  }

  btn.disabled = false;
  btn.innerHTML = '💾 Save Recommendation';
}

// ============ SCREEN 2: HOLDINGS ============
async function loadHoldings() {
  try {
    const res = await fetch(`${API}/api/clients/${CLIENT_ID}/holdings`);
    const data = await res.json();
    renderHoldings(data);
  } catch (err) {
    showToast('Failed to load holdings', 'error');
  }
}

function renderHoldings(data) {
  const bar = document.getElementById('total-holdings-bar');
  bar.innerHTML = `
    <div>
      <div class="total-label">Total Portfolio Value</div>
      <div class="total-value">${formatCurrency(data.totalValue)}</div>
    </div>
    <div style="text-align: right;">
      <div class="total-label">${data.holdings.length} Funds</div>
      <div style="color: var(--text-muted); font-size: 0.85rem; margin-top: 4px;">Amit Sharma · C001</div>
    </div>
  `;

  // Build allocation bar
  const colors = ['#3b82f6', '#8b5cf6', '#10b981', '#f59e0b', '#ef4444', '#ec4899'];
  let barHtml = '<div class="progress-bar-container">';
  data.holdings.forEach((h, i) => {
    const pct = (h.current_value / data.totalValue) * 100;
    if (pct > 0) {
      barHtml += `<div class="progress-segment" style="width: ${pct}%; background: ${colors[i % colors.length]}" title="${h.fund_name}: ${formatPct(pct)}">${pct > 8 ? formatPct(pct) : ''}</div>`;
    }
  });
  barHtml += '</div>';
  bar.innerHTML += barHtml;

  // Asset class icon/emoji map
  const assetIcons = { 'EQUITY': '📈', 'DEBT': '🏦', 'GOLD': '🪙' };

  const grid = document.getElementById('holdings-grid');
  let cards = '';
  data.holdings.forEach(h => {
    // Try to identify asset class from model funds (we'll do it client-side heuristically)
    let assetClass = 'N/A';
    let iconClass = 'na';
    let icon = '📊';
    if (h.fund_name.includes('Bond') || h.fund_name.includes('Debt')) { assetClass = 'DEBT'; iconClass = 'debt'; icon = '🏦'; }
    else if (h.fund_name.includes('Gold') || h.fund_name.includes('ETF')) { assetClass = 'GOLD'; iconClass = 'gold'; icon = '🪙'; }
    else { assetClass = 'EQUITY'; iconClass = 'equity'; icon = '📈'; }
    
    const pct = (h.current_value / data.totalValue) * 100;
    
    cards += `
      <div class="holding-card">
        <div class="card-icon ${iconClass}">${icon}</div>
        <div class="fund-name">${h.fund_name}</div>
        <div style="font-size: 0.78rem; color: var(--text-muted); margin-bottom: 0.75rem;">${h.fund_id} · ${assetClass}</div>
        <div class="fund-value">${formatCurrency(h.current_value)}</div>
        <div class="fund-pct">${formatPct(pct)} of portfolio</div>
      </div>
    `;
  });
  grid.innerHTML = cards;
}

// ============ SCREEN 3: HISTORY ============
async function loadHistory() {
  try {
    const res = await fetch(`${API}/api/clients/${CLIENT_ID}/rebalance/history`);
    const sessions = await res.json();
    renderHistory(sessions);
  } catch (err) {
    showToast('Failed to load history', 'error');
  }
}

function renderHistory(sessions) {
  const container = document.getElementById('history-content');

  if (sessions.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">📭</div>
        <div class="empty-state-text">No rebalancing history yet</div>
        <div class="empty-state-sub">Save a recommendation from the Rebalance tab to see it here</div>
      </div>
    `;
    return;
  }

  let html = '<div class="history-list" style="padding: 1.5rem;">';
  sessions.forEach(s => {
    const date = new Date(s.created_at);
    const day = date.getDate();
    const month = date.toLocaleString('en', { month: 'short' });
    const year = date.getFullYear();
    const time = date.toLocaleTimeString('en', { hour: '2-digit', minute: '2-digit' });
    const statusClass = s.status.toLowerCase();

    html += `
      <div class="history-card" onclick="viewSession(${s.session_id})">
        <div class="history-date">
          <span class="day">${day}</span>
          <span class="month">${month} ${year}</span>
        </div>
        <div class="history-info">
          <div class="portfolio-val">${formatCurrency(s.portfolio_value)}</div>
          <div class="details">
            <span style="color: var(--accent-green)">▲ Buy ${formatCurrency(s.total_to_buy)}</span>
            <span style="color: var(--accent-red)">▼ Sell ${formatCurrency(s.total_to_sell)}</span>
            <span>Net: ${formatCurrency(s.net_cash_needed)}</span>
            <span>at ${time}</span>
          </div>
        </div>
        <span class="badge badge-${statusClass}">${s.status}</span>
        <div class="history-actions">
          ${s.status === 'PENDING' ? `
            <button class="btn btn-success btn-small" onclick="event.stopPropagation(); updateSessionStatus(${s.session_id}, 'APPLIED')">✓ Applied</button>
            <button class="btn btn-danger btn-small" onclick="event.stopPropagation(); updateSessionStatus(${s.session_id}, 'DISMISSED')">✕ Dismiss</button>
          ` : ''}
        </div>
      </div>
    `;
  });
  html += '</div>';
  container.innerHTML = html;
}

async function viewSession(sessionId) {
  try {
    const res = await fetch(`${API}/api/rebalance/session/${sessionId}`);
    const data = await res.json();
    showSessionModal(data);
  } catch (err) {
    showToast('Failed to load session details', 'error');
  }
}

function showSessionModal(data) {
  const { session, items } = data;
  document.getElementById('modal-title').textContent = `Session #${session.session_id} Details`;
  
  const date = new Date(session.created_at);
  let html = `
    <div style="margin-bottom: 1rem;">
      <div style="color: var(--text-muted); font-size: 0.85rem;">Date: ${date.toLocaleDateString('en-IN')} ${date.toLocaleTimeString('en-IN')}</div>
      <div style="color: var(--text-muted); font-size: 0.85rem; margin-top: 4px;">Status: <span class="badge badge-${session.status.toLowerCase()}">${session.status}</span></div>
    </div>
    <table style="width: 100%;">
      <thead>
        <tr>
          <th style="padding: 8px; font-size: 0.7rem;">Fund</th>
          <th style="padding: 8px; font-size: 0.7rem;">Action</th>
          <th style="padding: 8px; font-size: 0.7rem;">Amount</th>
          <th style="padding: 8px; font-size: 0.7rem;">Current %</th>
          <th style="padding: 8px; font-size: 0.7rem;">Target %</th>
        </tr>
      </thead>
      <tbody>
  `;

  items.forEach(item => {
    html += `
      <tr>
        <td style="padding: 8px; font-size: 0.85rem;">${item.fund_name}</td>
        <td style="padding: 8px;"><span class="badge badge-${item.action.toLowerCase()}">${item.action}</span></td>
        <td style="padding: 8px; font-size: 0.85rem;">${formatCurrency(item.amount)}</td>
        <td style="padding: 8px; font-size: 0.85rem;">${formatPct(item.current_pct)}</td>
        <td style="padding: 8px; font-size: 0.85rem;">${item.target_pct !== null ? formatPct(item.target_pct) : '—'}</td>
      </tr>
    `;
  });

  html += `
      </tbody>
    </table>
    <div style="margin-top: 1rem; padding-top: 1rem; border-top: 1px solid var(--border); display: flex; gap: 1.5rem; font-size: 0.85rem;">
      <span style="color: var(--accent-green)">Total Buy: ${formatCurrency(session.total_to_buy)}</span>
      <span style="color: var(--accent-red)">Total Sell: ${formatCurrency(session.total_to_sell)}</span>
      <span style="color: var(--accent-amber)">Net: ${formatCurrency(session.net_cash_needed)}</span>
    </div>
  `;

  document.getElementById('modal-body').innerHTML = html;
  document.getElementById('modal-backdrop').classList.add('active');
}

function closeModal() {
  document.getElementById('modal-backdrop').classList.remove('active');
}

async function updateSessionStatus(sessionId, status) {
  try {
    await fetch(`${API}/api/rebalance/session/${sessionId}/status`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status })
    });
    showToast(`Session marked as ${status}`, 'success');
    loadHistory();
  } catch (err) {
    showToast('Failed to update session', 'error');
  }
}

// ============ SCREEN 4: EDIT PLAN ============
let modelFundsData = [];

async function loadModelFunds() {
  try {
    const res = await fetch(`${API}/api/model-funds`);
    modelFundsData = await res.json();
    renderPlanForm(modelFundsData);
  } catch (err) {
    showToast('Failed to load model funds', 'error');
  }
}

function renderPlanForm(funds) {
  const container = document.getElementById('plan-fund-rows');
  const assetLabels = { 'EQUITY': 'Stocks', 'DEBT': 'Bonds', 'GOLD': 'Gold' };
  const assetIcons = { 'EQUITY': '📈', 'DEBT': '🏦', 'GOLD': '🪙' };

  let html = '';
  funds.forEach(f => {
    html += `
      <div class="plan-fund-row">
        <div class="plan-fund-info">
          <div class="name">${assetIcons[f.asset_class] || '📊'} ${f.fund_name}</div>
          <div class="type">${f.fund_id} · ${assetLabels[f.asset_class] || f.asset_class}</div>
        </div>
        <div class="pct-input-wrapper">
          <input type="number" class="pct-input" id="pct-${f.fund_id}" value="${f.allocation_pct}" min="0" max="100" step="1" data-fund-id="${f.fund_id}" oninput="validateTotal()">
        </div>
      </div>
    `;
  });
  container.innerHTML = html;
  validateTotal();
}

function validateTotal() {
  const inputs = document.querySelectorAll('.pct-input');
  let total = 0;
  inputs.forEach(inp => { total += parseFloat(inp.value) || 0; });
  
  const badge = document.getElementById('total-pct-badge');
  const msg = document.getElementById('validation-msg');
  const saveBtn = document.getElementById('btn-save-plan');
  const recalcBtn = document.getElementById('btn-recalculate');

  badge.textContent = total.toFixed(1) + '%';

  if (Math.abs(total - 100) < 0.01) {
    badge.className = 'total-pct-badge valid';
    msg.className = 'validation-msg success';
    msg.textContent = '✓ Allocations add up to 100%';
    saveBtn.disabled = false;
    recalcBtn.disabled = false;
  } else {
    badge.className = 'total-pct-badge invalid';
    msg.className = 'validation-msg error';
    msg.textContent = `✕ Total is ${total.toFixed(1)}% — must be exactly 100%`;
    saveBtn.disabled = true;
    recalcBtn.disabled = true;
  }
}

async function savePlan() {
  const inputs = document.querySelectorAll('.pct-input');
  const funds = [];
  inputs.forEach(inp => {
    funds.push({ fund_id: inp.dataset.fundId, allocation_pct: parseFloat(inp.value) });
  });

  // Validate total
  const total = funds.reduce((sum, f) => sum + f.allocation_pct, 0);
  if (Math.abs(total - 100) > 0.01) {
    showToast('Allocations must add up to exactly 100%', 'error');
    return;
  }

  try {
    const res = await fetch(`${API}/api/model-funds`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ funds })
    });
    const result = await res.json();
    if (result.success) {
      showToast('Plan saved and allocations updated!', 'success');
      loadModelFunds();
    } else {
      showToast('Failed: ' + result.error, 'error');
    }
  } catch (err) {
    showToast('Network error while saving plan', 'error');
  }
}

async function recalculate() {
  // First save the plan, then switch to rebalance screen
  const inputs = document.querySelectorAll('.pct-input');
  const funds = [];
  inputs.forEach(inp => {
    funds.push({ fund_id: inp.dataset.fundId, allocation_pct: parseFloat(inp.value) });
  });

  const total = funds.reduce((sum, f) => sum + f.allocation_pct, 0);
  if (Math.abs(total - 100) > 0.01) {
    showToast('Allocations must add up to exactly 100%', 'error');
    return;
  }

  try {
    const res = await fetch(`${API}/api/model-funds`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ funds })
    });
    const result = await res.json();
    if (result.success) {
      showToast('Plan updated! Recalculating recommendations...', 'info');
      // Switch to rebalance screen which auto-loads fresh data
      switchScreen('rebalance');
    } else {
      showToast('Failed: ' + result.error, 'error');
    }
  } catch (err) {
    showToast('Network error', 'error');
  }
}

// ============ TOAST SYSTEM ============
function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  const icons = { success: '✓', error: '✕', info: 'ℹ' };
  toast.innerHTML = `<span>${icons[type] || 'ℹ'}</span> ${message}`;
  container.appendChild(toast);

  setTimeout(() => {
    toast.style.animation = 'slideOut 0.3s ease forwards';
    setTimeout(() => toast.remove(), 300);
  }, 3500);
}

// Close modal on backdrop click
document.getElementById('modal-backdrop').addEventListener('click', (e) => {
  if (e.target === e.currentTarget) closeModal();
});

// Close modal on Escape key
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeModal();
});
