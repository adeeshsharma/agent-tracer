import { useState, useMemo } from 'react';
import { DiffEditor } from '@monaco-editor/react';
import { PendingChange, getTypeDisplay, getQualityDisplay, getSeverityDisplay, getCategoryDisplay } from '@agent-tracer/shared';
import { Sparkles, AlertTriangle, CheckCircle, ArrowRight, FileCode, MessageSquare, Lightbulb, Code, Package, Zap, Shield, ShieldAlert, ShieldCheck } from 'lucide-react';

interface Props {
  change: PendingChange;
  onApprove: () => void;
  onReject: (annotation?: string) => void;
}

function formatRelative(timestamp: string): string {
  const diffMins = Math.floor((Date.now() - new Date(timestamp).getTime()) / 60000);
  if (diffMins >= 60) return `${Math.floor(diffMins / 60)}h ago`;
  if (diffMins >= 1) return `${diffMins}m ago`;
  return 'just now';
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

export default function DiffViewer({ change, onApprove, onReject }: Props) {
  const [showAnnotation, setShowAnnotation] = useState(false);
  const [annotation, setAnnotation] = useState('');
  const [showFullLog, setShowFullLog] = useState(false);
  const [showSecurityDetails, setShowSecurityDetails] = useState(false);
  
  const originalContent = change.originalContent ?? '';
  const newContent = change.newContent ?? '';
  
  // Use defaults if analysis is missing
  const analysis = change.reasoningAnalysis ?? {
    type: 'unknown' as const,
    qualityLevel: 'unclear' as const,
    confidence: 0,
    keywords: [],
    impact: [],
    risks: [],
    suggestions: [],
    summary: 'No analysis available',
  };
  // Only show type/quality badges if analysis is meaningful (type is not 'unknown')
  const hasMeaningfulAnalysis = change.reasoningAnalysis && change.reasoningAnalysis.type && change.reasoningAnalysis.type !== 'unknown';
  
  const semantic = change.semanticAnalysis ?? {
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
  
  const security = change.securityAnalysis ?? {
    hasIssues: false,
    issues: [],
    criticalCount: 0,
    highCount: 0,
    overallRisk: 'info' as const,
    summary: 'No security analysis available',
  };
  
  const qualityDisplay = getQualityDisplay(analysis.qualityLevel);
  
  const language = useMemo(() => {
    const ext = change.file.split('.').pop()?.toLowerCase() || '';
    const map: Record<string, string> = { ts: 'typescript', tsx: 'typescript', js: 'javascript', json: 'json', md: 'markdown', css: 'css' };
    return map[ext] || 'plaintext';
  }, [change.file]);

  const origLines = originalContent.split('\n').length;
  const newLines = newContent.split('\n').length;
  const timeAgo = useMemo(() => formatRelative(change.timestamp), [change.timestamp]);
  const fileName = change.file.split('/').pop() || change.file;
  const isWeakReasoning = analysis.qualityLevel === 'weak' || analysis.qualityLevel === 'missing';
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
            {hasMeaningfulAnalysis && (
              <>
                <div className={`px-3 py-1.5 rounded-lg badge ${getTypeDisplay(analysis.type).bgColor} ${getTypeDisplay(analysis.type).color} border border-white/10`}>
                  <span className="mr-1.5">{getTypeDisplay(analysis.type).emoji}</span>
                  {getTypeDisplay(analysis.type).label}
                </div>
                <div className={`px-3 py-1.5 rounded-lg badge ${getQualityDisplay(analysis.qualityLevel).bgColor} ${getQualityDisplay(analysis.qualityLevel).color} border border-white/10`}>
                  <span className="mr-1.5">{getQualityDisplay(analysis.qualityLevel).emoji}</span>
                  {getQualityDisplay(analysis.qualityLevel).label}
                </div>
              </>
            )}
            <div className={`px-3 py-1.5 rounded-lg badge ${securityRiskDisplay.bgColor} ${securityRiskDisplay.color} border border-white/10 flex items-center gap-2`}>
              <SecurityIcon size={14} className={securityRiskDisplay.iconColor} />
              {securityRiskDisplay.label}
            </div>
            <div className="flex items-center gap-2">
              <FileCode size={16} className="text-slate-500" />
              <span className="font-mono text-sm text-slate-300">{fileName}</span>
            </div>
          </div>
          <div className="flex items-center gap-4 text-sm text-slate-400">
            <span className="px-3 py-1 bg-slate-800/50 rounded-lg text-xs">{language}</span>
            <span className="flex items-center gap-2">
              <span className="text-red-400 font-medium">{origLines}</span>
              <span className="text-slate-500">→</span>
              <span className="text-emerald-400 font-medium">{newLines}</span>
              <span className="text-slate-500">lines</span>
            </span>
            <span className="text-slate-500">{timeAgo}</span>
          </div>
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
                  ? `${security.criticalCount} critical security issue(s) detected`
                  : `${security.highCount} high severity security issue(s) detected`
                }
              </p>
              <p className="text-xs text-slate-400">{security.summary}</p>
            </div>
            <button 
              onClick={() => setShowSecurityDetails(!showSecurityDetails)}
              className="px-3 py-1 text-xs bg-white/5 hover:bg-white/10 rounded-lg text-slate-300 transition-colors"
            >
              {showSecurityDetails ? 'Hide details' : 'Review'}
            </button>
          </div>
        </div>
      )}

      {/* Security Details Panel */}
      {showSecurityDetails && security.hasIssues && (
        <div className="p-5 border-b border-white/5 bg-gradient-to-r from-red-950/50 to-transparent max-h-[30vh] overflow-y-auto">
          <h3 className="text-sm font-semibold text-white mb-3 flex items-center gap-2">
            <ShieldAlert size={16} className="text-red-400" />
            Security Issues Detected
          </h3>
          <div className="space-y-3">
            {security.issues.map((issue) => {
              const severityDisplay = getSeverityDisplay(issue.severity);
              const categoryDisplay = getCategoryDisplay(issue.category);
              return (
                <div key={issue.id} className={`rounded-xl p-4 border ${severityDisplay.bgColor}`}>
                  <div className="flex items-start justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <span className="text-lg">{severityDisplay.icon}</span>
                      <span className={`text-sm font-semibold ${severityDisplay.color}`}>{severityDisplay.label}</span>
                      <span className={`text-xs px-2 py-0.5 rounded ${categoryDisplay.color}`}>{categoryDisplay.icon} {categoryDisplay.label}</span>
                    </div>
                    {issue.lineStart && (
                      <span className="text-xs text-slate-500">Line {issue.lineStart}</span>
                    )}
                  </div>
                  <p className="text-sm font-medium text-white mb-1">{issue.title}</p>
                  {issue.codeSnippet && (
                    <p className="text-xs font-mono text-slate-400 bg-black/30 p-2 rounded mb-2 overflow-x-auto">{issue.codeSnippet}</p>
                  )}
                  <div className="flex items-start gap-2 text-xs">
                    <Lightbulb size={12} className="text-emerald-400 mt-0.5 flex-shrink-0" />
                    <span className="text-emerald-300">{issue.recommendation}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Analysis Panel */}
      <div className="p-5 border-b border-white/5 bg-gradient-to-r from-indigo-950/50 to-transparent overflow-y-auto max-h-[35vh]">
        <div className="flex items-start gap-4">
          {hasMeaningfulAnalysis && (
            <div className={`w-12 h-12 rounded-xl ${getTypeDisplay(analysis.type).bgColor} border border-white/10 flex items-center justify-center text-2xl`}>
              {getTypeDisplay(analysis.type).emoji}
            </div>
          )}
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
              <p className={`text-sm leading-relaxed text-slate-300 ${!showFullLog && change.reasoning.length > 200 ? 'line-clamp-3' : ''}`}>
                {change.reasoning}
              </p>
              {change.reasoning.length > 200 && (
                <button 
                  onClick={() => setShowFullLog(!showFullLog)} 
                  className="mt-2 text-xs text-indigo-400 hover:text-indigo-300 transition-colors font-medium"
                >
                  {showFullLog ? 'Show less' : 'Show more...'}
                </button>
              )}
            </div>
            
            {/* Suggestions for weak reasoning */}
            {isWeakReasoning && analysis.suggestions.length > 0 && (
              <div className="mt-4 bg-amber-500/10 rounded-xl p-4 border border-amber-500/20">
                <div className="flex items-center gap-2 mb-2">
                  <Lightbulb size={14} className="text-amber-400" />
                  <span className="text-xs font-medium text-amber-400">Suggestions for Better Reasoning</span>
                </div>
                <ul className="space-y-1">
                  {analysis.suggestions.map((suggestion, i) => (
                    <li key={i} className="text-xs text-amber-300 flex items-start gap-2">
                      <span className="mt-1">•</span>
                      {suggestion}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Summary line */}
      <div className="px-5 py-3 bg-slate-950/30 border-b border-white/5">
        <p className="text-xs text-slate-400">
          {analysis.summary}
        </p>
      </div>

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
              renderLineHighlight: 'all',
              padding: { top: 12, bottom: 12 },
            }}
          />
        </div>
      </div>

      {/* Action Buttons */}
      <div className="p-5 border-t border-white/5 glass-light">
        {showAnnotation ? (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-amber-400">
              <AlertTriangle size={16} />
              <span className="text-sm font-medium">Why is this a bad decision?</span>
            </div>
            <textarea 
              value={annotation} 
              onChange={(e) => setAnnotation(e.target.value)} 
              placeholder="Explain what went wrong..." 
              className="w-full p-4 bg-slate-950/50 border border-white/10 rounded-xl text-white text-sm placeholder-slate-500 resize-none h-28 focus:border-indigo-500/50 focus:ring-2 focus:ring-indigo-500/20" 
            />
            <div className="flex gap-3 justify-end">
              <button onClick={() => setShowAnnotation(false)} className="px-5 py-2.5 text-sm text-slate-400 hover:text-white transition-colors">Cancel</button>
              <button onClick={() => onReject(annotation || undefined)} className="px-5 py-2.5 text-sm font-medium bg-danger text-white rounded-xl hover:shadow-lg hover:shadow-red-500/25">Reject with reason</button>
            </div>
          </div>
        ) : (
          <div className="flex gap-4">
            <button onClick={onApprove} className="btn-approve flex-1 py-4 text-white font-semibold rounded-xl text-sm flex items-center justify-center gap-2">
              <CheckCircle size={18} />
              Approve Change
            </button>
            <button onClick={() => setShowAnnotation(true)} className="btn-reject flex-1 py-4 text-white font-semibold rounded-xl text-sm flex items-center justify-center gap-2">
              <AlertTriangle size={18} />
              Reject Change
            </button>
          </div>
        )}
      </div>
    </div>
  );
}