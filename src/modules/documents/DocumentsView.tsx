import React, { useMemo, useState } from 'react';
import { FileText, Upload, Download, Eye, X, Search } from 'lucide-react';
import type { DocumentMetadata } from '../../core/types';
import { db, type SnapshotData } from '../../core/storage/db';
import { filterByWorkspace, generateId } from '../../core/ledger/ledger';
import { triggerDownload } from '../../core/backup/backup';
import { GlassPanel, SectionHeader } from '../../ui/components/GlassPanel';

interface DocumentsViewProps {
  data: SnapshotData;
  onAddDocument: (meta: DocumentMetadata, blob: Blob) => Promise<void>;
}

const DOC_TYPE_LABELS: Record<DocumentMetadata['docType'], string> = {
  receipt: 'Reçu',
  invoice: 'Facture',
  contract: 'Contrat',
  proof: 'Justificatif',
  other: 'Autre',
};

export const DocumentsView: React.FC<DocumentsViewProps> = ({ data, onAddDocument }) => {
  const [search, setSearch] = useState('');
  const [folder, setFolder] = useState('Tous');
  const [docType, setDocType] = useState<DocumentMetadata['docType']>('receipt');
  const [title, setTitle] = useState('');
  const [tags, setTags] = useState('');
  const [receiptNumber, setReceiptNumber] = useState('');
  const [uploadFolder, setUploadFolder] = useState('Reçus');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewMeta, setPreviewMeta] = useState<DocumentMetadata | null>(null);

  const defaultWs =
    data.settings.activeWorkspaceId === 'consolidated' ? data.workspaces[0]?.id ?? 'ws_personal' : data.settings.activeWorkspaceId;

  const docs = useMemo(() => {
    const base = filterByWorkspace(data.documentsMeta, data.settings.activeWorkspaceId);
    const q = search.trim().toLowerCase();
    return base.filter((d) => {
      if (folder !== 'Tous' && d.folder !== folder) return false;
      if (q) {
        return (
          d.title.toLowerCase().includes(q) ||
          d.fileName.toLowerCase().includes(q) ||
          d.tags.some((t) => t.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [data.documentsMeta, data.settings.activeWorkspaceId, folder, search]);

  const folders = useMemo(() => {
    const set = new Set(['Tous', 'Reçus', 'Factures', 'Contrats', 'Justificatifs']);
    data.documentsMeta.forEach((d) => set.add(d.folder));
    return Array.from(set);
  }, [data.documentsMeta]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const meta: DocumentMetadata = {
      id: generateId('doc'),
      workspaceId: defaultWs,
      title: title.trim() || file.name,
      folder: uploadFolder,
      docType,
      receiptNumber: receiptNumber.trim() || undefined,
      fileName: file.name,
      mimeType: file.type || 'application/octet-stream',
      sizeBytes: file.size,
      tags: tags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      version: 1,
      uploadedAt: new Date().toISOString(),
    };
    await onAddDocument(meta, file);
    setTitle('');
    setTags('');
    setReceiptNumber('');
    e.target.value = '';
  };

  const openPreview = async (meta: DocumentMetadata) => {
    const record = await db.documentBlobs.get(meta.id);
    if (!record) return;
    const url = URL.createObjectURL(record.blob);
    setPreviewUrl(url);
    setPreviewMeta(meta);
  };

  const closePreview = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setPreviewMeta(null);
  };

  const handleDownload = async (meta: DocumentMetadata) => {
    const record = await db.documentBlobs.get(meta.id);
    if (!record) return;
    triggerDownload(meta.fileName, record.blob, meta.mimeType);
  };

  return (
    <div>
      <SectionHeader
        title="Bibliothèque documentaire"
        subtitle="Métadonnées séparées des fichiers volumineux dans IndexedDB pour des performances durables hors ligne."
      />

      <GlassPanel className="p-5 mb-5">
        <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white mb-3">
          Ajouter un justificatif (photo, PDF, document)
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Titre du document" className="rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm" />
          <select value={docType} onChange={(e) => setDocType(e.target.value as DocumentMetadata['docType'])} className="rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm">
            {Object.entries(DOC_TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <input value={uploadFolder} onChange={(e) => setUploadFolder(e.target.value)} placeholder="Dossier" className="rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm" />
          <input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="Tags (virgule)" className="rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm" />
          <label className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium px-4 py-2 cursor-pointer transition">
            <Upload className="h-4 w-4" aria-hidden="true" />
            <span>Choisir un fichier</span>
            <input type="file" onChange={(e) => void handleFileChange(e)} className="sr-only" />
          </label>
        </div>
        <div className="mt-2.5 flex items-center gap-3">
          <input value={receiptNumber} onChange={(e) => setReceiptNumber(e.target.value)} placeholder="Numéro de reçu (facultatif)" className="rounded-lg border border-slate-900/10 dark:border-white/10 bg-white/60 dark:bg-slate-900/60 px-3 py-1.5 text-xs font-mono" />
          <span className="text-xs text-slate-500">Stockage local chiffrable via sauvegarde AES-256.</span>
        </div>
      </GlassPanel>

      <div className="flex flex-col sm:flex-row gap-3 mb-4 items-stretch sm:items-center justify-between">
        <div className="flex flex-wrap gap-1 p-1 rounded-xl lk-glass w-fit">
          {folders.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFolder(f)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer ${
                folder === f ? 'bg-blue-700 text-white' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {f}
            </button>
          ))}
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Rechercher..." className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 pl-9 pr-3 py-2 text-sm" />
        </div>
      </div>

      {docs.length === 0 ? (
        <GlassPanel className="p-10 text-center">
          <FileText className="h-8 w-8 text-slate-400 mx-auto mb-2" aria-hidden="true" />
          <p className="text-sm text-slate-600 dark:text-slate-300">Aucun document enregistré pour le moment.</p>
          <p className="text-xs text-slate-500 mt-1">Ajoutez un reçu, une facture PDF ou une photo pour la conserver hors ligne.</p>
        </GlassPanel>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {docs.map((d) => (
            <GlassPanel key={d.id} className="p-4 flex flex-col justify-between gap-3">
              <div>
                <p className="text-xs text-slate-500">
                  {DOC_TYPE_LABELS[d.docType]} · {d.folder} · {(d.sizeBytes / 1024).toFixed(1)} Ko
                </p>
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white mt-1 truncate">
                  {d.title}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 truncate">
                  {d.fileName}{d.receiptNumber ? ` · ${d.receiptNumber}` : ''}
                </p>
                {d.tags.length > 0 && (
                  <p className="text-[11px] text-slate-500 mt-1.5">{d.tags.join(' · ')}</p>
                )}
              </div>
              <div className="flex items-center gap-2 pt-2 border-t border-slate-900/10 dark:border-white/10">
                <button type="button" onClick={() => void openPreview(d)} className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer">
                  <Eye className="h-3.5 w-3.5" /> Aperçu
                </button>
                <button type="button" onClick={() => void handleDownload(d)} className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:underline cursor-pointer ml-auto">
                  <Download className="h-3.5 w-3.5" /> Télécharger
                </button>
              </div>
            </GlassPanel>
          ))}
        </div>
      )}

      {previewUrl && previewMeta && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4" role="dialog" aria-modal="true">
          <div className="lk-glass-strong rounded-2xl max-w-3xl w-full max-h-[88vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3 border-b border-slate-900/10 dark:border-white/10">
              <span className="font-display text-sm font-semibold text-slate-900 dark:text-white truncate">{previewMeta.title}</span>
              <button type="button" aria-label="Fermer l’aperçu" onClick={closePreview} className="p-1.5 rounded-lg hover:bg-slate-900/5 cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-auto p-4 flex items-center justify-center bg-slate-900/5">
              {previewMeta.mimeType.startsWith('image/') ? (
                <img src={previewUrl} alt={previewMeta.title} className="max-h-[70vh] rounded-lg object-contain" />
              ) : previewMeta.mimeType === 'application/pdf' ? (
                <iframe src={previewUrl} title={previewMeta.title} className="w-full h-[70vh] rounded-lg border-0" />
              ) : (
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  Aperçu direct indisponible pour ce format ({previewMeta.mimeType}). Utilisez le bouton Télécharger.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
