import * as XLSX from 'xlsx';
import type { BackupRecordMeta, CurrencyDefinition, LedgerEntry, LKManageExportPayload } from '../types';
import { db, logAudit, type SnapshotData } from '../storage/db';
import { decryptPayloadAESGCM, encryptPayloadAESGCM, sha256Hex } from '../security/crypto';
import { getCurrencyMeta, minorToDecimalNumber } from '../money/money';

export async function buildBackupPayload(snapshot: SnapshotData): Promise<LKManageExportPayload> {
  const data: LKManageExportPayload['data'] = {
    workspaces: snapshot.workspaces,
    currencies: snapshot.currencies,
    exchangeRates: snapshot.exchangeRates,
    accounts: snapshot.accounts,
    ledgerEntries: snapshot.ledgerEntries,
    debts: snapshot.debts,
    budgets: snapshot.budgets,
    savingsGoals: snapshot.savingsGoals,
    subscriptions: snapshot.subscriptions,
    creditPurchases: snapshot.creditPurchases,
    sharedExpenses: snapshot.sharedExpenses,
    objectives: snapshot.objectives,
    clients: snapshot.clients,
    suppliers: snapshot.suppliers,
    catalog: snapshot.catalog,
    sales: snapshot.sales,
    quotesInvoices: snapshot.quotesInvoices,
    priceBook: snapshot.priceBook,
    documentsMeta: snapshot.documentsMeta,
    calendarEvents: snapshot.calendarEvents,
    closings: snapshot.closings,
    categories: snapshot.categories,
    auditLog: snapshot.auditLog,
  };

  const canonical = JSON.stringify(data);
  const checksumSha256 = await sha256Hex(canonical);

  return {
    format: 'lk-manage-backup',
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    encrypted: false,
    checksumSha256,
    data,
  };
}

export function triggerDownload(filename: string, content: string | Blob, mimeType = 'application/json') {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function exportBackupJSON(
  snapshot: SnapshotData,
  options?: { passphrase?: string; reason?: BackupRecordMeta['reason'] }
): Promise<BackupRecordMeta> {
  const payload = await buildBackupPayload(snapshot);
  const dateTag = new Date().toISOString().slice(0, 10);
  let rawText: string;
  let encrypted = false;

  if (options?.passphrase && options.passphrase.trim().length >= 6) {
    const enc = await encryptPayloadAESGCM(JSON.stringify(payload), options.passphrase.trim());
    encrypted = true;
    rawText = JSON.stringify(
      {
        format: 'lk-manage-backup-encrypted',
        schemaVersion: 1,
        exportedAt: payload.exportedAt,
        checksumSha256: payload.checksumSha256,
        encrypted: true,
        envelope: enc,
      },
      null,
      2
    );
  } else {
    rawText = JSON.stringify(payload, null, 2);
  }

  const sizeBytes = new Blob([rawText]).size;
  const meta: BackupRecordMeta = {
    id: `bak_${Date.now().toString(36)}`,
    createdAt: new Date().toISOString(),
    label: `Sauvegarde ${dateTag}${encrypted ? ' (chiffrée AES-256)' : ''}`,
    checksumSha256: payload.checksumSha256,
    entriesCount: snapshot.ledgerEntries.length,
    sizeBytes,
    encrypted,
    reason: options?.reason ?? 'manual',
  };

  await db.backupHistory.add(meta);
  await db.settings.update('main', { lastBackupAt: meta.createdAt });
  await logAudit('backup', 'Export JSON', `${meta.entriesCount} opérations · SHA-256 ${meta.checksumSha256.slice(0, 12)}…`);

  if (options?.reason !== 'pre_restore') {
    triggerDownload(
      `lk-manage-backup-${dateTag}${encrypted ? '-chiffre' : ''}.json`,
      rawText,
      'application/json'
    );
  }
  return meta;
}

export interface ImportInspectionResult {
  valid: boolean;
  error?: string;
  needsPassphrase?: boolean;
  payload?: LKManageExportPayload;
  checksumVerified?: boolean;
  summary?: {
    workspaces: number;
    accounts: number;
    ledgerEntries: number;
    duplicateLedgerIds: number;
    debts: number;
    sales: number;
    priceBook: number;
  };
}

export async function inspectBackupText(
  rawText: string,
  existingEntries: LedgerEntry[],
  passphrase?: string
): Promise<ImportInspectionResult> {
  try {
    const parsed = JSON.parse(rawText) as Record<string, unknown>;
    let payload: LKManageExportPayload;

    if (parsed.format === 'lk-manage-backup-encrypted' && parsed.encrypted === true) {
      if (!passphrase) {
        return { valid: false, needsPassphrase: true, error: 'Cette sauvegarde est chiffrée. Saisissez le mot de passe.' };
      }
      const decrypted = await decryptPayloadAESGCM(
        parsed.envelope as { cipherBase64: string; ivBase64: string; saltBase64: string },
        passphrase.trim()
      );
      payload = JSON.parse(decrypted) as LKManageExportPayload;
    } else if (parsed.format === 'lk-manage-backup' && parsed.data) {
      payload = parsed as unknown as LKManageExportPayload;
    } else {
      return { valid: false, error: 'Format de fichier non reconnu pour LK Manage.' };
    }

    const computedChecksum = await sha256Hex(JSON.stringify(payload.data));
    const checksumVerified = computedChecksum === payload.checksumSha256;
    if (!checksumVerified) {
      return {
        valid: false,
        checksumVerified: false,
        error: 'Échec de vérification d’intégrité SHA-256 : le fichier semble modifié ou corrompu.',
      };
    }

    const existingIds = new Set(existingEntries.map((e) => e.id));
    const duplicateLedgerIds = (payload.data.ledgerEntries ?? []).filter((e) => existingIds.has(e.id)).length;

    return {
      valid: true,
      checksumVerified: true,
      payload,
      summary: {
        workspaces: payload.data.workspaces?.length ?? 0,
        accounts: payload.data.accounts?.length ?? 0,
        ledgerEntries: payload.data.ledgerEntries?.length ?? 0,
        duplicateLedgerIds,
        debts: payload.data.debts?.length ?? 0,
        sales: payload.data.sales?.length ?? 0,
        priceBook: payload.data.priceBook?.length ?? 0,
      },
    };
  } catch (err) {
    return {
      valid: false,
      error: err instanceof Error ? `Lecture impossible : ${err.message}` : 'Fichier invalide ou mot de passe incorrect.',
    };
  }
}

export async function restoreFromPayload(
  payload: LKManageExportPayload,
  currentSnapshot: SnapshotData,
  mode: 'merge' | 'replace'
): Promise<void> {
  // Always take an automatic safety backup metadata record before restoring
  const preRestorePayload = await buildBackupPayload(currentSnapshot);
  try {
    localStorage.setItem('lk_manage_pre_restore_snapshot', JSON.stringify(preRestorePayload));
  } catch {
    // Ignore quota if extremely large
  }
  await db.backupHistory.add({
    id: `bak_pre_${Date.now().toString(36)}`,
    createdAt: new Date().toISOString(),
    label: 'Sauvegarde de secours avant restauration',
    checksumSha256: preRestorePayload.checksumSha256,
    entriesCount: currentSnapshot.ledgerEntries.length,
    sizeBytes: JSON.stringify(preRestorePayload).length,
    encrypted: false,
    reason: 'pre_restore',
  });

  const tables = [
    db.workspaces,
    db.currencies,
    db.exchangeRates,
    db.accounts,
    db.ledgerEntries,
    db.debts,
    db.budgets,
    db.savingsGoals,
    db.subscriptions,
    db.creditPurchases,
    db.sharedExpenses,
    db.objectives,
    db.clients,
    db.suppliers,
    db.catalog,
    db.sales,
    db.quotesInvoices,
    db.priceBook,
    db.documentsMeta,
    db.calendarEvents,
    db.closings,
    db.categories,
    db.auditLog,
  ];

  await db.transaction('rw', tables, async () => {
    const d = payload.data;
    if (mode === 'replace') {
      await Promise.all(tables.map((t) => t.clear()));
    }
    if (d.workspaces?.length) await db.workspaces.bulkPut(d.workspaces);
    if (d.currencies?.length) await db.currencies.bulkPut(d.currencies);
    if (d.exchangeRates?.length) await db.exchangeRates.bulkPut(d.exchangeRates);
    if (d.accounts?.length) await db.accounts.bulkPut(d.accounts);
    if (d.ledgerEntries?.length) await db.ledgerEntries.bulkPut(d.ledgerEntries);
    if (d.debts?.length) await db.debts.bulkPut(d.debts);
    if (d.budgets?.length) await db.budgets.bulkPut(d.budgets);
    if (d.savingsGoals?.length) await db.savingsGoals.bulkPut(d.savingsGoals);
    if (d.subscriptions?.length) await db.subscriptions.bulkPut(d.subscriptions);
    if (d.creditPurchases?.length) await db.creditPurchases.bulkPut(d.creditPurchases);
    if (d.sharedExpenses?.length) await db.sharedExpenses.bulkPut(d.sharedExpenses);
    if (d.objectives?.length) await db.objectives.bulkPut(d.objectives);
    if (d.clients?.length) await db.clients.bulkPut(d.clients);
    if (d.suppliers?.length) await db.suppliers.bulkPut(d.suppliers);
    if (d.catalog?.length) await db.catalog.bulkPut(d.catalog);
    if (d.sales?.length) await db.sales.bulkPut(d.sales);
    if (d.quotesInvoices?.length) await db.quotesInvoices.bulkPut(d.quotesInvoices);
    if (d.priceBook?.length) await db.priceBook.bulkPut(d.priceBook);
    if (d.documentsMeta?.length) await db.documentsMeta.bulkPut(d.documentsMeta);
    if (d.calendarEvents?.length) await db.calendarEvents.bulkPut(d.calendarEvents);
    if (d.closings?.length) await db.closings.bulkPut(d.closings);
    if (d.categories?.length) await db.categories.bulkPut(d.categories);
    if (d.auditLog?.length) await db.auditLog.bulkPut(d.auditLog);
  });

  await logAudit(
    'backup',
    mode === 'replace' ? 'Restauration complète' : 'Import avec fusion',
    `${payload.data.ledgerEntries?.length ?? 0} opérations importées · SHA-256 vérifié.`
  );
}

export function exportLedgerCSV(
  entries: LedgerEntry[],
  currencies: CurrencyDefinition[],
  workspaceNameById: Record<string, string>,
  accountNameById: Record<string, string>
) {
  const headers = ['Date', 'Espace', 'Type', 'Statut', 'Montant', 'Devise', 'Frais', 'Intérêt', 'Compte', 'Catégorie', 'Description', 'Tiers', 'Référence'];
  const escapeCell = (v: unknown) => {
    const s = String(v ?? '');
    return s.includes(';') || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const rows = entries.map((e) => {
    const meta = getCurrencyMeta(e.currency, currencies);
    return [
      e.date,
      workspaceNameById[e.workspaceId] ?? e.workspaceId,
      e.type,
      e.status,
      minorToDecimalNumber(e.amountMinor, meta.decimals),
      e.currency,
      minorToDecimalNumber(e.feeMinor ?? 0, meta.decimals),
      minorToDecimalNumber(e.interestMinor ?? 0, meta.decimals),
      accountNameById[e.accountId] ?? e.accountId,
      e.category,
      e.description,
      e.counterparty ?? '',
      e.receiptNumber ?? '',
    ]
      .map(escapeCell)
      .join(';');
  });

  const csv = '\uFEFF' + [headers.join(';'), ...rows].join('\n');
  triggerDownload(`lk-manage-grand-livre-${new Date().toISOString().slice(0, 10)}.csv`, csv, 'text/csv;charset=utf-8');
}

export function exportLedgerExcel(
  entries: LedgerEntry[],
  currencies: CurrencyDefinition[],
  workspaceNameById: Record<string, string>,
  accountNameById: Record<string, string>
) {
  const rows = entries.map((e) => {
    const meta = getCurrencyMeta(e.currency, currencies);
    return {
      Date: e.date,
      Espace: workspaceNameById[e.workspaceId] ?? e.workspaceId,
      Type: e.type,
      Statut: e.status,
      Montant: minorToDecimalNumber(e.amountMinor, meta.decimals),
      Devise: e.currency,
      Frais: minorToDecimalNumber(e.feeMinor ?? 0, meta.decimals),
      Intérêt: minorToDecimalNumber(e.interestMinor ?? 0, meta.decimals),
      Compte: accountNameById[e.accountId] ?? e.accountId,
      Catégorie: e.category,
      Description: e.description,
      Tiers: e.counterparty ?? '',
    };
  });

  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Grand Livre');
  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  triggerDownload(
    `lk-manage-rapport-${new Date().toISOString().slice(0, 10)}.xlsx`,
    new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
  );
}
