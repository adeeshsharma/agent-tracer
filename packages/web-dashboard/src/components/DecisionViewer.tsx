import type { Decision } from '@agent-tracer/shared';
import { getTypeDisplay, getQualityDisplay } from '@agent-tracer/shared';
import { DiffEditor } from '@monaco-editor/react';
import { useMemo, useState } from 'react';
import { CheckCircle, XCircle, Copy, Check, Sparkles, AlertTriangle, ArrowRight, Lightbulb, MessageSquare, Code, Package, Zap, Shield, ShieldAlert, ShieldCheck } from 'lucide-react';

interface Props {
  decision: Decision;
}

function formatDate(timestamp: string): string {
  const date = new Date(timestamp);
  return date.toLocaleString('en-US', {
    month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
  });
}

const symbolIcons: Record<string, string> = {
  function: 'ƒ',
  class: '⊂',
  interface: '◎',
  type: '◈',
  variable: '×',
  constant: '≡',
  module: '◉',
  hook: '⊚',
  component: '◇',
};

export default function DecisionViewer({ decision }: Props) {
  const [copied, setCopied] = useState(false);
  const [showFullLog, setShowFullLog] = useState(false);
  
  const originalContent = decision.originalContent ?? '';
  const newContent = decision.newContent ?? '';
  
  // Use defaults if analysis is missing
  const analysis = decision.reasoningAnalysis ?? {
    type: 'unknown' as const,
    qualityLevel: 'unclear' as const,
    confidence: 0,
    keywords: [],
    impact: [],
    risks: [],
    suggestions: [],
    summary: 'No analysis available',
  };
  
  const semantic = decision.semanticAnalysis ?? {
    summary: 'No semantic analysis available',
    addedSymbols: [],
    modifiedSymbols: [],
    removedSymbols: [],
    changedImports: [],
    endpoints: [],
    relatedTests: [],
    language: 'plaintext',
    frameworks: [],
  };
  
  const security = decision.securityAnalysis ?? {
    hasIssues: false,
    issues: [],
    criticalCount: 0,
    highCount: 0,
    overallRisk: 'info' as const,
    summary: 'No security analysis available',
  };
  
  const typeDisplay = getTypeDisplay(analysis.type);
  const qualityDisplay = getQualityDisplay(analysis.qualityLevel);
  
  const language = useMemo(() => {
    const ext = decision.file.split('.').pop()?.toLowerCase() || '';
    const map: Record<string, string> = { ts: 'typescript', tsx: 'typescript', js: 'javascript', json: 'json', md: 'markdown', css: 'css' };
    return map[ext] || 'plaintext';
  }, [decision.file]);

  const handleCopy = () => {
    navigator.clipboard.writeText(decision.reasoning);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  const isGood = decision.rating === 'good';
  const displayedAddedSymbols = semantic.addedSymbols.slice(0, 5);
  const displayedRemovedSymbols = semantic.removedSymbols.slice(0, 5);
  
  // Security display
  const securityRiskDisplay = useMemo(() => {
    if (!security.hasIssues) {
      return { icon: ShieldCheck, color: 'text-emerald-400', bgColor: 'bg-emerald-500/10', label: 'Secure', iconColor: 'text-emerald-400' };
    }
    switch (security.overallRisk) {
      case 'critical': return { icon: ShieldAlert, color: 'text-red-400', bgColor: 'bg-red-500/10', label: `${security.criticalCount} Critical`, iconColor: 'text-red-400' };
      case 'high': return { icon: ShieldAlert, color: 'text-orange-400', bgColor: 'bg-orange-500/10', label: `${security.highCount} High`, iconColor: 'text-orange-400' };
      case 'medium': return { icon: ShieldAlert, color: 'text-amber-400', bgColor: 'bg-amber-500/10', label: `${security.issues.length} Medium`, iconColor: 'text-amber-400' };
      case 'low': return { icon: Shield, color: 'text-blue-400', bgColor: 'bg-blue-500/10', label: `${security.issues.length} Low`, iconColor: 'text-blue-400' };
      default: return { icon: Shield, color: 'text-slate-400', bgColor: 'bg-slate-500/10', label: 'Info', iconColor: 'text-slate-400' };
    }
  }, [security]);

  const SecurityIcon = securityRiskDisplay.icon;
  
  return (
    <div className="h-full flex flex-col">
      {/* Header */}
      <div className="p-5 border-b border-white/5 glass-light">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${
              isGood ? 'bg-emerald-500/10' : 'bg-red-500/10'
            }`}>
              {isGood ? (
                <CheckCircle size={20} className="text-emerald-400" />
              ) : (
                <XCircle size={20} className="text-red-400" />
              )}
            </div>
            <div>
              <div className="flex items-center gap-3">
                <span className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${
                  isGood ? 'bg-emerald-500/10 text-emerald-400' : 'bg-red-500/10 text-red-400'
                }`}>
                  {isGood ? 'APPROVED' : 'REJECTED'}
                </span>
                <div className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${typeDisplay.bgColor} ${typeDisplay.color}`}>
                  {typeDisplay.emoji} {typeDisplay.label}
                </div>
                <div className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${qualityDisplay.bgColor} ${qualityDisplay.color}`}>
                  {qualityDisplay.emoji} {qualityDisplay.label}
                </div>
                {/* Security Badge */}
                <div className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${securityRiskDisplay.bgColor} ${securityRiskDisplay.color} flex items-center gap-1.5`}>
                  <SecurityIcon size={12} className={securityRiskDisplay.iconColor} />
                  {securityRiskDisplay.label}
                </div>
              </div>
              <p className="font-mono text-sm text-white mt-1">{decision.file}</p>
            </div>
          </div>
          <button 
            onClick={handleCopy}
            className="p-2 rounded-lg hover:bg-white/5 text-slate-500 hover:text-white transition-colors"
            title="Copy reasoning"
          >
            {copied ? <Check size={18} className="text-emerald-400" /> : <Copy size={18} />}
          </button>
        </div>
      </div>
      
      {/* Security Warning Banner */}
      {security.hasIssues && (security.criticalCount > 0 || security.highCount > 0) && (
        <div className={`px-5 py-3 border-b border-white/5 ${
          security.criticalCount > 0 ? 'bg-red-950/30' : 'bg-orange-950/30'
        }`}>
          <div className="flex items-center gap-3">
            <ShieldAlert size={20} className={security.criticalCount > 0 ? 'text-red-400' : 'text-orange-400'} />
            <div className="flex-1">
              <p className={`text-sm font-medium ${security.criticalCount > 0 ? 'text-red-400' : 'text-orange-400'}`}>
                {security.criticalCount > 0 
                  ? `${security.criticalCount} critical security issue(s)`
                  : `${security.highCount} high severity issue(s)`
                }
              </p>
              <p className="text-xs text-slate-400">{security.summary}</p>
            </div>
          </div>
        </div>
      )}

      {/* Analysis Panel */}
      <div className="p-5 border-b border-white/5 bg-gradient-to-r from-indigo-950/50 to-transparent overflow-y-auto max-h-[40vh]">
        <div className="flex items-start gap-4">
          <div className={`w-12 h-12 rounded-xl ${typeDisplay.bgColor} border border-white/10 flex items-center justify-center text-2xl`}>
            {typeDisplay.emoji}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-3">
                <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                  <Sparkles size={16} className="text-indigo-400" />
                  AI Change Analysis
                </h3>
                <span className="px-2 py-0.5 bg-indigo-500/20 text-indigo-300 text-xs rounded-full">
                  {analysis.confidence}% confidence
                </span>
              </div>
              <span className="text-slate-500 text-xs">{formatDate(decision.timestamp)}</span>
            </div>
            
            <div className="grid grid-cols-2 gap-3 mb-4">
              <div className="bg-slate-950/50 rounded-xl p-3 border border-white/5">
                <div className="flex items-center gap-2 mb-2">
                  <CheckCircle size={14} className="text-emerald-400" />
                  <span className="text-xs font-medium text-emerald-400">Expected Impact</span>
                </div>
                <div className="space-y-1">
                  {analysis.impact.map((item, i) => (
                    <div key={i} className="flex items-center gap-2 text-xs text-slate-300">
                      <ArrowRight size={12} className="text-slate-600" />
                      {item}
                    </div>
                  ))}
                </div>
              </div>
              
              <div className="bg-slate-950/50 rounded-xl p-3 border border-white/5">
                <div className="flex items-center gap-2 mb-2">
                  <AlertTriangle size={14} className={analysis.risks.length > 0 ? 'text-amber-400' : 'text-slate-600'} />
                  <span className={`text-xs font-medium ${analysis.risks.length > 0 ? 'text-amber-400' : 'text-slate-500'}`}>
                    {analysis.risks.length > 0 ? 'Potential Risks' : 'No Risks'}
                  </span>
                </div>
                <div className="space-y-1">
                  {analysis.risks.length > 0 ? (
                    analysis.risks.map((risk, i) => (
                      <div key={i} className="flex items-center gap-2 text-xs text-amber-300">
                        <ArrowRight size={12} className="text-amber-600" />
                        {risk}
                      </div>
                    ))
                  ) : (
                    <span className="text-xs text-slate-600">Low risk change</span>
                  )}
                </div>
              </div>
            </div>
            
            {/* Semantic Analysis: Symbols */}
            {(semantic.addedSymbols.length > 0 || semantic.removedSymbols.length > 0) && (
              <div className="bg-slate-950/50 rounded-xl p-3 border border-white/5 mb-4">
                <div className="flex items-center gap-2 mb-2">
                  <Code size={14} className="text-cyan-400" />
                  <span className="text-xs font-medium text-cyan-400">Code Changes</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {semantic.addedSymbols.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mr-3">
                      {displayedAddedSymbols.map((sym, i) => (
                        <span key={i} className="px-2 py-1 bg-emerald-500/10 text-emerald-300 text-xs rounded border border-emerald-500/20 flex items-center gap-1">
                          <span className="text-emerald-500">+</span>
                          <span>{symbolIcons[sym.type] || '○'}</span>
                          <span>{sym.name}</span>
                        </span>
                      ))}
                      {semantic.addedSymbols.length > 5 && (
                        <span className="px-2 py-1 bg-slate-500/10 text-slate-400 text-xs rounded">+{semantic.addedSymbols.length - 5} more</span>
                      )}
                    </div>
                  )}
                  {semantic.removedSymbols.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {displayedRemovedSymbols.map((sym, i) => (
                        <span key={i} className="px-2 py-1 bg-red-500/10 text-red-300 text-xs rounded border border-red-500/20 flex items-center gap-1">
                          <span className="text-red-500">-</span>
                          <span>{symbolIcons[sym.type] || '○'}</span>
                          <span>{sym.name}</span>
                        </span>
                      ))}
                      {semantic.removedSymbols.length > 5 && (
                        <span className="px-2 py-1 bg-slate-500/10 text-slate-400 text-xs rounded">+{semantic.removedSymbols.length - 5} more</span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
            
            {/* Semantic Analysis: API Endpoints */}
            {semantic.endpoints.length > 0 && (
              <div className="bg-slate-950/50 rounded-xl p-3 border border-white/5 mb-4">
                <div className="flex items-center gap-2 mb-2">
                  <Zap size={14} className="text-yellow-400" />
                  <span className="text-xs font-medium text-yellow-400">API Endpoints</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {semantic.endpoints.map((ep, i) => (
                    <span key={i} className={`px-2 py-1 text-xs rounded border ${
                      ep.method === 'GET' ? 'bg-blue-500/10 text-blue-300 border-blue-500/20' :
                      ep.method === 'POST' ? 'bg-green-500/10 text-green-300 border-green-500/20' :
                      ep.method === 'PUT' ? 'bg-amber-500/10 text-amber-300 border-amber-500/20' :
                      ep.method === 'DELETE' ? 'bg-red-500/10 text-red-300 border-red-500/20' :
                      'bg-slate-500/10 text-slate-300 border-slate-500/20'
                    }`}>
                      <span className="font-bold mr-1">{ep.method}</span>
                      {ep.path}
                    </span>
                  ))}
                </div>
              </div>
            )}
            
            {/* Semantic Analysis: Imports */}
            {semantic.changedImports.length > 0 && (
              <div className="bg-slate-950/50 rounded-xl p-3 border border-white/5 mb-4">
                <div className="flex items-center gap-2 mb-2">
                  <Package size={14} className="text-orange-400" />
                  <span className="text-xs font-medium text-orange-400">Imports Changed</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {semantic.changedImports.slice(0, 6).map((imp, i) => (
                    <span key={i} className="px-2 py-1 bg-orange-500/10 text-orange-300 text-xs rounded border border-orange-500/20">
                      {imp.name}
                    </span>
                  ))}
                  {semantic.changedImports.length > 6 && (
                    <span className="px-2 py-1 bg-slate-500/10 text-slate-400 text-xs rounded">+{semantic.changedImports.length - 6} more</span>
                  )}
                </div>
              </div>
            )}
            
            {/* Keywords */}
            {analysis.keywords.length > 0 && (
              <div className="bg-slate-950/50 rounded-xl p-3 border border-white/5 mb-4">
                <div className="flex items-center gap-2 mb-2">
                  <Lightbulb size={14} className="text-violet-400" />
                  <span className="text-xs font-medium text-violet-400">Keywords</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {analysis.keywords.map((keyword, i) => (
                    <span key={i} className="px-2 py-1 bg-violet-500/10 text-violet-300 text-xs rounded-md border border-violet-500/20">
                      {keyword}
                    </span>
                  ))}
                </div>
              </div>
            )}
            
            {/* Agent Reasoning */}
            <div className="bg-slate-950/50 rounded-xl p-4 border border-white/5">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <MessageSquare size={14} className="text-slate-400" />
                  <span className="text-xs font-medium text-slate-400">Agent Reasoning</span>
                </div>
                <span className={`text-xs px-2 py-0.5 rounded ${qualityDisplay.bgColor} ${qualityDisplay.color}`}>
                  {qualityDisplay.emoji} {qualityDisplay.label}
                </span>
              </div>
              <p className={`text-sm leading-relaxed text-slate-300 ${!showFullLog && decision.reasoning.length > 200 ? 'line-clamp-3' : ''}`}>
                {decision.reasoning}
              </p>
              {decision.reasoning.length > 200 && (
                <button 
                  onClick={() => setShowFullLog(!showFullLog)} 
                  className="mt-3 text-xs text-indigo-400 hover:text-indigo-300 transition-colors font-medium"
                >
                  {showFullLog ? 'Show less' : 'Show more...'}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
      {/* Summary */}
      <div className="px-5 py-3 bg-slate-950/30 border-b border-white/5">
        <p className="text-xs text-slate-400">
          {analysis.summary}
        </p>
      </div>
      {/* Annotation (if rejected) */}
      {!isGood && decision.annotation && (
        <div className="p-5 border-b border-white/5 bg-amber-950/20">
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-lg">
              ⚠️
            </div>
            <div>
              <h4 className="text-xs font-semibold text-amber-400 uppercase tracking-wide mb-1">Rejection Reason</h4>
              <p className="text-sm text-slate-300">{decision.annotation}</p>
            </div>
          </div>
        </div>
      )}
      {/* Diff Editor */}
      <div className="flex-1 min-h-0 p-4">
        <div className="h-full rounded-xl overflow-hidden border border-white/5">
          <DiffEditor
            original={originalContent}
            modified={newContent}
            language={language}
            theme="vs-dark"
            options={{
              readOnly: true,
              renderSideBySide: true,
              minimap: { enabled: false },
              lineNumbers: 'on',
              scrollBeyondLastLine: false,
              fontSize: 13,
              wordWrap: 'on',
              automaticLayout: true,
              fontFamily: 'JetBrains Mono, monospace',
              renderLineHighlight: 'none',
              padding: { top: 12, bottom: 12 },
            }}
          />
        </div>
      </div>
    </div>
  );
}