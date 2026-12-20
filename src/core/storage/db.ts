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
  INITIAL_ACCOUNTS,
  INITIAL_BUDGETS,
  INITIAL_CALENDAR_EVENTS,
  INITIAL_CATALOG,
  INITIAL_CATEGORIES,
  INITIAL_CLIENTS,
  INITIAL_CLOSINGS,
  INITIAL_CREDIT_PURCHASES,
  INITIAL_CURRENCIES,
  INITIAL_DEBTS,
  INITIAL_EXCHANGE_RATES,
  INITIAL_LEDGER_ENTRIES,
  INITIAL_OBJECTIVES,
  INITIAL_PRICE_BOOK,
  INITIAL_QUOTES_INVOICES,
  INITIAL_SALES,
  INITIAL_SAVINGS_GOALS,
  INITIAL_SETTINGS,
  INITIAL_SHARED_EXPENSES,
  INITIAL_SUBSCRIPTIONS,
  INITIAL_SUPPLIERS,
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

export async function initializeDatabaseIfEmpty(): Promise<void> {
  const existingSettings = await db.settings.get('main');
  if (existingSettings) return;

  await db.transaction(
    'rw',
    [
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
      db.calendarEvents,
      db.closings,
      db.categories,
      db.auditLog,
      db.settings,
    ],
    async () => {
      await db.workspaces.bulkPut(INITIAL_WORKSPACES);
      await db.currencies.bulkPut(INITIAL_CURRENCIES);
      await db.exchangeRates.bulkPut(INITIAL_EXCHANGE_RATES);
      await db.accounts.bulkPut(INITIAL_ACCOUNTS);
      await db.ledgerEntries.bulkPut(INITIAL_LEDGER_ENTRIES);
      await db.debts.bulkPut(INITIAL_DEBTS);
      await db.budgets.bulkPut(INITIAL_BUDGETS);
      await db.savingsGoals.bulkPut(INITIAL_SAVINGS_GOALS);
      await db.subscriptions.bulkPut(INITIAL_SUBSCRIPTIONS);
      await db.creditPurchases.bulkPut(INITIAL_CREDIT_PURCHASES);
      await db.sharedExpenses.bulkPut(INITIAL_SHARED_EXPENSES);
      await db.objectives.bulkPut(INITIAL_OBJECTIVES);
      await db.clients.bulkPut(INITIAL_CLIENTS);
      await db.suppliers.bulkPut(INITIAL_SUPPLIERS);
      await db.catalog.bulkPut(INITIAL_CATALOG);
      await db.sales.bulkPut(INITIAL_SALES);
      await db.quotesInvoices.bulkPut(INITIAL_QUOTES_INVOICES);
      await db.priceBook.bulkPut(INITIAL_PRICE_BOOK);
      await db.calendarEvents.bulkPut(INITIAL_CALENDAR_EVENTS);
      await db.closings.bulkPut(INITIAL_CLOSINGS);
      await db.categories.bulkPut(INITIAL_CATEGORIES);
      await db.auditLog.add({
        id: 'aud_init',
        at: new Date().toISOString(),
        category: 'settings',
        action: 'Initialisation locale',
        details: 'Base IndexedDB LKManageLocalDB_v1 créée avec données de démonstration CDF & USD.',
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
