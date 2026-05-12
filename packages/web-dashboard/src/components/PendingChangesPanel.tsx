import type { PendingChange } from '@agent-tracer/shared';
import { getTypeDisplay, getQualityDisplay } from '@agent-tracer/shared';
import { ShieldAlert } from 'lucide-react';

interface Props {
  changes: PendingChange[];
  selectedId?: string;
  onSelect: (change: PendingChange) => void;
}

function formatRelative(timestamp: string): string {
  const diffMins = Math.floor((Date.now() - new Date(timestamp).getTime()) / 60000);
  if (diffMins >= 60) return `${Math.floor(diffMins / 60)}h ago`;
  if (diffMins >= 1) return `${diffMins}m ago`;
  return 'just now';
}

export default function PendingChangesPanel({ changes, selectedId, onSelect }: Props) {
  if (changes.length === 0) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-8 text-center">
        <div className="w-16 h-16 rounded-2xl bg-slate-800/50 flex items-center justify-center mb-4">
          <span className="text-3xl">✨</span>
        </div>
        <p className="text-sm font-medium text-slate-400">All caught up!</p>
        <p className="text-xs text-slate-500 mt-1">No pending changes to review</p>
      </div>
    );
  }

  return (
    <div className="divide-y divide-white/5">
      {changes.map((change) => {
        const analysis = change.reasoningAnalysis;
        // Only show badges if analysis exists and type is NOT 'unknown'
        const hasMeaningfulAnalysis = analysis && analysis.type && analysis.type !== 'unknown';
        const security = change.securityAnalysis;
        const hasSecurityIssues = security?.hasIssues && (security.criticalCount > 0 || security.highCount > 0);
        
        const isSelected = change.id === selectedId;
        const origLines = (change.originalContent || '').split('\n').length;
        const newLines = (change.newContent || '').split('\n').length;
        const fileName = change.file.split('/').pop() || change.file;
        
        return (
          <div
            key={change.id}
            onClick={() => onSelect(change)}
            className={`p-4 cursor-pointer transition-all duration-200 ${
              isSelected 
                ? 'bg-indigo-500/10 border-l-2 border-indigo-500' 
                : 'hover:bg-white/5 border-l-2 border-transparent'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                  {hasMeaningfulAnalysis && (
                    <>
                      <span className={`px-2 py-0.5 rounded-md text-xs font-medium ${getTypeDisplay(analysis.type).bgColor} ${getTypeDisplay(analysis.type).color}`}>
                        {getTypeDisplay(analysis.type).emoji} {getTypeDisplay(analysis.type).label}
                      </span>
                      <span className={`px-2 py-0.5 rounded-md text-xs font-medium ${getQualityDisplay(analysis.qualityLevel).bgColor} ${getQualityDisplay(analysis.qualityLevel).color}`}>
                        {getQualityDisplay(analysis.qualityLevel).emoji} {getQualityDisplay(analysis.qualityLevel).label}
                      </span>
                    </>
                  )}
                  {hasSecurityIssues && (
                    <span className="px-2 py-0.5 rounded-md text-xs font-medium bg-red-500/10 text-red-400 flex items-center gap-1">
                      <ShieldAlert size={12} />
                      {security.criticalCount > 0 ? `${security.criticalCount} Critical` : `${security.highCount} High`}
                    </span>
                  )}
                </div>
                <p className="font-mono text-sm text-slate-200 truncate">{fileName}</p>
                <p className="text-xs text-slate-500 mt-1 line-clamp-1">{change.reasoning}</p>
              </div>
              <div className="flex flex-col items-end gap-1">
                <span className="text-xs text-slate-500">{formatRelative(change.timestamp)}</span>
                <div className="flex items-center gap-1.5 text-xs">
                  <span className="text-red-400">{origLines}</span>
                  <span className="text-slate-600">→</span>
                  <span className="text-emerald-400">{newLines}</span>
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
