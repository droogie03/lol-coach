import { useState, useEffect, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';

interface Props {
  puuid: string;
  championName: string;
  onClose: () => void;
}

interface NoteData {
  content: string;
  updated_at: string | null;
}

function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const min = Math.floor(diff / 60000);
  if (min < 1) return 'ahora mismo';
  if (min < 60) return `hace ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `hace ${h}h`;
  return `hace ${Math.floor(h / 24)}d`;
}

export function ChampionNotesModal({ puuid, championName, onClose }: Props) {
  const qc = useQueryClient();
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['champion-notes', puuid, championName],
    queryFn: () => api.get<NoteData>(`/players/${puuid}/notes/${championName}`),
  });

  const [draft, setDraft] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (data !== undefined) setDraft(data.content);
  }, [data]);

  useEffect(() => {
    textareaRef.current?.focus();
  }, [isLoading]);

  const save = useMutation({
    mutationFn: (content: string) =>
      api.put(`/players/${puuid}/notes/${championName}`, { content }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['champion-notes', puuid, championName] });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    },
  });

  // Close on Escape
  useEffect(() => {
    function handler(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [onClose]);

  const isDirty = draft !== (data?.content ?? '');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="bg-surface border border-border rounded-xl w-full max-w-md mx-4 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <div>
            <h2 className="font-semibold">Notas — {championName}</h2>
            <p className="text-xs text-text-muted mt-0.5">
              Recordatorios personales para tus partidas con este campeón
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-text-muted hover:text-text transition-colors p-1 rounded"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Body */}
        <div className="p-5">
          {isLoading ? (
            <div className="h-32 bg-surface-2 animate-pulse rounded-lg" />
          ) : (
            <textarea
              ref={textareaRef}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={`Ej: "No overextendas en side antes de min 15. Prioriza farmear seguro si vás detrás."`}
              className="w-full h-36 bg-surface-2 border border-border rounded-lg p-3 text-sm text-text placeholder:text-text-muted/50 resize-none focus:outline-none focus:border-accent/60 transition-colors"
            />
          )}

          {/* Hint chips */}
          {!isLoading && draft === '' && (
            <div className="flex flex-wrap gap-1.5 mt-2">
              {[
                'No overextender en side',
                'Farmear seguro si detrás',
                'Priorizar objetivos tras kill',
                'Visión antes de rotar',
              ].map((hint) => (
                <button
                  key={hint}
                  onClick={() => setDraft((d) => d ? `${d}\n• ${hint}` : `• ${hint}`)}
                  className="text-xs bg-surface border border-border px-2 py-1 rounded hover:border-accent/40 transition-colors text-text-muted hover:text-text"
                >
                  + {hint}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-5 py-4 border-t border-border">
          <div className="text-xs text-text-muted">
            {data?.updated_at
              ? `Guardado ${relativeTime(data.updated_at)}`
              : 'Sin guardar aún'}
          </div>
          <div className="flex gap-2">
            <button
              onClick={onClose}
              className="px-4 py-2 rounded text-sm text-text-muted hover:text-text transition-colors"
            >
              Cerrar
            </button>
            <button
              onClick={() => save.mutate(draft)}
              disabled={save.isPending || !isDirty}
              className={`px-4 py-2 rounded text-sm font-medium transition-all disabled:opacity-50 ${
                saved
                  ? 'bg-green-600 text-white'
                  : 'bg-accent text-black hover:opacity-90'
              }`}
            >
              {save.isPending ? 'Guardando...' : saved ? '✓ Guardado' : 'Guardar'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
