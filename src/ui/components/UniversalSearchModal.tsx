import React, { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import type { SnapshotData } from '../../core/storage/db';
import { formatMoney } from '../../core/money/money';

interface UniversalSearchModalProps {
  open: boolean;
  onClose: () => void;
  data: SnapshotData;
  masked: boolean;
  onNavigate: (view: string) => void;
}

export const UniversalSearchModal: React.FC<UniversalSearchModalProps> = ({
  open,
  onClose,
  data,
  masked,
  onNavigate,
}) => {
  const [query, setQuery] = useState('');

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const items: { id: string; group: string; title: string; subtitle: string; view: string }[] = [];

    for (const e of data.ledgerEntries) {
      if (
        e.description.toLowerCase().includes(q) ||
        e.category.toLowerCase().includes(q) ||
        (e.counterparty ?? '').toLowerCase().includes(q)
      ) {
        items.push({
          id: e.id,
          group: 'Grand Livre',
          title: e.description,
          subtitle: `${e.date} · ${formatMoney(e.amountMinor, e.currency, data.currencies, { masked })}`,
          view: 'ledger',
        });
      }
    }
    for (const a of data.accounts) {
      if (a.name.toLowerCase().includes(q) || (a.institution ?? '').toLowerCase().includes(q)) {
        items.push({
          id: a.id,
          group: 'Compte',
          title: a.name,
          subtitle: `${a.currency} · ${a.kind}`,
          view: 'accounts',
        });
      }
    }
    for (const d of data.debts) {
      if (d.title.toLowerCase().includes(q) || d.counterpartyName.toLowerCase().includes(q)) {
        items.push({
          id: d.id,
          group: 'Dette / Créance',
          title: `${d.title} — ${d.counterpartyName}`,
          subtitle: d.currency,
          view: 'debts',
        });
      }
    }
    for (const p of data.priceBook) {
      if (p.label.toLowerCase().includes(q) || p.domain.toLowerCase().includes(q)) {
        items.push({
          id: p.id,
          group: 'Référentiel prix',
          title: p.label,
          subtitle: `Habituel : ${formatMoney(p.usualAmountMinor, p.currency, data.currencies, { masked })}`,
          view: 'pricebook',
        });
      }
    }
    for (const c of data.clients) {
      if (c.name.toLowerCase().includes(q)) {
        items.push({
          id: c.id,
          group: 'Client',
          title: c.name,
          subtitle: c.phone ?? c.address ?? '',
          view: 'business',
        });
      }
    }
    for (const s of data.sales) {
      if (s.number.toLowerCase().includes(q) || s.clientName.toLowerCase().includes(q)) {
        items.push({
          id: s.id,
          group: 'Vente',
          title: `${s.number} — ${s.clientName}`,
          subtitle: formatMoney(s.totalMinor, s.currency, data.currencies, { masked }),
          view: 'business',
        });
      }
    }
    for (const doc of data.documentsMeta) {
      if (doc.title.toLowerCase().includes(q) || doc.tags.some((t) => t.toLowerCase().includes(q))) {
        items.push({
          id: doc.id,
          group: 'Document',
          title: doc.title,
          subtitle: `${doc.folder} · ${doc.fileName}`,
          view: 'documents',
        });
      }
    }

    return items.slice(0, 20);
  }, [query, data, masked]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-16 bg-slate-950/50 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Recherche universelle"
      onClick={onClose}
    >
      <div
        className="lk-glass-strong rounded-2xl max-w-xl w-full overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-900/10 dark:border-white/10">
          <Search className="h-4 w-4 text-slate-400 shrink-0" aria-hidden="true" />
          <label htmlFor="lk-universal-search" className="sr-only">
            Recherche universelle
          </label>
          <input
            id="lk-universal-search"
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher une opération, dette, prix (ex. Delvaux), client..."
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="button"
            aria-label="Fermer la recherche"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-900/5 dark:hover:bg-white/10 text-slate-500 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-96 overflow-y-auto p-2">
          {query.trim() === '' ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 p-4 text-center">
              Tapez au moins une lettre pour parcourir tous vos espaces et modules.
            </p>
          ) : results.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 p-4 text-center">
              Aucun résultat pour « {query} ».
            </p>
          ) : (
            <ul className="divide-y divide-slate-900/5 dark:divide-white/5">
              {results.map((r) => (
                <li key={`${r.group}-${r.id}`}>
                  <button
                    type="button"
                    onClick={() => {
                      onNavigate(r.view);
                      onClose();
                    }}
                    className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-slate-900/5 dark:hover:bg-white/10 flex items-center justify-between gap-3 transition cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {r.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {r.group} · {r.subtitle}
                      </p>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};
