import test from 'node:test';
import assert from 'node:assert/strict';
import { convertMinorExplicit, formatMoney, parseToMinor, DEFAULT_CURRENCIES } from '../money/money';
import {
  analyzePriceVariation,
  computeAccountBalances,
  computeBusinessPnLByCurrency,
  computeDebtPosition,
  computeFinancialSummaryByCurrency,
  validateLedgerEntryInput,
} from './ledger';
import { isWeakPin, sha256Hex } from '../security/crypto';
import type { Account, CommercialSale, DebtRecord, LedgerEntry, PriceReference, SavingsGoal } from '../types';

const now = '2026-12-20T00:00:00.000Z';

function makeEntry(partial: Partial<LedgerEntry> & Pick<LedgerEntry, 'id' | 'type' | 'amountMinor' | 'accountId' | 'currency'>): LedgerEntry {
  return {
    workspaceId: 'ws_personal',
    status: 'confirmed',
    date: '2026-12-10',
    category: 'Test',
    description: 'Opération test',
    origin: 'manual',
    history: [],
    createdAt: now,
    updatedAt: now,
    ...partial,
  };
}

test('exact minor-unit parsing and formatting avoid floating-point errors', () => {
  assert.equal(parseToMinor('19.99', 2), 1999);
  assert.equal(parseToMinor('1 250,50', 2), 125050);
  assert.equal(parseToMinor('0.1', 2) + parseToMinor('0.2', 2), 30);
  assert.equal(parseToMinor('2500', 0), 2500);
  assert.equal(formatMoney(145000, 'USD', DEFAULT_CURRENCIES), '1 450,00 $');
  assert.equal(formatMoney(350000, 'CDF', DEFAULT_CURRENCIES), '350 000 FC');
  assert.equal(formatMoney(350000, 'CDF', DEFAULT_CURRENCIES, { masked: true }), '•••• FC');
});

test('explicit currency conversion keeps USD and CDF strictly accurate', () => {
  const res = convertMinorExplicit(
    10000, // 100.00 USD
    'USD',
    'CDF',
    [{ id: 'fx1', from: 'USD', to: 'CDF', rate: 2850, effectiveDate: '2026-12-19', createdAt: now }],
    DEFAULT_CURRENCIES
  );
  assert.ok(res);
  assert.equal(res.convertedMinor, 285000);
});

test('ledger strictly separates loans, transfers, savings, and planned/cancelled entries', () => {
  const accounts: Account[] = [
    { id: 'a1', workspaceId: 'ws_personal', name: 'Bank', kind: 'bank', currency: 'USD', initialBalanceMinor: 100000, createdAt: now },
    { id: 'a2', workspaceId: 'ws_personal', name: 'Wallet', kind: 'mobile_money', currency: 'USD', initialBalanceMinor: 0, createdAt: now },
    { id: 'a3', workspaceId: 'ws_personal', name: 'Savings', kind: 'wallet', currency: 'USD', initialBalanceMinor: 0, createdAt: now },
  ];

  const entries: LedgerEntry[] = [
    makeEntry({ id: 't1', type: 'transfer', amountMinor: 20000, feeMinor: 200, accountId: 'a1', targetAccountId: 'a2', currency: 'USD' }),
    makeEntry({ id: 't2', type: 'loan_granted', amountMinor: 15000, accountId: 'a1', currency: 'USD' }),
    makeEntry({ id: 't3', type: 'loan_received', amountMinor: 10000, accountId: 'a1', currency: 'USD' }),
    makeEntry({ id: 't4', type: 'savings_allocation', amountMinor: 30000, accountId: 'a1', targetAccountId: 'a3', currency: 'USD' }),
    makeEntry({ id: 't5', type: 'repayment_in', amountMinor: 5000, interestMinor: 500, accountId: 'a1', currency: 'USD' }),
    makeEntry({ id: 't6', type: 'expense', amountMinor: 99999, accountId: 'a1', currency: 'USD', status: 'planned' }),
    makeEntry({ id: 't7', type: 'expense', amountMinor: 88888, accountId: 'a1', currency: 'USD', status: 'pending' }),
    makeEntry({ id: 't8', type: 'expense', amountMinor: 77777, accountId: 'a1', currency: 'USD', status: 'cancelled' }),
  ];

  const balances = computeAccountBalances(accounts, entries);
  // a1: 100000 - 20200 - 15000 + 10000 - 30000 + 5500 = 50300
  assert.equal(balances.a1.balanceMinor, 50300);
  assert.equal(balances.a2.balanceMinor, 20000);
  assert.equal(balances.a3.balanceMinor, 30000);

  const summary = computeFinancialSummaryByCurrency({
    accounts,
    entries,
    periodEntries: entries,
    debts: [],
    savingsGoals: [{ id: 'g1', workspaceId: 'ws_personal', name: 'Urgence', kind: 'emergency', currency: 'USD', targetMinor: 50000, reservedMinor: 30000, createdAt: now } satisfies SavingsGoal],
  });

  // NONE of loan/transfer/savings/repayment principal should pollute income or expense!
  assert.equal(summary.USD.incomeMinor, 0);
  assert.equal(summary.USD.expenseMinor, 0);
  assert.equal(summary.USD.interestIncomeMinor, 500);
  assert.equal(summary.USD.feesMinor, 200);
  assert.equal(summary.USD.netResultMinor, 300); // +500 interest - 200 fee
  assert.equal(summary.USD.reservedSavingsMinor, 30000);
  assert.equal(summary.USD.cashMinor, 100300); // total cash across all 3 accounts
});

test('debt tranches keep dates and interest non-retroactive', () => {
  const debt: DebtRecord = {
    id: 'd1',
    workspaceId: 'ws_personal',
    direction: 'lent',
    counterpartyName: 'Client Test',
    currency: 'USD',
    title: 'Prêt multi-tranches',
    status: 'active',
    tranches: [
      { id: 'tr1', date: '2026-11-01', principalMinor: 10000, interestRatePercent: 10 }, // 100$ -> 10$ interest
      { id: 'tr2', date: '2026-12-01', principalMinor: 20000, interestRatePercent: 0 },  // 200$ -> 0$ interest
    ],
    payments: [
      { id: 'p1', date: '2026-12-10', principalMinor: 5000, interestMinor: 500, feeMinor: 0, accountId: 'a1', ledgerEntryId: 'x1' },
    ],
    createdAt: now,
    updatedAt: now,
  };

  const pos = computeDebtPosition(debt, '2026-12-20');
  assert.equal(pos.totalPrincipalMinor, 30000);
  assert.equal(pos.simpleInterestAccruedMinor, 1000); // strictly 10% of tranche 1 only!
  assert.equal(pos.remainingPrincipalMinor, 25000);
  assert.equal(pos.totalDueRemainingMinor, 25500); // 25000 principal + 500 remaining interest
});

test('business profit and loss stays distinct from cash collected', () => {
  const sales: CommercialSale[] = [
    {
      id: 's1',
      workspaceId: 'ws_business',
      number: 'VTE-1',
      clientName: 'Client A',
      date: '2026-12-15',
      currency: 'USD',
      paymentMode: 'partial',
      lines: [],
      totalMinor: 50000,
      paidMinor: 20000,
      costTotalMinor: 30000,
      feeMinor: 1000,
      status: 'confirmed',
      accountId: 'biz1',
      ledgerEntryIds: [],
      createdAt: now,
    },
  ];
  const entries = [makeEntry({ id: 'e1', workspaceId: 'ws_business', type: 'expense', amountMinor: 5000, accountId: 'biz1', currency: 'USD' })];
  const pnl = computeBusinessPnLByCurrency(sales, entries);
  assert.equal(pnl.USD.revenueMinor, 50000);
  assert.equal(pnl.USD.grossProfitMinor, 20000);
  assert.equal(pnl.USD.netProfitMinor, 14000); // 20000 - 5000 expense - 1000 fee
  assert.equal(pnl.USD.cashCollectedMinor, 20000);
  assert.equal(pnl.USD.creditOutstandingMinor, 30000);
});

test('pricebook variation detection flags unusual rises without altering usual price', () => {
  const ref: PriceReference = {
    id: 'pb1',
    workspaceId: 'ws_personal',
    domain: 'transport',
    label: 'Delvaux – Victoire (Pont Gabi)',
    currency: 'CDF',
    usualAmountMinor: 2500,
    observations: [
      { id: 'o1', date: '2026-12-01', dayOfWeek: 'Mardi', amountMinor: 2500, currency: 'CDF' },
      { id: 'o2', date: '2026-12-10', dayOfWeek: 'Jeudi', amountMinor: 3500, currency: 'CDF' },
    ],
    createdAt: now,
  };
  const analysis = analyzePriceVariation(ref, 3500);
  assert.equal(analysis.variationPercentFromUsual, 40);
  assert.equal(analysis.isUnusual, true);
  assert.equal(ref.usualAmountMinor, 2500);
});

test('validation rejects self-transfers and zero amounts; security blocks PIN 0000', async () => {
  assert.equal(validateLedgerEntryInput({ type: 'expense', amountMinor: 0, accountId: 'a1', description: 'X' }).valid, false);
  assert.equal(validateLedgerEntryInput({ type: 'transfer', amountMinor: 100, accountId: 'a1', targetAccountId: 'a1', description: 'X' }).valid, false);
  assert.equal(isWeakPin('0000').weak, true);
  assert.equal(isWeakPin('1234').weak, true);
  assert.equal(isWeakPin('4829').weak, false);
  const hash = await sha256Hex('lk-manage-integrity');
  assert.equal(hash.length, 64);
});

test('initial seed configuration starts with zero fictitious financial data', async () => {
  const seed = await import('../seed');
  assert.equal(seed.INITIAL_EXCHANGE_RATES.length, 0);
  assert.equal(seed.INITIAL_ACCOUNTS.length, 0);
  assert.equal(seed.INITIAL_LEDGER_ENTRIES.length, 0);
  assert.equal(seed.INITIAL_DEBTS.length, 0);
  assert.equal(seed.INITIAL_BUDGETS.length, 0);
  assert.equal(seed.INITIAL_SAVINGS_GOALS.length, 0);
  assert.equal(seed.INITIAL_SUBSCRIPTIONS.length, 0);
  assert.equal(seed.INITIAL_CREDIT_PURCHASES.length, 0);
  assert.equal(seed.INITIAL_SHARED_EXPENSES.length, 0);
  assert.equal(seed.INITIAL_OBJECTIVES.length, 0);
  assert.equal(seed.INITIAL_CLIENTS.length, 0);
  assert.equal(seed.INITIAL_SUPPLIERS.length, 0);
  assert.equal(seed.INITIAL_CATALOG.length, 0);
  assert.equal(seed.INITIAL_SALES.length, 0);
  assert.equal(seed.INITIAL_QUOTES_INVOICES.length, 0);
  assert.equal(seed.INITIAL_PRICE_BOOK.length, 0);
  assert.equal(seed.INITIAL_CALENDAR_EVENTS.length, 0);
  assert.equal(seed.INITIAL_CLOSINGS.length, 0);
  assert.equal(seed.INITIAL_SETTINGS.displayName, 'Utilisateur');
  assert.ok(seed.DEMO_RECORD_IDS.accounts.length > 0);
  assert.ok(seed.DEMO_RECORD_IDS.ledgerEntries.length > 0);
});
