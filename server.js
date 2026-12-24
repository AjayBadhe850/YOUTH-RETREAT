const http = require('http');
const https = require('https');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

function loadEnvFile(filePath) {
  try {
    if (!fs.existsSync(filePath)) return;
    const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eqIdx = line.indexOf('=');
      if (eqIdx === -1) continue;
      const key = line.slice(0, eqIdx).trim();
      if (!key || Object.prototype.hasOwnProperty.call(process.env, key)) continue;
      let val = line.slice(eqIdx + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      process.env[key] = val;
    }
  } catch (_err) {
    // Ignore unreadable .env file softly
  }
}

loadEnvFile(path.join(__dirname, '.env'));

const maintenanceConfig = require('./maintenance-config');
const MAINTENANCE_HTML_PATH = path.join(__dirname, 'maintenance.html');
const PREVIEW_COOKIE_NAME = 'wcp_dev_preview';
const MAINTENANCE_ALLOWED_PATHS = new Set([
  '/assets/images/wesley-palliwada-logo.jpg',
  '/assets/images/csi-logo.png',
  '/favicon.ico'
]);

const PORT = Number(process.env.PORT) || 3001;
const HOST = process.env.HOST || '0.0.0.0';
const ROOT_DIR = path.resolve(__dirname);
const REFRESH_CHECK_MS = 5000;
const MAX_REGISTER_BODY_BYTES = 16384;

const MIME_TYPES = {
  '.html': 'text/html; charset=UTF-8',
  '.css': 'text/css; charset=UTF-8',
  '.js': 'application/javascript; charset=UTF-8',
  '.json': 'application/json; charset=UTF-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf'
};

const COMPRESSIBLE_EXTS = new Set(['.html', '.css', '.js', '.json', '.svg']);
const MUTABLE_EXTS = new Set(['.html', '.css', '.js', '.json']);
const PUBLIC_TOP_DIRS = new Set(['assets', 'data', 'pages']);
const MAX_MISSING_CACHE = 512;

const assetCache = new Map();
const missingCache = new Map();

const ERR_400_BUF = Buffer.from('400 Bad Request');
const ERR_404_BUF = Buffer.from('404 Not Found');
const ERR_405_BUF = Buffer.from('405 Method Not Allowed');
const ERR_500_BUF = Buffer.from('500 Internal Server Error');

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isAllowedPublicPath(resolvedPath) {
  if (resolvedPath === ROOT_DIR || !resolvedPath.startsWith(ROOT_DIR + path.sep)) {
    return false;
  }
  const rel = path.relative(ROOT_DIR, resolvedPath);
  const parts = rel.split(path.sep);
  if (parts.some((p) => !p || p.startsWith('.'))) {
    return false;
  }
  if (parts.length === 1) {
    return parts[0] === 'index.html' || parts[0] === 'maintenance-config.js';
  }
  return PUBLIC_TOP_DIRS.has(parts[0]);
}

function buildCacheEntry(filePath, stats, rawBuf) {
  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const etag = `W/"${stats.size.toString(16)}-${Math.trunc(stats.mtimeMs).toString(16)}"`;
  let gzip = null;
  let br = null;

  if (COMPRESSIBLE_EXTS.has(ext) && rawBuf.length >= 256) {
    gzip = zlib.gzipSync(rawBuf, { level: 6 });
    if (typeof zlib.brotliCompressSync === 'function') {
      br = zlib.brotliCompressSync(rawBuf, {
        params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 }
      });
    }
  }

  return {
    filePath,
    ext,
    contentType,
    raw: rawBuf,
    gzip,
    br,
    etag,
    lastModified: stats.mtime.toUTCString(),
    mtimeMs: stats.mtimeMs,
    checkedAt: Date.now(),
    isMutable: MUTABLE_EXTS.has(ext)
  };
}

function preloadDirectory(dirPath) {
  let entries;
  try {
    entries = fs.readdirSync(dirPath, { withFileTypes: true });
  } catch (_err) {
    return;
  }

  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      preloadDirectory(fullPath);
    } else if (entry.isFile() && isAllowedPublicPath(fullPath)) {
      try {
        const stats = fs.statSync(fullPath);
        const raw = fs.readFileSync(fullPath);
        assetCache.set(fullPath, buildCacheEntry(fullPath, stats, raw));
      } catch (_err) {
        // Ignore transient unreadable files during startup scan
      }
    }
  }
}

function preloadPublicAssets() {
  const indexPath = path.join(ROOT_DIR, 'index.html');
  if (fs.existsSync(indexPath)) {
    const stats = fs.statSync(indexPath);
    assetCache.set(indexPath, buildCacheEntry(indexPath, stats, fs.readFileSync(indexPath)));
  }
  for (const dir of PUBLIC_TOP_DIRS) {
    preloadDirectory(path.join(ROOT_DIR, dir));
  }
}

const FAVICON_FALLBACK_PATH = path.join(ROOT_DIR, 'assets', 'images', 'csi-logo.png');

function sendTextError(res, method, statusCode, bodyBuf, extraHeaders) {
  const headers = Object.assign({
    'Content-Type': 'text/plain; charset=UTF-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Content-Length': bodyBuf.length
  }, extraHeaders || {});
  res.writeHead(statusCode, headers);
  return method === 'HEAD' ? res.end() : res.end(bodyBuf);
}

function sendNotFoundHtml(res, method, displayPath) {
  const safeDisplayPath = escapeHtml(displayPath);
  const body = Buffer.from(
    '<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><title>404 Not Found</title></head>' +
    '<body style="font-family:sans-serif;text-align:center;padding:50px;">' +
    '<h2>404 - Page Not Found</h2>' +
    `<p>Requested: <code>${safeDisplayPath}</code></p>` +
    '<a href="/">Return to Home</a></body></html>'
  );
  res.writeHead(404, {
    'Content-Type': 'text/html; charset=UTF-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Content-Length': body.length
  });
  return method === 'HEAD' ? res.end() : res.end(body);
}

function getCandidatePaths(urlPath) {
  if (urlPath === '/favicon.ico' && assetCache.has(FAVICON_FALLBACK_PATH)) {
    return [FAVICON_FALLBACK_PATH];
  }
  const normalized = path.posix.normalize(urlPath);
  const relPath = normalized.replace(/^\/+/, '');
  const exactPath = path.resolve(ROOT_DIR, relPath);
  const candidates = [];

  if (isAllowedPublicPath(exactPath)) {
    candidates.push(exactPath);
  }
  if (!path.extname(exactPath)) {
    const htmlPath = exactPath + '.html';
    if (isAllowedPublicPath(htmlPath)) {
      candidates.push(htmlPath);
    }
  }
  return candidates;
}

function rememberMissing(key) {
  if (missingCache.size >= MAX_MISSING_CACHE) {
    const oldestKey = missingCache.keys().next().value;
    if (oldestKey !== undefined) missingCache.delete(oldestKey);
  }
  missingCache.set(key, Date.now() + REFRESH_CHECK_MS);
}

function resolveUncachedAsync(candidates, index, callback) {
  if (index >= candidates.length) {
    return callback(null, null);
  }
  const candidate = candidates[index];
  const missExpires = missingCache.get(candidate);
  if (missExpires && missExpires > Date.now()) {
    return resolveUncachedAsync(candidates, index + 1, callback);
  }

  fs.stat(candidate, (statErr, stats) => {
    if (statErr || !stats.isFile()) {
      rememberMissing(candidate);
      return resolveUncachedAsync(candidates, index + 1, callback);
    }
    fs.readFile(candidate, (readErr, rawBuf) => {
      if (readErr) {
        return callback(readErr, null);
      }
      const entry = buildCacheEntry(candidate, stats, rawBuf);
      missingCache.delete(candidate);
      assetCache.set(candidate, entry);
      callback(null, entry);
    });
  });
}

function getCacheControl(entry, hasVersionQuery) {
  if (entry.ext === '.woff' || entry.ext === '.woff2' || entry.ext === '.ttf' || entry.ext === '.otf' ||
      entry.ext === '.png' || entry.ext === '.jpg' || entry.ext === '.jpeg' || entry.ext === '.webp' || entry.ext === '.gif' || entry.ext === '.ico') {
    return 'public, max-age=86400, stale-while-revalidate=604800';
  }
  if ((entry.ext === '.css' || entry.ext === '.js') && hasVersionQuery) {
    return 'public, max-age=86400, immutable';
  }
  if (entry.ext === '.css' || entry.ext === '.js') {
    return 'public, max-age=300, must-revalidate';
  }
  return 'public, max-age=30, must-revalidate';
}

function refreshEntryIfNeeded(entry, callback) {
  const now = Date.now();
  if (!entry.isMutable || (now - entry.checkedAt) < REFRESH_CHECK_MS) {
    return callback(null, entry);
  }
  entry.checkedAt = now;

  fs.stat(entry.filePath, (statErr, stats) => {
    if (statErr || !stats.isFile()) {
      assetCache.delete(entry.filePath);
      return callback(statErr || new Error('Missing file'), null);
    }
    if (Math.trunc(stats.mtimeMs) === Math.trunc(entry.mtimeMs) && stats.size === entry.raw.length) {
      return callback(null, entry);
    }
    fs.readFile(entry.filePath, (readErr, rawBuf) => {
      if (readErr) return callback(null, entry);
      const updated = buildCacheEntry(entry.filePath, stats, rawBuf);
      assetCache.set(entry.filePath, updated);
      callback(null, updated);
    });
  });
}

function sendEntry(req, res, entry, hasVersionQuery) {
  const headers = {
    'Content-Type': entry.contentType,
    'Cache-Control': getCacheControl(entry, hasVersionQuery),
    'ETag': entry.etag,
    'Last-Modified': entry.lastModified,
    'Access-Control-Allow-Origin': '*',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin'
  };

  if (entry.gzip || entry.br) {
    headers['Vary'] = 'Accept-Encoding';
  }

  const ifNoneMatch = req.headers['if-none-match'];
  if (ifNoneMatch && ifNoneMatch.split(',').some((tag) => tag.trim() === entry.etag)) {
    res.writeHead(304, headers);
    return res.end();
  }

  const acceptEncoding = String(req.headers['accept-encoding'] || '');
  let body = entry.raw;
  if (entry.br && /\bbr\b/i.test(acceptEncoding)) {
    body = entry.br;
    headers['Content-Encoding'] = 'br';
  } else if (entry.gzip && /\bgzip\b/i.test(acceptEncoding)) {
    body = entry.gzip;
    headers['Content-Encoding'] = 'gzip';
  }

  headers['Content-Length'] = body.length;
  res.writeHead(200, headers);
  if (req.method === 'HEAD') {
    return res.end();
  }
  res.end(body);
}

function sendJson(res, statusCode, payloadObj) {
  const body = Buffer.from(JSON.stringify(payloadObj));
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=UTF-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Content-Length': body.length
  });
  res.end(body);
}

function normalizeIndianMobile(raw) {
  let digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    digits = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }
  return digits;
}

function readRequestBody(req, maxBytes) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        req.destroy();
        const err = new Error('Request payload too large.');
        err.statusCode = 413;
        return reject(err);
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function forwardFormToUrl(targetUrl, formBody, redirectsLeft) {
  return new Promise((resolve, reject) => {
    let parsedUrl;
    try {
      parsedUrl = new URL(targetUrl);
    } catch (_err) {
      return reject(new Error('Invalid REGISTRATION_APPS_SCRIPT_URL configured on server.'));
    }

    const transport = parsedUrl.protocol === 'https:' ? https : http;
    const isRedirectGet = redirectsLeft < 5 && !formBody;
    const req = transport.request({
      protocol: parsedUrl.protocol,
      hostname: parsedUrl.hostname,
      port: parsedUrl.port || (parsedUrl.protocol === 'https:' ? 443 : 80),
      path: parsedUrl.pathname + parsedUrl.search,
      method: isRedirectGet ? 'GET' : 'POST',
      headers: isRedirectGet
        ? {}
        : {
            'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
            'Content-Length': Buffer.byteLength(formBody, 'utf8')
          }
    }, (upstreamRes) => {
      const status = upstreamRes.statusCode || 500;
      const location = upstreamRes.headers.location;
      if ([301, 302, 303, 307, 308].includes(status) && location && redirectsLeft > 0) {
        upstreamRes.resume();
        const nextUrl = new URL(location, parsedUrl).toString();
        // Apps Script web apps return 302 to script.googleusercontent.com (follow via GET)
        const nextBody = (status === 307 || status === 308) ? formBody : null;
        return forwardFormToUrl(nextUrl, nextBody, redirectsLeft - 1).then(resolve, reject);
      }

      const chunks = [];
      upstreamRes.on('data', (chunk) => chunks.push(chunk));
      upstreamRes.on('end', () => {
        resolve({
          statusCode: status,
          text: Buffer.concat(chunks).toString('utf8')
        });
      });
    });

    req.setTimeout(15000, () => {
      req.destroy(new Error('Upstream Google Sheets request timed out.'));
    });
    req.on('error', reject);
    if (!isRedirectGet && formBody) {
      req.write(formBody);
    }
    req.end();
  });
}

async function handleRegistrationPost(req, res) {
  const scriptUrl = String(process.env.REGISTRATION_APPS_SCRIPT_URL || '').trim();
  if (!scriptUrl) {
    console.error('[registration] REGISTRATION_APPS_SCRIPT_URL is not configured in .env');
    return sendJson(res, 503, {
      ok: false,
      error: 'Registration is temporarily unavailable. Please try again in a few moments.'
    });
  }

  let rawBody;
  try {
    rawBody = await readRequestBody(req, MAX_REGISTER_BODY_BYTES);
  } catch (err) {
    return sendJson(res, err.statusCode || 400, { ok: false, error: err.message || 'Invalid request body.' });
  }

  let data = {};
  const contentType = String(req.headers['content-type'] || '').toLowerCase();
  try {
    if (contentType.includes('application/x-www-form-urlencoded')) {
      const sp = new URLSearchParams(rawBody);
      for (const [k, v] of sp.entries()) data[k] = v;
    } else if (rawBody && rawBody.trim().startsWith('{')) {
      data = JSON.parse(rawBody);
    } else if (rawBody && rawBody.includes('=')) {
      const sp = new URLSearchParams(rawBody);
      for (const [k, v] of sp.entries()) data[k] = v;
    }
  } catch (err) {
    console.error('[registration] Malformed request body:', err && err.message ? err.message : err);
    return sendJson(res, 400, { ok: false, error: 'Please check your registration details and try again.' });
  }

  const ALLOWED_RELATIONSHIPS = new Set(['Husband', 'Wife', 'Son', 'Daughter', 'Other']);
  const ALLOWED_MARITAL_STATUS = new Set(['Married', 'Unmarried']);

  function validateDob(value) {
    const str = String(value || '').trim();
    if (!/^\d{2}-\d{2}-\d{4}$/.test(str)) return 'Date of birth must be in DD-MM-YYYY format.';
    const [dStr, mStr, yStr] = str.split('-');
    const day = parseInt(dStr, 10);
    const month = parseInt(mStr, 10);
    const year = parseInt(yStr, 10);
    if (year < 1900) return 'Enter a valid year (1900 or later).';
    if (month < 1 || month > 12) return 'Enter a valid month (01–12).';
    const candidate = new Date(year, month - 1, day);
    if (candidate.getFullYear() !== year || candidate.getMonth() !== month - 1 || candidate.getDate() !== day) {
      return 'Enter a valid calendar date.';
    }
    const now = new Date();
    const ist = new Date(now.getTime() + (now.getTimezoneOffset() + 330) * 60000);
    const todayNum = ist.getFullYear() * 10000 + (ist.getMonth() + 1) * 100 + ist.getDate();
    if (year * 10000 + month * 100 + day > todayNum) {
      return 'Date of birth cannot be in the future.';
    }
    return '';
  }

  const submissionId = String(data.submissionId || '').trim().slice(0, 80);
  const fullName = String(data.fullName || '').trim().slice(0, 140);
  const dob = String(data.dob || '').trim().slice(0, 10);
  const mobile = normalizeIndianMobile(data.mobile);
  const email = String(data.email || '').trim().slice(0, 160);
  const location = String(data.location || '').trim().slice(0, 240);
  const maritalStatus = String(data.maritalStatus || '').trim();

  if (!fullName) {
    return sendJson(res, 400, { ok: false, error: 'Full Name is required.' });
  }
  const dobErr = validateDob(dob);
  if (dobErr) {
    return sendJson(res, 400, { ok: false, error: dobErr });
  }
  if (!/^[6-9]\d{9}$/.test(mobile)) {
    return sendJson(res, 400, { ok: false, error: 'Please enter a valid 10-digit Indian mobile number.' });
  }
  if (!email) {
    return sendJson(res, 400, { ok: false, error: 'Email ID is required.' });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return sendJson(res, 400, { ok: false, error: 'Please enter a valid Email ID.' });
  }
  if (!location) {
    return sendJson(res, 400, { ok: false, error: 'Location is required.' });
  }
  if (!ALLOWED_MARITAL_STATUS.has(maritalStatus)) {
    return sendJson(res, 400, { ok: false, error: 'Please select Married or Unmarried.' });
  }

  let familyMembers = [];
  if (maritalStatus === 'Married' && data.familyMembers) {
    let parsedMembers = [];
    try {
      parsedMembers = typeof data.familyMembers === 'string' ? JSON.parse(data.familyMembers) : data.familyMembers;
    } catch (_err) {
      return sendJson(res, 400, { ok: false, error: 'Invalid family members data.' });
    }
    if (!Array.isArray(parsedMembers) || parsedMembers.length > 25) {
      return sendJson(res, 400, { ok: false, error: 'Invalid family members list.' });
    }
    for (let i = 0; i < parsedMembers.length; i++) {
      const m = parsedMembers[i] || {};
      const mName = String(m.fullName || '').trim().slice(0, 140);
      const mRel = String(m.relationship || '').trim();
      const mDob = String(m.dob || '').trim().slice(0, 10);
      if (!mName) return sendJson(res, 400, { ok: false, error: 'Family member full name is required.' });
      if (!ALLOWED_RELATIONSHIPS.has(mRel)) return sendJson(res, 400, { ok: false, error: 'Invalid family member relationship.' });
      const mDobErr = validateDob(mDob);
      if (mDobErr) return sendJson(res, 400, { ok: false, error: 'Family member date of birth: ' + mDobErr });
      familyMembers.push({ fullName: mName, relationship: mRel, dob: mDob });
    }
  }

  const totalAttendees = 1 + familyMembers.length;

  const formParams = new URLSearchParams();
  formParams.append('type', 'registration');
  formParams.append('submissionId', submissionId);
  formParams.append('fullName', fullName);
  formParams.append('dob', dob);
  formParams.append('mobile', mobile);
  formParams.append('email', email);
  formParams.append('location', location);
  formParams.append('maritalStatus', maritalStatus);
  formParams.append('totalAttendees', String(totalAttendees));
  formParams.append('familyMembers', JSON.stringify(familyMembers));

  try {
    const upstream = await forwardFormToUrl(scriptUrl, formParams.toString(), 5);
    const trimmed = String(upstream.text || '').trim();
    if (upstream.statusCode === 403 || upstream.statusCode === 401) {
      console.error('[registration] Upstream Apps Script returned HTTP', upstream.statusCode);
      return sendJson(res, 502, {
        ok: false,
        error: 'Unable to save your registration right now. Please try again shortly.'
      });
    }
    if (upstream.statusCode >= 400) {
      console.error('[registration] Upstream error HTTP', upstream.statusCode, trimmed);
      return sendJson(res, 502, {
        ok: false,
        error: 'Unable to save your registration right now. Please try again shortly.'
      });
    }
    if (trimmed === 'Success') {
      return sendJson(res, 200, { ok: true, message: 'Registration saved.' });
    }
    // Never reject duplicate mobile numbers; propagate any genuine validation error cleanly
    console.error('[registration] Unexpected upstream response:', trimmed);
    return sendJson(res, 502, {
      ok: false,
      error: 'Unable to save your registration right now. Please try again shortly.'
    });
  } catch (err) {
    console.error('[registration] Upstream request failed:', err && err.message ? err.message : err);
    return sendJson(res, 502, {
      ok: false,
      error: 'Unable to connect right now. Please check your internet connection and try again.'
    });
  }
}

preloadPublicAssets();

let maintenanceEntry = null;
function getMaintenanceEntry() {
  try {
    const stats = fs.statSync(MAINTENANCE_HTML_PATH);
    if (!maintenanceEntry || Math.trunc(stats.mtimeMs) !== Math.trunc(maintenanceEntry.mtimeMs) || stats.size !== maintenanceEntry.raw.length) {
      maintenanceEntry = buildCacheEntry(MAINTENANCE_HTML_PATH, stats, fs.readFileSync(MAINTENANCE_HTML_PATH));
    }
    return maintenanceEntry;
  } catch (_err) {
    return maintenanceEntry;
  }
}
getMaintenanceEntry();

function timingSafeEqualStr(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  if (!bufA.length || bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function getPreviewTokenFromExpectedKey(key) {
  return crypto.createHash('sha256').update('wcp-preview:' + key).digest('hex');
}

function parseCookies(headerVal) {
  const out = {};
  if (!headerVal) return out;
  const pairs = String(headerVal).split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const k = pair.slice(0, idx).trim();
    const v = pair.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

function isPreviewAuthorized(req) {
  const key = maintenanceConfig.getPreviewKey();
  if (!key) return false;
  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies[PREVIEW_COOKIE_NAME] || '';
  const expectedToken = getPreviewTokenFromExpectedKey(key);
  return timingSafeEqualStr(cookieToken, expectedToken);
}

function sendMaintenancePage(req, res) {
  const entry = getMaintenanceEntry();
  const fallback = Buffer.from(
    '<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><title>Under Maintenance</title></head>' +
    '<body><h1>Praise the Lord!</h1><p>Our website is temporarily under maintenance. Please visit again after some time.</p>' +
    '<p><strong>God bless you!</strong> — CSI Wesley Church, Palliwada</p></body></html>'
  );
  const raw = entry ? entry.raw : fallback;
  const headers = {
    'Content-Type': 'text/html; charset=UTF-8',
    'Cache-Control': 'no-store, no-cache, must-revalidate',
    'Retry-After': '3600',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'X-Robots-Tag': 'noindex, nofollow'
  };

  let body = raw;
  if (entry && (entry.gzip || entry.br)) {
    headers['Vary'] = 'Accept-Encoding';
    const ae = String(req.headers['accept-encoding'] || '');
    if (entry.br && /\bbr\b/i.test(ae)) {
      body = entry.br;
      headers['Content-Encoding'] = 'br';
    } else if (entry.gzip && /\bgzip\b/i.test(ae)) {
      body = entry.gzip;
      headers['Content-Encoding'] = 'gzip';
    }
  }
  headers['Content-Length'] = body.length;
  res.writeHead(503, headers);
  return req.method === 'HEAD' ? res.end() : res.end(body);
}

const server = http.createServer((req, res) => {
  const method = (req.method || 'GET').toUpperCase();
  const rawUrl = req.url || '/';
  const qIndex = rawUrl.indexOf('?');
  const rawPath = qIndex === -1 ? rawUrl : rawUrl.slice(0, qIndex);
  const rawQuery = qIndex === -1 ? '' : rawUrl.slice(qIndex + 1);
  const hasVersionQuery = qIndex !== -1 && /[?&]v=/.test(rawUrl.slice(qIndex));

  if (rawPath === '/healthz' && (method === 'GET' || method === 'HEAD')) {
    const payload = Buffer.from(JSON.stringify({
      status: 'ok',
      maintenanceMode: maintenanceConfig.isMaintenanceModeEnabled(),
      cachedAssets: assetCache.size
    }));
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=UTF-8',
      'Cache-Control': 'no-store',
      'Content-Length': payload.length
    });
    return method === 'HEAD' ? res.end() : res.end(payload);
  }

  if (rawPath === '/maintenance-config.js' && (method === 'GET' || method === 'HEAD')) {
    const devOverride = maintenanceConfig.isMaintenanceModeEnabled() && isPreviewAuthorized(req);
    const activeVal = devOverride ? 'false' : (maintenanceConfig.isMaintenanceModeEnabled() ? 'true' : 'false');
    const payload = Buffer.from(`window.MAINTENANCE_MODE = ${activeVal};\n`);
    res.writeHead(200, {
      'Content-Type': 'application/javascript; charset=UTF-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Content-Length': payload.length
    });
    return method === 'HEAD' ? res.end() : res.end(payload);
  }

  // Maintenance Mode Gate (centralized in maintenance-config.js; zero changes to existing pages/data)
  if (maintenanceConfig.isMaintenanceModeEnabled()) {
    const previewKey = maintenanceConfig.getPreviewKey();
    if (rawQuery && (method === 'GET' || method === 'HEAD')) {
      const qs = new URLSearchParams(rawQuery);
      if (qs.has('preview')) {
        const supplied = String(qs.get('preview') || '').trim();
        if (supplied.toLowerCase() === 'off') {
          res.writeHead(302, {
            'Set-Cookie': `${PREVIEW_COOKIE_NAME}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`,
            'Location': rawPath || '/',
            'Cache-Control': 'no-store'
          });
          return res.end();
        }
        if (previewKey && timingSafeEqualStr(supplied, previewKey)) {
          const token = getPreviewTokenFromExpectedKey(previewKey);
          const isHttps = String(req.headers['x-forwarded-proto'] || '').toLowerCase() === 'https' || Boolean(req.socket && req.socket.encrypted);
          const secureFlag = isHttps ? '; Secure' : '';
          res.writeHead(302, {
            'Set-Cookie': `${PREVIEW_COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=43200${secureFlag}`,
            'Location': rawPath || '/',
            'Cache-Control': 'no-store'
          });
          return res.end();
        }
      }
    }

    const authorizedDev = isPreviewAuthorized(req);
    if (!authorizedDev) {
      if (rawPath === '/api/register') {
        return sendJson(res, 503, {
          ok: false,
          maintenance: true,
          error: 'Website is temporarily under maintenance. Please visit again after some time.'
        });
      }
      if (method !== 'GET' && method !== 'HEAD') {
        return sendMaintenancePage(req, res);
      }
      if (!MAINTENANCE_ALLOWED_PATHS.has(rawPath)) {
        return sendMaintenancePage(req, res);
      }
    }
  }

  if (method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': rawPath === '/api/register' ? 'POST, OPTIONS' : 'GET, HEAD, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '86400'
    });
    return res.end();
  }

  if (rawPath === '/api/register') {
    if (method !== 'POST') {
      return sendTextError(res, method, 405, ERR_405_BUF, { 'Allow': 'POST, OPTIONS' });
    }
    return handleRegistrationPost(req, res);
  }

  if (method !== 'GET' && method !== 'HEAD') {
    return sendTextError(res, method, 405, ERR_405_BUF, { 'Allow': 'GET, HEAD, OPTIONS' });
  }

  let decodedPath;
  try {
    decodedPath = decodeURIComponent(rawPath);
  } catch (_err) {
    return sendTextError(res, method, 400, ERR_400_BUF);
  }

  if (decodedPath.includes('\0')) {
    return sendTextError(res, method, 400, ERR_400_BUF);
  }

  const cleanPath = (decodedPath === '/' || decodedPath === '') ? '/index.html' : decodedPath;
  const candidates = getCandidatePaths(cleanPath);

  if (candidates.length === 0) {
    return sendNotFoundHtml(res, method, cleanPath);
  }

  // Zero-syscalls hot path: serve directly from preloaded in-memory assetCache
  for (let i = 0; i < candidates.length; i++) {
    const cached = assetCache.get(candidates[i]);
    if (cached) {
      return refreshEntryIfNeeded(cached, (err, entry) => {
        if (err || !entry) {
          return sendTextError(res, method, 404, ERR_404_BUF);
        }
        sendEntry(req, res, entry, hasVersionQuery);
      });
    }
  }

  // Asynchronous stat + read fallback with 5s negative cache (prevents blocking 404 floods)
  resolveUncachedAsync(candidates, 0, (err, entry) => {
    if (err) {
      return sendTextError(res, method, 500, ERR_500_BUF);
    }
    if (!entry) {
      return sendNotFoundHtml(res, method, cleanPath);
    }
    sendEntry(req, res, entry, hasVersionQuery);
  });
});

// High-concurrency socket configuration for 500+ concurrent event attendees
// (500 browsers * up to 6 HTTP/1.1 keep-alive connections = 3000 + headroom)
server.maxConnections = 6000;
server.keepAliveTimeout = 15000;
server.headersTimeout = 20000;
server.requestTimeout = 30000;

server.on('clientError', (err, socket) => {
  if (err.code === 'ECONNRESET' || !socket.writable) return;
  console.warn('[server] clientError:', err && err.code ? err.code : err.message);
  socket.end('HTTP/1.1 400 Bad Request\r\n\r\n');
});

function shutdown() {
  server.close(() => process.exit(0));
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

if (require.main === module) {
  server.listen({ port: PORT, host: HOST, backlog: 2048 }, () => {
    console.log(`Server started successfully on ${HOST}:${PORT} (${assetCache.size} assets cached in memory)`);
  });
}

module.exports = { server, assetCache };
