/**
 * web-labs :: 02-rate-limiting :: 06-race-condition (medium)
 *
 * Account balance transfer. The check (sufficient funds?) and the
 * action (deduct balance) are two separate steps. Parallel requests
 * that both read the same starting balance can both pass the check
 * and both deduct, spending more than the available balance.
 *
 * Exploit: HTTP/2 single-packet attack (Burp Suite "send group in
 * parallel") or Turbo Intruder — fire multiple transfers simultaneously
 * so all read balance=100 before any deduct runs.
 */
const express = require('express');
const path = require('path');
const PORT = process.env.PORT || 10502;
const HOST = '0.0.0.0';

const accounts = {
  alice:   { balance: 100 },
  attacker: { balance: 10 },
};

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
app.get('/api/balances', (req, res) => res.json(accounts));

app.post('/api/transfer', async (req, res) => {
  const { from = 'alice', to = 'attacker', amount = 90 } = req.body;
  const src = accounts[from];
  const dst = accounts[to];

  if (!src || !dst) return res.status(404).json({ error: 'Account not found' });

  const amt = parseFloat(amount);

  // 🚨 CHECK
  if (src.balance < amt) {
    return res.status(400).json({ error: `Insufficient funds. Balance: ${src.balance}` });
  }

  // Async gap — simulates DB round trip
  await new Promise(r => setTimeout(r, 80));

  // 🚨 ACT — by now parallel requests may have already read the old balance
  src.balance -= amt;
  dst.balance += amt;

  const flag = dst.balance >= 100 ? 'FLAG{race_condition_medium_ok}' : null;

  res.json({
    success: true,
    transferred: amt,
    new_src_balance: src.balance,
    new_dst_balance: dst.balance,
    flag,
    note: flag ? 'Transferred more than the source had — race condition on balance check.' : 'Transfer succeeded.',
  });
});

app.listen(PORT, HOST, () => console.log(`[web-labs] Race Condition (medium) running at http://${HOST}:${PORT}`));
