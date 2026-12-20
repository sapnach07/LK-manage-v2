import Dexie, { type Table } from 'dexie';
import type {
  Account,
  AppSettings,
  AuditLogEntry,
  BackupRecordMeta,
  Budget,
  CalendarEventItem,
  CatalogItem,
  CategoryConfig,
  ClientRecord,
  CommercialSale,
  CreditPurchase,
  CurrencyDefinition,
  DebtRecord,
  DocumentBlobRecord,
  DocumentMetadata,
  ExchangeRateRecord,
  FinancialClosing,
  FinancialObjective,
  LedgerEntry,
  PriceReference,
  QuoteOrInvoice,
  SavingsGoal,
  SharedExpense,
  SubscriptionItem,
  SupplierRecord,
  Workspace,
} from '../types';
import {
  DEMO_RECORD_IDS,
  INITIAL_CATEGORIES,
  INITIAL_CURRENCIES,
  INITIAL_SETTINGS,
  INITIAL_WORKSPACES,
} from '../seed';

export class LKManageDB extends Dexie {
  workspaces!: Table<Workspace, string>;
  currencies!: Table<CurrencyDefinition, string>;
  exchangeRates!: Table<ExchangeRateRecord, string>;
  accounts!: Table<Account, string>;
  ledgerEntries!: Table<LedgerEntry, string>;
  debts!: Table<DebtRecord, string>;
  budgets!: Table<Budget, string>;
  savingsGoals!: Table<SavingsGoal, string>;
  subscriptions!: Table<SubscriptionItem, string>;
  creditPurchases!: Table<CreditPurchase, string>;
  sharedExpenses!: Table<SharedExpense, string>;
  objectives!: Table<FinancialObjective, string>;
  clients!: Table<ClientRecord, string>;
  suppliers!: Table<SupplierRecord, string>;
  catalog!: Table<CatalogItem, string>;
  sales!: Table<CommercialSale, string>;
  quotesInvoices!: Table<QuoteOrInvoice, string>;
  priceBook!: Table<PriceReference, string>;
  documentsMeta!: Table<DocumentMetadata, string>;
  documentBlobs!: Table<DocumentBlobRecord, string>; // separated large blobs store
  calendarEvents!: Table<CalendarEventItem, string>;
  closings!: Table<FinancialClosing, string>;
  categories!: Table<CategoryConfig, string>;
  auditLog!: Table<AuditLogEntry, string>;
  backupHistory!: Table<BackupRecordMeta, string>;
  settings!: Table<AppSettings, string>;

  constructor() {
    super('LKManageLocalDB_v1');
    this.version(1).stores({
      workspaces: 'id, type, archived',
      currencies: 'code',
      exchangeRates: 'id, from, to, effectiveDate',
      accounts: 'id, workspaceId, currency, kind, archived',
      ledgerEntries: 'id, workspaceId, accountId, type, status, currency, date, referenceId',
      debts: 'id, workspaceId, direction, status, currency, dueDate',
      budgets: 'id, workspaceId, category, period, active',
      savingsGoals: 'id, workspaceId, kind, currency',
      subscriptions: 'id, workspaceId, status, nextDueDate',
      creditPurchases: 'id, workspaceId, currency',
      sharedExpenses: 'id, workspaceId, date',
      objectives: 'id, workspaceId, kind, status',
      clients: 'id, workspaceId, name',
      suppliers: 'id, workspaceId, name',
      catalog: 'id, workspaceId, category',
      sales: 'id, workspaceId, date, status, clientId',
      quotesInvoices: 'id, workspaceId, kind, status, date',
      priceBook: 'id, workspaceId, domain, label',
      documentsMeta: 'id, workspaceId, folder, docType, uploadedAt',
      documentBlobs: 'id',
      calendarEvents: 'id, workspaceId, date, kind, status',
      closings: 'id, workspaceId, periodType, periodLabel, status',
      categories: 'id, kind, name',
      auditLog: 'id, at, category, workspaceId',
      backupHistory: 'id, createdAt, reason',
      settings: 'id',
    });
  }
}

export const db = new LKManageDB();

async function countAndBulkDelete<T>(table: Table<T, string>, ids: readonly string[]): Promise<number> {
  if (ids.length === 0) return 0;
  const existing = await table.bulkGet([...ids]);
  const toDelete = ids.filter((_, idx) => existing[idx] !== undefined);
  if (toDelete.length > 0) {
    await table.bulkDelete(toDelete);
  }
  return toDelete.length;
}

/**
 * Surgically removes ONLY records matching exact known demo IDs from earlier builds.
 * Any record created by the user is preserved untouched.
 */
export async function purgeKnownDemoDataIfPresent(): Promise<number> {
  let totalRemoved = 0;

  await db.transaction(
    'rw',
    [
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
      db.calendarEvents,
      db.auditLog,
      db.settings,
    ],
    async () => {
      totalRemoved += await countAndBulkDelete(db.exchangeRates, DEMO_RECORD_IDS.exchangeRates);
      totalRemoved += await countAndBulkDelete(db.accounts, DEMO_RECORD_IDS.accounts);
      totalRemoved += await countAndBulkDelete(db.ledgerEntries, DEMO_RECORD_IDS.ledgerEntries);
      totalRemoved += await countAndBulkDelete(db.debts, DEMO_RECORD_IDS.debts);
      totalRemoved += await countAndBulkDelete(db.budgets, DEMO_RECORD_IDS.budgets);
      totalRemoved += await countAndBulkDelete(db.savingsGoals, DEMO_RECORD_IDS.savingsGoals);
      totalRemoved += await countAndBulkDelete(db.subscriptions, DEMO_RECORD_IDS.subscriptions);
      totalRemoved += await countAndBulkDelete(db.creditPurchases, DEMO_RECORD_IDS.creditPurchases);
      totalRemoved += await countAndBulkDelete(db.sharedExpenses, DEMO_RECORD_IDS.sharedExpenses);
      totalRemoved += await countAndBulkDelete(db.objectives, DEMO_RECORD_IDS.objectives);
      totalRemoved += await countAndBulkDelete(db.clients, DEMO_RECORD_IDS.clients);
      totalRemoved += await countAndBulkDelete(db.suppliers, DEMO_RECORD_IDS.suppliers);
      totalRemoved += await countAndBulkDelete(db.catalog, DEMO_RECORD_IDS.catalog);
      totalRemoved += await countAndBulkDelete(db.sales, DEMO_RECORD_IDS.sales);
      totalRemoved += await countAndBulkDelete(db.quotesInvoices, DEMO_RECORD_IDS.quotesInvoices);
      totalRemoved += await countAndBulkDelete(db.priceBook, DEMO_RECORD_IDS.priceBook);
      totalRemoved += await countAndBulkDelete(db.calendarEvents, DEMO_RECORD_IDS.calendarEvents);

      const oldInitAudit = await db.auditLog.get('aud_init');
      if (oldInitAudit && oldInitAudit.details.includes('démonstration')) {
        await db.auditLog.delete('aud_init');
        totalRemoved += 1;
      }

      const currentSettings = await db.settings.get('main');
      if (currentSettings && currentSettings.displayName === DEMO_RECORD_IDS.demoDisplayName) {
        await db.settings.put({
          ...currentSettings,
          displayName: INITIAL_SETTINGS.displayName,
          updatedAt: new Date().toISOString(),
        });
        totalRemoved += 1;
      }

      if (totalRemoved > 0) {
        await db.auditLog.add({
          id: `aud_purge_${Date.now().toString(36)}`,
          at: new Date().toISOString(),
          category: 'settings',
          action: 'Nettoyage des données de démonstration',
          details: `${totalRemoved} élément(s) de démonstration supprimé(s). Toutes les données saisies par l’utilisateur ont été conservées.`,
        });
      }
    }
  );

  return totalRemoved;
}

export async function initializeDatabaseIfEmpty(): Promise<void> {
  const existingSettings = await db.settings.get('main');
  if (existingSettings) return;

  await db.transaction(
    'rw',
    [db.workspaces, db.currencies, db.categories, db.auditLog, db.settings],
    async () => {
      await db.workspaces.bulkPut(INITIAL_WORKSPACES);
      await db.currencies.bulkPut(INITIAL_CURRENCIES);
      await db.categories.bulkPut(INITIAL_CATEGORIES);
      await db.auditLog.add({
        id: 'aud_init_clean',
        at: new Date().toISOString(),
        category: 'settings',
        action: 'Initialisation locale',
        details: 'Base IndexedDB LKManageLocalDB_v1 initialisée à vide (aucune donnée financière fictive).',
      });
      await db.settings.put(INITIAL_SETTINGS);
    }
  );
}

export async function logAudit(
  category: AuditLogEntry['category'],
  action: string,
  details: string,
  workspaceId?: string
): Promise<void> {
  await db.auditLog.add({
    id: `aud_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    at: new Date().toISOString(),
    workspaceId,
    category,
    action,
    details,
  });
}

export interface SnapshotData {
  workspaces: Workspace[];
  currencies: CurrencyDefinition[];
  exchangeRates: ExchangeRateRecord[];
  accounts: Account[];
  ledgerEntries: LedgerEntry[];
  debts: DebtRecord[];
  budgets: Budget[];
  savingsGoals: SavingsGoal[];
  subscriptions: SubscriptionItem[];
  creditPurchases: CreditPurchase[];
  sharedExpenses: SharedExpense[];
  objectives: FinancialObjective[];
  clients: ClientRecord[];
  suppliers: SupplierRecord[];
  catalog: CatalogItem[];
  sales: CommercialSale[];
  quotesInvoices: QuoteOrInvoice[];
  priceBook: PriceReference[];
  documentsMeta: DocumentMetadata[];
  calendarEvents: CalendarEventItem[];
  closings: FinancialClosing[];
  categories: CategoryConfig[];
  auditLog: AuditLogEntry[];
  backupHistory: BackupRecordMeta[];
  settings: AppSettings;
}

export async function loadAllData(): Promise<SnapshotData> {
  await initializeDatabaseIfEmpty();
  await purgeKnownDemoDataIfPresent();
  const [
    workspaces,
    currencies,
    exchangeRates,
    accounts,
    ledgerEntries,
    debts,
    budgets,
    savingsGoals,
    subscriptions,
    creditPurchases,
    sharedExpenses,
    objectives,
    clients,
    suppliers,
    catalog,
    sales,
    quotesInvoices,
    priceBook,
    documentsMeta,
    calendarEvents,
    closings,
    categories,
    auditLog,
    backupHistory,
    settings,
  ] = await Promise.all([
    db.workspaces.toArray(),
    db.currencies.toArray(),
    db.exchangeRates.toArray(),
    db.accounts.toArray(),
    db.ledgerEntries.toArray(),
    db.debts.toArray(),
    db.budgets.toArray(),
    db.savingsGoals.toArray(),
    db.subscriptions.toArray(),
    db.creditPurchases.toArray(),
    db.sharedExpenses.toArray(),
    db.objectives.toArray(),
    db.clients.toArray(),
    db.suppliers.toArray(),
    db.catalog.toArray(),
    db.sales.toArray(),
    db.quotesInvoices.toArray(),
    db.priceBook.toArray(),
    db.documentsMeta.toArray(),
    db.calendarEvents.toArray(),
    db.closings.toArray(),
    db.categories.toArray(),
    db.auditLog.orderBy('at').reverse().limit(300).toArray(),
    db.backupHistory.orderBy('createdAt').reverse().limit(30).toArray(),
    db.settings.get('main'),
  ]);

  return {
    workspaces,
    currencies,
    exchangeRates,
    accounts,
    ledgerEntries: ledgerEntries.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)),
    debts,
    budgets,
    savingsGoals,
    subscriptions,
    creditPurchases,
    sharedExpenses,
    objectives,
    clients,
    suppliers,
    catalog,
    sales: sales.sort((a, b) => b.date.localeCompare(a.date)),
    quotesInvoices: quotesInvoices.sort((a, b) => b.date.localeCompare(a.date)),
    priceBook,
    documentsMeta: documentsMeta.sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt)),
    calendarEvents: calendarEvents.sort((a, b) => a.date.localeCompare(b.date)),
    closings: closings.sort((a, b) => b.closedAt.localeCompare(a.closedAt)),
    categories,
    auditLog,
    backupHistory,
    settings: settings ?? INITIAL_SETTINGS,
  };
}
