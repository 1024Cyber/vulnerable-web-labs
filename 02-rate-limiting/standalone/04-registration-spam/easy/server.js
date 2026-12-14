/**
 * web-labs :: 02-rate-limiting :: 04-registration-spam (easy)
 * No rate limit on account creation. An attacker can create unlimited
 * accounts — useful for platform abuse, vote manipulation, fake reviews,
 * or as a stepping stone for other attacks (e.g. mass signup to harvest
 * referral bonuses). Paid finding on multiple platforms.
 */
const express = require('express');
const path = require('path');
const PORT = process.env.PORT || 10301;
const HOST = '0.0.0.0';

const accounts = {};
let total = 0;

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => res.redirect('/signup'));
app.get('/signup', (req, res) => res.sendFile(path.join(__dirname, 'public', 'signup.html')));

app.post('/api/signup', (req, res) => {
  const { username, email, password } = req.body || {};
  if (!username || !email || !password) return res.status(400).json({ error: 'missing fields' });
  if (accounts[username]) return res.status(409).json({ error: 'username taken' });
  accounts[username] = { email, password };
  total++;
  console.log(`[SIGNUP #${total}] ${username} / ${email}`);
  res.json({ ok: true, total_accounts: total, message: `Account created. Total accounts on server: ${total}` });
});

app.get('/stats', (req, res) => {
  if (total >= 20) {
    return res.json({ total, flag: 'FLAG{registration_spam_easy_ok}', note: 'You created 20+ accounts with no rate limiting.' });
  }
  res.json({ total, note: `Create ${20 - total} more accounts to reveal the flag.` });
});

app.listen(PORT, HOST, () => console.log(`[web-labs] Registration Spam (easy) running at http://${HOST}:${PORT}`));
