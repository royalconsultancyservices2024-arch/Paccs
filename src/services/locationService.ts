import { auth } from '../lib/firebase';
import {
  LocationDistrict,
  LocationImportHistory,
  LocationStatus,
  LocationTaluk,
  LocationVillage,
} from '../types/paccs';

export interface PaginatedVillagesResponse {
  items: LocationVillage[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface LocationStatsResponse {
  version: string;
  source: string;
  generatedAt: string;
  stateName: string;
  totalDistricts: number;
  activeDistricts: number;
  totalTaluks: number;
  activeTaluks: number;
  totalVillages: number;
  activeVillages: number;
}

export interface ResolvedLocationResponse {
  district: LocationDistrict | null;
  taluk: LocationTaluk | null;
  village: LocationVillage | null;
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (user) {
    const token = await user.getIdToken();
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

async function parseJsonOrThrow<T>(resp: Response): Promise<T> {
  const data = (await resp.json().catch(() => ({}))) as T & { error?: string };
  if (!resp.ok) {
    throw new Error(data.error || `Location API error (${resp.status})`);
  }
  return data;
}

let cachedActiveDistricts: LocationDistrict[] | null = null;

export function invalidateLocationCache() {
  cachedActiveDistricts = null;
}

export async function fetchLocationStats(): Promise<LocationStatsResponse> {
  const resp = await fetch('/api/locations/stats');
  return parseJsonOrThrow<LocationStatsResponse>(resp);
}

export async function fetchDistricts(options?: {
  search?: string;
  includeInactive?: boolean;
  forceRefresh?: boolean;
}): Promise<LocationDistrict[]> {
  const search = (options?.search || '').trim();
  const includeInactive = Boolean(options?.includeInactive);

  if (!search && !includeInactive && !options?.forceRefresh && cachedActiveDistricts) {
    return cachedActiveDistricts;
  }

  const params = new URLSearchParams();
  if (search) params.set('search', search);
  if (includeInactive) params.set('includeInactive', 'true');

  const resp = await fetch(`/api/locations/districts?${params.toString()}`);
  const data = await parseJsonOrThrow<{ items: LocationDistrict[] }>(resp);
  if (!search && !includeInactive) {
    cachedActiveDistricts = data.items;
  }
  return data.items;
}

export async function fetchTaluks(options: {
  districtId?: string;
  districtName?: string;
  search?: string;
  includeInactive?: boolean;
  all?: boolean;
  page?: number;
  pageSize?: number;
}): Promise<{ items: LocationTaluk[]; total: number; totalPages?: number }> {
  const params = new URLSearchParams();
  if (options.districtId) params.set('districtId', options.districtId);
  if (options.districtName) params.set('districtName', options.districtName);
  if (options.search) params.set('search', options.search.trim());
  if (options.includeInactive) params.set('includeInactive', 'true');
  if (options.all) params.set('all', 'true');
  if (options.page) params.set('page', String(options.page));
  if (options.pageSize) params.set('pageSize', String(options.pageSize));

  const resp = await fetch(`/api/locations/taluks?${params.toString()}`);
  return parseJsonOrThrow<{ items: LocationTaluk[]; total: number; totalPages?: number }>(resp);
}

export async function fetchVillages(options: {
  talukId?: string;
  districtId?: string;
  talukName?: string;
  search?: string;
  includeInactive?: boolean;
  all?: boolean;
  page?: number;
  pageSize?: number;
}): Promise<PaginatedVillagesResponse> {
  const params = new URLSearchParams();
  if (options.talukId) params.set('talukId', options.talukId);
  if (options.districtId) params.set('districtId', options.districtId);
  if (options.talukName) params.set('talukName', options.talukName);
  if (options.search) params.set('search', options.search.trim());
  if (options.includeInactive) params.set('includeInactive', 'true');
  if (options.all) params.set('all', 'true');
  params.set('page', String(options.page || 1));
  params.set('pageSize', String(options.pageSize || 50));

  const resp = await fetch(`/api/locations/villages?${params.toString()}`);
  return parseJsonOrThrow<PaginatedVillagesResponse>(resp);
}

export async function resolveLocationNames(input: {
  district?: string;
  taluk?: string;
  village?: string;
}): Promise<ResolvedLocationResponse> {
  const params = new URLSearchParams();
  if (input.district) params.set('district', input.district);
  if (input.taluk) params.set('taluk', input.taluk);
  if (input.village) params.set('village', input.village);

  const resp = await fetch(`/api/locations/resolve?${params.toString()}`);
  return parseJsonOrThrow<ResolvedLocationResponse>(resp);
}

// ------------------------------------------------------------
// Admin-Only Location Master CRUD & Import
// ------------------------------------------------------------
export async function fetchLocationImportHistory(): Promise<LocationImportHistory[]> {
  const headers = await getAuthHeaders();
  const resp = await fetch('/api/locations/imports', { headers });
  const data = await parseJsonOrThrow<{ items: LocationImportHistory[] }>(resp);
  return data.items;
}

export async function createDistrictMaster(payload: {
  districtCode: string;
  districtNameEn: string;
  districtNameTa: string;
  status?: LocationStatus;
}): Promise<LocationDistrict> {
  const headers = await getAuthHeaders();
  const resp = await fetch('/api/locations/districts', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const data = await parseJsonOrThrow<{ item: LocationDistrict }>(resp);
  invalidateLocationCache();
  return data.item;
}

export async function updateDistrictMaster(
  id: string,
  payload: Partial<LocationDistrict>
): Promise<LocationDistrict> {
  const headers = await getAuthHeaders();
  const resp = await fetch(`/api/locations/districts/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers,
    body: JSON.stringify(payload),
  });
  const data = await parseJsonOrThrow<{ item: LocationDistrict }>(resp);
  invalidateLocationCache();
  return data.item;
}

export async function createTalukMaster(payload: {
  districtId: string;
  talukCode: string;
  talukNameEn: string;
  talukNameTa: string;
  status?: LocationStatus;
}): Promise<LocationTaluk> {
  const headers = await getAuthHeaders();
  const resp = await fetch('/api/locations/taluks', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const data = await parseJsonOrThrow<{ item: LocationTaluk }>(resp);
  return data.item;
}

export async function updateTalukMaster(
  id: string,
  payload: Partial<LocationTaluk>
): Promise<LocationTaluk> {
  const headers = await getAuthHeaders();
  const resp = await fetch(`/api/locations/taluks/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers,
    body: JSON.stringify(payload),
  });
  const data = await parseJsonOrThrow<{ item: LocationTaluk }>(resp);
  return data.item;
}

export async function createVillageMaster(payload: {
  districtId?: string;
  talukId: string;
  villageCode: string;
  villageNameEn: string;
  villageNameTa: string;
  pincode?: string;
  status?: LocationStatus;
}): Promise<LocationVillage> {
  const headers = await getAuthHeaders();
  const resp = await fetch('/api/locations/villages', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const data = await parseJsonOrThrow<{ item: LocationVillage }>(resp);
  return data.item;
}

export async function updateVillageMaster(
  id: string,
  payload: Partial<LocationVillage>
): Promise<LocationVillage> {
  const headers = await getAuthHeaders();
  const resp = await fetch(`/api/locations/villages/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers,
    body: JSON.stringify(payload),
  });
  const data = await parseJsonOrThrow<{ item: LocationVillage }>(resp);
  return data.item;
}

export async function importLocationsBatch(payload: {
  level: 'districts' | 'taluks' | 'villages';
  dataSource: string;
  dataVersion: string;
  remarks?: string;
  rows: Record<string, unknown>[];
}): Promise<{
  imported: number;
  updated: number;
  skipped: number;
  importRecord: LocationImportHistory;
}> {
  const headers = await getAuthHeaders();
  const resp = await fetch('/api/locations/import', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const data = await parseJsonOrThrow<{
    imported: number;
    updated: number;
    skipped: number;
    importRecord: LocationImportHistory;
  }>(resp);
  invalidateLocationCache();
  return data;
}

// ------------------------------------------------------------
// Formatted Address Display Helpers (English & Tamil)
// ------------------------------------------------------------
export function formatAdministrativeAddressEn(loc: {
  village?: string;
  taluk?: string;
  district?: string;
  stateName?: string;
}): string {
  return [loc.village, loc.taluk, loc.district, loc.stateName || 'Tamil Nadu']
    .map((s) => (s || '').trim())
    .filter(Boolean)
    .join(', ');
}

export function formatAdministrativeAddressTa(loc: {
  villageNameTa?: string;
  talukNameTa?: string;
  districtNameTa?: string;
  village?: string;
  taluk?: string;
  district?: string;
}): string {
  const v = (loc.villageNameTa || loc.village || '').trim();
  const t = (loc.talukNameTa || loc.taluk || '').trim();
  const d = (loc.districtNameTa || loc.district || '').trim();
  return [v, t, d, 'தமிழ்நாடு'].filter(Boolean).join(', ');
}

export function composePostalAddressString(loc: {
  doorNumber?: string;
  streetName?: string;
  postOffice?: string;
  village?: string;
  taluk?: string;
  district?: string;
  stateName?: string;
  pinCode?: string;
}): string {
  const parts = [
    loc.doorNumber,
    loc.streetName,
    loc.postOffice ? `Post: ${loc.postOffice}` : '',
    loc.village,
    loc.taluk,
    loc.district,
    loc.stateName || 'Tamil Nadu',
    loc.pinCode ? `PIN ${loc.pinCode}` : '',
  ]
    .map((s) => (s || '').trim())
    .filter(Boolean);
  return parts.join(', ');
}

export function composePostalAddressStringTa(loc: {
  doorNumber?: string;
  streetNameTa?: string;
  streetName?: string;
  postOfficeTa?: string;
  postOffice?: string;
  villageNameTa?: string;
  village?: string;
  talukNameTa?: string;
  taluk?: string;
  districtNameTa?: string;
  district?: string;
  pinCode?: string;
}): string {
  const street = (loc.streetNameTa || loc.streetName || '').trim();
  const post = (loc.postOfficeTa || loc.postOffice || '').trim();
  const village = (loc.villageNameTa || loc.village || '').trim();
  const taluk = (loc.talukNameTa || loc.taluk || '').trim();
  const district = (loc.districtNameTa || loc.district || '').trim();
  const parts = [
    loc.doorNumber,
    street,
    post ? `அஞ்சல்: ${post}` : '',
    village,
    taluk,
    district,
    'தமிழ்நாடு',
    loc.pinCode ? `PIN ${loc.pinCode}` : '',
  ]
    .map((s) => (s || '').trim())
    .filter(Boolean);
  return parts.join(', ');
}
