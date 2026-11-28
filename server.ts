import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';

type LocationStatus = 'Active' | 'Inactive';

interface DistrictRecord {
  id: string;
  districtCode: string;
  census2011Code?: string;
  districtNameEn: string;
  districtNameTa: string;
  stateName: string;
  status: LocationStatus;
}

interface TalukRecord {
  id: string;
  talukCode: string;
  census2011Code?: string;
  districtId: string;
  talukNameEn: string;
  talukNameTa: string;
  status: LocationStatus;
}

interface VillageRecord {
  id: string;
  villageCode: string;
  census2011Code?: string;
  districtId: string;
  talukId: string;
  villageNameEn: string;
  villageNameTa: string;
  pincode?: string;
  status: LocationStatus;
}

interface LocationImportRecord {
  id: string;
  dataSource: string;
  dataVersion: string;
  importDate: string;
  importedBy: string;
  importedByEmail?: string;
  recordsImported: number;
  recordsUpdated: number;
  remarks?: string;
}

interface LocationStore {
  version: string;
  source: string;
  generatedAt: string;
  districts: DistrictRecord[];
  taluks: TalukRecord[];
  villages: VillageRecord[];
  importHistory: LocationImportRecord[];
}

interface AuthenticatedAdmin {
  uid: string;
  email: string;
  displayName: string;
}

interface AuthedRequest extends Request {
  adminUser?: AuthenticatedAdmin;
}

const ROOT_DIR = process.cwd();
const DATA_FILE = path.resolve(ROOT_DIR, 'data', 'tn-locations.json');
const FIREBASE_CONFIG_FILE = path.resolve(ROOT_DIR, 'firebase-applet-config.json');
const BOOTSTRAP_ADMIN_EMAIL = 'royalconsultancyservices2024@gmail.com';
const FIREBASE_CERT_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let firebaseConfig: { projectId: string; firestoreDatabaseId: string } = {
  projectId: '',
  firestoreDatabaseId: '(default)',
};

if (fs.existsSync(FIREBASE_CONFIG_FILE)) {
  try {
    const parsed = JSON.parse(fs.readFileSync(FIREBASE_CONFIG_FILE, 'utf-8'));
    firebaseConfig = {
      projectId: String(parsed.projectId || ''),
      firestoreDatabaseId: String(parsed.firestoreDatabaseId || '(default)'),
    };
  } catch (err) {
    console.error('Failed to read firebase-applet-config.json:', err);
  }
}

// ------------------------------------------------------------
// In-memory Location Store & Fast Lookup Indexes
// ------------------------------------------------------------
let locationStore: LocationStore = {
  version: '2026-11-11',
  source: 'Local Government Directory (LGD)',
  generatedAt: new Date().toISOString(),
  districts: [],
  taluks: [],
  villages: [],
  importHistory: [],
};

let districtById = new Map<string, DistrictRecord>();
let talukById = new Map<string, TalukRecord>();
let villageById = new Map<string, VillageRecord>();
let taluksByDistrictId = new Map<string, TalukRecord[]>();
let villagesByTalukId = new Map<string, VillageRecord[]>();

function normalizeKey(value: string | undefined | null): string {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/\s*\((?:ct|tp|m|m\.corp|np|ina|cantt|part|addl\.|chief)\)/gi, '')
    .replace(/[^a-z0-9\u0b80-\u0bff]+/gi, '');
}

function rebuildIndexes() {
  districtById = new Map();
  talukById = new Map();
  villageById = new Map();
  taluksByDistrictId = new Map();
  villagesByTalukId = new Map();

  locationStore.districts.sort((a, b) => a.districtNameEn.localeCompare(b.districtNameEn));
  for (const d of locationStore.districts) {
    districtById.set(d.id, d);
  }

  locationStore.taluks.sort((a, b) => a.talukNameEn.localeCompare(b.talukNameEn));
  for (const t of locationStore.taluks) {
    talukById.set(t.id, t);
    const arr = taluksByDistrictId.get(t.districtId) || [];
    arr.push(t);
    taluksByDistrictId.set(t.districtId, arr);
  }

  locationStore.villages.sort((a, b) => a.villageNameEn.localeCompare(b.villageNameEn));
  for (const v of locationStore.villages) {
    villageById.set(v.id, v);
    const arr = villagesByTalukId.get(v.talukId) || [];
    arr.push(v);
    villagesByTalukId.set(v.talukId, arr);
  }
}

function loadLocationStore() {
  if (!fs.existsSync(DATA_FILE)) {
    console.warn('Warning: data/tn-locations.json not found yet.');
    return;
  }
  const raw = fs.readFileSync(DATA_FILE, 'utf-8');
  const parsed = JSON.parse(raw) as Partial<LocationStore>;
  locationStore = {
    version: parsed.version || '2026-11-11',
    source: parsed.source || 'LGD Tamil Nadu',
    generatedAt: parsed.generatedAt || new Date().toISOString(),
    districts: Array.isArray(parsed.districts) ? parsed.districts : [],
    taluks: Array.isArray(parsed.taluks) ? parsed.taluks : [],
    villages: Array.isArray(parsed.villages) ? parsed.villages : [],
    importHistory: Array.isArray(parsed.importHistory) ? parsed.importHistory : [],
  };
  rebuildIndexes();
}

function saveLocationStore() {
  const dir = path.dirname(DATA_FILE);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const tmpFile = `${DATA_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(locationStore), 'utf-8');
  fs.renameSync(tmpFile, DATA_FILE);
}

loadLocationStore();

// ------------------------------------------------------------
// Firebase ID Token Verification & Admin Role Check
// ------------------------------------------------------------
let cachedCerts: Record<string, string> = {};
let cachedCertsExpiresAt = 0;

async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (now < cachedCertsExpiresAt && Object.keys(cachedCerts).length > 0) {
    return cachedCerts;
  }
  const resp = await fetch(FIREBASE_CERT_URL);
  if (!resp.ok) {
    throw new Error('Failed to fetch Firebase public verification certificates.');
  }
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
  cachedCerts = (await resp.json()) as Record<string, string>;
  cachedCertsExpiresAt = now + maxAgeSec * 1000;
  return cachedCerts;
}

function base64UrlDecode(str: string): Buffer {
  const pad = str.length % 4 === 0 ? '' : '='.repeat(4 - (str.length % 4));
  return Buffer.from(str.replace(/-/g, '+').replace(/_/g, '/') + pad, 'base64');
}

async function verifyFirebaseIdToken(token: string): Promise<{
  uid: string;
  email: string;
  emailVerified: boolean;
  name: string;
}> {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Invalid token format');
  }
  const [headerB64, payloadB64, signatureB64] = parts;
  const header = JSON.parse(base64UrlDecode(headerB64).toString('utf-8')) as {
    alg?: string;
    kid?: string;
  };
  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported token header');
  }

  const certs = await getFirebasePublicCerts();
  const certPem = certs[header.kid];
  if (!certPem) {
    throw new Error('Unknown signing key');
  }

  const signedContent = Buffer.from(`${headerB64}.${payloadB64}`, 'utf-8');
  const signature = base64UrlDecode(signatureB64);
  const key = crypto.createPublicKey(certPem);
  const valid = crypto.verify('RSA-SHA256', signedContent, key, signature);
  if (!valid) {
    throw new Error('Invalid token signature');
  }

  const payload = JSON.parse(base64UrlDecode(payloadB64).toString('utf-8')) as {
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    email?: string;
    email_verified?: boolean;
    name?: string;
  };

  const nowSec = Math.floor(Date.now() / 1000);
  if (!payload.exp || payload.exp <= nowSec) {
    throw new Error('Token expired');
  }
  if (firebaseConfig.projectId) {
    if (payload.aud !== firebaseConfig.projectId) {
      throw new Error('Token audience mismatch');
    }
    if (payload.iss !== `https://securetoken.google.com/${firebaseConfig.projectId}`) {
      throw new Error('Token issuer mismatch');
    }
  }
  if (!payload.sub || !payload.email) {
    throw new Error('Missing subject or email claim');
  }
  return {
    uid: payload.sub,
    email: payload.email.toLowerCase(),
    emailVerified: Boolean(payload.email_verified),
    name: payload.name || payload.email,
  };
}

async function verifyAdminMiddleware(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const token = authHeader.slice(7).trim();
    if (!token) {
      res.status(401).json({ error: 'Missing bearer token.' });
      return;
    }

    const claims = await verifyFirebaseIdToken(token);
    if (!claims.emailVerified) {
      res.status(403).json({ error: 'Verified email required.' });
      return;
    }

    if (claims.email === BOOTSTRAP_ADMIN_EMAIL) {
      req.adminUser = {
        uid: claims.uid,
        email: claims.email,
        displayName: claims.name,
      };
      next();
      return;
    }

    // Verify user role & active status directly via Firestore REST API using caller's Bearer token
    const dbName = firebaseConfig.firestoreDatabaseId || '(default)';
    const fsUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      firebaseConfig.projectId
    )}/databases/${encodeURIComponent(dbName)}/documents/users/${encodeURIComponent(claims.uid)}`;

    const fsResp = await fetch(fsUrl, {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (!fsResp.ok) {
      res.status(403).json({ error: 'Administrator privileges could not be verified.' });
      return;
    }
    const doc = (await fsResp.json()) as {
      fields?: {
        role?: { stringValue?: string };
        status?: { stringValue?: string };
        displayName?: { stringValue?: string };
      };
    };

    const role = doc.fields?.role?.stringValue;
    const status = doc.fields?.status?.stringValue;
    if (role !== 'admin' || status !== 'active') {
      res.status(403).json({ error: 'Only active PACCS Administrators may modify Location Master.' });
      return;
    }

    req.adminUser = {
      uid: claims.uid,
      email: claims.email,
      displayName: doc.fields?.displayName?.stringValue || claims.name,
    };
    next();
  } catch (err) {
    res.status(401).json({
      error: err instanceof Error ? err.message : 'Invalid or expired authentication token.',
    });
  }
}

function makeCodeId(prefix: string, rawCode: string, fallbackList: string[]): string {
  const cleaned = rawCode.trim().replace(/[^a-zA-Z0-9_-]/g, '');
  if (cleaned) {
    const candidate = `${prefix}_${cleaned}`;
    if (!fallbackList.includes(candidate)) return candidate;
  }
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
}

function matchesSearch(searchNorm: string, rawSearch: string, fields: (string | undefined)[]): boolean {
  if (!rawSearch) return true;
  const rawLower = rawSearch.toLowerCase();
  return fields.some((f) => {
    if (!f) return false;
    if (f.toLowerCase().includes(rawLower)) return true;
    if (searchNorm && normalizeKey(f).includes(searchNorm)) return true;
    return false;
  });
}

// ------------------------------------------------------------
// Express Application
// ------------------------------------------------------------
async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  // Public/Staff Read-Only Tamil Nadu Cascading Location APIs (Filtered + Paginated)
  app.get('/api/locations/stats', (_req, res) => {
    res.json({
      version: locationStore.version,
      source: locationStore.source,
      generatedAt: locationStore.generatedAt,
      stateName: 'Tamil Nadu',
      totalDistricts: locationStore.districts.length,
      activeDistricts: locationStore.districts.filter((d) => d.status === 'Active').length,
      totalTaluks: locationStore.taluks.length,
      activeTaluks: locationStore.taluks.filter((t) => t.status === 'Active').length,
      totalVillages: locationStore.villages.length,
      activeVillages: locationStore.villages.filter((v) => v.status === 'Active').length,
    });
  });

  app.get('/api/locations/districts', (req, res) => {
    const search = String(req.query.search || '').trim();
    const searchNorm = normalizeKey(search);
    const includeInactive = req.query.includeInactive === 'true';

    const items = locationStore.districts.filter((d) => {
      if (!includeInactive && d.status !== 'Active') return false;
      return matchesSearch(searchNorm, search, [
        d.districtNameEn,
        d.districtNameTa,
        d.districtCode,
        d.census2011Code,
      ]);
    });

    res.json({ items, total: items.length });
  });

  app.get('/api/locations/taluks', (req, res) => {
    const districtId = String(req.query.districtId || '').trim();
    const districtName = String(req.query.districtName || '').trim();
    const search = String(req.query.search || '').trim();
    const searchNorm = normalizeKey(search);
    const includeInactive = req.query.includeInactive === 'true';
    const allowAll = req.query.all === 'true';

    let targetDistrictId = districtId;
    if (!targetDistrictId && districtName) {
      const dn = normalizeKey(districtName);
      const found = locationStore.districts.find(
        (d) =>
          normalizeKey(d.districtNameEn) === dn ||
          normalizeKey(d.districtNameTa) === dn ||
          d.districtCode === districtName
      );
      if (found) targetDistrictId = found.id;
    }

    if (!targetDistrictId && !allowAll) {
      res.json({ items: [], total: 0 });
      return;
    }

    const sourceList = targetDistrictId
      ? taluksByDistrictId.get(targetDistrictId) || []
      : locationStore.taluks;

    const items = sourceList.filter((t) => {
      if (!includeInactive && t.status !== 'Active') return false;
      return matchesSearch(searchNorm, search, [
        t.talukNameEn,
        t.talukNameTa,
        t.talukCode,
        t.census2011Code,
      ]);
    });

    const page = Math.max(1, Number(req.query.page || 1));
    const pageSizeParam = Number(req.query.pageSize || 0);
    if (pageSizeParam > 0) {
      const pageSize = Math.min(200, Math.max(10, pageSizeParam));
      const start = (page - 1) * pageSize;
      res.json({
        items: items.slice(start, start + pageSize),
        total: items.length,
        page,
        pageSize,
        totalPages: Math.max(1, Math.ceil(items.length / pageSize)),
      });
      return;
    }

    res.json({ items, total: items.length });
  });

  app.get('/api/locations/villages', (req, res) => {
    const talukId = String(req.query.talukId || '').trim();
    const districtId = String(req.query.districtId || '').trim();
    const talukName = String(req.query.talukName || '').trim();
    const search = String(req.query.search || '').trim();
    const searchNorm = normalizeKey(search);
    const includeInactive = req.query.includeInactive === 'true';
    const allowAll = req.query.all === 'true';

    let targetTalukId = talukId;
    if (!targetTalukId && talukName) {
      const tn = normalizeKey(talukName);
      const candidateTaluks = districtId
        ? taluksByDistrictId.get(districtId) || []
        : locationStore.taluks;
      const found = candidateTaluks.find(
        (t) =>
          normalizeKey(t.talukNameEn) === tn ||
          normalizeKey(t.talukNameTa) === tn ||
          t.talukCode === talukName
      );
      if (found) targetTalukId = found.id;
    }

    if (!targetTalukId && !allowAll) {
      res.json({ items: [], total: 0, page: 1, pageSize: 50, totalPages: 1 });
      return;
    }

    let sourceList: VillageRecord[] = [];
    if (targetTalukId) {
      sourceList = villagesByTalukId.get(targetTalukId) || [];
    } else if (districtId) {
      sourceList = locationStore.villages.filter((v) => v.districtId === districtId);
    } else {
      sourceList = locationStore.villages;
    }

    const filtered = sourceList.filter((v) => {
      if (!includeInactive && v.status !== 'Active') return false;
      return matchesSearch(searchNorm, search, [
        v.villageNameEn,
        v.villageNameTa,
        v.villageCode,
        v.pincode,
        v.census2011Code,
      ]);
    });

    const page = Math.max(1, Number(req.query.page || 1));
    const pageSize = Math.min(100, Math.max(10, Number(req.query.pageSize || 50)));
    const start = (page - 1) * pageSize;

    res.json({
      items: filtered.slice(start, start + pageSize),
      total: filtered.length,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(filtered.length / pageSize)),
    });
  });

  app.get('/api/locations/resolve', (req, res) => {
    const districtInput = String(req.query.district || '').trim();
    const talukInput = String(req.query.taluk || '').trim();
    const villageInput = String(req.query.village || '').trim();

    let district: DistrictRecord | null = null;
    if (districtInput) {
      const dk = normalizeKey(districtInput);
      district =
        locationStore.districts.find(
          (d) =>
            d.id === districtInput ||
            normalizeKey(d.districtNameEn) === dk ||
            normalizeKey(d.districtNameTa) === dk
        ) || null;
    }

    let taluk: TalukRecord | null = null;
    if (talukInput) {
      const tk = normalizeKey(talukInput);
      const pool = district ? taluksByDistrictId.get(district.id) || [] : locationStore.taluks;
      taluk =
        pool.find(
          (t) =>
            t.id === talukInput ||
            normalizeKey(t.talukNameEn) === tk ||
            normalizeKey(t.talukNameTa) === tk
        ) || null;
      if (!district && taluk) {
        district = districtById.get(taluk.districtId) || null;
      }
    }

    let village: VillageRecord | null = null;
    if (villageInput) {
      const vk = normalizeKey(villageInput);
      const resolvedDistrictId = district?.id;
      const pool = taluk
        ? villagesByTalukId.get(taluk.id) || []
        : resolvedDistrictId
          ? locationStore.villages.filter((v) => v.districtId === resolvedDistrictId)
          : [];
      village =
        pool.find(
          (v) =>
            v.id === villageInput ||
            normalizeKey(v.villageNameEn) === vk ||
            normalizeKey(v.villageNameTa) === vk
        ) ||
        pool.find(
          (v) =>
            normalizeKey(v.villageNameEn).includes(vk) ||
            vk.includes(normalizeKey(v.villageNameEn))
        ) ||
        null;
      if (village && !taluk) {
        taluk = talukById.get(village.talukId) || null;
      }
      if (village && !district) {
        district = districtById.get(village.districtId) || null;
      }
    }

    res.json({ district, taluk, village });
  });

  // ------------------------------------------------------------
  // Admin-Protected Location Master Management APIs
  // ------------------------------------------------------------
  app.get('/api/locations/imports', verifyAdminMiddleware, (_req, res) => {
    const sorted = [...locationStore.importHistory].sort((a, b) =>
      b.importDate.localeCompare(a.importDate)
    );
    res.json({ items: sorted });
  });

  app.post('/api/locations/districts', verifyAdminMiddleware, (req: AuthedRequest, res) => {
    const body = req.body as Partial<DistrictRecord>;
    const districtNameEn = String(body.districtNameEn || '').trim();
    const districtNameTa = String(body.districtNameTa || '').trim() || districtNameEn;
    const districtCode = String(body.districtCode || '').trim();
    if (!districtNameEn || !districtCode) {
      res.status(400).json({ error: 'District Code and District English Name are required.' });
      return;
    }
    const dupe = locationStore.districts.find(
      (d) =>
        d.districtCode.toLowerCase() === districtCode.toLowerCase() ||
        normalizeKey(d.districtNameEn) === normalizeKey(districtNameEn)
    );
    if (dupe) {
      res.status(409).json({ error: `District "${dupe.districtNameEn}" (${dupe.districtCode}) already exists.` });
      return;
    }
    const created: DistrictRecord = {
      id: makeCodeId(
        'dist',
        districtCode,
        locationStore.districts.map((d) => d.id)
      ),
      districtCode,
      census2011Code: String(body.census2011Code || '').trim(),
      districtNameEn,
      districtNameTa,
      stateName: 'Tamil Nadu',
      status: body.status === 'Inactive' ? 'Inactive' : 'Active',
    };
    locationStore.districts.push(created);
    rebuildIndexes();
    saveLocationStore();
    res.status(201).json({ item: created });
  });

  app.put('/api/locations/districts/:id', verifyAdminMiddleware, (req: AuthedRequest, res) => {
    const target = districtById.get(req.params.id);
    if (!target) {
      res.status(404).json({ error: 'District not found.' });
      return;
    }
    const body = req.body as Partial<DistrictRecord>;
    if (body.districtNameEn !== undefined) {
      const en = String(body.districtNameEn).trim();
      if (!en) {
        res.status(400).json({ error: 'District English Name cannot be empty.' });
        return;
      }
      target.districtNameEn = en;
    }
    if (body.districtNameTa !== undefined) target.districtNameTa = String(body.districtNameTa).trim() || target.districtNameEn;
    if (body.districtCode !== undefined) target.districtCode = String(body.districtCode).trim() || target.districtCode;
    if (body.status === 'Active' || body.status === 'Inactive') target.status = body.status;
    rebuildIndexes();
    saveLocationStore();
    res.json({ item: target });
  });

  app.post('/api/locations/taluks', verifyAdminMiddleware, (req: AuthedRequest, res) => {
    const body = req.body as Partial<TalukRecord>;
    const districtId = String(body.districtId || '').trim();
    const talukNameEn = String(body.talukNameEn || '').trim();
    const talukNameTa = String(body.talukNameTa || '').trim() || talukNameEn;
    const talukCode = String(body.talukCode || '').trim();
    if (!districtId || !districtById.has(districtId)) {
      res.status(400).json({ error: 'Valid parent District is required.' });
      return;
    }
    if (!talukNameEn || !talukCode) {
      res.status(400).json({ error: 'Taluk Code and Taluk English Name are required.' });
      return;
    }
    const dupe = locationStore.taluks.find(
      (t) =>
        t.talukCode.toLowerCase() === talukCode.toLowerCase() ||
        (t.districtId === districtId && normalizeKey(t.talukNameEn) === normalizeKey(talukNameEn))
    );
    if (dupe) {
      res.status(409).json({ error: `Taluk "${dupe.talukNameEn}" (${dupe.talukCode}) already exists.` });
      return;
    }
    const created: TalukRecord = {
      id: makeCodeId(
        'tal',
        talukCode,
        locationStore.taluks.map((t) => t.id)
      ),
      talukCode,
      census2011Code: String(body.census2011Code || '').trim(),
      districtId,
      talukNameEn,
      talukNameTa,
      status: body.status === 'Inactive' ? 'Inactive' : 'Active',
    };
    locationStore.taluks.push(created);
    rebuildIndexes();
    saveLocationStore();
    res.status(201).json({ item: created });
  });

  app.put('/api/locations/taluks/:id', verifyAdminMiddleware, (req: AuthedRequest, res) => {
    const target = talukById.get(req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Taluk not found.' });
      return;
    }
    const body = req.body as Partial<TalukRecord>;
    if (body.districtId && districtById.has(body.districtId)) {
      target.districtId = body.districtId;
    }
    if (body.talukNameEn !== undefined) {
      const en = String(body.talukNameEn).trim();
      if (!en) {
        res.status(400).json({ error: 'Taluk English Name cannot be empty.' });
        return;
      }
      target.talukNameEn = en;
    }
    if (body.talukNameTa !== undefined) target.talukNameTa = String(body.talukNameTa).trim() || target.talukNameEn;
    if (body.talukCode !== undefined) target.talukCode = String(body.talukCode).trim() || target.talukCode;
    if (body.status === 'Active' || body.status === 'Inactive') target.status = body.status;
    rebuildIndexes();
    saveLocationStore();
    res.json({ item: target });
  });

  app.post('/api/locations/villages', verifyAdminMiddleware, (req: AuthedRequest, res) => {
    const body = req.body as Partial<VillageRecord>;
    const talukId = String(body.talukId || '').trim();
    const parentTaluk = talukById.get(talukId);
    if (!parentTaluk) {
      res.status(400).json({ error: 'Valid parent Taluk is required.' });
      return;
    }
    const districtId = String(body.districtId || parentTaluk.districtId).trim();
    const villageNameEn = String(body.villageNameEn || '').trim();
    const villageNameTa = String(body.villageNameTa || '').trim() || villageNameEn;
    const villageCode = String(body.villageCode || '').trim();
    if (!villageNameEn || !villageCode) {
      res.status(400).json({ error: 'Village Code and Village English Name are required.' });
      return;
    }
    const dupe = locationStore.villages.find(
      (v) =>
        v.villageCode.toLowerCase() === villageCode.toLowerCase() ||
        (v.talukId === talukId && normalizeKey(v.villageNameEn) === normalizeKey(villageNameEn))
    );
    if (dupe) {
      res.status(409).json({ error: `Village "${dupe.villageNameEn}" (${dupe.villageCode}) already exists in this Taluk.` });
      return;
    }
    const created: VillageRecord = {
      id: makeCodeId(
        'vil',
        villageCode,
        locationStore.villages.map((v) => v.id)
      ),
      villageCode,
      census2011Code: String(body.census2011Code || '').trim(),
      districtId,
      talukId,
      villageNameEn,
      villageNameTa,
      pincode: String(body.pincode || '').trim(),
      status: body.status === 'Inactive' ? 'Inactive' : 'Active',
    };
    locationStore.villages.push(created);
    rebuildIndexes();
    saveLocationStore();
    res.status(201).json({ item: created });
  });

  app.put('/api/locations/villages/:id', verifyAdminMiddleware, (req: AuthedRequest, res) => {
    const target = villageById.get(req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Village not found.' });
      return;
    }
    const body = req.body as Partial<VillageRecord>;
    if (body.talukId) {
      const parentTaluk = talukById.get(body.talukId);
      if (parentTaluk) {
        target.talukId = parentTaluk.id;
        target.districtId = parentTaluk.districtId;
      }
    }
    if (body.villageNameEn !== undefined) {
      const en = String(body.villageNameEn).trim();
      if (!en) {
        res.status(400).json({ error: 'Village English Name cannot be empty.' });
        return;
      }
      target.villageNameEn = en;
    }
    if (body.villageNameTa !== undefined) target.villageNameTa = String(body.villageNameTa).trim() || target.villageNameEn;
    if (body.villageCode !== undefined) target.villageCode = String(body.villageCode).trim() || target.villageCode;
    if (body.pincode !== undefined) target.pincode = String(body.pincode).trim();
    if (body.status === 'Active' || body.status === 'Inactive') target.status = body.status;
    rebuildIndexes();
    saveLocationStore();
    res.json({ item: target });
  });

  app.post('/api/locations/import', verifyAdminMiddleware, (req: AuthedRequest, res) => {
    const body = req.body as {
      level?: 'districts' | 'taluks' | 'villages';
      dataSource?: string;
      dataVersion?: string;
      remarks?: string;
      rows?: Record<string, unknown>[];
    };

    const level = body.level;
    if (level !== 'districts' && level !== 'taluks' && level !== 'villages') {
      res.status(400).json({ error: 'Import level must be districts, taluks, or villages.' });
      return;
    }
    const dataSource = String(body.dataSource || '').trim();
    const dataVersion = String(body.dataVersion || '').trim();
    if (!dataSource || !dataVersion) {
      res.status(400).json({ error: 'Data Source and Data Version are required for audit tracking.' });
      return;
    }
    if (!Array.isArray(body.rows) || body.rows.length === 0) {
      res.status(400).json({ error: 'No rows provided for import.' });
      return;
    }
    if (body.rows.length > 25000) {
      res.status(400).json({ error: 'Maximum 25,000 rows per import batch.' });
      return;
    }

    let recordsImported = 0;
    let recordsUpdated = 0;
    let recordsSkipped = 0;

    const getField = (row: Record<string, unknown>, ...keys: string[]): string => {
      for (const k of keys) {
        const val = row[k];
        if (val !== undefined && val !== null && String(val).trim() !== '') {
          return String(val).trim();
        }
      }
      return '';
    };

    const existingDistIds = new Set(locationStore.districts.map((d) => d.id));
    const existingTalIds = new Set(locationStore.taluks.map((t) => t.id));
    const existingVilIds = new Set(locationStore.villages.map((v) => v.id));

    if (level === 'districts') {
      for (const row of body.rows) {
        const code = getField(row, 'districtCode', 'district_code', 'code', 'District Code');
        const nameEn = getField(row, 'districtNameEn', 'district_name_en', 'name_en', 'District Name (EN)', 'District');
        const nameTa = getField(row, 'districtNameTa', 'district_name_ta', 'name_ta', 'District Name (TA)') || nameEn;
        const statusRaw = getField(row, 'status', 'Status');
        const status: LocationStatus = statusRaw.toLowerCase() === 'inactive' ? 'Inactive' : 'Active';
        if (!nameEn) {
          recordsSkipped += 1;
          continue;
        }
        const existing = locationStore.districts.find(
          (d) =>
            (code && d.districtCode.toLowerCase() === code.toLowerCase()) ||
            normalizeKey(d.districtNameEn) === normalizeKey(nameEn)
        );
        if (existing) {
          existing.districtNameEn = nameEn;
          existing.districtNameTa = nameTa;
          if (code) existing.districtCode = code;
          if (statusRaw) existing.status = status;
          recordsUpdated += 1;
        } else {
          const finalCode = code || `CUSTOM_${locationStore.districts.length + 1}`;
          const newId = makeCodeId('dist', finalCode, Array.from(existingDistIds));
          existingDistIds.add(newId);
          locationStore.districts.push({
            id: newId,
            districtCode: finalCode,
            districtNameEn: nameEn,
            districtNameTa: nameTa,
            stateName: 'Tamil Nadu',
            status,
          });
          recordsImported += 1;
        }
      }
    } else if (level === 'taluks') {
      for (const row of body.rows) {
        const distCodeOrName = getField(row, 'districtCode', 'district_code', 'districtNameEn', 'district', 'District Code', 'District');
        const code = getField(row, 'talukCode', 'taluk_code', 'code', 'Taluk Code');
        const nameEn = getField(row, 'talukNameEn', 'taluk_name_en', 'name_en', 'Taluk Name (EN)', 'Taluk');
        const nameTa = getField(row, 'talukNameTa', 'taluk_name_ta', 'name_ta', 'Taluk Name (TA)') || nameEn;
        const statusRaw = getField(row, 'status', 'Status');
        const status: LocationStatus = statusRaw.toLowerCase() === 'inactive' ? 'Inactive' : 'Active';

        const parentDist = locationStore.districts.find(
          (d) =>
            d.id === distCodeOrName ||
            d.districtCode.toLowerCase() === distCodeOrName.toLowerCase() ||
            normalizeKey(d.districtNameEn) === normalizeKey(distCodeOrName)
        );
        if (!parentDist || !nameEn) {
          recordsSkipped += 1;
          continue;
        }
        const existing = locationStore.taluks.find(
          (t) =>
            (code && t.talukCode.toLowerCase() === code.toLowerCase()) ||
            (t.districtId === parentDist.id && normalizeKey(t.talukNameEn) === normalizeKey(nameEn))
        );
        if (existing) {
          existing.districtId = parentDist.id;
          existing.talukNameEn = nameEn;
          existing.talukNameTa = nameTa;
          if (code) existing.talukCode = code;
          if (statusRaw) existing.status = status;
          recordsUpdated += 1;
        } else {
          const finalCode = code || `TAL_${locationStore.taluks.length + 1}`;
          const newId = makeCodeId('tal', finalCode, Array.from(existingTalIds));
          existingTalIds.add(newId);
          locationStore.taluks.push({
            id: newId,
            talukCode: finalCode,
            districtId: parentDist.id,
            talukNameEn: nameEn,
            talukNameTa: nameTa,
            status,
          });
          recordsImported += 1;
        }
      }
    } else if (level === 'villages') {
      for (const row of body.rows) {
        const talukCodeOrName = getField(row, 'talukCode', 'taluk_code', 'talukNameEn', 'taluk', 'Taluk Code', 'Taluk');
        const distCodeOrName = getField(row, 'districtCode', 'district_code', 'districtNameEn', 'district', 'District Code', 'District');
        const code = getField(row, 'villageCode', 'village_code', 'code', 'Village Code');
        const nameEn = getField(row, 'villageNameEn', 'village_name_en', 'name_en', 'Village Name (EN)', 'Village');
        const nameTa = getField(row, 'villageNameTa', 'village_name_ta', 'name_ta', 'Village Name (TA)') || nameEn;
        const pincode = getField(row, 'pincode', 'pinCode', 'pin_code', 'PIN Code');
        const statusRaw = getField(row, 'status', 'Status');
        const status: LocationStatus = statusRaw.toLowerCase() === 'inactive' ? 'Inactive' : 'Active';

        const parentDist = distCodeOrName
          ? locationStore.districts.find(
              (d) =>
                d.id === distCodeOrName ||
                d.districtCode.toLowerCase() === distCodeOrName.toLowerCase() ||
                normalizeKey(d.districtNameEn) === normalizeKey(distCodeOrName)
            )
          : undefined;
        const talukPool = parentDist
          ? locationStore.taluks.filter((t) => t.districtId === parentDist.id)
          : locationStore.taluks;
        const parentTaluk = talukPool.find(
          (t) =>
            t.id === talukCodeOrName ||
            t.talukCode.toLowerCase() === talukCodeOrName.toLowerCase() ||
            normalizeKey(t.talukNameEn) === normalizeKey(talukCodeOrName)
        );
        if (!parentTaluk || !nameEn) {
          recordsSkipped += 1;
          continue;
        }
        const existing = locationStore.villages.find(
          (v) =>
            (code && v.villageCode.toLowerCase() === code.toLowerCase()) ||
            (v.talukId === parentTaluk.id && normalizeKey(v.villageNameEn) === normalizeKey(nameEn))
        );
        if (existing) {
          existing.districtId = parentTaluk.districtId;
          existing.talukId = parentTaluk.id;
          existing.villageNameEn = nameEn;
          existing.villageNameTa = nameTa;
          if (code) existing.villageCode = code;
          if (pincode) existing.pincode = pincode;
          if (statusRaw) existing.status = status;
          recordsUpdated += 1;
        } else {
          const finalCode = code || `VIL_${locationStore.villages.length + 1}`;
          const newId = makeCodeId('vil', finalCode, Array.from(existingVilIds));
          existingVilIds.add(newId);
          locationStore.villages.push({
            id: newId,
            villageCode: finalCode,
            districtId: parentTaluk.districtId,
            talukId: parentTaluk.id,
            villageNameEn: nameEn,
            villageNameTa: nameTa,
            pincode,
            status,
          });
          recordsImported += 1;
        }
      }
    }

    const importRecord: LocationImportRecord = {
      id: `imp_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
      dataSource,
      dataVersion,
      importDate: new Date().toISOString(),
      importedBy: req.adminUser?.displayName || 'Administrator',
      importedByEmail: req.adminUser?.email,
      recordsImported,
      recordsUpdated,
      remarks:
        String(body.remarks || '').trim() ||
        `Imported ${level}: ${recordsImported} new, ${recordsUpdated} updated${recordsSkipped ? `, ${recordsSkipped} skipped` : ''}.`,
    };

    locationStore.version = dataVersion;
    locationStore.source = dataSource;
    locationStore.generatedAt = importRecord.importDate;
    locationStore.importHistory.unshift(importRecord);

    rebuildIndexes();
    saveLocationStore();

    res.json({
      imported: recordsImported,
      updated: recordsUpdated,
      skipped: recordsSkipped,
      importRecord,
    });
  });

  // ------------------------------------------------------------
  // Vite Dev Middleware or Production Static Assets
  // ------------------------------------------------------------
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`PACCS KCC server listening on http://0.0.0.0:${port}`);
    console.log(
      `Tamil Nadu Location Store loaded: ${locationStore.districts.length} districts, ${locationStore.taluks.length} taluks, ${locationStore.villages.length} villages.`
    );
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
