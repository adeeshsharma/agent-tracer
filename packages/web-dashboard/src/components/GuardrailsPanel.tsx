import type { Guardrail } from '@agent-tracer/shared';
import { useState } from 'react';
import { Copy, Check, Shield } from 'lucide-react';

interface Props {
  guardrails: Guardrail[];
}

export default function GuardrailsPanel({ guardrails }: Props) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopy = (rule: string, id: string) => {
    navigator.clipboard.writeText(rule);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  if (guardrails.length === 0) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-8 text-center">
        <div className="w-16 h-16 rounded-2xl bg-slate-800/50 flex items-center justify-center mb-4">
          <Shield size={28} className="text-slate-600" />
        </div>
        <p className="text-sm font-medium text-slate-400">No guardrails yet</p>
        <p className="text-xs text-slate-500 mt-1">Reject changes to auto-generate rules</p>
      </div>
    );
  }

  return (
    <div className="divide-y divide-white/5">
      {guardrails.map((guardrail) => {
        const isCopied = copiedId === guardrail.id;
        
        return (
          <div key={guardrail.id} className="p-4">
            <div className="flex items-start justify-between gap-3 mb-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-violet-500/10 flex items-center justify-center">
                  <Shield size={20} className="text-violet-400" />
                </div>
                <div>
                  <p className="text-xs text-slate-500">Created</p>
                  <p className="text-sm text-slate-300">
                    {new Date(guardrail.createdAt).toLocaleDateString('en-US', {
                      month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
                    })}
                  </p>
                </div>
              </div>
              <button
                onClick={() => handleCopy(guardrail.rule, guardrail.id)}
                className="p-2 rounded-lg hover:bg-white/5 text-slate-500 hover:text-white transition-colors"
                title="Copy rule"
              >
                {isCopied ? <Check size={18} className="text-emerald-400" /> : <Copy size={18} />}
              </button>
            </div>
            
            <div className="bg-slate-950/50 rounded-xl border border-white/5 p-4">
              <p className="text-xs text-slate-500 mb-2">Rule</p>
              <p className="text-sm text-slate-200 leading-relaxed whitespace-pre-wrap">{guardrail.rule}</p>
            </div>
            
            <div className="mt-3 flex items-center justify-between">
              <span className={`px-2.5 py-1 rounded-lg text-xs font-medium ${
                guardrail.active ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : 'bg-slate-500/10 text-slate-400 border border-slate-500/20'
              }`}>
                {guardrail.active ? 'Active' : 'Inactive'}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}