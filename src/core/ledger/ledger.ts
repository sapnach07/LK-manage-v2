import type {
  Account,
  CommercialSale,
  CurrencyCode,
  DebtRecord,
  LedgerEntry,
  PriceReference,
  SavingsGoal,
} from '../types';

export interface AccountBalanceResult {
  accountId: string;
  currency: CurrencyCode;
  balanceMinor: number;
  confirmedCount: number;
  pendingInMinor: number;
  pendingOutMinor: number;
}

export interface FinancialSummaryByCurrency {
  currency: CurrencyCode;
  cashMinor: number;
  incomeMinor: number;
  expenseMinor: number;
  feesMinor: number;
  interestIncomeMinor: number;
  interestExpenseMinor: number;
  netResultMinor: number; // strictly income + interestIncome - expense - fees - interestExpense (excludes principal loans/transfers/savings!)
  receivablesMinor: number;
  payablesMinor: number;
  reservedSavingsMinor: number;
  plannedInMinor: number;
  plannedOutMinor: number;
  pendingCount: number;
  plannedCount: number;
}

export interface BusinessPnLByCurrency {
  currency: CurrencyCode;
  revenueMinor: number; // confirmed sales total (cash + credit)
  costOfSalesMinor: number;
  grossProfitMinor: number;
  operatingExpensesMinor: number;
  feesMinor: number;
  netProfitMinor: number;
  cashCollectedMinor: number; // strictly actual cash collected (distinct from profit!)
  creditOutstandingMinor: number;
}

export function generateId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Filter entries belonging to the active view ('consolidated' keeps all workspaces without mixing source ids).
 */
export function filterByWorkspace<T extends { workspaceId: string }>(
  items: T[],
  workspaceId: string
): T[] {
  if (workspaceId === 'consolidated') return items;
  return items.filter((item) => item.workspaceId === workspaceId);
}

export function filterEntriesByDateRange(
  entries: LedgerEntry[],
  startDate?: string,
  endDate?: string
): LedgerEntry[] {
  return entries.filter((e) => {
    if (startDate && e.date < startDate) return false;
    if (endDate && e.date > endDate) return false;
    return true;
  });
}

/**
 * Computes exact account balances from initialBalance + CONFIRMED ledger entries only.
 * Planned, pending, and cancelled entries NEVER alter real account balances.
 */
export function computeAccountBalances(
  accounts: Account[],
  entries: LedgerEntry[]
): Record<string, AccountBalanceResult> {
  const map: Record<string, AccountBalanceResult> = {};
  for (const acc of accounts) {
    map[acc.id] = {
      accountId: acc.id,
      currency: acc.currency,
      balanceMinor: Math.round(acc.initialBalanceMinor),
      confirmedCount: 0,
      pendingInMinor: 0,
      pendingOutMinor: 0,
    };
  }

  for (const e of entries) {
    if (e.status === 'cancelled') continue;
    const primary = map[e.accountId];
    const target = e.targetAccountId ? map[e.targetAccountId] : undefined;
    const amt = Math.round(e.amountMinor);
    const fee = Math.round(e.feeMinor ?? 0);
    const exFee = Math.round(e.exchangeFeeMinor ?? 0);
    const interest = Math.round(e.interestMinor ?? 0);

    if (e.status === 'pending' || e.status === 'planned') {
      if (primary) {
        if (
          e.type === 'income' ||
          e.type === 'loan_received' ||
          e.type === 'repayment_in' ||
          e.type === 'sale_payment' ||
          e.type === 'savings_withdrawal'
        ) {
          primary.pendingInMinor += amt;
        } else if (
          e.type === 'expense' ||
          e.type === 'loan_granted' ||
          e.type === 'repayment_out' ||
          e.type === 'purchase_payment' ||
          e.type === 'fee' ||
          e.type === 'transfer' ||
          e.type === 'exchange'
        ) {
          primary.pendingOutMinor += amt + fee + exFee;
        }
      }
      if (target && (e.type === 'transfer' || e.type === 'exchange')) {
        target.pendingInMinor += e.type === 'exchange' ? Math.round(e.targetAmountMinor ?? 0) : amt;
      }
      continue;
    }

    // Confirmed entry only alters real balance
    if (primary) {
      primary.confirmedCount += 1;
      switch (e.type) {
        case 'income':
        case 'loan_received':
        case 'sale_payment':
          primary.balanceMinor += amt - fee;
          break;
        case 'repayment_in':
          // Principal + interest received minus optional fee
          primary.balanceMinor += amt + interest - fee;
          break;
        case 'expense':
        case 'loan_granted':
        case 'purchase_payment':
        case 'fee':
          primary.balanceMinor -= amt + fee;
          break;
        case 'repayment_out':
          // Principal + interest paid + optional fee
          primary.balanceMinor -= amt + interest + fee;
          break;
        case 'transfer':
          primary.balanceMinor -= amt + fee;
          break;
        case 'exchange':
          primary.balanceMinor -= amt + exFee + fee;
          break;
        case 'savings_allocation':
          // If moved to a separate savings account, deduct from primary. If reserved in-place (no targetAccountId), cash remains in account.
          if (target && target.accountId !== primary.accountId) {
            primary.balanceMinor -= amt;
          }
          break;
        case 'savings_withdrawal':
          if (target && target.accountId !== primary.accountId) {
            primary.balanceMinor += amt;
          }
          break;
        case 'adjustment':
          // Signed adjustment stored with category 'adjustment_down' or positive delta via subcategory
          if (e.subcategory === 'decrease') primary.balanceMinor -= amt;
          else primary.balanceMinor += amt;
          break;
      }
    }

    if (target && target.accountId !== e.accountId) {
      target.confirmedCount += 1;
      if (e.type === 'transfer') {
        target.balanceMinor += amt;
      } else if (e.type === 'exchange') {
        target.balanceMinor += Math.round(e.targetAmountMinor ?? 0);
      } else if (e.type === 'savings_allocation') {
        target.balanceMinor += amt;
      } else if (e.type === 'savings_withdrawal') {
        target.balanceMinor -= amt;
      }
    }
  }

  return map;
}

/**
 * Computes remaining principal and accrued simple interest per debt tranche.
 * NEVER retroactively recalculates interest on capital that did not yet exist.
 */
export function computeDebtPosition(debt: DebtRecord, asOfDate?: string): {
  totalPrincipalMinor: number;
  principalPaidMinor: number;
  remainingPrincipalMinor: number;
  interestPaidMinor: number;
  feesPaidMinor: number;
  simpleInterestAccruedMinor: number;
  totalDueRemainingMinor: number;
} {
  const cutoff = asOfDate ?? new Date().toISOString().slice(0, 10);
  let totalPrincipalMinor = 0;
  let simpleInterestAccruedMinor = 0;

  for (const tranche of debt.tranches) {
    const principal = Math.round(tranche.principalMinor);
    totalPrincipalMinor += principal;
    const rate = tranche.interestRatePercent ?? 0;
    if (rate > 0 && tranche.date <= cutoff) {
      // Apply fixed tranche interest rate strictly to this tranche's own principal from its own date
      // (No retroactive mixing with other tranches!)
      simpleInterestAccruedMinor += Math.round((principal * rate) / 100);
    }
  }

  let principalPaidMinor = 0;
  let interestPaidMinor = 0;
  let feesPaidMinor = 0;

  for (const p of debt.payments) {
    principalPaidMinor += Math.round(p.principalMinor);
    interestPaidMinor += Math.round(p.interestMinor);
    feesPaidMinor += Math.round(p.feeMinor);
  }

  const remainingPrincipalMinor = Math.max(0, totalPrincipalMinor - principalPaidMinor);
  const remainingInterestMinor = Math.max(0, simpleInterestAccruedMinor - interestPaidMinor);

  return {
    totalPrincipalMinor,
    principalPaidMinor,
    remainingPrincipalMinor,
    interestPaidMinor,
    feesPaidMinor,
    simpleInterestAccruedMinor,
    totalDueRemainingMinor: remainingPrincipalMinor + remainingInterestMinor,
  };
}

/**
 * Computes separated financial aggregates per currency for a given scope.
 * Strict accounting separation:
 * - loan_granted != expense
 * - loan_received != income
 * - transfer / exchange principal != income/expense
 * - savings_allocation != expense
 * - repayment principal != income/expense (ONLY interest & fees hit result)
 */
export function computeFinancialSummaryByCurrency(params: {
  accounts: Account[];
  entries: LedgerEntry[]; // all entries for cash balances (in active workspace)
  periodEntries: LedgerEntry[]; // filtered by period for income/expense/result
  debts: DebtRecord[];
  savingsGoals: SavingsGoal[];
}): Record<CurrencyCode, FinancialSummaryByCurrency> {
  const { accounts, entries, periodEntries, debts, savingsGoals } = params;
  const accountBalances = computeAccountBalances(accounts, entries);

  const currencies = new Set<CurrencyCode>();
  accounts.forEach((a) => currencies.add(a.currency));
  entries.forEach((e) => currencies.add(e.currency));
  debts.forEach((d) => currencies.add(d.currency));
  savingsGoals.forEach((g) => currencies.add(g.currency));

  const out: Record<CurrencyCode, FinancialSummaryByCurrency> = {};
  for (const c of currencies) {
    out[c] = {
      currency: c,
      cashMinor: 0,
      incomeMinor: 0,
      expenseMinor: 0,
      feesMinor: 0,
      interestIncomeMinor: 0,
      interestExpenseMinor: 0,
      netResultMinor: 0,
      receivablesMinor: 0,
      payablesMinor: 0,
      reservedSavingsMinor: 0,
      plannedInMinor: 0,
      plannedOutMinor: 0,
      pendingCount: 0,
      plannedCount: 0,
    };
  }

  for (const acc of accounts) {
    if (acc.archived) continue;
    const bal = accountBalances[acc.id]?.balanceMinor ?? 0;
    out[acc.currency].cashMinor += bal;
  }

  for (const e of periodEntries) {
    const bucket = out[e.currency];
    if (!bucket) continue;

    if (e.status === 'cancelled') continue;

    if (e.status === 'pending') {
      bucket.pendingCount += 1;
      if (e.type === 'income' || e.type === 'sale_payment' || e.type === 'repayment_in') {
        bucket.plannedInMinor += e.amountMinor;
      } else if (e.type === 'expense' || e.type === 'purchase_payment' || e.type === 'repayment_out' || e.type === 'fee') {
        bucket.plannedOutMinor += e.amountMinor + (e.feeMinor ?? 0);
      }
      continue;
    }

    if (e.status === 'planned') {
      bucket.plannedCount += 1;
      if (e.type === 'income' || e.type === 'sale_payment' || e.type === 'repayment_in') {
        bucket.plannedInMinor += e.amountMinor;
      } else if (e.type === 'expense' || e.type === 'purchase_payment' || e.type === 'repayment_out' || e.type === 'fee') {
        bucket.plannedOutMinor += e.amountMinor + (e.feeMinor ?? 0);
      }
      continue;
    }

    // Confirmed only
    const amt = Math.round(e.amountMinor);
    const fee = Math.round(e.feeMinor ?? 0) + Math.round(e.exchangeFeeMinor ?? 0);
    const interest = Math.round(e.interestMinor ?? 0);

    switch (e.type) {
      case 'income':
      case 'sale_payment':
        bucket.incomeMinor += amt;
        bucket.feesMinor += fee;
        break;
      case 'expense':
      case 'purchase_payment':
        bucket.expenseMinor += amt;
        bucket.feesMinor += fee;
        break;
      case 'fee':
        bucket.feesMinor += amt + fee;
        break;
      case 'repayment_in':
        // Principal is NOT income; only interest received is financial income
        bucket.interestIncomeMinor += interest;
        bucket.feesMinor += fee;
        break;
      case 'repayment_out':
        // Principal is NOT expense; only interest & fees hit result
        bucket.interestExpenseMinor += interest;
        bucket.feesMinor += fee;
        break;
      case 'transfer':
      case 'exchange':
        // Principal transfer/exchange is NEITHER income NOR expense; only fees hit result
        bucket.feesMinor += fee;
        break;
      case 'loan_granted':
      case 'loan_received':
      case 'savings_allocation':
      case 'savings_withdrawal':
        // Strictly neutral for Income/Expense; optional transaction fees hit fees
        bucket.feesMinor += fee;
        break;
      case 'adjustment':
        // Reconciliation adjustments stay clearly tracked outside sales/operating revenue
        break;
    }
  }

  for (const debt of debts) {
    if (debt.status === 'cancelled' || debt.status === 'settled') continue;
    const pos = computeDebtPosition(debt);
    const bucket = out[debt.currency];
    if (!bucket) continue;
    if (debt.direction === 'lent' || debt.direction === 'advance' || debt.direction === 'entrusted' || debt.direction === 'shared_advance') {
      bucket.receivablesMinor += pos.totalDueRemainingMinor;
    } else if (debt.direction === 'borrowed') {
      bucket.payablesMinor += pos.totalDueRemainingMinor;
    }
  }

  for (const goal of savingsGoals) {
    const bucket = out[goal.currency];
    if (bucket) {
      bucket.reservedSavingsMinor += Math.round(goal.reservedMinor);
    }
  }

  for (const c of Object.keys(out)) {
    const b = out[c];
    b.netResultMinor =
      b.incomeMinor +
      b.interestIncomeMinor -
      b.expenseMinor -
      b.feesMinor -
      b.interestExpenseMinor;
  }

  return out;
}

/**
 * Computes Commercial Profit & Loss strictly separated from available Cash.
 */
export function computeBusinessPnLByCurrency(
  sales: CommercialSale[],
  entries: LedgerEntry[]
): Record<CurrencyCode, BusinessPnLByCurrency> {
  const out: Record<CurrencyCode, BusinessPnLByCurrency> = {};
  const ensure = (c: CurrencyCode) => {
    if (!out[c]) {
      out[c] = {
        currency: c,
        revenueMinor: 0,
        costOfSalesMinor: 0,
        grossProfitMinor: 0,
        operatingExpensesMinor: 0,
        feesMinor: 0,
        netProfitMinor: 0,
        cashCollectedMinor: 0,
        creditOutstandingMinor: 0,
      };
    }
    return out[c];
  };

  for (const s of sales) {
    if (s.status === 'cancelled') continue;
    const b = ensure(s.currency);
    b.revenueMinor += Math.round(s.totalMinor);
    b.costOfSalesMinor += Math.round(s.costTotalMinor);
    b.feesMinor += Math.round(s.feeMinor);
    b.cashCollectedMinor += Math.round(s.paidMinor);
    b.creditOutstandingMinor += Math.max(0, Math.round(s.totalMinor - s.paidMinor));
  }

  for (const e of entries) {
    if (e.status !== 'confirmed') continue;
    const b = ensure(e.currency);
    if (e.type === 'expense') {
      b.operatingExpensesMinor += Math.round(e.amountMinor);
      b.feesMinor += Math.round(e.feeMinor ?? 0);
    } else if (e.type === 'fee') {
      b.feesMinor += Math.round(e.amountMinor + (e.feeMinor ?? 0));
    } else if (e.type === 'transfer' || e.type === 'exchange') {
      b.feesMinor += Math.round((e.feeMinor ?? 0) + (e.exchangeFeeMinor ?? 0));
    }
  }

  for (const c of Object.keys(out)) {
    const b = out[c];
    b.grossProfitMinor = b.revenueMinor - b.costOfSalesMinor;
    b.netProfitMinor = b.grossProfitMinor - b.operatingExpensesMinor - b.feesMinor;
  }

  return out;
}

/**
 * Analyzes a Price Book reference for price variation alerts without overwriting history.
 */
export function analyzePriceVariation(ref: PriceReference, candidateMinor?: number): {
  averageMinor: number;
  minMinor: number;
  maxMinor: number;
  lastMinor: number;
  variationPercentFromUsual: number;
  isUnusual: boolean;
} {
  const obs = ref.observations;
  if (obs.length === 0) {
    const amt = candidateMinor ?? ref.usualAmountMinor;
    const diff = ref.usualAmountMinor > 0 ? ((amt - ref.usualAmountMinor) / ref.usualAmountMinor) * 100 : 0;
    return {
      averageMinor: ref.usualAmountMinor,
      minMinor: ref.usualAmountMinor,
      maxMinor: ref.usualAmountMinor,
      lastMinor: ref.usualAmountMinor,
      variationPercentFromUsual: Math.round(diff * 10) / 10,
      isUnusual: Math.abs(diff) >= 20,
    };
  }
  const amounts = obs.map((o) => o.amountMinor);
  const sum = amounts.reduce((a, b) => a + b, 0);
  const avg = Math.round(sum / amounts.length);
  const min = Math.min(...amounts);
  const max = Math.max(...amounts);
  const sorted = [...obs].sort((a, b) => b.date.localeCompare(a.date));
  const last = sorted[0].amountMinor;
  const check = candidateMinor ?? last;
  const diff = ref.usualAmountMinor > 0 ? ((check - ref.usualAmountMinor) / ref.usualAmountMinor) * 100 : 0;

  return {
    averageMinor: avg,
    minMinor: min,
    maxMinor: max,
    lastMinor: last,
    variationPercentFromUsual: Math.round(diff * 10) / 10,
    isUnusual: Math.abs(diff) >= 20,
  };
}

/**
 * Validates that a ledger entry obeys structural integrity rules before saving.
 */
export function validateLedgerEntryInput(input: {
  type: LedgerEntry['type'];
  amountMinor: number;
  accountId: string;
  targetAccountId?: string;
  targetAmountMinor?: number;
  description: string;
}): { valid: boolean; error?: string } {
  if (!Number.isFinite(input.amountMinor) || input.amountMinor <= 0) {
    return { valid: false, error: 'Le montant doit être strictement supérieur à zéro.' };
  }
  if (!input.accountId) {
    return { valid: false, error: 'Veuillez sélectionner un compte ou une caisse.' };
  }
  if ((input.type === 'transfer' || input.type === 'exchange') && !input.targetAccountId) {
    return { valid: false, error: 'Veuillez sélectionner un compte de destination.' };
  }
  if (input.type === 'transfer' && input.targetAccountId === input.accountId) {
    return { valid: false, error: 'Le compte source et le compte destination doivent être différents.' };
  }
  if (input.type === 'exchange' && (!input.targetAmountMinor || input.targetAmountMinor <= 0)) {
    return { valid: false, error: 'Veuillez saisir le montant reçu dans la devise de destination.' };
  }
  if (!input.description.trim()) {
    return { valid: false, error: 'Veuillez saisir une description claire.' };
  }
  return { valid: true };
}
