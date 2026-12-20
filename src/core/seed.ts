import type {
  Account,
  AppSettings,
  Budget,
  CalendarEventItem,
  CatalogItem,
  CategoryConfig,
  ClientRecord,
  CommercialSale,
  CreditPurchase,
  CurrencyDefinition,
  DebtRecord,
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
} from './types';
import { DEFAULT_CURRENCIES } from './money/money';

/**
 * Exact known IDs created by the former demo seed dataset.
 * Used strictly for selective cleanup of existing IndexedDB instances
 * so real user-entered records are never touched.
 */
export const DEMO_RECORD_IDS = {
  exchangeRates: ['fx_1', 'fx_2'],
  accounts: [
    'acc_pers_cash_cdf',
    'acc_pers_bank_usd',
    'acc_pers_mpesa_usd',
    'acc_pers_savings_usd',
    'acc_biz_caisse_usd',
    'acc_biz_caisse_cdf',
  ],
  ledgerEntries: [
    'tx_1',
    'tx_2',
    'tx_3',
    'tx_4',
    'tx_5',
    'tx_6',
    'tx_7',
    'tx_8',
    'tx_9',
    'tx_10',
    'tx_biz_1',
    'tx_biz_2',
    'tx_biz_3',
    'tx_biz_4',
  ],
  debts: ['debt_lent_1', 'debt_bor_1', 'debt_adv_biz'],
  budgets: ['bud_food', 'bud_transport', 'bud_housing'],
  savingsGoals: ['goal_emergency', 'goal_biz_reserve'],
  subscriptions: ['sub_fiber', 'sub_cloud'],
  creditPurchases: ['cp_laptop'],
  sharedExpenses: ['sh_1'],
  objectives: ['obj_1', 'obj_2'],
  clients: ['cli_1', 'cli_2'],
  suppliers: ['sup_1'],
  catalog: ['cat_item_1', 'cat_item_2'],
  sales: ['sale_1', 'sale_2'],
  quotesInvoices: ['doc_q_1', 'doc_inv_1'],
  priceBook: ['pb_delvaux', 'pb_water', 'pb_airtime', 'pb_router_buy'],
  calendarEvents: ['ev_1', 'ev_2', 'ev_3', 'ev_4'],
  auditLog: ['aud_init'],
  demoDisplayName: 'Lionel K.',
} as const;

const nowIso = new Date().toISOString();

// Essential structural workspaces only (zero financial data inside).
export const INITIAL_WORKSPACES: Workspace[] = [
  {
    id: 'ws_personal',
    name: 'Personnel',
    type: 'personal',
    description: 'Budget quotidien, comptes privés, dettes, épargne et abonnements.',
    defaultCurrency: 'USD',
    accentColor: '#1d4ed8',
    createdAt: nowIso,
  },
  {
    id: 'ws_business',
    name: 'Commerce LK',
    type: 'business',
    description: 'Activité commerciale — ventes, devis, factures, clients et fournisseurs.',
    defaultCurrency: 'USD',
    accentColor: '#0f766e',
    createdAt: nowIso,
  },
];

// Technical currency definitions only (no exchange rates invented).
export const INITIAL_CURRENCIES: CurrencyDefinition[] = DEFAULT_CURRENCIES;

// No pre-filled exchange rates — manual entry only.
export const INITIAL_EXCHANGE_RATES: ExchangeRateRecord[] = [];

// Neutral generic category labels.
export const INITIAL_CATEGORIES: CategoryConfig[] = [
  { id: 'cat_salary', name: 'Salaire & honoraires', kind: 'income', workspaceType: 'personal' },
  { id: 'cat_sales', name: 'Ventes & prestations', kind: 'income', workspaceType: 'business' },
  { id: 'cat_other_in', name: 'Autres revenus', kind: 'income', workspaceType: 'all' },
  { id: 'cat_transport', name: 'Transport', kind: 'expense', workspaceType: 'all', subcategories: ['Taxi / Bus', 'Carburant', 'Moto'] },
  { id: 'cat_food', name: 'Alimentation', kind: 'expense', workspaceType: 'personal', subcategories: ['Marché', 'Courses', 'Repas extérieur'] },
  { id: 'cat_telecom', name: 'Communication & Internet', kind: 'expense', workspaceType: 'all' },
  { id: 'cat_housing', name: 'Logement & énergie', kind: 'expense', workspaceType: 'personal' },
  { id: 'cat_supply', name: 'Achats fournisseurs', kind: 'expense', workspaceType: 'business' },
  { id: 'cat_fees', name: 'Frais & commissions', kind: 'expense', workspaceType: 'all' },
  { id: 'cat_ops', name: 'Charges d’exploitation', kind: 'expense', workspaceType: 'business' },
  { id: 'cat_transfer', name: 'Transfert interne', kind: 'both', workspaceType: 'all' },
  { id: 'cat_debt', name: 'Dettes & créances', kind: 'both', workspaceType: 'all' },
  { id: 'cat_savings', name: 'Épargne réservée', kind: 'both', workspaceType: 'all' },
];

// Strictly empty financial datasets on startup.
export const INITIAL_ACCOUNTS: Account[] = [];
export const INITIAL_LEDGER_ENTRIES: LedgerEntry[] = [];
export const INITIAL_DEBTS: DebtRecord[] = [];
export const INITIAL_BUDGETS: Budget[] = [];
export const INITIAL_SAVINGS_GOALS: SavingsGoal[] = [];
export const INITIAL_SUBSCRIPTIONS: SubscriptionItem[] = [];
export const INITIAL_CREDIT_PURCHASES: CreditPurchase[] = [];
export const INITIAL_SHARED_EXPENSES: SharedExpense[] = [];
export const INITIAL_OBJECTIVES: FinancialObjective[] = [];
export const INITIAL_CLIENTS: ClientRecord[] = [];
export const INITIAL_SUPPLIERS: SupplierRecord[] = [];
export const INITIAL_CATALOG: CatalogItem[] = [];
export const INITIAL_SALES: CommercialSale[] = [];
export const INITIAL_QUOTES_INVOICES: QuoteOrInvoice[] = [];
export const INITIAL_PRICE_BOOK: PriceReference[] = [];
export const INITIAL_CALENDAR_EVENTS: CalendarEventItem[] = [];
export const INITIAL_CLOSINGS: FinancialClosing[] = [];

export const INITIAL_SETTINGS: AppSettings = {
  id: 'main',
  language: 'fr',
  theme: 'light',
  glassEffects: true,
  animationsEnabled: true,
  startScreen: 'dashboard',
  displayName: 'Utilisateur',
  activeWorkspaceId: 'consolidated',
  modules: {
    debts: true,
    budgets: true,
    savings: true,
    subscriptions: true,
    business: true,
    pricebook: true,
    documents: true,
    calendar: true,
    closings: true,
    assistant: true,
  },
  widgets: [
    { id: 'kpis', visible: true, span: 2, order: 0 },
    { id: 'cashflow_chart', visible: true, span: 2, order: 1 },
    { id: 'recent_ledger', visible: true, span: 1, order: 2 },
    { id: 'deadlines', visible: true, span: 1, order: 3 },
    { id: 'budgets_snapshot', visible: true, span: 1, order: 4 },
    { id: 'debts_snapshot', visible: true, span: 1, order: 5 },
  ],
  security: {
    pinEnabled: false,
    autoLockMinutes: 10,
    failedAttempts: 0,
    privacyMode: false,
    maskedSections: [],
    encryptBackupsHint: false,
  },
  updatedAt: new Date().toISOString(),
};
