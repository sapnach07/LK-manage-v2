import React, { useEffect, useMemo, useState } from 'react';
import { X, ArrowRightLeft, Zap, SlidersHorizontal, Lightbulb } from 'lucide-react';
import type {
  Account,
  CategoryConfig,
  CurrencyDefinition,
  LedgerEntry,
  LedgerEntryType,
  LedgerStatus,
  PriceReference,
  Workspace,
} from '../../core/types';
import { formatMoney, getCurrencyMeta, parseToMinor } from '../../core/money/money';
import { analyzePriceVariation, generateId, validateLedgerEntryInput } from '../../core/ledger/ledger';
import { LK_ENTRY_TYPE_LABELS } from './GlassPanel';

interface QuickEntryModalProps {
  open: boolean;
  onClose: () => void;
  workspaces: Workspace[];
  activeWorkspaceId: string;
  accounts: Account[];
  categories: CategoryConfig[];
  currencies: CurrencyDefinition[];
  priceBook: PriceReference[];
  initialDraft?: Partial<{
    type: LedgerEntryType;
    amount: string;
    description: string;
    category: string;
    currency: string;
  }>;
  onSave: (entry: LedgerEntry) => Promise<void>;
}

const ENTRY_TYPES: LedgerEntryType[] = [
  'expense',
  'income',
  'transfer',
  'exchange',
  'loan_granted',
  'loan_received',
  'repayment_in',
  'repayment_out',
  'savings_allocation',
  'savings_withdrawal',
  'fee',
];

export const QuickEntryModal: React.FC<QuickEntryModalProps> = ({
  open,
  onClose,
  workspaces,
  activeWorkspaceId,
  accounts,
  categories,
  currencies,
  priceBook,
  initialDraft,
  onSave,
}) => {
  const defaultWs =
    activeWorkspaceId === 'consolidated'
      ? workspaces[0]?.id ?? 'ws_personal'
      : activeWorkspaceId;

  const [mode, setMode] = useState<'quick' | 'detailed'>('quick');
  const [workspaceId, setWorkspaceId] = useState(defaultWs);
  const [type, setType] = useState<LedgerEntryType>('expense');
  const [status, setStatus] = useState<LedgerStatus>('confirmed');
  const [accountId, setAccountId] = useState('');
  const [targetAccountId, setTargetAccountId] = useState('');
  const [amountStr, setAmountStr] = useState('');
  const [targetAmountStr, setTargetAmountStr] = useState('');
  const [feeStr, setFeeStr] = useState('');
  const [interestStr, setInterestStr] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [category, setCategory] = useState('Transport');
  const [subcategory, setSubcategory] = useState('');
  const [description, setDescription] = useState('');
  const [counterparty, setCounterparty] = useState('');
  const [receiptNumber, setReceiptNumber] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const wsAccounts = useMemo(
    () => accounts.filter((a) => !a.archived && a.workspaceId === workspaceId),
    [accounts, workspaceId]
  );

  useEffect(() => {
    if (!open) return;
    const nextWs =
      activeWorkspaceId === 'consolidated'
        ? workspaces[0]?.id ?? 'ws_personal'
        : activeWorkspaceId;
    setWorkspaceId(nextWs);
    setType(initialDraft?.type ?? 'expense');
    setStatus('confirmed');
    setAmountStr(initialDraft?.amount ?? '');
    setTargetAmountStr('');
    setFeeStr('');
    setInterestStr('');
    setDescription(initialDraft?.description ?? '');
    setCategory(initialDraft?.category ?? 'Transport');
    setSubcategory('');
    setCounterparty('');
    setReceiptNumber('');
    setDate(new Date().toISOString().slice(0, 10));
    setError('');
  }, [open, activeWorkspaceId, workspaces, initialDraft]);

  useEffect(() => {
    if (wsAccounts.length > 0 && !wsAccounts.some((a) => a.id === accountId)) {
      setAccountId(wsAccounts[0].id);
    }
    if (wsAccounts.length > 1 && (!targetAccountId || targetAccountId === accountId)) {
      const other = wsAccounts.find((a) => a.id !== accountId);
      setTargetAccountId(other?.id ?? '');
    }
  }, [wsAccounts, accountId, targetAccountId]);

  const selectedAccount = accounts.find((a) => a.id === accountId);
  const targetAccount = accounts.find((a) => a.id === targetAccountId);
  const curMeta = getCurrencyMeta(selectedAccount?.currency ?? 'USD', currencies);
  const targetCurMeta = getCurrencyMeta(targetAccount?.currency ?? 'CDF', currencies);

  // Intelligent Price Book suggestion based on typed description (non-destructive!)
  const matchedPriceRef = useMemo(() => {
    const q = description.trim().toLowerCase();
    if (q.length < 3 || type !== 'expense') return null;
    return (
      priceBook.find(
        (ref) =>
          ref.label.toLowerCase().includes(q) ||
          q.includes(ref.label.toLowerCase().split(' ')[0])
      ) ?? null
    );
  }, [description, priceBook, type]);

  const priceAlert = useMemo(() => {
    if (!matchedPriceRef || !selectedAccount || matchedPriceRef.currency !== selectedAccount.currency) return null;
    const candidateMinor = parseToMinor(amountStr, curMeta.decimals);
    if (candidateMinor <= 0) return null;
    return analyzePriceVariation(matchedPriceRef, candidateMinor);
  }, [matchedPriceRef, selectedAccount, amountStr, curMeta.decimals]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const amountMinor = parseToMinor(amountStr, curMeta.decimals);
    const targetAmountMinor = type === 'exchange' ? parseToMinor(targetAmountStr, targetCurMeta.decimals) : undefined;
    const feeMinor = parseToMinor(feeStr, curMeta.decimals);
    const interestMinor = parseToMinor(interestStr, curMeta.decimals);

    const validation = validateLedgerEntryInput({
      type,
      amountMinor,
      accountId,
      targetAccountId: type === 'transfer' || type === 'exchange' || type === 'savings_allocation' ? targetAccountId || undefined : undefined,
      targetAmountMinor,
      description,
    });
    if (!validation.valid) {
      setError(validation.error ?? 'Données invalides.');
      return;
    }

    setSaving(true);
    const nowIso = new Date().toISOString();
    const entry: LedgerEntry = {
      id: generateId('tx'),
      workspaceId,
      type,
      status,
      amountMinor,
      currency: selectedAccount?.currency ?? 'USD',
      accountId,
      targetAccountId:
        type === 'transfer' || type === 'exchange' || type === 'savings_allocation' || type === 'savings_withdrawal'
          ? targetAccountId || undefined
          : undefined,
      targetAmountMinor,
      targetCurrency: type === 'exchange' ? targetAccount?.currency : undefined,
      exchangeFeeMinor: type === 'exchange' && feeMinor > 0 ? feeMinor : undefined,
      feeMinor: type !== 'exchange' && feeMinor > 0 ? feeMinor : undefined,
      interestMinor: (type === 'repayment_in' || type === 'repayment_out') && interestMinor > 0 ? interestMinor : undefined,
      date,
      category:
        type === 'transfer' || type === 'exchange'
          ? 'Transfert interne'
          : type === 'savings_allocation' || type === 'savings_withdrawal'
            ? 'Épargne réservée'
            : category,
      subcategory: subcategory.trim() || undefined,
      description: description.trim(),
      counterparty: counterparty.trim() || undefined,
      receiptNumber: receiptNumber.trim() || undefined,
      origin: mode === 'quick' ? 'quick' : 'manual',
      history: [{ at: nowIso, action: 'created', note: mode === 'quick' ? 'Saisie rapide' : 'Saisie détaillée' }],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    try {
      await onSave(entry);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de l’enregistrement.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Nouvelle opération financière"
    >
      <div className="lk-glass-strong rounded-t-3xl sm:rounded-2xl max-w-xl w-full max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-900/10 dark:border-white/10">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Nouvelle opération
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Enregistrement direct dans le Grand Livre unifié
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center p-0.5 rounded-lg bg-slate-900/5 dark:bg-white/10">
              <button
                type="button"
                onClick={() => setMode('quick')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md transition cursor-pointer ${
                  mode === 'quick' ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Zap className="h-3 w-3" /> Rapide
              </button>
              <button
                type="button"
                onClick={() => setMode('detailed')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md transition cursor-pointer ${
                  mode === 'detailed' ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <SlidersHorizontal className="h-3 w-3" /> Détaillé
              </button>
            </div>
            <button
              type="button"
              aria-label="Fermer la fenêtre"
              onClick={onClose}
              className="p-2 rounded-lg hover:bg-slate-900/5 dark:hover:bg-white/10 text-slate-500 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Espace financier</span>
              <select
                value={workspaceId}
                onChange={(e) => setWorkspaceId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100"
              >
                {workspaces.map((ws) => (
                  <option key={ws.id} value={ws.id}>
                    {ws.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Nature de l’opération</span>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as LedgerEntryType)}
                className="mt-1 w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100"
              >
                {ENTRY_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {LK_ENTRY_TYPE_LABELS[t]}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {(type === 'loan_granted' || type === 'loan_received' || type === 'transfer' || type === 'savings_allocation') && (
            <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-900/[0.04] dark:bg-white/[0.06] rounded-xl px-3.5 py-2">
              <ArrowRightLeft className="h-3.5 w-3.5 inline mr-1.5" aria-hidden="true" />
              {type === 'loan_granted' && 'Un prêt accordé réduit votre trésorerie mais n’est pas comptabilisé comme dépense.'}
              {type === 'loan_received' && 'Un emprunt reçu augmente votre trésorerie mais n’est pas comptabilisé comme revenu.'}
              {type === 'transfer' && 'Un transfert interne est neutre pour vos revenus et dépenses (seuls les frais éventuels sont déduits).'}
              {type === 'savings_allocation' && 'Une affectation d’épargne ne crée pas de seconde dépense artificielle.'}
            </p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Compte / caisse ({curMeta.code})
              </span>
              <select
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                disabled={wsAccounts.length === 0}
                className="mt-1 w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100 disabled:opacity-60"
              >
                {wsAccounts.length === 0 ? (
                  <option value="">Aucun compte dans cet espace</option>
                ) : (
                  wsAccounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.currency})
                    </option>
                  ))
                )}
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Montant ({curMeta.symbol})
              </span>
              <input
                type="text"
                inputMode="decimal"
                placeholder="Montant"
                value={amountStr}
                onChange={(e) => setAmountStr(e.target.value)}
                className="mt-1 w-full font-mono rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100"
                required
              />
            </label>
          </div>

          {wsAccounts.length === 0 && (
            <p className="text-xs font-medium text-amber-800 dark:text-amber-300 bg-amber-50/90 dark:bg-amber-950/40 border border-amber-600/20 rounded-xl px-3.5 py-2.5">
              Aucun compte ou caisse n’existe encore dans cet espace. Créez d’abord un compte dans l’onglet « Comptes &amp; caisses » avant d’enregistrer une opération.
            </p>
          )}

          {(type === 'transfer' || type === 'exchange' || type === 'savings_allocation') && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Compte de destination
                </span>
                <select
                  value={targetAccountId}
                  onChange={(e) => setTargetAccountId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100"
                >
                  <option value="">— Choisir —</option>
                  {wsAccounts
                    .filter((a) => a.id !== accountId)
                    .map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({a.currency})
                      </option>
                    ))}
                </select>
              </label>

              {type === 'exchange' && (
                <label className="block">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Montant reçu ({targetCurMeta.symbol})
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={targetAmountStr}
                    onChange={(e) => setTargetAmountStr(e.target.value)}
                    placeholder="Montant converti exact"
                    className="mt-1 w-full font-mono rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100"
                  />
                </label>
              )}
            </div>
          )}

          <label className="block">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Description</span>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Description de l’opération"
              className="mt-1 w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100"
              required
            />
          </label>

          {matchedPriceRef && (
            <div className="rounded-xl border border-sky-600/20 bg-sky-50/70 dark:bg-sky-950/35 px-3.5 py-2.5 flex items-start justify-between gap-3">
              <div className="text-xs text-slate-700 dark:text-slate-200">
                <span className="font-medium inline-flex items-center gap-1.5">
                  <Lightbulb className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                  Référence trouvée : {matchedPriceRef.label}
                </span>
                <p className="mt-0.5 text-slate-600 dark:text-slate-400">
                  Prix habituel :{' '}
                  <strong className="font-mono">
                    {formatMoney(matchedPriceRef.usualAmountMinor, matchedPriceRef.currency, currencies)}
                  </strong>
                  {priceAlert && priceAlert.isUnusual && (
                    <span className="text-amber-700 dark:text-amber-400 ml-2">
                      Écart de {priceAlert.variationPercentFromUsual > 0 ? '+' : ''}
                      {priceAlert.variationPercentFromUsual}% détecté
                    </span>
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setAmountStr(
                    String(matchedPriceRef.usualAmountMinor / Math.pow(10, getCurrencyMeta(matchedPriceRef.currency, currencies).decimals))
                  )
                }
                className="text-xs font-medium text-sky-700 dark:text-sky-300 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                Appliquer
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Catégorie</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Date</span>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100"
              />
            </label>
          </div>

          {mode === 'detailed' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-900/10 dark:border-white/10">
              <label className="block">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Statut</span>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as LedgerStatus)}
                  className="mt-1 w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100"
                >
                  <option value="confirmed">Confirmée (modifie le solde)</option>
                  <option value="pending">En attente (sans effet sur le solde)</option>
                  <option value="planned">Planifiée (sans effet sur le solde)</option>
                </select>
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Frais / commission ({curMeta.symbol})
                </span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={feeStr}
                  onChange={(e) => setFeeStr(e.target.value)}
                  placeholder="0"
                  className="mt-1 w-full font-mono rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100"
                />
              </label>

              {(type === 'repayment_in' || type === 'repayment_out') && (
                <label className="block">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Part d’intérêt ({curMeta.symbol})
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={interestStr}
                    onChange={(e) => setInterestStr(e.target.value)}
                    placeholder="0"
                    className="mt-1 w-full font-mono rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100"
                  />
                </label>
              )}

              <label className="block">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Tiers / contrepartie</span>
                <input
                  type="text"
                  value={counterparty}
                  onChange={(e) => setCounterparty(e.target.value)}
                  placeholder="Personne, client ou fournisseur"
                  className="mt-1 w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100"
                />
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">N° de reçu / justificatif</span>
                <input
                  type="text"
                  value={receiptNumber}
                  onChange={(e) => setReceiptNumber(e.target.value)}
                  placeholder="Numéro de reçu (facultatif)"
                  className="mt-1 w-full font-mono rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100"
                />
              </label>
            </div>
          )}

          {error && (
            <p className="text-xs font-medium text-rose-600 dark:text-rose-400" role="alert">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-900/10 dark:border-white/10">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-4 py-2.5 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/10 transition cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={saving || wsAccounts.length === 0}
              className="rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-50 px-5 py-2.5 text-sm font-semibold text-white transition cursor-pointer"
            >
              {saving ? 'Enregistrement…' : 'Enregistrer'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
