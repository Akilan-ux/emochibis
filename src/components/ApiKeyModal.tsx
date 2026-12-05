import React, { useState } from 'react';
import { Key, X, CheckCircle2, Sparkles } from 'lucide-react';

interface ApiKeyModalProps {
  isOpen: boolean;
  onClose: () => void;
  apiKey: string;
  onSaveKey: (key: string) => void;
  hasServerKey: boolean;
}

export const ApiKeyModal: React.FC<ApiKeyModalProps> = ({
  isOpen,
  onClose,
  apiKey,
  onSaveKey,
  hasServerKey,
}) => {
  const [draft, setDraft] = useState(apiKey);

  if (!isOpen) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveKey(draft.trim());
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/40 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-3xl bg-white border border-stone-200 shadow-2xl p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-amber-50 text-amber-700 flex items-center justify-center">
              <Key className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-serif-editorial text-lg font-medium text-stone-900">
                Gemini Connection
              </h3>
              <p className="text-xs text-stone-500">
                Live Gemini API or built-in Demo Mode
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-full text-stone-400 hover:text-stone-700 hover:bg-stone-100 transition"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {hasServerKey && !apiKey && (
          <div className="mb-4 flex items-start gap-2.5 rounded-2xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              A server-side <code>GEMINI_API_KEY</code> is active. You can still override it below if you wish.
            </span>
          </div>
        )}

        {!hasServerKey && !apiKey && (
          <div className="mb-4 flex items-start gap-2.5 rounded-2xl bg-stone-100 border border-stone-200 p-3 text-xs text-stone-700">
            <Sparkles className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
            <span>
              Currently running in <strong>Interactive Demo Mode</strong>. Add a Google Gemini API key below for live <code>gemini-3.8-flash</code> &amp; <code>gemini-3.5-flash-lite</code> Dual-Loop responses.
            </span>
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1.5">
              Google Gemini API Key (optional)
            </label>
            <input
              type="password"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="AIzaSy..."
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-stone-400"
            />
            <p className="mt-1.5 text-[11px] text-stone-500">
              Stored only in your browser&apos;s localStorage and sent via request header to the local EmoChi backend.
            </p>
          </div>

          <div className="flex items-center justify-between gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                setDraft('');
                onSaveKey('');
                onClose();
              }}
              className="px-4 py-2 rounded-xl text-xs font-medium text-stone-600 hover:bg-stone-100 transition"
            >
              Use Demo Mode
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl text-xs font-semibold bg-stone-900 text-white hover:bg-stone-800 transition"
            >
              Save Connection
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
