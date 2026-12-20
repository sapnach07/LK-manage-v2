/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  LayoutDashboard,
  BookOpen,
  Wallet,
  HandCoins,
  PiggyBank,
  Store,
  Tag,
  FileText,
  Calendar,
  BarChart3,
  MessageSquareText,
  Settings,
  Search,
  Eye,
  EyeOff,
  Sun,
  Moon,
  Plus,
  HelpCircle,
  Menu,
  X,
  Lock,
} from 'lucide-react';
import { db, loadAllData, logAudit, type SnapshotData } from './core/storage/db';
import type {
  Account,
  AppSettings,
  Budget,
  CalendarEventItem,
  CatalogItem,
  ClientRecord,
  CommercialSale,
  CurrencyDefinition,
  DashboardWidgetConfig,
  DebtPayment,
  DebtRecord,
  DebtTranche,
  DocumentMetadata,
  ExchangeRateRecord,
  FinancialClosing,
  FinancialObjective,
  LedgerEntry,
  LedgerEntryType,
  PriceObservation,
  PriceReference,
  QuoteOrInvoice,
  SavingsGoal,
  SubscriptionItem,
  SupplierRecord,
  Workspace,
} from './core/types';
import { computeDebtPosition, generateId } from './core/ledger/ledger';
import { t } from './core/i18n';
import { BrandMark } from './ui/components/BrandMark';
import { QuickEntryModal } from './ui/components/QuickEntryModal';
import { UniversalSearchModal } from './ui/components/UniversalSearchModal';
import { HelpGlossaryModal } from './ui/components/HelpGlossaryModal';
import { LockScreen } from './ui/components/LockScreen';
import { OfflineBanner } from './ui/components/OfflineBanner';
import { DashboardView } from './modules/dashboard/DashboardView';
import { LedgerView } from './modules/transactions/LedgerView';
import { AccountsView } from './modules/accounts/AccountsView';
import { DebtsView } from './modules/debts/DebtsView';
import { PlanningView } from './modules/planning/PlanningView';
import { BusinessView } from './modules/business/BusinessView';
import { PriceBookView } from './modules/pricebook/PriceBookView';
import { DocumentsView } from './modules/documents/DocumentsView';
import { CalendarView } from './modules/calendar/CalendarView';
import { ReportsClosingsView } from './modules/reports/ReportsClosingsView';
import { AssistantSimulatorView } from './modules/assistant/AssistantSimulatorView';
import { SettingsView } from './modules/settings/SettingsView';

const LIGHT_BACKDROP = '/src/assets/images/lk_glass_backdrop_light_1797807759611.jpg';
const DARK_BACKDROP = '/src/assets/images/lk_glass_backdrop_dark_1797807761468.jpg';
const USER_AVATAR = '/src/assets/images/lk_user_avatar_1797807761460.jpg';

type NavKey =
  | 'dashboard'
  | 'ledger'
  | 'accounts'
  | 'debts'
  | 'planning'
  | 'business'
  | 'pricebook'
  | 'documents'
  | 'calendar'
  | 'reports'
  | 'assistant'
  | 'settings';

export default function App() {
  const [data, setData] = useState<SnapshotData | null>(null);
  const [loadError, setLoadError] = useState<string>('');
  const [view, setView] = useState<NavKey>('dashboard');
  const [quickOpen, setQuickOpen] = useState(false);
  const [quickDraft, setQuickDraft] = useState<
    Partial<{ type: LedgerEntryType; amount: string; description: string; category: string }> | undefined
  >(undefined);
  const [searchOpen, setSearchOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [locked, setLocked] = useState(false);
  const [avatarErr, setAvatarErr] = useState(false);
  const [toast, setToast] = useState<string>('');
  const lastActivityRef = useRef(Date.now());

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((prev) => (prev === msg ? '' : prev)), 3200);
  }, []);

  const refresh = useCallback(async () => {
    try {
      const snap = await loadAllData();
      setData(snap);
      return snap;
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Erreur d’accès à la base locale IndexedDB.');
      return null;
    }
  }, []);

  useEffect(() => {
    void refresh().then((snap) => {
      if (snap?.settings.security.pinEnabled) {
        setLocked(true);
      }
      if (snap?.settings.startScreen) {
        setView(snap.settings.startScreen as NavKey);
      }
    });
  }, [refresh]);

  // Sync Tailwind v4 .dark class and glass preference on <html>
  useEffect(() => {
    if (!data) return;
    const root = document.documentElement;
    if (data.settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    if (data.settings.glassEffects) {
      root.classList.remove('lk-no-blur');
    } else {
      root.classList.add('lk-no-blur');
    }
    root.lang = data.settings.language;
  }, [data?.settings.theme, data?.settings.glassEffects, data?.settings.language]);

  // Ctrl+K / Cmd+K universal search shortcut
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Auto-lock inactivity monitor
  useEffect(() => {
    if (!data?.settings.security.pinEnabled || !data.settings.security.autoLockMinutes || locked) return;
    const bump = () => {
      lastActivityRef.current = Date.now();
    };
    window.addEventListener('pointerdown', bump);
    window.addEventListener('keydown', bump);
    const id = window.setInterval(() => {
      const elapsedMin = (Date.now() - lastActivityRef.current) / 60000;
      if (elapsedMin >= data.settings.security.autoLockMinutes) {
        setLocked(true);
      }
    }, 15000);
    return () => {
      window.removeEventListener('pointerdown', bump);
      window.removeEventListener('keydown', bump);
      window.clearInterval(id);
    };
  }, [data?.settings.security.pinEnabled, data?.settings.security.autoLockMinutes, locked]);

  const updateSettings = useCallback(
    async (patch: Partial<AppSettings>) => {
      if (!data) return;
      const merged: AppSettings = {
        ...data.settings,
        ...patch,
        modules: patch.modules ? { ...data.settings.modules, ...patch.modules } : data.settings.modules,
        security: patch.security ? { ...data.settings.security, ...patch.security } : data.settings.security,
        updatedAt: new Date().toISOString(),
      };
      await db.settings.put(merged);
      setData((prev) => (prev ? { ...prev, settings: merged } : prev));
    },
    [data]
  );

  const navItems = useMemo(() => {
    if (!data) return [];
    const m = data.settings.modules;
    const lang = data.settings.language;
    const all: { key: NavKey; label: string; icon: React.ComponentType<{ className?: string }>; enabled: boolean }[] = [
      { key: 'dashboard', label: t(lang, 'dashboard'), icon: LayoutDashboard, enabled: true },
      { key: 'ledger', label: t(lang, 'ledger'), icon: BookOpen, enabled: true },
      { key: 'accounts', label: t(lang, 'accounts'), icon: Wallet, enabled: true },
      { key: 'debts', label: t(lang, 'debts'), icon: HandCoins, enabled: m.debts },
      { key: 'planning', label: t(lang, 'planning'), icon: PiggyBank, enabled: m.budgets || m.savings || m.subscriptions },
      { key: 'business', label: t(lang, 'business'), icon: Store, enabled: m.business },
      { key: 'pricebook', label: t(lang, 'pricebook'), icon: Tag, enabled: m.pricebook },
      { key: 'documents', label: t(lang, 'documents'), icon: FileText, enabled: m.documents },
      { key: 'calendar', label: t(lang, 'calendar'), icon: Calendar, enabled: m.calendar },
      { key: 'reports', label: t(lang, 'reports'), icon: BarChart3, enabled: m.closings },
      { key: 'assistant', label: t(lang, 'assistant'), icon: MessageSquareText, enabled: m.assistant },
      { key: 'settings', label: t(lang, 'settings'), icon: Settings, enabled: true },
    ];
    return all.filter((i) => i.enabled);
  }, [data]);

  if (loadError) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-slate-100 dark:bg-slate-950">
        <div className="lk-glass-strong rounded-2xl max-w-md w-full p-6 text-center">
          <h1 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            Erreur de stockage local
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-2">{loadError}</p>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#eef2f7] dark:bg-[#070c16]">
        <div className="text-center space-y-3">
          <div className="flex justify-center">
            <BrandMark />
          </div>
          <p className="text-xs text-slate-500">Chargement de la base locale…</p>
        </div>
      </div>
    );
  }

  if (locked && data.settings.security.pinEnabled) {
    return (
      <LockScreen
        security={data.settings.security}
        onUnlock={() => {
          setLocked(false);
          void updateSettings({
            security: { ...data.settings.security, failedAttempts: 0, lockedUntil: undefined },
          });
        }}
        onFailedAttempt={async (attempts, lockedUntil) => {
          await updateSettings({
            security: { ...data.settings.security, failedAttempts: attempts, lockedUntil },
          });
          await logAudit('security', 'Échec déverrouillage PIN', `Tentatives : ${attempts}${lockedUntil ? ' (temporisation activée)' : ''}`);
        }}
      />
    );
  }

  const masked = data.settings.security.privacyMode;
  const isDark = data.settings.theme === 'dark';

  // Mutations backed directly by IndexedDB + audit log
  const handleSaveLedgerEntry = async (entry: LedgerEntry) => {
    await db.ledgerEntries.put(entry);
    await logAudit('ledger', 'Nouvelle opération', `${entry.description} (${entry.status})`, entry.workspaceId);
    await refresh();
    showToast('Opération enregistrée dans le Grand Livre.');
  };

  const handleConfirmEntry = async (entry: LedgerEntry) => {
    const nowIso = new Date().toISOString();
    await db.ledgerEntries.put({
      ...entry,
      status: 'confirmed',
      updatedAt: nowIso,
      history: [...entry.history, { at: nowIso, action: 'confirmed', note: 'Validation manuelle' }],
    });
    await logAudit('ledger', 'Opération confirmée', entry.description, entry.workspaceId);
    await refresh();
    showToast('Opération confirmée — soldes mis à jour.');
  };

  const handleCancelEntry = async (entry: LedgerEntry, reason: string) => {
    const nowIso = new Date().toISOString();
    await db.ledgerEntries.put({
      ...entry,
      status: 'cancelled',
      updatedAt: nowIso,
      history: [...entry.history, { at: nowIso, action: 'cancelled', note: reason }],
    });
    await logAudit('ledger', 'Annulation traçable', `${entry.description} — ${reason}`, entry.workspaceId);
    await refresh();
    showToast('Opération annulée de manière traçable.');
  };

  const handleCreateAccount = async (account: Account) => {
    await db.accounts.put(account);
    await logAudit('ledger', 'Création compte', `${account.name} (${account.currency})`, account.workspaceId);
    await refresh();
    showToast('Compte créé.');
  };

  const handleToggleArchiveAccount = async (account: Account) => {
    await db.accounts.put({ ...account, archived: !account.archived });
    await refresh();
    showToast(account.archived ? 'Compte restauré.' : 'Compte archivé.');
  };

  const handleReconcile = async (account: Account, _actualMinor: number, diffEntry?: LedgerEntry) => {
    const nowIso = new Date().toISOString();
    await db.accounts.put({ ...account, lastReconciledAt: nowIso });
    if (diffEntry) await db.ledgerEntries.put(diffEntry);
    await logAudit('ledger', 'Rapprochement physique', account.name, account.workspaceId);
    await refresh();
    showToast(diffEntry ? 'Rapprochement validé avec ajustement traçable.' : 'Solde parfaitement concordant.');
  };

  const handleCreateDebt = async (debt: DebtRecord, entry?: LedgerEntry) => {
    await db.debts.put(debt);
    if (entry) await db.ledgerEntries.put(entry);
    await logAudit('debt', 'Nouveau dossier dette/créance', `${debt.counterpartyName} — ${debt.title}`, debt.workspaceId);
    await refresh();
    showToast('Dossier enregistré.');
  };

  const handleAddTranche = async (debt: DebtRecord, tranche: DebtTranche, entry?: LedgerEntry) => {
    await db.debts.put({
      ...debt,
      tranches: [...debt.tranches, tranche],
      updatedAt: new Date().toISOString(),
    });
    if (entry) await db.ledgerEntries.put(entry);
    await logAudit('debt', 'Ajout tranche capital', `${debt.counterpartyName} (${tranche.date})`, debt.workspaceId);
    await refresh();
    showToast('Nouvelle tranche ajoutée sans calcul rétroactif.');
  };

  const handleRecordDebtPayment = async (debt: DebtRecord, payment: DebtPayment, entry: LedgerEntry) => {
    const updatedDebt: DebtRecord = {
      ...debt,
      payments: [...debt.payments, payment],
      updatedAt: new Date().toISOString(),
    };
    const pos = computeDebtPosition(updatedDebt);
    if (pos.totalDueRemainingMinor === 0) updatedDebt.status = 'settled';
    await db.debts.put(updatedDebt);
    await db.ledgerEntries.put(entry);
    await logAudit('debt', 'Remboursement enregistré', `${debt.counterpartyName}`, debt.workspaceId);
    await refresh();
    showToast('Remboursement ventilé (capital / intérêt / frais).');
  };

  const handleContributeGoal = async (goal: SavingsGoal, amountMinor: number) => {
    await db.savingsGoals.put({ ...goal, reservedMinor: goal.reservedMinor + amountMinor });
    await logAudit('ledger', 'Réservation épargne', goal.name, goal.workspaceId);
    await refresh();
    showToast('Épargne réservée mise à jour (sans double comptage).');
  };

  const handleAddSale = async (sale: CommercialSale, paymentEntry?: LedgerEntry) => {
    await db.sales.put(sale);
    if (paymentEntry) await db.ledgerEntries.put(paymentEntry);
    await logAudit('business', 'Nouvelle vente', `${sale.number} — ${sale.clientName}`, sale.workspaceId);
    await refresh();
    showToast('Vente enregistrée.');
  };

  const handleConvertQuote = async (quote: QuoteOrInvoice) => {
    const nowIso = new Date().toISOString();
    const inv: QuoteOrInvoice = {
      ...quote,
      id: generateId('inv'),
      kind: 'invoice',
      number: `FAC-${new Date().getFullYear()}-${String(data.quotesInvoices.length + 1).padStart(3, '0')}`,
      status: 'sent',
      convertedFromQuoteId: quote.id,
      date: nowIso.slice(0, 10),
      createdAt: nowIso,
    };
    await db.quotesInvoices.put({ ...quote, status: 'converted' });
    await db.quotesInvoices.put(inv);
    await logAudit('business', 'Conversion devis en facture', `${quote.number} → ${inv.number}`, quote.workspaceId);
    await refresh();
    showToast(`Devis converti en facture ${inv.number}.`);
  };

  const handleAddDocument = async (meta: DocumentMetadata, blob: Blob) => {
    await db.transaction('rw', [db.documentsMeta, db.documentBlobs], async () => {
      await db.documentsMeta.put(meta);
      await db.documentBlobs.put({ id: meta.id, blob });
    });
    await logAudit('ledger', 'Ajout document', meta.title, meta.workspaceId);
    await refresh();
    showToast('Document sauvegardé hors ligne.');
  };

  const handleCreateClosing = async (closing: FinancialClosing) => {
    await db.closings.put(closing);
    await logAudit('closing', 'Clôture financière', `${closing.periodType} — ${closing.periodLabel}`, closing.workspaceId);
    await refresh();
    showToast('Période clôturée avec trace d’audit.');
  };

  const handleReopenClosing = async (closing: FinancialClosing, reason: string) => {
    await db.closings.put({
      ...closing,
      status: 'reopened',
      reopenedAt: new Date().toISOString(),
      reopenReason: reason,
    });
    await logAudit('closing', 'Réouverture contrôlée', `${closing.periodLabel} — ${reason}`, closing.workspaceId);
    await refresh();
    showToast('Période réouverte.');
  };

  const renderView = () => {
    switch (view) {
      case 'dashboard':
        return (
          <DashboardView
            data={data}
            masked={masked}
            onQuickAdd={() => {
              setQuickDraft(undefined);
              setQuickOpen(true);
            }}
            onNavigate={(v) => setView(v as NavKey)}
            onUpdateWidgets={async (widgets: DashboardWidgetConfig[]) => updateSettings({ widgets })}
          />
        );
      case 'ledger':
        return (
          <LedgerView
            data={data}
            masked={masked}
            onQuickAdd={() => {
              setQuickDraft(undefined);
              setQuickOpen(true);
            }}
            onConfirmEntry={handleConfirmEntry}
            onCancelEntry={handleCancelEntry}
          />
        );
      case 'accounts':
        return (
          <AccountsView
            data={data}
            masked={masked}
            onCreateAccount={handleCreateAccount}
            onToggleArchive={handleToggleArchiveAccount}
            onReconcile={handleReconcile}
          />
        );
      case 'debts':
        return (
          <DebtsView
            data={data}
            masked={masked}
            onCreateDebt={handleCreateDebt}
            onAddTranche={handleAddTranche}
            onRecordPayment={handleRecordDebtPayment}
          />
        );
      case 'planning':
        return (
          <PlanningView
            data={data}
            masked={masked}
            onAddBudget={async (b: Budget) => {
              await db.budgets.put(b);
              await refresh();
              showToast('Budget créé.');
            }}
            onAddGoal={async (g: SavingsGoal) => {
              await db.savingsGoals.put(g);
              await refresh();
              showToast('Objectif d’épargne créé.');
            }}
            onContributeGoal={handleContributeGoal}
            onAddSubscription={async (s: SubscriptionItem) => {
              await db.subscriptions.put(s);
              await refresh();
              showToast('Abonnement ajouté.');
            }}
            onToggleSubStatus={async (s: SubscriptionItem, status: SubscriptionItem['status']) => {
              await db.subscriptions.put({ ...s, status });
              await refresh();
            }}
            onAddObjective={async (o: FinancialObjective) => {
              await db.objectives.put(o);
              await refresh();
              showToast('Objectif enregistré.');
            }}
          />
        );
      case 'business':
        return (
          <BusinessView
            data={data}
            masked={masked}
            onAddSale={handleAddSale}
            onAddClient={async (c: ClientRecord) => {
              await db.clients.put(c);
              await refresh();
              showToast('Client ajouté.');
            }}
            onAddSupplier={async (s: SupplierRecord) => {
              await db.suppliers.put(s);
              await refresh();
              showToast('Fournisseur ajouté.');
            }}
            onAddCatalogItem={async (item: CatalogItem) => {
              await db.catalog.put(item);
              await refresh();
              showToast('Article ajouté au catalogue.');
            }}
            onAddQuoteOrInvoice={async (doc: QuoteOrInvoice) => {
              await db.quotesInvoices.put(doc);
              await refresh();
              showToast('Devis créé.');
            }}
            onConvertQuoteToInvoice={handleConvertQuote}
          />
        );
      case 'pricebook':
        return (
          <PriceBookView
            data={data}
            masked={masked}
            onAddReference={async (ref: PriceReference) => {
              await db.priceBook.put(ref);
              await refresh();
              showToast('Référence ajoutée au barème.');
            }}
            onAddObservation={async (ref: PriceReference, obs: PriceObservation) => {
              await db.priceBook.put({ ...ref, observations: [...ref.observations, obs] });
              await refresh();
              showToast('Relevé ajouté à l’historique.');
            }}
          />
        );
      case 'documents':
        return <DocumentsView data={data} onAddDocument={handleAddDocument} />;
      case 'calendar':
        return (
          <CalendarView
            data={data}
            masked={masked}
            onAddEvent={async (ev: CalendarEventItem) => {
              await db.calendarEvents.put(ev);
              await refresh();
              showToast('Échéance planifiée.');
            }}
            onUpdateStatus={async (ev: CalendarEventItem, status: CalendarEventItem['status']) => {
              await db.calendarEvents.put({ ...ev, status });
              await refresh();
            }}
          />
        );
      case 'reports':
        return (
          <ReportsClosingsView
            data={data}
            masked={masked}
            onCreateClosing={handleCreateClosing}
            onReopenClosing={handleReopenClosing}
            onDataChanged={async () => {
              await refresh();
            }}
          />
        );
      case 'assistant':
        return (
          <AssistantSimulatorView
            data={data}
            masked={masked}
            onProposeEntry={(draft) => {
              setQuickDraft(draft);
              setQuickOpen(true);
            }}
          />
        );
      case 'settings':
        return (
          <SettingsView
            data={data}
            onUpdateSettings={updateSettings}
            onAddWorkspace={async (ws: Workspace) => {
              await db.workspaces.put(ws);
              await refresh();
              showToast(`Espace « ${ws.name} » créé.`);
            }}
            onAddCurrency={async (cur: CurrencyDefinition) => {
              await db.currencies.put(cur);
              await refresh();
              showToast(`Devise ${cur.code} ajoutée.`);
            }}
            onAddRate={async (rate: ExchangeRateRecord) => {
              await db.exchangeRates.put(rate);
              await refresh();
              showToast('Taux manuel enregistré.');
            }}
            onLockNow={() => setLocked(true)}
            onRefreshAll={async () => {
              await refresh();
            }}
          />
        );
    }
  };

  return (
    <div className="min-h-screen relative flex flex-col lg:flex-row overflow-x-clip">
      {/* Subtle LK Liquid Glass atmospheric backdrop */}
      <div
        aria-hidden="true"
        className="fixed inset-0 -z-10 bg-cover bg-center bg-no-repeat pointer-events-none"
        style={{
          backgroundImage: `url(${isDark ? DARK_BACKDROP : LIGHT_BACKDROP})`,
          opacity: isDark ? 0.58 : 0.45,
        }}
      />
      <div
        aria-hidden="true"
        className="fixed inset-0 -z-10 bg-gradient-to-br from-[#f3f6fa]/85 via-[#edf2f8]/72 to-[#e6edf6]/82 dark:from-[#070c16]/88 dark:via-[#0b1323]/76 dark:to-[#070c16]/88 pointer-events-none"
      />

      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen lk-glass border-r border-slate-900/10 dark:border-white/10 p-4">
        <div className="px-1.5 mb-5 flex items-center justify-between">
          <BrandMark />
        </div>

        {/* Workspace Switcher */}
        <div className="mb-5">
          <label htmlFor="lk-workspace-select" className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 px-1 mb-1">
            Espace actif
          </label>
          <select
            id="lk-workspace-select"
            value={data.settings.activeWorkspaceId}
            onChange={(e) => void updateSettings({ activeWorkspaceId: e.target.value })}
            className="w-full rounded-xl border border-slate-900/10 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 text-xs font-medium text-slate-900 dark:text-slate-100"
          >
            <option value="consolidated">{t(data.settings.language, 'consolidated')}</option>
            {data.workspaces.map((ws) => (
              <option key={ws.id} value={ws.id}>
                {ws.name}
              </option>
            ))}
          </select>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto space-y-0.5 pr-1" aria-label="Navigation principale">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = view === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setView(item.key)}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-[13px] font-medium transition cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-blue-700 text-white shadow-sm'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.07]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Bottom User Profile & Quick Actions */}
        <div className="pt-4 mt-3 border-t border-slate-900/10 dark:border-white/10 space-y-3">
          <div className="flex items-center gap-2.5 px-1">
            {!avatarErr ? (
              <img
                src={USER_AVATAR}
                alt={data.settings.displayName}
                referrerPolicy="no-referrer"
                onError={() => setAvatarErr(true)}
                className="h-8 w-8 rounded-full object-cover ring-1 ring-slate-900/10 dark:ring-white/15 shrink-0"
              />
            ) : (
              <div className="h-8 w-8 rounded-full bg-slate-800 text-white text-xs font-semibold flex items-center justify-center shrink-0">
                LK
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                {data.settings.displayName}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">Stockage local</p>
            </div>
            <button
              type="button"
              aria-label={t(data.settings.language, 'helpGuide')}
              onClick={() => setHelpOpen(true)}
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-900/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <HelpCircle className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Compact Top Bar */}
        <header className="no-print sticky top-0 z-30 h-14 lk-glass border-b border-slate-900/10 dark:border-white/10 px-4 lg:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              aria-label="Ouvrir le menu"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-1 rounded-xl hover:bg-slate-900/5 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="lg:hidden">
              <BrandMark compact />
            </div>
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="hidden sm:inline-flex items-center gap-2 rounded-xl border border-slate-900/10 dark:border-white/15 bg-white/60 dark:bg-slate-900/60 px-3 py-1.5 text-xs text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition cursor-pointer whitespace-nowrap"
            >
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Rechercher… (Ctrl+K)</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              aria-label="Recherche universelle"
              onClick={() => setSearchOpen(true)}
              className="sm:hidden p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <Search className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label={masked ? 'Afficher les montants' : 'Masquer les montants'}
              title={masked ? 'Afficher les montants' : 'Mode confidentialité'}
              onClick={() =>
                void updateSettings({
                  security: { ...data.settings.security, privacyMode: !masked },
                })
              }
              className="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/10 cursor-pointer"
            >
              {masked ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
            <button
              type="button"
              aria-label={isDark ? 'Passer en mode clair' : 'Passer en mode sombre'}
              onClick={() => void updateSettings({ theme: isDark ? 'light' : 'dark' })}
              className="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/10 cursor-pointer"
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            {data.settings.security.pinEnabled && (
              <button
                type="button"
                aria-label="Verrouiller LK Manage"
                onClick={() => setLocked(true)}
                className="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/10 cursor-pointer"
              >
                <Lock className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setQuickDraft(undefined);
                setQuickOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 hover:bg-blue-800 px-3 py-2 text-xs font-semibold text-white transition whitespace-nowrap cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{t(data.settings.language, 'quickAdd')}</span>
            </button>
          </div>
        </header>

        {/* Scrollable Viewport */}
        <main className="flex-1 px-4 lg:px-8 py-6 pb-24 lg:pb-10 max-w-[1380px] w-full mx-auto">
          {renderView()}
        </main>
      </div>

      {/* Mobile Bottom Tab Navigation (compact <= 64px for 15% cap) */}
      <nav
        aria-label="Navigation mobile"
        className="no-print lg:hidden fixed bottom-0 left-0 right-0 z-30 h-16 pb-safe lk-glass-strong border-t border-slate-900/10 dark:border-white/10 grid grid-cols-5 items-center"
      >
        {(
          [
            ['dashboard', 'Accueil', LayoutDashboard],
            ['ledger', 'Livre', BookOpen],
            ['debts', 'Dettes', HandCoins],
            ['business', 'Pro', Store],
            ['assistant', 'LK AI', MessageSquareText],
          ] as [NavKey, string, React.ComponentType<{ className?: string }>][]
        ).map(([k, lbl, Icon]) => {
          const active = view === k;
          return (
            <button
              key={k}
              type="button"
              onClick={() => setView(k)}
              className={`flex flex-col items-center justify-center h-full gap-0.5 cursor-pointer ${
                active ? 'text-blue-700 dark:text-blue-400' : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="h-5 w-5" aria-hidden="true" />
              <span className="text-[10px] font-medium whitespace-nowrap">{lbl}</span>
            </button>
          );
        })}
      </nav>

      {/* Mobile Slide-Over Drawer */}
      {mobileMenuOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-sm flex"
          role="dialog"
          aria-modal="true"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="w-72 max-w-[85vw] h-full lk-glass-strong p-4 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <BrandMark />
              <button
                type="button"
                aria-label="Fermer le menu"
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 rounded-lg text-slate-500 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <select
              aria-label="Choisir l’espace actif"
              value={data.settings.activeWorkspaceId}
              onChange={(e) => void updateSettings({ activeWorkspaceId: e.target.value })}
              className="mb-4 w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-xs font-medium"
            >
              <option value="consolidated">{t(data.settings.language, 'consolidated')}</option>
              {data.workspaces.map((ws) => (
                <option key={ws.id} value={ws.id}>
                  {ws.name}
                </option>
              ))}
            </select>
            <nav className="flex-1 overflow-y-auto space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = view === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      setView(item.key);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium cursor-pointer ${
                      active ? 'bg-blue-700 text-white' : 'text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <button
              type="button"
              onClick={() => {
                setHelpOpen(true);
                setMobileMenuOpen(false);
              }}
              className="mt-3 flex items-center gap-2 px-3 py-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              <HelpCircle className="h-4 w-4" /> Guide & glossaire
            </button>
          </div>
        </div>
      )}

      {/* Modals & Helpers */}
      <QuickEntryModal
        open={quickOpen}
        onClose={() => setQuickOpen(false)}
        workspaces={data.workspaces}
        activeWorkspaceId={data.settings.activeWorkspaceId}
        accounts={data.accounts}
        categories={data.categories}
        currencies={data.currencies}
        priceBook={data.priceBook}
        initialDraft={quickDraft}
        onSave={handleSaveLedgerEntry}
      />

      <UniversalSearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        data={data}
        masked={masked}
        onNavigate={(v) => setView(v as NavKey)}
      />

      <HelpGlossaryModal open={helpOpen} onClose={() => setHelpOpen(false)} />

      <OfflineBanner />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed bottom-20 lg:bottom-5 right-4 z-50 lk-glass-strong rounded-xl px-4 py-2.5 text-xs font-medium text-slate-900 dark:text-white"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
