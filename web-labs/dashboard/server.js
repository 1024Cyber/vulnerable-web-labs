/**
 * web-labs :: Dashboard Server
 *
 * A central management server for the Category 1 (auth) labs.
 * Starts each lab on demand, tracks process state, and serves a clean
 * UI from which you can launch any lab/tier combo with one click and
 * jump straight to it.
 */

const express = require('express');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

const DASHBOARD_PORT = process.env.PORT || 9999;
const HOST = '0.0.0.0';
const LABS_ROOT = path.join(__dirname, '..', '01-auth', 'standalone');

// Lab registry — every standalone lab and the boss app.
const LABS = [
  { id: '01-easy',   name: 'SQLi Login Bypass',                tier: 'Easy',   port: 8001, dir: '01-sqli-login-bypass/easy',   start: ['node', 'server.js'], link: '/login' },
  { id: '01-medium', name: 'SQLi Login Bypass',                tier: 'Medium', port: 8002, dir: '01-sqli-login-bypass/medium', start: ['node', 'server.js'], link: '/login' },
  { id: '01-hard',   name: 'SQLi Login Bypass',                tier: 'Hard',   port: 8003, dir: '01-sqli-login-bypass/hard',   start: ['node', 'server.js'], link: '/login' },
  { id: '02-easy',   name: 'User Enumeration',                 tier: 'Easy',   port: 8101, dir: '02-user-enumeration/easy',    start: ['node', 'server.js'], link: '/login' },
  { id: '02-medium', name: 'User Enumeration',                 tier: 'Medium', port: 8102, dir: '02-user-enumeration/medium',  start: ['node', 'server.js'], link: '/login' },
  { id: '02-hard',   name: 'User Enumeration',                 tier: 'Hard',   port: 8103, dir: '02-user-enumeration/hard',    start: ['node', 'server.js'], link: '/login' },
  { id: '03-easy',   name: 'Brute Force / No Rate Limit',      tier: 'Easy',   port: 8201, dir: '03-bruteforce-no-ratelimit/easy',   start: ['node', 'server.js'], link: '/login' },
  { id: '03-medium', name: 'Brute Force / No Rate Limit',      tier: 'Medium', port: 8202, dir: '03-bruteforce-no-ratelimit/medium', start: ['node', 'server.js'], link: '/login' },
  { id: '03-hard',   name: 'Brute Force / No Rate Limit',      tier: 'Hard',   port: 8203, dir: '03-bruteforce-no-ratelimit/hard',   start: ['node', 'server.js'], link: '/login' },
  { id: '04-easy',   name: 'Session Fixation',                 tier: 'Easy',   port: 8301, dir: '04-session-fixation/easy',   start: ['node', 'server.js'], link: '/login' },
  { id: '04-medium', name: 'Session Fixation',                 tier: 'Medium', port: 8302, dir: '04-session-fixation/medium', start: ['node', 'server.js'], link: '/login' },
  { id: '04-hard',   name: 'Session Fixation',                 tier: 'Hard',   port: 8303, dir: '04-session-fixation/hard',   start: ['node', 'server.js'], link: '/login' },
  { id: '05-easy',   name: 'JWT alg:none',                     tier: 'Easy',   port: 8401, dir: '05-jwt-alg-none/easy',       start: ['node', 'server.js'], link: '/login' },
  { id: '05-medium', name: 'JWT Weak Secret',                  tier: 'Medium', port: 8402, dir: '05-jwt-alg-none/medium',     start: ['node', 'server.js'], link: '/login' },
  { id: '05-hard',   name: 'JWT Algorithm Confusion',          tier: 'Hard',   port: 8403, dir: '05-jwt-alg-none/hard',       start: ['node', 'server.js'], link: '/login' },
  { id: '06-easy',   name: '2FA/OTP Bypass',                   tier: 'Easy',   port: 8501, dir: '06-2fa-otp-bypass/easy',     start: ['node', 'server.js'], link: '/login' },
  { id: '06-medium', name: '2FA/OTP Bypass',                   tier: 'Medium', port: 8502, dir: '06-2fa-otp-bypass/medium',   start: ['node', 'server.js'], link: '/login' },
  { id: '06-hard',   name: '2FA/OTP Bypass',                   tier: 'Hard',   port: 8503, dir: '06-2fa-otp-bypass/hard',     start: ['node', 'server.js'], link: '/login' },
  { id: '07-easy',   name: 'Password Reset',                   tier: 'Easy',   port: 8601, dir: '07-password-reset/easy',     start: ['node', 'server.js'], link: '/forgot-password' },
  { id: '07-medium', name: 'Password Reset Poisoning',         tier: 'Medium', port: 8602, dir: '07-password-reset/medium',   start: ['node', 'server.js'], link: '/forgot-password' },
  { id: '07-hard',   name: 'Password Reset Poisoning',         tier: 'Hard',   port: 8603, dir: '07-password-reset/hard',     start: ['node', 'server.js'], link: '/forgot-password' },
  { id: '08-easy',   name: 'Mass Assignment',                  tier: 'Easy',   port: 8701, dir: '08-mass-assignment/easy',    start: ['node', 'server.js'], link: '/signup' },
  { id: '08-medium', name: 'Mass Assignment',                  tier: 'Medium', port: 8702, dir: '08-mass-assignment/medium',  start: ['node', 'server.js'], link: '/signup' },
  { id: '08-hard',   name: 'Mass Assignment (HPP)',            tier: 'Hard',   port: 8703, dir: '08-mass-assignment/hard',    start: ['node', 'server.js'], link: '/signup' },
  { id: '09-easy',   name: 'OAuth Login CSRF',                 tier: 'Easy',   port: 8801, dir: '09-oauth-state-csrf/easy',   start: ['node', 'server.js'], link: '/login' },
  { id: '09-medium', name: 'OAuth State Not Session-Bound',    tier: 'Medium', port: 8802, dir: '09-oauth-state-csrf/medium', start: ['node', 'server.js'], link: '/login' },
  { id: '09-hard',   name: 'OAuth redirect_uri Theft',         tier: 'Hard',   port: 8803, dir: '09-oauth-state-csrf/hard',   start: ['node', 'server.js'], link: '/login' },
  { id: '10-easy',   name: 'Open Redirect',                    tier: 'Easy',   port: 8901, dir: '10-open-redirect/easy',      start: ['node', 'server.js'], link: '/login' },
  { id: '10-medium', name: 'Open Redirect (proto-relative)',   tier: 'Medium', port: 8902, dir: '10-open-redirect/medium',    start: ['node', 'server.js'], link: '/login' },
  { id: '10-hard',   name: 'Open Redirect (userinfo @)',       tier: 'Hard',   port: 8903, dir: '10-open-redirect/hard',      start: ['node', 'server.js'], link: '/login' },
  { id: '11-easy',   name: 'Account Takeover (Identity Inj.)', tier: 'Easy',   port: 9001, dir: '11-account-takeover-email/easy',   start: ['node', 'server.js'], link: '/login' },
  { id: '11-medium', name: 'Account Takeover (Preemptive)',    tier: 'Medium', port: 9002, dir: '11-account-takeover-email/medium', start: ['node', 'server.js'], link: '/login' },
  { id: '11-hard',   name: 'Account Takeover (CSRF Email)',    tier: 'Hard',   port: 9003, dir: '11-account-takeover-email/hard',   start: ['node', 'server.js'], link: '/simulate-victim-session' },
  { id: '12-easy',   name: 'Clickjacking',                     tier: 'Easy',   port: 9101, dir: '12-clickjacking/easy',       start: ['node', 'server.js'], link: '/simulate-victim-session' },
  { id: '12-medium', name: 'Clickjacking (Frame Buster)',      tier: 'Medium', port: 9102, dir: '12-clickjacking/medium',     start: ['node', 'server.js'], link: '/simulate-victim-session' },
  { id: '12-hard',   name: 'Clickjacking (Legacy Route)',      tier: 'Hard',   port: 9103, dir: '12-clickjacking/hard',       start: ['node', 'server.js'], link: '/simulate-victim-session' },
  { id: 'boss',      name: '★ SocialConnect (Boss)',           tier: 'Boss',   port: 9000, dir: '../boss',                     start: ['node', 'server.js'], link: '/' },
  { id: 'boss2',     name: '★ InternalHub (Boss)',             tier: 'Boss',   port: 8999, dir: '../boss2',                    start: ['node', 'server.js'], link: '/' },
  { id: 'boss3',     name: '★ ResetMe (Boss)',                 tier: 'Boss',   port: 8998, dir: '../boss3',                    start: ['node', 'server.js'], link: '/' },

  // ── Category 02: Rate Limiting ──────────────────────────────────────────────
  { id: 'rl01-easy',   name: 'Login Cred Stuffing',              tier: 'Easy',   port: 10001, dir: '../../02-rate-limiting/standalone/01-login-cred-stuffing/easy',             start: ['node', 'server.js'], link: '/login' },
  { id: 'rl01-medium', name: 'Login Cred Stuffing',              tier: 'Medium', port: 10002, dir: '../../02-rate-limiting/standalone/01-login-cred-stuffing/medium',           start: ['node', 'server.js'], link: '/login' },
  { id: 'rl01-hard',   name: 'Login Cred Stuffing',              tier: 'Hard',   port: 10003, dir: '../../02-rate-limiting/standalone/01-login-cred-stuffing/hard',             start: ['node', 'server.js'], link: '/login' },
  { id: 'rl02-easy',   name: 'OTP Brute Force',                  tier: 'Easy',   port: 10101, dir: '../../02-rate-limiting/standalone/02-otp-bruteforce/easy',                  start: ['node', 'server.js'], link: '/login' },
  { id: 'rl02-medium', name: 'OTP Brute Force',                  tier: 'Medium', port: 10102, dir: '../../02-rate-limiting/standalone/02-otp-bruteforce/medium',                start: ['node', 'server.js'], link: '/login' },
  { id: 'rl02-hard',   name: 'OTP Brute Force (device_token)',   tier: 'Hard',   port: 10103, dir: '../../02-rate-limiting/standalone/02-otp-bruteforce/hard',                  start: ['node', 'server.js'], link: '/login' },
  { id: 'rl03-easy',   name: 'Password Reset Exhaustion',        tier: 'Easy',   port: 10201, dir: '../../02-rate-limiting/standalone/03-password-reset-exhaustion/easy',       start: ['node', 'server.js'], link: '/forgot' },
  { id: 'rl03-medium', name: 'Password Reset Exhaustion',        tier: 'Medium', port: 10202, dir: '../../02-rate-limiting/standalone/03-password-reset-exhaustion/medium',     start: ['node', 'server.js'], link: '/forgot' },
  { id: 'rl03-hard',   name: 'Password Reset Exhaustion',        tier: 'Hard',   port: 10203, dir: '../../02-rate-limiting/standalone/03-password-reset-exhaustion/hard',       start: ['node', 'server.js'], link: '/forgot' },
  { id: 'rl04-easy',   name: 'Registration Spam',                tier: 'Easy',   port: 10301, dir: '../../02-rate-limiting/standalone/04-registration-spam/easy',               start: ['node', 'server.js'], link: '/signup' },
  { id: 'rl04-medium', name: 'Registration Spam',                tier: 'Medium', port: 10302, dir: '../../02-rate-limiting/standalone/04-registration-spam/medium',             start: ['node', 'server.js'], link: '/signup' },
  { id: 'rl04-hard',   name: 'Registration Spam (Email Alias)',  tier: 'Hard',   port: 10303, dir: '../../02-rate-limiting/standalone/04-registration-spam/hard',               start: ['node', 'server.js'], link: '/signup' },
  { id: 'rl05-easy',   name: 'API Resource Exhaustion',          tier: 'Easy',   port: 10401, dir: '../../02-rate-limiting/standalone/05-api-graphql-batching/easy',            start: ['node', 'server.js'], link: '/' },
  { id: 'rl05-medium', name: 'Unlimited API Key Issuance',       tier: 'Medium', port: 10402, dir: '../../02-rate-limiting/standalone/05-api-graphql-batching/medium',          start: ['node', 'server.js'], link: '/' },
  { id: 'rl05-hard',   name: 'GraphQL Alias Batching',           tier: 'Hard',   port: 10403, dir: '../../02-rate-limiting/standalone/05-api-graphql-batching/hard',            start: ['node', 'server.js'], link: '/' },
  { id: 'rl06-easy',   name: 'Race Condition (Coupon)',          tier: 'Easy',   port: 10501, dir: '../../02-rate-limiting/standalone/06-race-condition/easy',                  start: ['node', 'server.js'], link: '/' },
  { id: 'rl06-medium', name: 'Race Condition (Balance)',         tier: 'Medium', port: 10502, dir: '../../02-rate-limiting/standalone/06-race-condition/medium',                start: ['node', 'server.js'], link: '/' },
  { id: 'rl06-hard',   name: 'Race Condition (Trial Claim)',     tier: 'Hard',   port: 10503, dir: '../../02-rate-limiting/standalone/06-race-condition/hard',                  start: ['node', 'server.js'], link: '/' },
  { id: 'rl07-easy',   name: 'Distributed Bypass (UA Only)',     tier: 'Easy',   port: 10601, dir: '../../02-rate-limiting/standalone/07-distributed-bypass/easy',              start: ['node', 'server.js'], link: '/login' },
  { id: 'rl07-medium', name: 'Distributed Bypass (IP + UA)',     tier: 'Medium', port: 10602, dir: '../../02-rate-limiting/standalone/07-distributed-bypass/medium',            start: ['node', 'server.js'], link: '/login' },
  { id: 'rl07-hard',   name: 'Distributed Bypass (Fingerprint)', tier: 'Hard',   port: 10603, dir: '../../02-rate-limiting/standalone/07-distributed-bypass/hard',              start: ['node', 'server.js'], link: '/login' },
  { id: 'rl-boss',     name: '★ ThrottleBank (Boss)',            tier: 'Boss',   port: 10000, dir: '../../02-rate-limiting/boss',                                               start: ['node', 'server.js'], link: '/' },

  // ── Category 03: XSS ─────────────────────────────────────────────────────────
  { id: 'xs01-easy',   name: 'Reflected XSS',                    tier: 'Easy',   port: 11001, dir: '../../03-xss/standalone/01-reflected-xss/easy',                              start: ['node', 'server.js'], link: '/' },
  { id: 'xs01-medium', name: 'Reflected XSS (Tag Blacklist)',    tier: 'Medium', port: 11002, dir: '../../03-xss/standalone/01-reflected-xss/medium',                            start: ['node', 'server.js'], link: '/' },
  { id: 'xs01-hard',   name: 'Reflected XSS (JS Context)',       tier: 'Hard',   port: 11003, dir: '../../03-xss/standalone/01-reflected-xss/hard',                              start: ['node', 'server.js'], link: '/' },
  { id: 'xs02-easy',   name: 'Stored XSS',                       tier: 'Easy',   port: 11101, dir: '../../03-xss/standalone/02-stored-xss/easy',                                  start: ['node', 'server.js'], link: '/' },
  { id: 'xs02-medium', name: 'Stored XSS (Tag Blacklist)',       tier: 'Medium', port: 11102, dir: '../../03-xss/standalone/02-stored-xss/medium',                                start: ['node', 'server.js'], link: '/' },
  { id: 'xs02-hard',   name: 'Stored XSS (Keyword Strip)',       tier: 'Hard',   port: 11103, dir: '../../03-xss/standalone/02-stored-xss/hard',                                  start: ['node', 'server.js'], link: '/' },
  { id: 'xs03-easy',   name: 'DOM-based XSS',                    tier: 'Easy',   port: 11201, dir: '../../03-xss/standalone/03-dom-xss/easy',                                     start: ['node', 'server.js'], link: '/' },
  { id: 'xs03-medium', name: 'DOM-based XSS (Event Blacklist)',  tier: 'Medium', port: 11202, dir: '../../03-xss/standalone/03-dom-xss/medium',                                   start: ['node', 'server.js'], link: '/' },
  { id: 'xs03-hard',   name: 'DOM-based XSS (Attribute Breakout)', tier: 'Hard', port: 11203, dir: '../../03-xss/standalone/03-dom-xss/hard',                                     start: ['node', 'server.js'], link: '/' },
  { id: 'xs04-easy',   name: 'Sanitizer Bypass',                  tier: 'Easy',   port: 11301, dir: '../../03-xss/standalone/04-sanitizer-bypass/easy',                           start: ['node', 'server.js'], link: '/' },
  { id: 'xs04-medium', name: 'Sanitizer Bypass (Permalink)',      tier: 'Medium', port: 11302, dir: '../../03-xss/standalone/04-sanitizer-bypass/medium',                         start: ['node', 'server.js'], link: '/' },
  { id: 'xs04-hard',   name: 'Sanitizer Bypass (Trusted Embed)',  tier: 'Hard',   port: 11303, dir: '../../03-xss/standalone/04-sanitizer-bypass/hard',                           start: ['node', 'server.js'], link: '/' },
  { id: 'xs05-easy',   name: 'SVG Upload Stored XSS',             tier: 'Easy',   port: 11401, dir: '../../03-xss/standalone/05-svg-upload/easy',                                 start: ['node', 'server.js'], link: '/' },
  { id: 'xs05-medium', name: 'SVG Upload XSS (Content Scan)',     tier: 'Medium', port: 11402, dir: '../../03-xss/standalone/05-svg-upload/medium',                               start: ['node', 'server.js'], link: '/' },
  { id: 'xs05-hard',   name: 'SVG Upload XSS (Keyword Strip)',    tier: 'Hard',   port: 11403, dir: '../../03-xss/standalone/05-svg-upload/hard',                                 start: ['node', 'server.js'], link: '/' },
  { id: 'xs06-easy',   name: 'JSON/JS-Context Injection',         tier: 'Easy',   port: 11501, dir: '../../03-xss/standalone/06-json-context/easy',                               start: ['node', 'server.js'], link: '/' },
  { id: 'xs06-medium', name: 'JSON Context (Case Bypass)',        tier: 'Medium', port: 11502, dir: '../../03-xss/standalone/06-json-context/medium',                             start: ['node', 'server.js'], link: '/' },
  { id: 'xs06-hard',   name: 'JSON Context (Attribute Reuse)',    tier: 'Hard',   port: 11503, dir: '../../03-xss/standalone/06-json-context/hard',                               start: ['node', 'server.js'], link: '/' },
  { id: 'xs07-easy',   name: 'Client-Side Template Injection',    tier: 'Easy',   port: 11601, dir: '../../03-xss/standalone/07-template-injection/easy',                        start: ['node', 'server.js'], link: '/' },
  { id: 'xs07-medium', name: 'Template Injection (Concat Bypass)', tier: 'Medium', port: 11602, dir: '../../03-xss/standalone/07-template-injection/medium',                      start: ['node', 'server.js'], link: '/' },
  { id: 'xs07-hard',   name: 'Template Injection (this Leak)',    tier: 'Hard',   port: 11603, dir: '../../03-xss/standalone/07-template-injection/hard',                        start: ['node', 'server.js'], link: '/' },
  { id: 'xs-boss',     name: '★ SupportDeskPro (Boss)',           tier: 'Boss',   port: 11000, dir: '../../03-xss/boss',                                                           start: ['node', 'server.js'], link: '/' },

  // ── Category 04: SSRF ────────────────────────────────────────────────────────
  { id: 'ss01-easy',   name: 'Basic SSRF',                       tier: 'Easy',   port: 12001, dir: '../../04-ssrf/standalone/01-basic-ssrf/easy',                                 start: ['node', 'server.js'], link: '/' },
  { id: 'ss01-medium', name: 'Basic SSRF (Blocklist Bypass)',    tier: 'Medium', port: 12002, dir: '../../04-ssrf/standalone/01-basic-ssrf/medium',                               start: ['node', 'server.js'], link: '/' },
  { id: 'ss01-hard',   name: 'Basic SSRF (file:// Scheme)',      tier: 'Hard',   port: 12003, dir: '../../04-ssrf/standalone/01-basic-ssrf/hard',                                 start: ['node', 'server.js'], link: '/' },
  { id: 'ss02-easy',   name: 'Allowlist Bypass',                 tier: 'Easy',   port: 12101, dir: '../../04-ssrf/standalone/02-allowlist-bypass/easy',                           start: ['node', 'server.js'], link: '/' },
  { id: 'ss02-medium', name: 'Allowlist Bypass (Userinfo Trick)', tier: 'Medium', port: 12102, dir: '../../04-ssrf/standalone/02-allowlist-bypass/medium',                        start: ['node', 'server.js'], link: '/' },
  { id: 'ss02-hard',   name: 'Allowlist Bypass (Redirect)',      tier: 'Hard',   port: 12103, dir: '../../04-ssrf/standalone/02-allowlist-bypass/hard',                           start: ['node', 'server.js'], link: '/' },
  { id: 'ss03-easy',   name: 'Blind SSRF',                       tier: 'Easy',   port: 12201, dir: '../../04-ssrf/standalone/03-blind-ssrf/easy',                                 start: ['node', 'server.js'], link: '/' },
  { id: 'ss03-medium', name: 'Blind SSRF (Timing Side-Channel)', tier: 'Medium', port: 12202, dir: '../../04-ssrf/standalone/03-blind-ssrf/medium',                               start: ['node', 'server.js'], link: '/' },
  { id: 'ss03-hard',   name: 'Blind SSRF (Side-Effect Leak)',    tier: 'Hard',   port: 12203, dir: '../../04-ssrf/standalone/03-blind-ssrf/hard',                                 start: ['node', 'server.js'], link: '/' },
  { id: 'ss04-easy',   name: 'Cloud Metadata SSRF',              tier: 'Easy',   port: 12301, dir: '../../04-ssrf/standalone/04-cloud-metadata/easy',                             start: ['node', 'server.js'], link: '/' },
  { id: 'ss04-medium', name: 'Cloud Metadata SSRF (IMDSv2 Bypass)', tier: 'Medium', port: 12302, dir: '../../04-ssrf/standalone/04-cloud-metadata/medium',                        start: ['node', 'server.js'], link: '/' },
  { id: 'ss04-hard',   name: 'Cloud Metadata SSRF (Leaked Token)', tier: 'Hard',  port: 12303, dir: '../../04-ssrf/standalone/04-cloud-metadata/hard',                           start: ['node', 'server.js'], link: '/' },
  { id: 'ss05-easy',   name: 'SSRF via File Parsing (XXE)',       tier: 'Easy',   port: 12401, dir: '../../04-ssrf/standalone/05-file-parsing-ssrf/easy',                        start: ['node', 'server.js'], link: '/' },
  { id: 'ss05-medium', name: 'SSRF via File Parsing (XInclude)',  tier: 'Medium', port: 12402, dir: '../../04-ssrf/standalone/05-file-parsing-ssrf/medium',                      start: ['node', 'server.js'], link: '/' },
  { id: 'ss05-hard',   name: 'SSRF via File Parsing (SVG Rasterizer)', tier: 'Hard', port: 12403, dir: '../../04-ssrf/standalone/05-file-parsing-ssrf/hard',                     start: ['node', 'server.js'], link: '/' },
  { id: 'ss06-easy',   name: 'SSRF via HTML-to-PDF Rendering',    tier: 'Easy',   port: 12501, dir: '../../04-ssrf/standalone/06-html-render-ssrf/easy',                          start: ['node', 'server.js'], link: '/' },
  { id: 'ss06-medium', name: 'HTML-to-PDF SSRF (CSS url())',      tier: 'Medium', port: 12502, dir: '../../04-ssrf/standalone/06-html-render-ssrf/medium',                        start: ['node', 'server.js'], link: '/' },
  { id: 'ss06-hard',   name: 'HTML-to-PDF SSRF (Meta Refresh)',   tier: 'Hard',   port: 12503, dir: '../../04-ssrf/standalone/06-html-render-ssrf/hard',                          start: ['node', 'server.js'], link: '/' },
  { id: 'ss07-easy',   name: 'Webhook SSRF (TOCTOU)',             tier: 'Easy',   port: 12601, dir: '../../04-ssrf/standalone/07-webhook-toctou/easy',                            start: ['node', 'server.js'], link: '/' },
  { id: 'ss07-medium', name: 'Webhook SSRF (TOCTOU Retarget)',    tier: 'Medium', port: 12602, dir: '../../04-ssrf/standalone/07-webhook-toctou/medium',                          start: ['node', 'server.js'], link: '/' },
  { id: 'ss07-hard',   name: 'Webhook SSRF (TOCTOU + Redirect)',  tier: 'Hard',   port: 12603, dir: '../../04-ssrf/standalone/07-webhook-toctou/hard',                            start: ['node', 'server.js'], link: '/' },
  { id: 'ss-boss',     name: '★ CloudVault (Boss)',               tier: 'Boss',   port: 12000, dir: '../../04-ssrf/boss',                                                          start: ['node', 'server.js'], link: '/' },

  // ── Category 05: IDOR ────────────────────────────────────────────────────────
  { id: 'id01-easy',   name: 'Basic IDOR',                        tier: 'Easy',   port: 13001, dir: '../../05-idor/standalone/01-basic-idor/easy',                                 start: ['node', 'server.js'], link: '/' },
  { id: 'id01-medium', name: 'Basic IDOR',                        tier: 'Medium', port: 13002, dir: '../../05-idor/standalone/01-basic-idor/medium',                               start: ['node', 'server.js'], link: '/' },
  { id: 'id01-hard',   name: 'Basic IDOR',                        tier: 'Hard',   port: 13003, dir: '../../05-idor/standalone/01-basic-idor/hard',                                 start: ['node', 'server.js'], link: '/' },
  { id: 'id02-easy',   name: 'Indirect Reference Bypass',         tier: 'Easy',   port: 13101, dir: '../../05-idor/standalone/02-indirect-reference-bypass/easy',                  start: ['node', 'server.js'], link: '/' },
  { id: 'id02-medium', name: 'Indirect Reference Bypass',         tier: 'Medium', port: 13102, dir: '../../05-idor/standalone/02-indirect-reference-bypass/medium',                start: ['node', 'server.js'], link: '/' },
  { id: 'id02-hard',   name: 'Indirect Reference Bypass',         tier: 'Hard',   port: 13103, dir: '../../05-idor/standalone/02-indirect-reference-bypass/hard',                  start: ['node', 'server.js'], link: '/' },
  { id: 'id03-easy',   name: 'Nested Resource IDOR',               tier: 'Easy',   port: 13201, dir: '../../05-idor/standalone/03-nested-resource-idor/easy',                      start: ['node', 'server.js'], link: '/' },
  { id: 'id03-medium', name: 'Nested Resource IDOR',               tier: 'Medium', port: 13202, dir: '../../05-idor/standalone/03-nested-resource-idor/medium',                    start: ['node', 'server.js'], link: '/' },
  { id: 'id03-hard',   name: 'Nested Resource IDOR',               tier: 'Hard',   port: 13203, dir: '../../05-idor/standalone/03-nested-resource-idor/hard',                      start: ['node', 'server.js'], link: '/' },
  { id: 'id04-easy',   name: 'Parameter-Based Bypass',            tier: 'Easy',   port: 13301, dir: '../../05-idor/standalone/04-parameter-based-bypass/easy',                     start: ['node', 'server.js'], link: '/' },
  { id: 'id04-medium', name: 'Parameter-Based Bypass',            tier: 'Medium', port: 13302, dir: '../../05-idor/standalone/04-parameter-based-bypass/medium',                   start: ['node', 'server.js'], link: '/' },
  { id: 'id04-hard',   name: 'Parameter-Based Bypass',            tier: 'Hard',   port: 13303, dir: '../../05-idor/standalone/04-parameter-based-bypass/hard',                     start: ['node', 'server.js'], link: '/' },
  { id: 'id05-easy',   name: 'Method/Verb Bypass',                tier: 'Easy',   port: 13401, dir: '../../05-idor/standalone/05-method-verb-bypass/easy',                        start: ['node', 'server.js'], link: '/' },
  { id: 'id05-medium', name: 'Method/Verb Bypass',                tier: 'Medium', port: 13402, dir: '../../05-idor/standalone/05-method-verb-bypass/medium',                      start: ['node', 'server.js'], link: '/' },
  { id: 'id05-hard',   name: 'Method/Verb Bypass',                tier: 'Hard',   port: 13403, dir: '../../05-idor/standalone/05-method-verb-bypass/hard',                        start: ['node', 'server.js'], link: '/' },
  { id: 'id06-easy',   name: 'Legacy API IDOR',                   tier: 'Easy',   port: 13501, dir: '../../05-idor/standalone/06-legacy-api-idor/easy',                           start: ['node', 'server.js'], link: '/' },
  { id: 'id06-medium', name: 'Legacy API IDOR',                   tier: 'Medium', port: 13502, dir: '../../05-idor/standalone/06-legacy-api-idor/medium',                         start: ['node', 'server.js'], link: '/' },
  { id: 'id06-hard',   name: 'Legacy API IDOR',                   tier: 'Hard',   port: 13503, dir: '../../05-idor/standalone/06-legacy-api-idor/hard',                           start: ['node', 'server.js'], link: '/' },
  { id: 'id07-easy',   name: 'Blind/Bulk IDOR',                   tier: 'Easy',   port: 13601, dir: '../../05-idor/standalone/07-blind-bulk-idor/easy',                           start: ['node', 'server.js'], link: '/' },
  { id: 'id07-medium', name: 'Blind/Bulk IDOR',                   tier: 'Medium', port: 13602, dir: '../../05-idor/standalone/07-blind-bulk-idor/medium',                         start: ['node', 'server.js'], link: '/' },
  { id: 'id07-hard',   name: 'Blind/Bulk IDOR',                   tier: 'Hard',   port: 13603, dir: '../../05-idor/standalone/07-blind-bulk-idor/hard',                           start: ['node', 'server.js'], link: '/' },
  { id: 'id-boss',     name: '★ ClientPortal (Boss)',             tier: 'Boss',   port: 13000, dir: '../../05-idor/boss',                                                          start: ['node', 'server.js'], link: '/' },

  // ── Category 06: Injection ───────────────────────────────────────────────────
  { id: 'ij01-easy',   name: 'SQL Injection (UNION-based)',       tier: 'Easy',   port: 14001, dir: '../../06-injection/standalone/01-sql-injection-union/easy',                  start: ['node', 'server.js'], link: '/' },
  { id: 'ij01-medium', name: 'SQL Injection (UNION-based)',       tier: 'Medium', port: 14002, dir: '../../06-injection/standalone/01-sql-injection-union/medium',                start: ['node', 'server.js'], link: '/' },
  { id: 'ij01-hard',   name: 'SQL Injection (UNION-based)',       tier: 'Hard',   port: 14003, dir: '../../06-injection/standalone/01-sql-injection-union/hard',                  start: ['node', 'server.js'], link: '/' },
  { id: 'ij02-easy',   name: 'SQL Injection (Blind)',             tier: 'Easy',   port: 14101, dir: '../../06-injection/standalone/02-sql-injection-blind/easy',                  start: ['node', 'server.js'], link: '/' },
  { id: 'ij02-medium', name: 'SQL Injection (Blind)',             tier: 'Medium', port: 14102, dir: '../../06-injection/standalone/02-sql-injection-blind/medium',                start: ['node', 'server.js'], link: '/' },
  { id: 'ij02-hard',   name: 'SQL Injection (Blind)',             tier: 'Hard',   port: 14103, dir: '../../06-injection/standalone/02-sql-injection-blind/hard',                  start: ['node', 'server.js'], link: '/' },
  { id: 'ij03-easy',   name: 'NoSQL Injection',                   tier: 'Easy',   port: 14201, dir: '../../06-injection/standalone/03-nosql-injection/easy',                      start: ['node', 'server.js'], link: '/' },
  { id: 'ij03-medium', name: 'NoSQL Injection',                   tier: 'Medium', port: 14202, dir: '../../06-injection/standalone/03-nosql-injection/medium',                    start: ['node', 'server.js'], link: '/' },
  { id: 'ij03-hard',   name: 'NoSQL Injection',                   tier: 'Hard',   port: 14203, dir: '../../06-injection/standalone/03-nosql-injection/hard',                      start: ['node', 'server.js'], link: '/' },
  { id: 'ij04-easy',   name: 'Command Injection',                 tier: 'Easy',   port: 14301, dir: '../../06-injection/standalone/04-command-injection/easy',                    start: ['node', 'server.js'], link: '/' },
  { id: 'ij04-medium', name: 'Command Injection',                 tier: 'Medium', port: 14302, dir: '../../06-injection/standalone/04-command-injection/medium',                  start: ['node', 'server.js'], link: '/' },
  { id: 'ij04-hard',   name: 'Command Injection',                 tier: 'Hard',   port: 14303, dir: '../../06-injection/standalone/04-command-injection/hard',                    start: ['node', 'server.js'], link: '/' },
  { id: 'ij05-easy',   name: 'Server-Side Template Injection',    tier: 'Easy',   port: 14401, dir: '../../06-injection/standalone/05-ssti/easy',                                 start: ['node', 'server.js'], link: '/' },
  { id: 'ij05-medium', name: 'Server-Side Template Injection',    tier: 'Medium', port: 14402, dir: '../../06-injection/standalone/05-ssti/medium',                               start: ['node', 'server.js'], link: '/' },
  { id: 'ij05-hard',   name: 'Server-Side Template Injection',    tier: 'Hard',   port: 14403, dir: '../../06-injection/standalone/05-ssti/hard',                                 start: ['node', 'server.js'], link: '/' },
  { id: 'ij06-easy',   name: 'CRLF / Log Injection',              tier: 'Easy',   port: 14501, dir: '../../06-injection/standalone/06-crlf-header-injection/easy',                start: ['node', 'server.js'], link: '/' },
  { id: 'ij06-medium', name: 'CRLF / Log Injection',              tier: 'Medium', port: 14502, dir: '../../06-injection/standalone/06-crlf-header-injection/medium',              start: ['node', 'server.js'], link: '/' },
  { id: 'ij06-hard',   name: 'CRLF / Log Injection',              tier: 'Hard',   port: 14503, dir: '../../06-injection/standalone/06-crlf-header-injection/hard',                start: ['node', 'server.js'], link: '/' },
  { id: 'ij07-easy',   name: 'LDAP Injection',                    tier: 'Easy',   port: 14601, dir: '../../06-injection/standalone/07-ldap-injection/easy',                       start: ['node', 'server.js'], link: '/' },
  { id: 'ij07-medium', name: 'LDAP Injection',                    tier: 'Medium', port: 14602, dir: '../../06-injection/standalone/07-ldap-injection/medium',                     start: ['node', 'server.js'], link: '/' },
  { id: 'ij07-hard',   name: 'LDAP Injection',                    tier: 'Hard',   port: 14603, dir: '../../06-injection/standalone/07-ldap-injection/hard',                       start: ['node', 'server.js'], link: '/' },
  { id: 'ij-boss',     name: '★ ReportVault (Boss)',              tier: 'Boss',   port: 14000, dir: '../../06-injection/boss',                                                     start: ['node', 'server.js'], link: '/' },

  // ── Category 07: API Security ───────────────────────────────────────────────
  { id: 'ap01-easy',   name: 'Excessive Data Exposure',           tier: 'Easy',   port: 15001, dir: '../../07-api/standalone/01-excessive-data-exposure/easy',                     start: ['node', 'server.js'], link: '/' },
  { id: 'ap01-medium', name: 'Excessive Data Exposure',           tier: 'Medium', port: 15002, dir: '../../07-api/standalone/01-excessive-data-exposure/medium',                   start: ['node', 'server.js'], link: '/' },
  { id: 'ap01-hard',   name: 'Excessive Data Exposure',           tier: 'Hard',   port: 15003, dir: '../../07-api/standalone/01-excessive-data-exposure/hard',                     start: ['node', 'server.js'], link: '/' },
  { id: 'ap02-easy',   name: 'Mass Assignment',                   tier: 'Easy',   port: 15101, dir: '../../07-api/standalone/02-mass-assignment/easy',                            start: ['node', 'server.js'], link: '/' },
  { id: 'ap02-medium', name: 'Mass Assignment',                   tier: 'Medium', port: 15102, dir: '../../07-api/standalone/02-mass-assignment/medium',                          start: ['node', 'server.js'], link: '/' },
  { id: 'ap02-hard',   name: 'Mass Assignment',                   tier: 'Hard',   port: 15103, dir: '../../07-api/standalone/02-mass-assignment/hard',                            start: ['node', 'server.js'], link: '/' },
  { id: 'ap03-easy',   name: 'Broken Function Level Authz (BFLA)', tier: 'Easy',  port: 15201, dir: '../../07-api/standalone/03-bfla/easy',                                        start: ['node', 'server.js'], link: '/' },
  { id: 'ap03-medium', name: 'Broken Function Level Authz (BFLA)', tier: 'Medium',port: 15202, dir: '../../07-api/standalone/03-bfla/medium',                                      start: ['node', 'server.js'], link: '/' },
  { id: 'ap03-hard',   name: 'Broken Function Level Authz (BFLA)', tier: 'Hard',  port: 15203, dir: '../../07-api/standalone/03-bfla/hard',                                        start: ['node', 'server.js'], link: '/' },
  { id: 'ap04-easy',   name: 'Shadow / Legacy API',                tier: 'Easy',  port: 15301, dir: '../../07-api/standalone/04-shadow-api/easy',                                  start: ['node', 'server.js'], link: '/' },
  { id: 'ap04-medium', name: 'Shadow / Legacy API',                tier: 'Medium',port: 15302, dir: '../../07-api/standalone/04-shadow-api/medium',                                start: ['node', 'server.js'], link: '/' },
  { id: 'ap04-hard',   name: 'Shadow / Legacy API',                tier: 'Hard',  port: 15303, dir: '../../07-api/standalone/04-shadow-api/hard',                                  start: ['node', 'server.js'], link: '/' },
  { id: 'ap05-easy',   name: 'GraphQL Introspection & Query Abuse', tier: 'Easy', port: 15401, dir: '../../07-api/standalone/05-graphql-abuse/easy',                               start: ['node', 'server.js'], link: '/' },
  { id: 'ap05-medium', name: 'GraphQL Introspection & Query Abuse', tier: 'Medium',port: 15402, dir: '../../07-api/standalone/05-graphql-abuse/medium',                             start: ['node', 'server.js'], link: '/' },
  { id: 'ap05-hard',   name: 'GraphQL Introspection & Query Abuse', tier: 'Hard', port: 15403, dir: '../../07-api/standalone/05-graphql-abuse/hard',                               start: ['node', 'server.js'], link: '/' },
  { id: 'ap06-easy',   name: 'Parameter Type Confusion (Proto Pollution)', tier: 'Easy',   port: 15501, dir: '../../07-api/standalone/06-parameter-type-confusion/easy',           start: ['node', 'server.js'], link: '/' },
  { id: 'ap06-medium', name: 'Parameter Type Confusion (Proto Pollution)', tier: 'Medium', port: 15502, dir: '../../07-api/standalone/06-parameter-type-confusion/medium',         start: ['node', 'server.js'], link: '/' },
  { id: 'ap06-hard',   name: 'Parameter Type Confusion (Proto Pollution)', tier: 'Hard',   port: 15503, dir: '../../07-api/standalone/06-parameter-type-confusion/hard',           start: ['node', 'server.js'], link: '/' },
  { id: 'ap07-easy',   name: 'JWT "kid" Header Injection',        tier: 'Easy',   port: 15601, dir: '../../07-api/standalone/07-jwt-kid/easy',                                     start: ['node', 'server.js'], link: '/' },
  { id: 'ap07-medium', name: 'JWT "kid" Header Injection',        tier: 'Medium', port: 15602, dir: '../../07-api/standalone/07-jwt-kid/medium',                                   start: ['node', 'server.js'], link: '/' },
  { id: 'ap07-hard',   name: 'JWT "kid" Header Injection',        tier: 'Hard',   port: 15603, dir: '../../07-api/standalone/07-jwt-kid/hard',                                     start: ['node', 'server.js'], link: '/' },
  { id: 'ap-boss',     name: '★ VendorAPI (Boss)',                tier: 'Boss',   port: 15000, dir: '../../07-api/boss',                                                           start: ['node', 'server.js'], link: '/' },

  // ── Category 08: Business Logic ─────────────────────────────────────────────
  { id: 'bl01-easy',   name: 'Price/Quantity Manipulation',       tier: 'Easy',   port: 16001, dir: '../../08-business-logic/standalone/01-price-quantity-manipulation/easy',    start: ['node', 'server.js'], link: '/' },
  { id: 'bl01-medium', name: 'Price/Quantity Manipulation',       tier: 'Medium', port: 16002, dir: '../../08-business-logic/standalone/01-price-quantity-manipulation/medium',  start: ['node', 'server.js'], link: '/' },
  { id: 'bl01-hard',   name: 'Price/Quantity Manipulation',       tier: 'Hard',   port: 16003, dir: '../../08-business-logic/standalone/01-price-quantity-manipulation/hard',    start: ['node', 'server.js'], link: '/' },
  { id: 'bl02-easy',   name: 'Coupon/Discount Abuse',             tier: 'Easy',   port: 16101, dir: '../../08-business-logic/standalone/02-coupon-discount-abuse/easy',          start: ['node', 'server.js'], link: '/' },
  { id: 'bl02-medium', name: 'Coupon/Discount Abuse',             tier: 'Medium', port: 16102, dir: '../../08-business-logic/standalone/02-coupon-discount-abuse/medium',        start: ['node', 'server.js'], link: '/' },
  { id: 'bl02-hard',   name: 'Coupon/Discount Abuse',             tier: 'Hard',   port: 16103, dir: '../../08-business-logic/standalone/02-coupon-discount-abuse/hard',          start: ['node', 'server.js'], link: '/' },
  { id: 'bl03-easy',   name: 'Race Condition (TOCTOU)',           tier: 'Easy',   port: 16201, dir: '../../08-business-logic/standalone/03-race-condition-toctou/easy',          start: ['node', 'server.js'], link: '/' },
  { id: 'bl03-medium', name: 'Race Condition (TOCTOU)',           tier: 'Medium', port: 16202, dir: '../../08-business-logic/standalone/03-race-condition-toctou/medium',        start: ['node', 'server.js'], link: '/' },
  { id: 'bl03-hard',   name: 'Race Condition (TOCTOU)',           tier: 'Hard',   port: 16203, dir: '../../08-business-logic/standalone/03-race-condition-toctou/hard',          start: ['node', 'server.js'], link: '/' },
  { id: 'bl04-easy',   name: 'Workflow/State Machine Bypass',     tier: 'Easy',   port: 16301, dir: '../../08-business-logic/standalone/04-workflow-state-bypass/easy',          start: ['node', 'server.js'], link: '/' },
  { id: 'bl04-medium', name: 'Workflow/State Machine Bypass',     tier: 'Medium', port: 16302, dir: '../../08-business-logic/standalone/04-workflow-state-bypass/medium',        start: ['node', 'server.js'], link: '/' },
  { id: 'bl04-hard',   name: 'Workflow/State Machine Bypass',     tier: 'Hard',   port: 16303, dir: '../../08-business-logic/standalone/04-workflow-state-bypass/hard',          start: ['node', 'server.js'], link: '/' },
  { id: 'bl05-easy',   name: 'Self-Approval Flaw',                tier: 'Easy',   port: 16401, dir: '../../08-business-logic/standalone/05-self-approval-flaw/easy',             start: ['node', 'server.js'], link: '/' },
  { id: 'bl05-medium', name: 'Self-Approval Flaw',                tier: 'Medium', port: 16402, dir: '../../08-business-logic/standalone/05-self-approval-flaw/medium',           start: ['node', 'server.js'], link: '/' },
  { id: 'bl05-hard',   name: 'Self-Approval Flaw',                tier: 'Hard',   port: 16403, dir: '../../08-business-logic/standalone/05-self-approval-flaw/hard',             start: ['node', 'server.js'], link: '/' },
  { id: 'bl06-easy',   name: 'Password-Reset Logic Flaw',         tier: 'Easy',   port: 16501, dir: '../../08-business-logic/standalone/06-password-reset-logic-flaw/easy',      start: ['node', 'server.js'], link: '/' },
  { id: 'bl06-medium', name: 'Password-Reset Logic Flaw',         tier: 'Medium', port: 16502, dir: '../../08-business-logic/standalone/06-password-reset-logic-flaw/medium',    start: ['node', 'server.js'], link: '/' },
  { id: 'bl06-hard',   name: 'Password-Reset Logic Flaw',         tier: 'Hard',   port: 16503, dir: '../../08-business-logic/standalone/06-password-reset-logic-flaw/hard',      start: ['node', 'server.js'], link: '/' },
  { id: 'bl07-easy',   name: 'Inventory/Resource Exhaustion',     tier: 'Easy',   port: 16601, dir: '../../08-business-logic/standalone/07-inventory-exhaustion/easy',           start: ['node', 'server.js'], link: '/' },
  { id: 'bl07-medium', name: 'Inventory/Resource Exhaustion',     tier: 'Medium', port: 16602, dir: '../../08-business-logic/standalone/07-inventory-exhaustion/medium',         start: ['node', 'server.js'], link: '/' },
  { id: 'bl07-hard',   name: 'Inventory/Resource Exhaustion',     tier: 'Hard',   port: 16603, dir: '../../08-business-logic/standalone/07-inventory-exhaustion/hard',           start: ['node', 'server.js'], link: '/' },
  { id: 'bl-boss',     name: '★ MegaStore (Boss)',                tier: 'Boss',   port: 16000, dir: '../../08-business-logic/boss',                                              start: ['node', 'server.js'], link: '/' },
];

// Process tracking
const running = {}; // id -> { process, port, started }

function ensureDepsInstalled(labDir) {
  const nm = path.join(labDir, 'node_modules');
  if (!fs.existsSync(nm)) {
    const { execSync } = require('child_process');
    console.log(`[dashboard] Installing deps in ${labDir}...`);
    execSync('npm install --no-audit --no-fund', { cwd: labDir, stdio: 'inherit' });
  }
}

function startLab(lab) {
  if (running[lab.id]) return { ok: false, msg: 'already running' };

  const labDir = path.join(LABS_ROOT, lab.dir);
  if (!fs.existsSync(labDir)) {
    return { ok: false, msg: `directory not found: ${lab.dir}` };
  }

  ensureDepsInstalled(labDir);

  const proc = spawn(lab.start[0], lab.start.slice(1), {
    cwd: labDir,
    env: { ...process.env, PORT: String(lab.port), HOST: '0.0.0.0' },
    stdio: 'pipe',
    detached: false,
  });

  proc.stdout.on('data', d => process.stdout.write(`[${lab.id}] ${d}`));
  proc.stderr.on('data', d => process.stderr.write(`[${lab.id}] ${d}`));
  proc.on('exit', () => { delete running[lab.id]; });

  running[lab.id] = { pid: proc.pid, port: lab.port, started: new Date().toISOString() };
  return { ok: true, msg: `started on port ${lab.port}` };
}

function stopLab(lab) {
  const entry = running[lab.id];
  if (!entry) return { ok: false, msg: 'not running' };
  try {
    process.kill(entry.pid, 'SIGTERM');
    delete running[lab.id];
    return { ok: true, msg: 'stopped' };
  } catch (e) {
    delete running[lab.id];
    return { ok: true, msg: 'stopped (already exited)' };
  }
}

const app = express();
app.use(express.json());

// API
app.get('/api/labs', (req, res) => {
  res.json(LABS.map(l => ({ ...l, running: !!running[l.id], pid: running[l.id]?.pid || null })));
});

app.post('/api/labs/:id/start', (req, res) => {
  const lab = LABS.find(l => l.id === req.params.id);
  if (!lab) return res.status(404).json({ ok: false, msg: 'lab not found' });
  res.json(startLab(lab));
});

app.post('/api/labs/:id/stop', (req, res) => {
  const lab = LABS.find(l => l.id === req.params.id);
  if (!lab) return res.status(404).json({ ok: false, msg: 'lab not found' });
  res.json(stopLab(lab));
});

app.post('/api/stopall', (req, res) => {
  LABS.forEach(l => { if (running[l.id]) stopLab(l); });
  res.json({ ok: true, msg: 'all labs stopped' });
});

// Dashboard UI
app.get('/', (req, res) => {
  res.send(DASHBOARD_HTML);
});

app.listen(DASHBOARD_PORT, HOST, () => {
  console.log(`\n[web-labs] Dashboard running at http://${HOST}:${DASHBOARD_PORT}`);
  console.log('[web-labs] Open that URL in your browser to manage labs.\n');
});

process.on('exit', () => {
  Object.values(running).forEach(entry => {
    try { process.kill(entry.pid, 'SIGTERM'); } catch {}
  });
});

// ============================================================
// DASHBOARD HTML — self-contained, no external deps
// ============================================================
const DASHBOARD_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>🕸️ web-labs :: Dashboard</title>
<style>
  :root {
    --bg: #0d1117; --surface: #161b22; --border: #30363d;
    --text: #c9d1d9; --muted: #8b949e;
    --easy: #2ea043; --medium: #d29922; --hard: #da3633;
    --accent: #388bfd; --running-bg: #0f2a1a; --running-border: #2ea043;
  }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: 'Segoe UI', system-ui, sans-serif; background: var(--bg); color: var(--text); min-height: 100vh; }
  header { padding: 20px 32px; border-bottom: 1px solid var(--border); display: flex; align-items: center; justify-content: space-between; }
  header h1 { font-size: 1.2em; font-weight: 600; }
  header h1 span { color: var(--accent); }
  header h1 .logo { color: initial; margin-right: 6px; font-size: 1.1em; }
  .header-actions { display: flex; gap: 10px; align-items: center; }
  .running-count { font-size: 0.85em; color: var(--muted); }
  .btn { padding: 6px 14px; border: 1px solid var(--border); background: var(--surface); color: var(--text); cursor: pointer; border-radius: 6px; font-size: 0.85em; text-decoration: none; display: inline-flex; align-items: center; gap: 6px; transition: border-color 0.15s; }
  .btn:hover { border-color: var(--accent); }
  .btn.danger:hover { border-color: var(--hard); }
  main { padding: 24px 32px; max-width: 1100px; }
  .section-title { font-size: 0.75em; font-weight: 600; color: var(--muted); text-transform: uppercase; letter-spacing: 0.08em; margin: 24px 0 10px; }
  .lab-group { border: 1px solid var(--border); border-radius: 8px; overflow: hidden; margin-bottom: 10px; }
  .lab-group-header { padding: 10px 14px; background: var(--surface); font-weight: 600; font-size: 0.9em; border-bottom: 1px solid var(--border); display: flex; align-items: center; gap: 8px; }
  .lab-number { color: var(--muted); font-size: 0.8em; font-weight: normal; }
  .tier-row { display: flex; align-items: center; padding: 10px 14px; border-bottom: 1px solid var(--border); gap: 10px; transition: background 0.1s; }
  .tier-row:last-child { border-bottom: none; }
  .tier-row.is-running { background: var(--running-bg); border-left: 3px solid var(--running-border); }
  .tier-badge { font-size: 0.75em; font-weight: 600; padding: 2px 8px; border-radius: 12px; min-width: 58px; text-align: center; }
  .easy-badge { background: #0f2d1a; color: var(--easy); }
  .medium-badge { background: #2d2206; color: var(--medium); }
  .hard-badge { background: #2d0a09; color: var(--hard); }
  .boss-badge { background: #1a0d2d; color: #bf91f3; }
  .lab-name { flex: 1; font-size: 0.9em; }
  .port-badge { font-size: 0.8em; color: var(--muted); font-family: monospace; min-width: 50px; }
  .status-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--border); flex-shrink: 0; }
  .status-dot.running { background: var(--easy); box-shadow: 0 0 6px var(--easy); }
  .row-actions { display: flex; gap: 6px; }
  .start-btn { padding: 4px 12px; border: 1px solid var(--easy); background: transparent; color: var(--easy); cursor: pointer; border-radius: 4px; font-size: 0.8em; }
  .start-btn:hover { background: #0f2d1a; }
  .stop-btn { padding: 4px 12px; border: 1px solid var(--hard); background: transparent; color: var(--hard); cursor: pointer; border-radius: 4px; font-size: 0.8em; }
  .stop-btn:hover { background: #2d0a09; }
  .open-link { padding: 4px 12px; border: 1px solid var(--accent); background: transparent; color: var(--accent); border-radius: 4px; font-size: 0.8em; text-decoration: none; }
  .open-link:hover { background: #0d1f3c; }
  .open-link.disabled { border-color: var(--border); color: var(--muted); pointer-events: none; }
  .toast { position: fixed; bottom: 24px; right: 24px; background: var(--surface); border: 1px solid var(--border); padding: 10px 16px; border-radius: 6px; font-size: 0.85em; opacity: 0; transform: translateY(8px); transition: all 0.2s; z-index: 100; }
  .toast.show { opacity: 1; transform: translateY(0); }
  .spinner { display: inline-block; width: 10px; height: 10px; border: 2px solid var(--border); border-top-color: var(--accent); border-radius: 50%; animation: spin 0.6s linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }
</style>
</head>
<body>
<header>
  <h1><span class="logo">🕸️</span> web-labs <span>Dashboard</span></h1>
  <div class="header-actions">
    <span class="running-count" id="runningCount"></span>
    <button class="btn danger" onclick="stopAll()">⬛ Stop All</button>
  </div>
</header>
<main>
  <div class="section-title">01 — Authentication Category</div>
  <div id="labList"></div>
</main>
<div class="toast" id="toast"></div>

<script>
let labs = [];

const GROUPS = [
  { prefix: '01', label: '01 — SQLi Login Bypass' },
  { prefix: '02', label: '02 — User Enumeration' },
  { prefix: '03', label: '03 — Brute Force / No Rate Limit' },
  { prefix: '04', label: '04 — Session Fixation' },
  { prefix: '05', label: '05 — JWT (alg:none / Weak Secret / Algorithm Confusion)' },
  { prefix: '06', label: '06 — 2FA / OTP Bypass' },
  { prefix: '07', label: '07 — Password Reset' },
  { prefix: '08', label: '08 — Mass Assignment' },
  { prefix: '09', label: '09 — OAuth Login CSRF / Code Theft' },
  { prefix: '10', label: '10 — Open Redirect' },
  { prefix: '11', label: '11 — Account Takeover (OAuth / Email)' },
  { prefix: '12', label: '12 — Clickjacking' },
  { prefix: 'boss', label: '★ Boss App — SocialConnect (Auth Chain)' },
  { prefix: 'boss2', label: '★ Boss App — InternalHub (Session/JWT/Clickjacking Chain)' },
  { prefix: 'boss3', label: '★ Boss App — ResetMe (Password Reset Chain)' },

  // ── CATEGORY SEPARATOR ──
  { prefix: '__rl_header__', label: null, header: '02 — Rate Limiting' },

  // Category 02: Rate Limiting
  { prefix: 'rl01', label: '02-RL — 01 — Login / Credential Stuffing' },
  { prefix: 'rl02', label: '02-RL — 02 — OTP Brute Force' },
  { prefix: 'rl03', label: '02-RL — 03 — Password Reset Exhaustion' },
  { prefix: 'rl04', label: '02-RL — 04 — Registration Spam' },
  { prefix: 'rl05', label: '02-RL — 05 — API / GraphQL Batching' },
  { prefix: 'rl06', label: '02-RL — 06 — Race Condition' },
  { prefix: 'rl07', label: '02-RL — 07 — Distributed Bypass' },
  { prefix: 'rl-boss', label: '★ Boss App — ThrottleBank (Rate Limit Chain)' },

  // ── CATEGORY SEPARATOR ──
  { prefix: '__xs_header__', label: null, header: '03 — XSS' },

  // Category 03: XSS
  { prefix: 'xs01', label: '03-XSS — 01 — Reflected XSS' },
  { prefix: 'xs02', label: '03-XSS — 02 — Stored XSS' },
  { prefix: 'xs03', label: '03-XSS — 03 — DOM-based XSS' },
  { prefix: 'xs04', label: '03-XSS — 04 — Sanitizer Bypass' },
  { prefix: 'xs05', label: '03-XSS — 05 — SVG Upload Stored XSS' },
  { prefix: 'xs06', label: '03-XSS — 06 — JSON/JS-Context Injection' },
  { prefix: 'xs07', label: '03-XSS — 07 — Client-Side Template Injection' },
  { prefix: 'xs-boss', label: '★ Boss App — SupportDeskPro (XSS Chain)' },

  // ── CATEGORY SEPARATOR ──
  { prefix: '__ss_header__', label: null, header: '04 — SSRF' },

  // Category 04: SSRF
  { prefix: 'ss01', label: '04-SSRF — 01 — Basic SSRF' },
  { prefix: 'ss02', label: '04-SSRF — 02 — Allowlist Bypass' },
  { prefix: 'ss03', label: '04-SSRF — 03 — Blind SSRF' },
  { prefix: 'ss04', label: '04-SSRF — 04 — Cloud Metadata SSRF' },
  { prefix: 'ss05', label: '04-SSRF — 05 — SSRF via File Parsing (XXE)' },
  { prefix: 'ss06', label: '04-SSRF — 06 — SSRF via HTML-to-PDF Rendering' },
  { prefix: 'ss07', label: '04-SSRF — 07 — Webhook SSRF (TOCTOU)' },
  { prefix: 'ss-boss', label: '★ Boss App — CloudVault (SSRF Chain)' },

  // ── CATEGORY SEPARATOR ──
  { prefix: '__id_header__', label: null, header: '05 — IDOR' },

  // Category 05: IDOR
  { prefix: 'id01', label: '05-IDOR — 01 — Basic IDOR' },
  { prefix: 'id02', label: '05-IDOR — 02 — Indirect Reference Bypass' },
  { prefix: 'id03', label: '05-IDOR — 03 — Nested Resource IDOR' },
  { prefix: 'id04', label: '05-IDOR — 04 — Parameter-Based Bypass' },
  { prefix: 'id05', label: '05-IDOR — 05 — Method/Verb Bypass' },
  { prefix: 'id06', label: '05-IDOR — 06 — Legacy API IDOR' },
  { prefix: 'id07', label: '05-IDOR — 07 — Blind/Bulk IDOR' },
  { prefix: 'id-boss', label: '★ Boss App — ClientPortal (IDOR Chain)' },

  // ── CATEGORY SEPARATOR ──
  { prefix: '__ij_header__', label: null, header: '06 — Injection' },

  // Category 06: Injection
  { prefix: 'ij01', label: '06-Injection — 01 — SQL Injection (UNION-based)' },
  { prefix: 'ij02', label: '06-Injection — 02 — SQL Injection (Blind)' },
  { prefix: 'ij03', label: '06-Injection — 03 — NoSQL Injection' },
  { prefix: 'ij04', label: '06-Injection — 04 — Command Injection' },
  { prefix: 'ij05', label: '06-Injection — 05 — Server-Side Template Injection' },
  { prefix: 'ij06', label: '06-Injection — 06 — CRLF / Log Injection' },
  { prefix: 'ij07', label: '06-Injection — 07 — LDAP Injection' },
  { prefix: 'ij-boss', label: '★ Boss App — ReportVault (Injection Chain)' },

  // ── CATEGORY SEPARATOR ──
  { prefix: '__ap_header__', label: null, header: '07 — API Security' },

  // Category 07: API Security
  { prefix: 'ap01', label: '07-API — 01 — Excessive Data Exposure' },
  { prefix: 'ap02', label: '07-API — 02 — Mass Assignment' },
  { prefix: 'ap03', label: '07-API — 03 — Broken Function Level Authz (BFLA)' },
  { prefix: 'ap04', label: '07-API — 04 — Shadow / Legacy API' },
  { prefix: 'ap05', label: '07-API — 05 — GraphQL Introspection & Query Abuse' },
  { prefix: 'ap06', label: '07-API — 06 — Parameter Type Confusion (Prototype Pollution)' },
  { prefix: 'ap07', label: '07-API — 07 — JWT "kid" Header Injection' },
  { prefix: 'ap-boss', label: '★ Boss App — VendorAPI (API Security Chain)' },

  // ── CATEGORY SEPARATOR ──
  { prefix: '__bl_header__', label: null, header: '08 — Business Logic' },

  // Category 08: Business Logic
  { prefix: 'bl01', label: '08-Business Logic — 01 — Price/Quantity Manipulation' },
  { prefix: 'bl02', label: '08-Business Logic — 02 — Coupon/Discount Abuse' },
  { prefix: 'bl03', label: '08-Business Logic — 03 — Race Condition (TOCTOU)' },
  { prefix: 'bl04', label: '08-Business Logic — 04 — Workflow/State Machine Bypass' },
  { prefix: 'bl05', label: '08-Business Logic — 05 — Self-Approval Flaw' },
  { prefix: 'bl06', label: '08-Business Logic — 06 — Password-Reset Logic Flaw' },
  { prefix: 'bl07', label: '08-Business Logic — 07 — Inventory/Resource Exhaustion' },
  { prefix: 'bl-boss', label: '★ Boss App — MegaStore (Business Logic Chain)' },
];

async function fetchLabs() {
  const res = await fetch('/api/labs');
  labs = await res.json();
  render();
  updateRunningCount();
}

function updateRunningCount() {
  const n = labs.filter(l => l.running).length;
  document.getElementById('runningCount').textContent = n > 0 ? n + ' running' : '';
}

function render() {
  const container = document.getElementById('labList');
  container.innerHTML = '';
  for (const group of GROUPS) {
    // Category separator / header
    if (group.header) {
      const hdr = document.createElement('div');
      hdr.className = 'section-title';
      hdr.style.marginTop = '32px';
      hdr.textContent = group.header + ' Category';
      container.appendChild(hdr);
      continue;
    }

    const groupLabs = labs.filter(l => l.id === group.prefix || l.id.startsWith(group.prefix + '-'));
    if (!groupLabs.length) continue;
    const hasRunning = groupLabs.some(l => l.running);

    const groupEl = document.createElement('div');
    groupEl.className = 'lab-group';
    groupEl.innerHTML = \`<div class="lab-group-header">\${group.label} \${hasRunning ? '<span style="color:var(--easy);font-size:0.75em;">● active</span>' : ''}</div>\`;

    for (const lab of groupLabs) {
      const row = document.createElement('div');
      row.className = 'tier-row' + (lab.running ? ' is-running' : '');
      row.id = 'row-' + lab.id;
      const tierClass = lab.tier.toLowerCase() + '-badge';
      row.innerHTML = \`
        <div class="status-dot \${lab.running ? 'running' : ''}" id="dot-\${lab.id}"></div>
        <span class="tier-badge \${tierClass}">\${lab.tier}</span>
        <span class="lab-name">\${lab.name}</span>
        <span class="port-badge">:\${lab.port}</span>
        <div class="row-actions">
          \${lab.running
            ? \`<button class="stop-btn" onclick="stop('\${lab.id}')">■ Stop</button>\`
            : \`<button class="start-btn" onclick="start('\${lab.id}')">▶ Start</button>\`
          }
          <a class="open-link \${lab.running ? '' : 'disabled'}" href="http://localhost:\${lab.port}\${lab.link}" target="_blank" id="link-\${lab.id}">Open →</a>
        </div>
      \`;
      groupEl.appendChild(row);
    }
    container.appendChild(groupEl);
  }
}

async function start(id) {
  showToast('Starting...', true);
  const res = await fetch(\`/api/labs/\${id}/start\`, { method: 'POST' });
  const data = await res.json();
  showToast(data.ok ? '▶ ' + data.msg : '✗ ' + data.msg);
  if (data.ok) setTimeout(fetchLabs, 800);
}

async function stop(id) {
  showToast('Stopping...', true);
  const res = await fetch(\`/api/labs/\${id}/stop\`, { method: 'POST' });
  const data = await res.json();
  showToast(data.ok ? '■ ' + data.msg : '✗ ' + data.msg);
  await fetchLabs();
}

async function stopAll() {
  showToast('Stopping all...', true);
  await fetch('/api/stopall', { method: 'POST' });
  showToast('All labs stopped');
  await fetchLabs();
}

let toastTimer;
function showToast(msg, spinner = false) {
  const t = document.getElementById('toast');
  t.innerHTML = (spinner ? '<span class="spinner"></span> ' : '') + msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  if (!spinner) toastTimer = setTimeout(() => t.classList.remove('show'), 3000);
}

// Poll every 4 seconds to catch processes that died on their own.
fetchLabs();
setInterval(fetchLabs, 4000);
</script>
</body>
</html>`;
