/**
 * web-labs :: 02-rate-limiting :: 04-registration-spam (hard)
 *
 * Two limits: per-IP (X-Forwarded-For now ignored) AND per-email-domain
 * (max 2 signups per @domain). Looks airtight.
 *
 * The bugs:
 * 1. Email normalization is naive — the app doesn't strip the local-part
 *    suffix after "+" before extracting the domain. Most major email
 *    providers (Gmail, Outlook, ProtonMail) treat "user+tag@domain.com"
 *    the same as "user@domain.com". An attacker can register:
 *      attacker+1@gmail.com, attacker+2@gmail.com, attacker+3@gmail.com...
 *    The app sees three different accounts all delivered to one inbox.
 *
 * 2. Subdomains are not normalized — "attacker@sub.gmail.com" passes the
 *    "@gmail.com" domain limit check since the domain is "sub.gmail.com".
 *    Useful when the target doesn't validate MX records.
 *
 * Both are documented real bypass techniques in multi-account abuse
 * bug reports across major platforms.
 */
const express = require('express');
const path = require('path');
const PORT = process.env.PORT || 10303;
const HOST = '0.0.0.0';

const accounts = {};
const ipCounts   = {};   // real IP -> count
const domCounts  = {};   // domain -> count
const IP_MAX  = 100; // generous so domain limit is the real constraint
const DOM_MAX = 2;
let total = 0;

function getIp(req) { return req.socket.remoteAddress; } // ✅ no XFF trust

function domainOf(email) {
  // 🚨 naive extraction — doesn't normalize + aliases or collapse subdomains
  return email.split('@')[1] || '';
}

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => res.redirect('/signup'));
app.get('/signup', (req, res) => res.sendFile(path.join(__dirname, 'public', 'signup.html')));

app.post('/api/signup', (req, res) => {
  const ip  = getIp(req);
  const { username, email = '', password } = req.body || {};
  if (!username || !email || !password) return res.status(400).json({ error: 'missing fields' });

  const dom = domainOf(email);
  const ipN  = (ipCounts[ip]  || 0) + 1;
  const domN = (domCounts[dom] || 0) + 1;

  if (ipN  > IP_MAX)  return res.status(429).json({ error: `IP rate limit (${IP_MAX}/IP).` });
  if (domN > DOM_MAX) return res.status(429).json({ error: `Domain rate limit: ${dom} (${DOM_MAX}/domain).` });
  if (accounts[username]) return res.status(409).json({ error: 'username taken' });

  ipCounts[ip]   = ipN;
  domCounts[dom] = domN;
  accounts[username] = { email, password };
  total++;
  console.log(`[SIGNUP #${total}] ip=${ip} dom=${dom} domCount=${domN} user=${username} email=${email}`);
  res.json({ ok: true, total_accounts: total, domain_count: domN });
});

app.get('/stats', (req, res) => {
  if (total >= 10) {
    return res.json({
      total,
      flag: 'FLAG{registration_spam_hard_ok}',
      note: 'You bypassed the domain limit via + alias or subdomain variation.',
      hint: 'attacker+1@gmail.com, attacker+2@gmail.com... all land in the same inbox but pass domain check.',
    });
  }
  res.json({ total, note: `Need ${10 - total} more. Domain limit is ${DOM_MAX}/domain. Use + aliasing.` });
});

app.listen(PORT, HOST, () => console.log(`[web-labs] Registration Spam (hard) running at http://${HOST}:${PORT}`));
