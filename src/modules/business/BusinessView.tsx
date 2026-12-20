import React, { useMemo, useState } from 'react';
import { ArrowRight, Plus, Printer } from 'lucide-react';
import type {
  CatalogItem,
  ClientRecord,
  CommercialSale,
  LedgerEntry,
  QuoteOrInvoice,
  SupplierRecord,
} from '../../core/types';
import type { SnapshotData } from '../../core/storage/db';
import { computeBusinessPnLByCurrency, filterByWorkspace, generateId } from '../../core/ledger/ledger';
import { formatMoney, getCurrencyMeta, parseToMinor } from '../../core/money/money';
import { GlassPanel, SectionHeader } from '../../ui/components/GlassPanel';

interface BusinessViewProps {
  data: SnapshotData;
  masked: boolean;
  onAddSale: (sale: CommercialSale, paymentEntry?: LedgerEntry) => Promise<void>;
  onAddClient: (client: ClientRecord) => Promise<void>;
  onAddSupplier: (supplier: SupplierRecord) => Promise<void>;
  onAddCatalogItem: (item: CatalogItem) => Promise<void>;
  onAddQuoteOrInvoice: (doc: QuoteOrInvoice) => Promise<void>;
  onConvertQuoteToInvoice: (quote: QuoteOrInvoice) => Promise<void>;
}

type BizTab = 'pnl' | 'sales' | 'invoices' | 'clients' | 'suppliers' | 'catalog';

export const BusinessView: React.FC<BusinessViewProps> = ({
  data,
  masked,
  onAddSale,
  onAddClient,
  onAddSupplier,
  onAddCatalogItem,
  onAddQuoteOrInvoice,
  onConvertQuoteToInvoice,
}) => {
  const [tab, setTab] = useState<BizTab>('pnl');
  const bizWsId =
    data.workspaces.find((w) => w.id === data.settings.activeWorkspaceId && w.type === 'business')?.id ??
    data.workspaces.find((w) => w.type === 'business')?.id ??
    'ws_business';

  const wsScope = data.settings.activeWorkspaceId === 'consolidated' ? bizWsId : data.settings.activeWorkspaceId;

  const sales = useMemo(() => filterByWorkspace(data.sales, wsScope), [data.sales, wsScope]);
  const entries = useMemo(() => filterByWorkspace(data.ledgerEntries, wsScope), [data.ledgerEntries, wsScope]);
  const clients = useMemo(() => filterByWorkspace(data.clients, wsScope), [data.clients, wsScope]);
  const suppliers = useMemo(() => filterByWorkspace(data.suppliers, wsScope), [data.suppliers, wsScope]);
  const catalog = useMemo(() => filterByWorkspace(data.catalog, wsScope), [data.catalog, wsScope]);
  const docs = useMemo(() => filterByWorkspace(data.quotesInvoices, wsScope), [data.quotesInvoices, wsScope]);
  const bizAccounts = useMemo(() => data.accounts.filter((a) => a.workspaceId === bizWsId && !a.archived), [data.accounts, bizWsId]);

  const pnlMap = useMemo(() => computeBusinessPnLByCurrency(sales, entries), [sales, entries]);

  // Sale form state
  const [sClient, setSClient] = useState('');
  const [sLabel, setSLabel] = useState('');
  const [sTotal, setSTotal] = useState('');
  const [sCost, setSCost] = useState('0');
  const [sPaid, setSPaid] = useState('');
  const [sMode, setSMode] = useState<'cash' | 'credit' | 'partial'>('cash');
  const [sCur, setSCur] = useState('USD');
  const [sAcc, setSAcc] = useState(bizAccounts[0]?.id ?? '');

  // Simple forms for client/supplier/catalog/quote
  const [cName, setCName] = useState('');
  const [cPhone, setCPhone] = useState('');
  const [supName, setSupName] = useState('');
  const [supPhone, setSupPhone] = useState('');
  const [itemName, setItemName] = useState('');
  const [itemPrice, setItemPrice] = useState('');
  const [itemCost, setItemCost] = useState('');
  const [qClient, setQClient] = useState('');
  const [qLabel, setQLabel] = useState('');
  const [qTotal, setQTotal] = useState('');

  return (
    <div>
      <SectionHeader
        title="Espace commercial & facturation"
        subtitle="Ventes, devis/factures, clients, fournisseurs et résultat net (distinct de la trésorerie). Aucun module de stocks ni RH."
        action={
          <button
            type="button"
            onClick={() => window.print()}
            className="no-print inline-flex items-center gap-1.5 rounded-xl lk-glass px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            Imprimer / PDF
          </button>
        }
      />

      <div className="no-print flex flex-wrap items-center gap-1 p-1 rounded-xl lk-glass mb-5 w-fit max-w-full overflow-x-auto">
        {([
          ['pnl', 'Bénéfices & pertes'],
          ['sales', 'Ventes'],
          ['invoices', 'Devis & factures'],
          ['clients', 'Clients'],
          ['suppliers', 'Fournisseurs'],
          ['catalog', 'Catalogue'],
        ] as [BizTab, string][]).map(([k, lbl]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition whitespace-nowrap cursor-pointer ${
              tab === k ? 'bg-blue-700 text-white' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {lbl}
          </button>
        ))}
      </div>

      {tab === 'pnl' && (
        <div className="space-y-4">
          {Object.keys(pnlMap).length === 0 ? (
            <GlassPanel className="p-8 text-center text-sm text-slate-500">Aucune donnée commerciale sur cet espace.</GlassPanel>
          ) : (
            Object.values(pnlMap).map((p) => (
              <GlassPanel key={p.currency} className="p-6">
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white mb-4">
                  Compte de résultat — {p.currency}
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div>
                    <p className="text-xs text-slate-500">Chiffre d’affaires ventes</p>
                    <p className="font-mono tabular-nums text-xl font-semibold text-slate-900 dark:text-white mt-1">
                      {formatMoney(p.revenueMinor, p.currency, data.currencies, { masked })}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Bénéfice brut</p>
                    <p className="font-mono tabular-nums text-xl font-semibold text-slate-900 dark:text-white mt-1">
                      {formatMoney(p.grossProfitMinor, p.currency, data.currencies, { masked })}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Bénéfice net (après charges & frais)</p>
                    <p className={`font-mono tabular-nums text-xl font-semibold mt-1 ${p.netProfitMinor >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'}`}>
                      {formatMoney(p.netProfitMinor, p.currency, data.currencies, { signed: true, masked })}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Trésorerie réellement encaissée</p>
                    <p className="font-mono tabular-nums text-xl font-semibold text-sky-700 dark:text-sky-400 mt-1">
                      {formatMoney(p.cashCollectedMinor, p.currency, data.currencies, { masked })}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Créances clients : {formatMoney(p.creditOutstandingMinor, p.currency, data.currencies, { masked })}
                    </p>
                  </div>
                </div>
              </GlassPanel>
            ))
          )}
        </div>
      )}

      {tab === 'sales' && (
        <div className="space-y-5">
          <GlassPanel className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-900/10 dark:border-white/10 text-xs font-medium text-slate-500">
                    <th className="py-3 px-4">N°</th>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Client</th>
                    <th className="py-3 px-4">Mode</th>
                    <th className="py-3 px-4 text-right">Total</th>
                    <th className="py-3 px-4 text-right">Encaissé</th>
                    <th className="py-3 px-4 text-right">Reste dû</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-900/5 dark:divide-white/5">
                  {sales.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 px-4 text-center text-sm text-slate-500">
                        Aucune vente enregistrée pour le moment.
                      </td>
                    </tr>
                  ) : (
                    sales.map((s) => (
                      <tr key={s.id}>
                        <td className="py-3 px-4 font-mono text-xs">{s.number}</td>
                        <td className="py-3 px-4 font-mono text-xs text-slate-500">{s.date}</td>
                        <td className="py-3 px-4 font-medium text-slate-900 dark:text-slate-100">{s.clientName}</td>
                        <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400">
                          {s.paymentMode === 'cash' ? 'Comptant' : s.paymentMode === 'credit' ? 'À crédit' : 'Partiel'}
                        </td>
                        <td className="py-3 px-4 text-right font-mono">{formatMoney(s.totalMinor, s.currency, data.currencies, { masked })}</td>
                        <td className="py-3 px-4 text-right font-mono text-emerald-700 dark:text-emerald-400">{formatMoney(s.paidMinor, s.currency, data.currencies, { masked })}</td>
                        <td className="py-3 px-4 text-right font-mono text-amber-700 dark:text-amber-400">
                          {formatMoney(Math.max(0, s.totalMinor - s.paidMinor), s.currency, data.currencies, { masked })}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </GlassPanel>

          <GlassPanel className="p-5">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white mb-3">Enregistrer une vente</h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const meta = getCurrencyMeta(sCur, data.currencies);
                const totalMinor = parseToMinor(sTotal, meta.decimals);
                const costTotalMinor = parseToMinor(sCost, meta.decimals);
                const paidMinor = sMode === 'cash' ? totalMinor : sMode === 'credit' ? 0 : Math.min(totalMinor, parseToMinor(sPaid, meta.decimals));
                if (!sClient.trim() || totalMinor <= 0) return;

                const nowIso = new Date().toISOString();
                const num = `VTE-${new Date().getFullYear()}-${String(data.sales.length + 1).padStart(3, '0')}`;
                const saleId = generateId('sale');
                const targetAcc = bizAccounts.find((a) => a.id === sAcc && a.currency === sCur) ?? bizAccounts.find((a) => a.currency === sCur) ?? bizAccounts[0];

                let paymentEntry: LedgerEntry | undefined;
                if (paidMinor > 0 && targetAcc) {
                  paymentEntry = {
                    id: generateId('tx'),
                    workspaceId: bizWsId,
                    type: 'sale_payment',
                    status: 'confirmed',
                    amountMinor: paidMinor,
                    currency: sCur,
                    accountId: targetAcc.id,
                    date: nowIso.slice(0, 10),
                    category: 'Ventes & prestations',
                    description: `Encaissement vente ${num} — ${sClient.trim()}`,
                    counterparty: sClient.trim(),
                    referenceId: saleId,
                    origin: 'sale',
                    history: [{ at: nowIso, action: 'created', note: 'Créé depuis le module Ventes' }],
                    createdAt: nowIso,
                    updatedAt: nowIso,
                  };
                }

                await onAddSale(
                  {
                    id: saleId,
                    workspaceId: bizWsId,
                    number: num,
                    clientName: sClient.trim(),
                    date: nowIso.slice(0, 10),
                    currency: sCur,
                    paymentMode: sMode,
                    lines: [{ label: sLabel.trim() || 'Prestation', quantity: 1, unitPriceMinor: totalMinor, costMinor: costTotalMinor }],
                    totalMinor,
                    paidMinor,
                    costTotalMinor,
                    feeMinor: 0,
                    status: 'confirmed',
                    accountId: targetAcc?.id ?? '',
                    ledgerEntryIds: paymentEntry ? [paymentEntry.id] : [],
                    createdAt: nowIso,
                  },
                  paymentEntry
                );
                setSClient('');
                setSLabel('');
                setSTotal('');
                setSCost('0');
                setSPaid('');
              }}
              className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-3"
            >
              <input required value={sClient} onChange={(e) => setSClient(e.target.value)} placeholder="Client" className="rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm" />
              <input value={sLabel} onChange={(e) => setSLabel(e.target.value)} placeholder="Article / service" className="rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm" />
              <input required type="text" inputMode="decimal" value={sTotal} onChange={(e) => setSTotal(e.target.value)} placeholder="Total vente" className="font-mono rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm" />
              <input type="text" inputMode="decimal" value={sCost} onChange={(e) => setSCost(e.target.value)} placeholder="Coût achat" className="font-mono rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm" />
              <select value={sMode} onChange={(e) => setSMode(e.target.value as 'cash' | 'credit' | 'partial')} className="rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm">
                <option value="cash">Comptant</option>
                <option value="partial">Paiement partiel</option>
                <option value="credit">À crédit</option>
              </select>
              <button type="submit" className="rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium px-4 py-2 cursor-pointer">Enregistrer</button>
              {sMode === 'partial' && (
                <input required type="text" inputMode="decimal" value={sPaid} onChange={(e) => setSPaid(e.target.value)} placeholder="Montant encaissé" className="font-mono rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm" />
              )}
              <select value={sCur} onChange={(e) => setSCur(e.target.value)} className="rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm">
                {data.currencies.map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}
              </select>
              <select value={sAcc} onChange={(e) => setSAcc(e.target.value)} className="rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm sm:col-span-2">
                {bizAccounts.length === 0 ? (
                  <option value="">Aucune caisse pro (encaissement non lié)</option>
                ) : (
                  bizAccounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.currency})</option>)
                )}
              </select>
            </form>
          </GlassPanel>
        </div>
      )}

      {tab === 'invoices' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {docs.length === 0 ? (
              <GlassPanel className="p-8 text-center text-sm text-slate-500 md:col-span-2">
                Aucun devis ni facture enregistré pour le moment.
              </GlassPanel>
            ) : (
            docs.map((doc) => (
              <GlassPanel key={doc.id} className="p-5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs text-slate-500">
                      {doc.kind === 'quote' ? 'Devis' : 'Facture'} · {doc.number} · {doc.date}
                    </p>
                    <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white mt-0.5">{doc.clientName}</h3>
                  </div>
                  <span className="font-mono font-semibold text-base text-slate-900 dark:text-white">
                    {formatMoney(doc.totalMinor, doc.currency, data.currencies, { masked })}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-2">
                  Statut : {doc.status} · Déjà payé : {formatMoney(doc.paidMinor, doc.currency, data.currencies, { masked })}
                </p>
                {doc.kind === 'quote' && doc.status !== 'converted' && (
                  <button
                    type="button"
                    onClick={() => void onConvertQuoteToInvoice(doc)}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white px-3 py-1.5 text-xs font-medium cursor-pointer"
                  >
                    Convertir en facture <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </GlassPanel>
            ))
            )}
          </div>

          <GlassPanel className="p-5">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white mb-3">Nouveau devis</h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const totalMinor = parseToMinor(qTotal, 2);
                if (!qClient.trim() || totalMinor <= 0) return;
                const now = new Date().toISOString().slice(0, 10);
                await onAddQuoteOrInvoice({
                  id: generateId('doc'),
                  workspaceId: bizWsId,
                  kind: 'quote',
                  number: `DEV-${new Date().getFullYear()}-${String(data.quotesInvoices.length + 1).padStart(3, '0')}`,
                  clientName: qClient.trim(),
                  date: now,
                  currency: 'USD',
                  lines: [{ label: qLabel.trim() || 'Prestation', quantity: 1, unitPriceMinor: totalMinor }],
                  totalMinor,
                  paidMinor: 0,
                  status: 'draft',
                  createdAt: new Date().toISOString(),
                });
                setQClient('');
                setQLabel('');
                setQTotal('');
              }}
              className="grid grid-cols-1 sm:grid-cols-4 gap-3"
            >
              <input required value={qClient} onChange={(e) => setQClient(e.target.value)} placeholder="Client" className="rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm" />
              <input required value={qLabel} onChange={(e) => setQLabel(e.target.value)} placeholder="Objet / prestation" className="rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm" />
              <input required type="text" inputMode="decimal" value={qTotal} onChange={(e) => setQTotal(e.target.value)} placeholder="Montant USD" className="font-mono rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm" />
              <button type="submit" className="rounded-xl bg-blue-700 text-white text-sm font-medium px-4 py-2 cursor-pointer">Créer le devis</button>
            </form>
          </GlassPanel>
        </div>
      )}

      {tab === 'clients' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {clients.length === 0 ? (
              <GlassPanel className="p-8 text-center text-sm text-slate-500 md:col-span-2 lg:col-span-3">
                Aucun client enregistré pour le moment.
              </GlassPanel>
            ) : (
            clients.map((c) => {
              const clientSales = sales.filter((s) => s.clientId === c.id || s.clientName === c.name);
              const totalBought = clientSales.reduce((a, s) => a + s.totalMinor, 0);
              return (
                <GlassPanel key={c.id} className="p-5">
                  <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">{c.name}</h3>
                  <p className="text-xs text-slate-500 mt-1">{c.phone ?? '—'} · {c.address ?? ''}</p>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-3 font-mono">
                    {clientSales.length} vente(s) · Total : {formatMoney(totalBought, 'USD', data.currencies, { masked })}
                  </p>
                </GlassPanel>
              );
            })
            )}
          </div>
          <GlassPanel className="p-4">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!cName.trim()) return;
                await onAddClient({ id: generateId('cli'), workspaceId: bizWsId, name: cName.trim(), phone: cPhone.trim() || undefined, createdAt: new Date().toISOString() });
                setCName('');
                setCPhone('');
              }}
              className="flex flex-col sm:flex-row gap-3"
            >
              <input required value={cName} onChange={(e) => setCName(e.target.value)} placeholder="Nom du client" className="flex-1 rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm" />
              <input value={cPhone} onChange={(e) => setCPhone(e.target.value)} placeholder="Téléphone" className="flex-1 rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm" />
              <button type="submit" className="rounded-xl bg-blue-700 text-white text-sm font-medium px-4 py-2 cursor-pointer inline-flex items-center justify-center gap-1"><Plus className="h-4 w-4" /> Ajouter</button>
            </form>
          </GlassPanel>
        </div>
      )}

      {tab === 'suppliers' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {suppliers.length === 0 ? (
              <GlassPanel className="p-8 text-center text-sm text-slate-500 md:col-span-2 lg:col-span-3">
                Aucun fournisseur enregistré pour le moment.
              </GlassPanel>
            ) : (
            suppliers.map((s) => (
              <GlassPanel key={s.id} className="p-5">
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">{s.name}</h3>
                <p className="text-xs text-slate-500 mt-1">{s.phone ?? '—'} · {s.address ?? ''}</p>
                {s.note && <p className="text-xs text-slate-600 dark:text-slate-400 mt-2">{s.note}</p>}
              </GlassPanel>
            ))
            )}
          </div>
          <GlassPanel className="p-4">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!supName.trim()) return;
                await onAddSupplier({ id: generateId('sup'), workspaceId: bizWsId, name: supName.trim(), phone: supPhone.trim() || undefined, createdAt: new Date().toISOString() });
                setSupName('');
                setSupPhone('');
              }}
              className="flex flex-col sm:flex-row gap-3"
            >
              <input required value={supName} onChange={(e) => setSupName(e.target.value)} placeholder="Nom du fournisseur" className="flex-1 rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm" />
              <input value={supPhone} onChange={(e) => setSupPhone(e.target.value)} placeholder="Téléphone" className="flex-1 rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm" />
              <button type="submit" className="rounded-xl bg-blue-700 text-white text-sm font-medium px-4 py-2 cursor-pointer">Ajouter</button>
            </form>
          </GlassPanel>
        </div>
      )}

      {tab === 'catalog' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {catalog.length === 0 ? (
              <GlassPanel className="p-8 text-center text-sm text-slate-500 md:col-span-2 lg:col-span-3">
                Aucun article ou service enregistré dans le catalogue.
              </GlassPanel>
            ) : (
            catalog.map((item) => (
              <GlassPanel key={item.id} className="p-5">
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">{item.name}</h3>
                <p className="text-xs text-slate-500 mt-0.5">{item.category} · {item.unit}</p>
                <p className="font-mono tabular-nums text-lg font-semibold text-slate-900 dark:text-white mt-3">
                  Vente : {formatMoney(item.salePriceMinor, item.currency, data.currencies, { masked })}
                </p>
                {item.purchasePriceMinor !== undefined && (
                  <p className="font-mono tabular-nums text-xs text-slate-500 mt-0.5">
                    Achat indicatif : {formatMoney(item.purchasePriceMinor, item.currency, data.currencies, { masked })}
                  </p>
                )}
              </GlassPanel>
            ))
            )}
          </div>
          <GlassPanel className="p-4">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const salePriceMinor = parseToMinor(itemPrice, 2);
                const purchasePriceMinor = itemCost ? parseToMinor(itemCost, 2) : undefined;
                if (!itemName.trim() || salePriceMinor <= 0) return;
                await onAddCatalogItem({
                  id: generateId('cat'),
                  workspaceId: bizWsId,
                  name: itemName.trim(),
                  category: 'Services',
                  unit: 'Pièce',
                  salePriceMinor,
                  purchasePriceMinor,
                  currency: 'USD',
                  priceHistory: [{ date: new Date().toISOString().slice(0, 10), salePriceMinor, purchasePriceMinor }],
                  createdAt: new Date().toISOString(),
                });
                setItemName('');
                setItemPrice('');
                setItemCost('');
              }}
              className="grid grid-cols-1 sm:grid-cols-4 gap-3"
            >
              <input required value={itemName} onChange={(e) => setItemName(e.target.value)} placeholder="Article ou service (sans stock)" className="rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm" />
              <input required type="text" inputMode="decimal" value={itemPrice} onChange={(e) => setItemPrice(e.target.value)} placeholder="Prix de vente USD" className="font-mono rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm" />
              <input type="text" inputMode="decimal" value={itemCost} onChange={(e) => setItemCost(e.target.value)} placeholder="Prix d'achat (fac.)" className="font-mono rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm" />
              <button type="submit" className="rounded-xl bg-blue-700 text-white text-sm font-medium px-4 py-2 cursor-pointer">Ajouter</button>
            </form>
          </GlassPanel>
        </div>
      )}
    </div>
  );
};
