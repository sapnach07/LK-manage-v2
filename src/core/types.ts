/**
 * LK Manage — Core domain types
 * All monetary amounts are stored as exact integer minor units (e.g. cents for USD, whole units or centimes depending on currency scale).
 */

export type CurrencyCode = string; // 'USD' | 'CDF' | extensible

export interface CurrencyDefinition {
  code: CurrencyCode;
  name: string;
  symbol: string;
  decimals: number; // USD=2, CDF=0 (avoids floating point error & matches real-world cash usage)
  isDefault?: boolean;
}

export interface ExchangeRateRecord {
  id: string;
  from: CurrencyCode;
  to: CurrencyCode;
  rate: number; // 1 `from` = `rate` `to` (manual dated rate entered by the user)
  effectiveDate: string; // YYYY-MM-DD
  note?: string;
  createdAt: string;
}

export type WorkspaceType = 'personal' | 'business';

export interface Workspace {
  id: string;
  name: string;
  type: WorkspaceType;
  description?: string;
  defaultCurrency: CurrencyCode;
  accentColor: string;
  archived?: boolean;
  createdAt: string;
}

export type AccountKind =
  | 'cash'
  | 'bank'
  | 'mobile_money'
  | 'wallet'
  | 'business_register'
  | 'custom';

export interface Account {
  id: string;
  workspaceId: string;
  name: string;
  kind: AccountKind;
  currency: CurrencyCode;
  initialBalanceMinor: number; // integer minor units at creation
  parentAccountId?: string;
  institution?: string;
  note?: string;
  archived?: boolean;
  lastReconciledAt?: string;
  createdAt: string;
}

export type LedgerEntryType =
  | 'income'
  | 'expense'
  | 'transfer'
  | 'exchange'
  | 'loan_granted'
  | 'loan_received'
  | 'repayment_in'
  | 'repayment_out'
  | 'savings_allocation'
  | 'savings_withdrawal'
  | 'sale_payment'
  | 'purchase_payment'
  | 'adjustment'
  | 'fee';

export type LedgerStatus = 'planned' | 'pending' | 'confirmed' | 'cancelled';

export interface LedgerModification {
  at: string;
  action: 'created' | 'updated' | 'confirmed' | 'cancelled' | 'reconciled';
  note: string;
  previousAmountMinor?: number;
}

export interface LedgerEntry {
  id: string;
  workspaceId: string;
  type: LedgerEntryType;
  status: LedgerStatus;
  amountMinor: number; // strictly positive integer in `currency` minor units
  currency: CurrencyCode;
  accountId: string; // primary account affected
  targetAccountId?: string; // for transfer, exchange, savings
  targetAmountMinor?: number; // for exchange (received amount in targetCurrency)
  targetCurrency?: CurrencyCode; // for exchange
  exchangeFeeMinor?: number;
  feeMinor?: number; // separate fee/commission linked to this operation
  interestMinor?: number; // separate interest part for repayment entries
  date: string; // YYYY-MM-DD
  category: string;
  subcategory?: string;
  description: string;
  counterparty?: string;
  origin: 'manual' | 'quick' | 'debt' | 'sale' | 'purchase' | 'subscription' | 'assistant' | 'reconciliation';
  referenceId?: string; // links to debtId, saleId, invoiceId, goalId, subscriptionId
  receiptNumber?: string;
  attachmentIds?: string[];
  tags?: string[];
  history: LedgerModification[];
  createdAt: string;
  updatedAt: string;
}

export type DebtDirection = 'lent' | 'borrowed' | 'advance' | 'entrusted' | 'shared_advance';

export interface DebtTranche {
  id: string;
  date: string;
  principalMinor: number;
  note?: string;
  interestRatePercent?: number; // annual or fixed simple % applied only from this tranche date onward
}

export interface DebtPayment {
  id: string;
  date: string;
  principalMinor: number;
  interestMinor: number;
  feeMinor: number;
  accountId: string;
  ledgerEntryId: string;
  note?: string;
}

export interface DebtRecord {
  id: string;
  workspaceId: string;
  direction: DebtDirection;
  counterpartyName: string;
  counterpartyPhone?: string;
  currency: CurrencyCode;
  title: string;
  description?: string;
  dueDate?: string;
  status: 'active' | 'settled' | 'overdue' | 'cancelled';
  tranches: DebtTranche[]; // successive capital additions kept strictly separate with own dates
  payments: DebtPayment[];
  scheduleNotes?: string;
  attachmentIds?: string[];
  createdAt: string;
  updatedAt: string;
}

export type BudgetPeriod = 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'semiannual' | 'annual';

export interface Budget {
  id: string;
  workspaceId: string;
  name: string;
  category: string; // or '*' for global workspace budget
  accountId?: string;
  project?: string;
  period: BudgetPeriod;
  limitMinor: number;
  currency: CurrencyCode;
  alertThresholdPercent: number; // e.g. 75
  active: boolean;
  createdAt: string;
}

export interface SavingsGoal {
  id: string;
  workspaceId: string;
  name: string;
  kind: 'personal' | 'business' | 'emergency';
  currency: CurrencyCode;
  targetMinor: number;
  reservedMinor: number; // tracked via linked allocation/withdrawal entries — never double-counted as expense
  linkedAccountId?: string;
  targetDate?: string;
  note?: string;
  createdAt: string;
}

export interface SubscriptionItem {
  id: string;
  workspaceId: string;
  name: string;
  provider: string;
  amountMinor: number;
  currency: CurrencyCode;
  frequency: 'weekly' | 'monthly' | 'quarterly' | 'annual';
  nextDueDate: string;
  status: 'active' | 'paused' | 'cancelled';
  category: string;
  accountId?: string;
  priceHistory: { date: string; amountMinor: number }[];
  createdAt: string;
}

export interface CreditPurchase {
  id: string;
  workspaceId: string;
  title: string;
  vendor: string;
  currency: CurrencyCode;
  totalAmountMinor: number;
  downPaymentMinor: number;
  feesMinor: number;
  installmentsCount: number;
  nextDueDate?: string;
  paidMinor: number;
  payments: { id: string; date: string; amountMinor: number; feeMinor: number; note?: string }[];
  createdAt: string;
}

export interface SharedExpenseParticipant {
  name: string;
  shareMinor: number;
  settledMinor: number;
}

export interface SharedExpense {
  id: string;
  workspaceId: string;
  title: string;
  date: string;
  currency: CurrencyCode;
  totalMinor: number;
  participants: SharedExpenseParticipant[];
  note?: string;
  createdAt: string;
}

export interface FinancialObjective {
  id: string;
  workspaceId: string;
  title: string;
  kind: 'saving' | 'expense_reduction' | 'income' | 'debt_payoff' | 'planned_purchase' | 'project';
  currency: CurrencyCode;
  targetMinor: number;
  currentMinor: number;
  targetDate?: string;
  status: 'active' | 'achieved' | 'paused';
  createdAt: string;
}

// Commercial / Professional modules (NO inventory/stock, NO HR/employees, NO tax/insurance)
export interface ClientRecord {
  id: string;
  workspaceId: string;
  name: string;
  phone?: string;
  email?: string;
  address?: string;
  note?: string;
  createdAt: string;
}

export interface SupplierRecord {
  id: string;
  workspaceId: string;
  name: string;
  phone?: string;
  email?: string;
  address?: string;
  note?: string;
  createdAt: string;
}

export interface CatalogItem {
  id: string;
  workspaceId: string;
  name: string;
  description?: string;
  category: string;
  unit: string;
  purchasePriceMinor?: number;
  salePriceMinor: number;
  currency: CurrencyCode;
  priceHistory: { date: string; salePriceMinor: number; purchasePriceMinor?: number }[];
  createdAt: string;
}

export interface DocumentLineItem {
  catalogItemId?: string;
  label: string;
  quantity: number;
  unitPriceMinor: number;
  costMinor?: number;
}

export interface CommercialSale {
  id: string;
  workspaceId: string;
  number: string;
  clientId?: string;
  clientName: string;
  date: string;
  currency: CurrencyCode;
  paymentMode: 'cash' | 'credit' | 'partial';
  lines: DocumentLineItem[];
  totalMinor: number;
  paidMinor: number;
  costTotalMinor: number;
  feeMinor: number;
  status: 'confirmed' | 'cancelled';
  accountId: string;
  ledgerEntryIds: string[];
  note?: string;
  createdAt: string;
}

export interface QuoteOrInvoice {
  id: string;
  workspaceId: string;
  kind: 'quote' | 'invoice';
  number: string;
  clientId?: string;
  clientName: string;
  clientContact?: string;
  date: string;
  dueDate?: string;
  currency: CurrencyCode;
  lines: DocumentLineItem[];
  totalMinor: number;
  paidMinor: number;
  status: 'draft' | 'sent' | 'converted' | 'paid' | 'partial' | 'cancelled';
  convertedFromQuoteId?: string;
  notes?: string;
  createdAt: string;
}

// Price & Route Reference Book
export type PriceBookDomain =
  | 'transport'
  | 'food'
  | 'communication'
  | 'services'
  | 'business_purchase'
  | 'sale_price';

export interface PriceObservation {
  id: string;
  date: string;
  dayOfWeek: string;
  amountMinor: number;
  currency: CurrencyCode;
  conditions?: string; // e.g. "Heure de pointe", "Pluie", "Normal"
  notes?: string;
}

export interface PriceReference {
  id: string;
  workspaceId: string;
  domain: PriceBookDomain;
  label: string; // e.g. trip or item label entered by the user
  unit?: string;
  currency: CurrencyCode;
  usualAmountMinor: number;
  observations: PriceObservation[]; // append-only history, never overwrites previous prices
  createdAt: string;
}

// Documents Library (metadata separated from binary blob table)
export interface DocumentMetadata {
  id: string;
  workspaceId: string;
  title: string;
  folder: string;
  docType: 'receipt' | 'invoice' | 'contract' | 'proof' | 'other';
  receiptNumber?: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  tags: string[];
  linkedEntityType?: string;
  linkedEntityId?: string;
  version: number;
  uploadedAt: string;
}

export interface DocumentBlobRecord {
  id: string; // matches DocumentMetadata.id
  blob: Blob;
}

// Unified Calendar
export interface CalendarEventItem {
  id: string;
  workspaceId: string;
  title: string;
  kind: 'deadline' | 'repayment' | 'expected_income' | 'planned_expense' | 'subscription' | 'goal' | 'note';
  date: string;
  amountMinor?: number;
  currency?: CurrencyCode;
  reminderDaysBefore?: number;
  status: 'scheduled' | 'completed' | 'cancelled';
  notes?: string;
  createdAt: string;
}

// Financial Closings
export interface FinancialClosing {
  id: string;
  workspaceId: string;
  periodType: 'daily' | 'monthly' | 'quarterly' | 'annual';
  periodLabel: string; // e.g. "2026-12"
  startDate: string;
  endDate: string;
  totalsByCurrency: Record<
    CurrencyCode,
    {
      cashMinor: number;
      incomeMinor: number;
      expenseMinor: number;
      netResultMinor: number;
      entriesCount: number;
    }
  >;
  status: 'closed' | 'reopened';
  closedAt: string;
  reopenedAt?: string;
  reopenReason?: string;
}

export interface AuditLogEntry {
  id: string;
  at: string;
  workspaceId?: string;
  category: 'ledger' | 'security' | 'backup' | 'closing' | 'settings' | 'business' | 'debt';
  action: string;
  details: string;
}

export interface CategoryConfig {
  id: string;
  name: string;
  kind: 'income' | 'expense' | 'both';
  workspaceType?: 'personal' | 'business' | 'all';
  subcategories?: string[];
}

export interface SecurityConfig {
  pinEnabled: boolean;
  pinSalt?: string;
  pinHash?: string;
  passwordSalt?: string;
  passwordHash?: string;
  autoLockMinutes: number; // 0 = off
  failedAttempts: number;
  lockedUntil?: string;
  privacyMode: boolean; // masks amounts globally
  maskedSections: string[];
  encryptBackupsHint: boolean;
}

export interface ModuleToggleMap {
  debts: boolean;
  budgets: boolean;
  savings: boolean;
  subscriptions: boolean;
  business: boolean;
  pricebook: boolean;
  documents: boolean;
  calendar: boolean;
  closings: boolean;
  assistant: boolean;
}

export interface DashboardWidgetConfig {
  id: string;
  visible: boolean;
  span: 1 | 2;
  order: number;
}

export interface AppSettings {
  id: 'main';
  language: 'fr' | 'en';
  theme: 'light' | 'dark';
  glassEffects: boolean;
  animationsEnabled: boolean;
  startScreen: string;
  displayName: string;
  activeWorkspaceId: string; // 'consolidated' or Workspace.id
  modules: ModuleToggleMap;
  widgets: DashboardWidgetConfig[];
  security: SecurityConfig;
  lastBackupAt?: string;
  updatedAt: string;
}

export interface BackupRecordMeta {
  id: string;
  createdAt: string;
  label: string;
  checksumSha256: string;
  entriesCount: number;
  sizeBytes: number;
  encrypted: boolean;
  reason: 'manual' | 'auto_local' | 'pre_restore';
}

export interface LKManageExportPayload {
  format: 'lk-manage-backup';
  schemaVersion: number;
  exportedAt: string;
  encrypted: boolean;
  checksumSha256: string;
  data: {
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
  };
}
