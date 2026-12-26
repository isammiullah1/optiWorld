import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { getAccessToken } from './auth-service';
import { shopApi } from './shop-scope';

const API_BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:4000';

const MIME = {
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pdf: 'application/pdf',
} as const;

export async function downloadReportFile(input: {
  reportType: 'SALES' | 'CUSTOMERS' | 'INVENTORY' | 'CREDIT';
  from: string;
  to: string;
  format: 'xlsx' | 'pdf';
}): Promise<void> {
  await saveAuthedFile({
    path: shopApi('/reports/export'),
    method: 'POST',
    body: {
      reportType: input.reportType,
      dateRange: { from: input.from, to: input.to },
      format: input.format,
    },
    filename: `${input.reportType.toLowerCase()}-report.${input.format}`,
  });
}

export async function downloadAgingFile(format: 'xlsx' | 'pdf'): Promise<void> {
  await saveAuthedFile({
    path: format === 'xlsx' ? shopApi('/ledger/aging/export') : shopApi('/ledger/aging/export-pdf'),
    filename: `aging-report.${format}`,
  });
}

export async function downloadKhaataExport(format: 'xlsx' | 'pdf', query = ''): Promise<void> {
  await saveAuthedFile({
    path:
      format === 'xlsx'
        ? `${shopApi('/khaata/export')}${query}`
        : `${shopApi('/khaata/export-pdf')}${query}`,
    filename: `khaata.${format}`,
  });
}

export async function downloadOrderActivityFile(
  from: string,
  to: string,
  format: 'xlsx' | 'pdf',
): Promise<void> {
  const params = new URLSearchParams({ from, to, format });
  await saveAuthedFile({
    path: `/api/v1/wholesaler/reports/order-activity/export?${params.toString()}`,
    filename: format === 'pdf' ? 'order-history.pdf' : 'order-history.xlsx',
  });
}

export async function downloadLabHistoryFile(
  from: string,
  to: string,
  format: 'xlsx' | 'pdf',
): Promise<void> {
  const params = new URLSearchParams({ from, to, format });
  await saveAuthedFile({
    path: `/api/v1/lab/reports/job-history/export?${params.toString()}`,
    filename: format === 'pdf' ? 'job-history.pdf' : 'job-history.xlsx',
  });
}

export async function downloadLabBillFile(
  kind: 'retailer' | 'lab',
  format: 'xlsx' | 'pdf',
  range: { from?: string; to?: string },
): Promise<void> {
  const params = new URLSearchParams({ format });
  if (range.from) {
    params.set('from', range.from);
  }
  if (range.to) {
    params.set('to', range.to);
  }
  const root = kind === 'lab' ? '/api/v1/lab/bills/export' : shopApi('/lab-bills/export');
  await saveAuthedFile({
    path: `${root}?${params.toString()}`,
    filename: `${kind === 'lab' ? 'lab-income' : 'lab-expense'}.${format}`,
  });
}

async function saveAuthedFile(input: {
  path: string;
  filename: string;
  method?: 'GET' | 'POST';
  body?: unknown;
}): Promise<void> {
  const token = await getAccessToken();
  if (!token) {
    throw new Error('Sign in is required');
  }
  const response = await fetch(`${API_BASE}${input.path}`, {
    method: input.method ?? 'GET',
    headers: {
      authorization: `Bearer ${token}`,
      ...(input.body === undefined ? {} : { 'content-type': 'application/json' }),
    },
    ...(input.body === undefined ? {} : { body: JSON.stringify(input.body) }),
  });
  if (!response.ok) {
    const payload: unknown = await response.json().catch(() => null);
    throw new Error(readMessage(payload));
  }
  const buffer = await response.arrayBuffer();
  const directory = FileSystem.cacheDirectory;
  if (!directory) {
    throw new Error('This phone cannot save the file.');
  }
  const uri = `${directory}${input.filename}`;
  await FileSystem.writeAsStringAsync(uri, toBase64(new Uint8Array(buffer)), {
    encoding: FileSystem.EncodingType.Base64,
  });
  const available = await Sharing.isAvailableAsync();
  if (!available) {
    throw new Error('This phone cannot open the saved file.');
  }
  const format = input.filename.endsWith('.pdf') ? 'pdf' : 'xlsx';
  await Sharing.shareAsync(uri, {
    mimeType: MIME[format],
    dialogTitle: input.filename,
    UTI: format === 'pdf' ? 'com.adobe.pdf' : 'org.openxmlformats.spreadsheetml.sheet',
  });
}

function readMessage(payload: unknown): string {
  if (payload && typeof payload === 'object' && 'error' in payload) {
    const error = payload.error;
    if (
      error &&
      typeof error === 'object' &&
      'message' in error &&
      typeof error.message === 'string'
    ) {
      return error.message;
    }
  }
  return 'The file could not be downloaded';
}

function toBase64(bytes: Uint8Array): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let out = '';
  for (let index = 0; index < bytes.length; index += 3) {
    const first = bytes[index] ?? 0;
    const second = bytes[index + 1] ?? 0;
    const third = bytes[index + 2] ?? 0;
    const triple = (first << 16) | (second << 8) | third;
    out += chars[(triple >> 18) & 63] ?? '';
    out += chars[(triple >> 12) & 63] ?? '';
    out += index + 1 < bytes.length ? (chars[(triple >> 6) & 63] ?? '') : '=';
    out += index + 2 < bytes.length ? (chars[triple & 63] ?? '') : '=';
  }
  return out;
}
