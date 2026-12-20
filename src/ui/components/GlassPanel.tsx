import React from 'react';

interface GlassPanelProps {
  children: React.ReactNode;
  className?: string;
  strong?: boolean;
}

export const GlassPanel: React.FC<GlassPanelProps> = ({ children, className = '', strong = false }) => {
  return (
    <div className={`${strong ? 'lk-glass-strong' : 'lk-glass'} rounded-2xl ${className}`}>
      {children}
    </div>
  );
};

interface SectionHeaderProps {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}

export const SectionHeader: React.FC<SectionHeaderProps> = ({ title, subtitle, action }) => (
  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-5">
    <div className="min-w-0">
      <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50 truncate">
        {title}
      </h1>
      {subtitle && (
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          {subtitle}
        </p>
      )}
    </div>
    {action && <div className="flex items-center gap-2 shrink-0 flex-wrap">{action}</div>}
  </div>
);

interface MoneyTextProps {
  text: string;
  className?: string;
}

export const MoneyText: React.FC<MoneyTextProps> = ({ text, className = '' }) => (
  <span className={`font-mono tabular-nums whitespace-nowrap ${className}`}>{text}</span>
);

export const LK_STATUS_LABELS: Record<string, { label: string; colorClass: string }> = {
  confirmed: { label: 'Confirmée', colorClass: 'text-emerald-700 dark:text-emerald-400' },
  pending: { label: 'En attente', colorClass: 'text-amber-700 dark:text-amber-400' },
  planned: { label: 'Planifiée', colorClass: 'text-sky-700 dark:text-sky-400' },
  cancelled: { label: 'Annulée', colorClass: 'text-rose-700 dark:text-rose-400 line-through' },
};

export const LK_ENTRY_TYPE_LABELS: Record<string, string> = {
  income: 'Revenu',
  expense: 'Dépense',
  transfer: 'Transfert interne',
  exchange: 'Change devise',
  loan_granted: 'Prêt accordé',
  loan_received: 'Emprunt reçu',
  repayment_in: 'Remboursement reçu',
  repayment_out: 'Remboursement versé',
  savings_allocation: 'Affectation épargne',
  savings_withdrawal: 'Retrait épargne',
  sale_payment: 'Paiement vente',
  purchase_payment: 'Paiement achat',
  adjustment: 'Ajustement',
  fee: 'Frais & commission',
};
