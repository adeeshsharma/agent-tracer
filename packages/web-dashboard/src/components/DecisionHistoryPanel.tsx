import type { Decision } from '@agent-tracer/shared';
import { useState, useMemo } from 'react';
import { CheckCircle, XCircle, Clock, Copy, Check, ShieldAlert, ChevronRight, ChevronDown, Zap, Code2, GitBranch, FileCode, Layers } from 'lucide-react';
import { getTypeDisplay } from '@agent-tracer/shared';

interface Props {
  decisions: Decision[];
  selectedId?: string;
  onSelect: (decision: Decision) => void;
}

function formatTime(timestamp: string): string {
  const date = new Date(timestamp);
  return date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
}

function formatDate(timestamp: string): string {
  const date = new Date(timestamp);
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

interface DecisionCluster {
  id: string;
  decisions: Decision[];
  primaryType: string | null;
  startTime: string;
  endTime: string;
  isApproved: boolean;
}

/**
 * Groups decisions by Agent Iteration.
 * An iteration is identified by iterationId - all changes with the same iterationId belong together.
 * This represents a single user prompt and the resulting AI processing.
 */
function clusterDecisionsByIteration(decisions: Decision[]): DecisionCluster[] {
  if (decisions.length === 0) return [];

  // Group by iterationId
  const iterationGroups = new Map<string, Decision[]>();
  
  for (const decision of decisions) {
    const iterationId = decision.iterationId || 'default-iteration';
    if (!iterationGroups.has(iterationId)) {
      iterationGroups.set(iterationId, []);
    }
    iterationGroups.get(iterationId)!.push(decision);
  }

  // Convert to clusters, sort each by timestamp
  const clusters: DecisionCluster[] = [];
  
  for (const [iterationId, iterationDecisions] of iterationGroups) {
    const sorted = [...iterationDecisions].sort((a, b) => 
      new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
    );
    
    const first = sorted[0];
    const last = sorted[sorted.length - 1];
    
    clusters.push({
      id: `iteration-${iterationId}`,
      decisions: sorted,
      primaryType: first.reasoningAnalysis?.type || null,
      startTime: first.timestamp,
      endTime: last.timestamp,
      isApproved: sorted.every(d => d.rating === 'good'),
    });
  }

  // Sort clusters by most recent activity
  return clusters.sort((a, b) => 
    new Date(b.endTime).getTime() - new Date(a.endTime).getTime()
  );
}

/**
 * Renders a summary of semantic changes for a decision item
 */
function SemanticSummary({ decision }: { decision: Decision }) {
  const semantic = decision.semanticAnalysis;
  const reasoning = decision.reasoningAnalysis;
  
  // Collect all symbols (added, modified, removed)
  const allSymbols = [
    ...(semantic?.addedSymbols?.slice(0, 3) || []).map(s => ({ ...s, displayAction: '+' })),
    ...(semantic?.modifiedSymbols?.slice(0, 3) || []).map(s => ({ ...s, displayAction: '~' })),
    ...(semantic?.removedSymbols?.slice(0, 2) || []).map(s => ({ ...s, displayAction: '-' })),
  ];
  
  // Get top keywords from reasoning
  const keywords = reasoning?.keywords?.slice(0, 4) || [];
  
  // Get endpoints
  const endpoints = semantic?.endpoints?.slice(0, 3) || [];
  
  // Get frameworks
  const frameworks = semantic?.frameworks?.slice(0, 3) || [];
  
  // Check if there's anything to display
  const hasSymbols = allSymbols.length > 0;
  const hasEndpoints = endpoints.length > 0;
  const hasFrameworks = frameworks.length > 0;
  const hasKeywords = keywords.length > 0;
  const hasSemanticSummary = semantic?.summary && semantic.summary !== 'Code modifications';
  
  if (!hasSymbols && !hasEndpoints && !hasFrameworks && !hasKeywords && !hasSemanticSummary) {
    return null;
  }
  
  return (
    <div className="mt-2.5 flex flex-col gap-2">
      {/* Semantic summary text */}
      {hasSemanticSummary && (
        <p className="text-xs text-slate-400 line-clamp-1 flex items-start gap-1.5">
          <Code2 size={12} className="flex-shrink-0 mt-0.5 text-indigo-400/60" />
          <span className="leading-relaxed">{semantic.summary}</span>
        </p>
      )}
      
      {/* Symbols (functions, classes, hooks, components) */}
      {hasSymbols && (
        <div className="flex flex-wrap items-center gap-1.5">
          <Layers size={12} className="text-emerald-400/70 flex-shrink-0" />
          {allSymbols.map((symbol, i) => (
            <span
              key={`${symbol.name}-${i}`}
              className={`px-1.5 py-0.5 rounded text-xs font-mono ${
                symbol.displayAction === '+' 
                  ? 'bg-emerald-500/15 text-emerald-300' 
                  : symbol.displayAction === '-' 
                    ? 'bg-red-500/15 text-red-300'
                    : 'bg-amber-500/15 text-amber-300'
              }`}
            >
              <span className={`opacity-60 ${symbol.displayAction === '+' ? '' : symbol.displayAction === '-' ? '' : ''}`}>
                {symbol.displayAction}
              </span>
              {symbol.name}
            </span>
          ))}
        </div>
      )}
      
      {/* API Endpoints */}
      {hasEndpoints && (
        <div className="flex flex-wrap items-center gap-1.5">
          <GitBranch size={12} className="text-violet-400/70 flex-shrink-0" />
          {endpoints.map((endpoint, i) => (
            <span
              key={`${endpoint.path}-${i}`}
              className={`px-1.5 py-0.5 rounded text-xs font-mono ${
                endpoint.method === 'GET' ? 'bg-blue-500/15 text-blue-300' :
                endpoint.method === 'POST' ? 'bg-emerald-500/15 text-emerald-300' :
                endpoint.method === 'PUT' ? 'bg-amber-500/15 text-amber-300' :
                endpoint.method === 'DELETE' ? 'bg-red-500/15 text-red-300' :
                'bg-slate-500/15 text-slate-300'
              }`}
            >
              {endpoint.method} {endpoint.path}
            </span>
          ))}
        </div>
      )}
      
      {/* Keywords and frameworks */}
      {(hasKeywords || hasFrameworks) && (
        <div className="flex flex-wrap items-center gap-1.5">
          {hasKeywords && keywords.map((keyword, i) => (
            <span
              key={`kw-${i}`}
              className="px-1.5 py-0.5 rounded text-xs bg-slate-700/50 text-slate-400"
            >
              {keyword}
            </span>
          ))}
          {hasFrameworks && frameworks.map((fw, i) => (
            <span
              key={`fw-${i}`}
              className="px-1.5 py-0.5 rounded text-xs bg-indigo-500/15 text-indigo-300"
            >
              {fw}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export default function DecisionHistoryPanel({ decisions, selectedId, onSelect }: Props) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [clusterMode, setClusterMode] = useState(false);
  const [expandedClusters, setExpandedClusters] = useState<Set<string>>(new Set());

  const handleCopy = (filePath: string, id: string) => {
    navigator.clipboard.writeText(filePath);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const toggleCluster = (clusterId: string) => {
    setExpandedClusters(prev => {
      const next = new Set(prev);
      if (next.has(clusterId)) {
        next.delete(clusterId);
      } else {
        next.add(clusterId);
      }
      return next;
    });
  };

  const items = useMemo(() => clusterMode ? clusterDecisionsByIteration(decisions) : decisions, [decisions, clusterMode]);


  if (decisions.length === 0) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-8 text-center">
        <div className="w-16 h-16 rounded-2xl bg-slate-800/50 flex items-center justify-center mb-4">
          <span className="text-3xl">📋</span>
        </div>
        <p className="text-sm font-medium text-slate-400">No decisions yet</p>
        <p className="text-xs text-slate-500 mt-1">Approve or reject changes to see history</p>
      </div>
    );
  }

  const renderDecision = (decision: Decision, isNested = false) => {
    const isGood = decision.rating === 'good';
    const isSelected = decision.id === selectedId;
    const isCopied = copiedId === decision.id;
    const fileName = decision.file.split('/').pop() || decision.file;
    
    const analysis = decision.reasoningAnalysis;
    const hasMeaningfulAnalysis = analysis && analysis.type && analysis.type !== 'unknown';
    const security = decision.securityAnalysis;
    const hasSecurityIssues = security?.hasIssues && (security.criticalCount > 0 || security.highCount > 0);
    
    return (
      <div
        key={decision.id}
        onClick={(e) => {
          if (isNested) e.stopPropagation();
          onSelect(decision);
        }}
        className={`relative cursor-pointer group transition-all duration-200 ${
          isNested ? 'ml-6 mt-2' : 'pl-10'
        } ${isSelected ? 'scale-[1.02]' : 'hover:scale-[1.01]'}`}
      >
        {!isNested && (
          <div className={`absolute left-3 top-4 w-5 h-5 rounded-full flex items-center justify-center z-10 transition-all ${
            isGood 
              ? 'bg-emerald-500 shadow-[0_0_12px_rgba(16,185,129,0.5)]' 
              : 'bg-red-500 shadow-[0_0_12px_rgba(239,68,68,0.5)]'
          }`}>
            {isGood ? (
              <CheckCircle size={12} className="text-white" />
            ) : (
              <XCircle size={12} className="text-white" />
            )}
          </div>
        )}
        
        <div className={`rounded-xl p-3 transition-all duration-200 ${
          isSelected 
            ? 'bg-indigo-500/15 border border-indigo-500/30 shadow-lg shadow-indigo-500/10' 
            : 'bg-slate-800/30 border border-white/5 hover:bg-slate-800/50 hover:border-white/10'
        } ${isNested ? 'border-l-2 border-l-indigo-500/30' : ''}`}>
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              {isNested && (
                <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${
                  isGood 
                    ? 'bg-emerald-500/10 text-emerald-400' 
                    : 'bg-red-500/10 text-red-400'
                }`}>
                  {isGood ? '✓' : '✗'}
                </span>
              )}
              <span className={`px-2 py-0.5 rounded-md text-xs font-medium ${
                isGood 
                  ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' 
                  : 'bg-red-500/10 text-red-400 border border-red-500/20'
              }`}>
                {isGood ? 'Approved' : 'Rejected'}
              </span>
              {hasMeaningfulAnalysis && (
                <>
                  <span className={`px-2 py-0.5 rounded-md text-xs font-medium ${getTypeDisplay(analysis.type).bgColor} ${getTypeDisplay(analysis.type).color}`}>
                    {getTypeDisplay(analysis.type).emoji} {getTypeDisplay(analysis.type).label}
                  </span>
                </>
              )}
              {hasSecurityIssues && (
                <span className="px-2 py-0.5 rounded-md text-xs font-medium bg-red-500/10 text-red-400 flex items-center gap-1">
                  <ShieldAlert size={12} />
                </span>
              )}
              <p className="font-mono text-sm text-slate-200 truncate">{fileName}</p>
              <button
                onClick={(e) => { e.stopPropagation(); handleCopy(decision.file, decision.id); }}
                className={`p-1 rounded transition-all ${
                  isCopied 
                    ? 'bg-emerald-500/20 text-emerald-400' 
                    : 'bg-slate-700/50 text-slate-500 opacity-0 group-hover:opacity-100 hover:bg-slate-700 hover:text-slate-300'
                }`}
                title="Copy file path"
              >
                {isCopied ? <Check size={12} /> : <Copy size={12} />}
              </button>
            </div>
            <span className="text-xs text-slate-500 flex items-center gap-1 flex-shrink-0">
              <Clock size={10} />
              {formatTime(decision.timestamp)}
            </span>
          </div>
          
          {/* Additional semantic information */}
          <SemanticSummary decision={decision} />
        </div>
      </div>
    );
  };

  const renderCluster = (cluster: DecisionCluster) => {
    const isExpanded = expandedClusters.has(cluster.id);
    const isSelected = cluster.decisions.some(d => d.id === selectedId);
    const primaryType = cluster.decisions[0].reasoningAnalysis?.type;
    const typeDisplay = primaryType && primaryType !== 'unknown' ? getTypeDisplay(primaryType) : null;

    return (
      <div key={cluster.id} className="mb-3">
        <div
          onClick={() => toggleCluster(cluster.id)}
          className={`relative pl-12 cursor-pointer transition-all duration-200 ${
            isSelected ? 'scale-[1.02]' : 'hover:scale-[1.01]'
          }`}
        >
          <div className={`absolute left-3 top-4 w-5 h-5 rounded-full flex items-center justify-center z-10 transition-all ${
            cluster.isApproved 
              ? 'bg-emerald-500 shadow-[0_0_12px_rgba(16,185,129,0.5)]' 
              : 'bg-red-500 shadow-[0_0_12px_rgba(239,68,68,0.5)]'
          }`}>
            {cluster.isApproved ? (
              <CheckCircle size={12} className="text-white" />
            ) : (
              <XCircle size={12} className="text-white" />
            )}
          </div>
          
          <div className={`rounded-xl p-4 transition-all duration-200 ${
            isSelected 
              ? 'bg-indigo-500/15 border border-indigo-500/30 shadow-lg shadow-indigo-500/10' 
              : 'bg-slate-800/50 border border-white/5 hover:bg-slate-800/70 hover:border-white/10'
          }`}>
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <button className="p-1 rounded hover:bg-white/10 transition-colors">
                  {isExpanded ? (
                    <ChevronDown size={16} className="text-slate-400" />
                  ) : (
                    <ChevronRight size={16} className="text-slate-400" />
                  )}
                </button>
                <span className={`px-2 py-0.5 rounded-md text-xs font-medium ${
                  cluster.isApproved 
                    ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' 
                    : 'bg-red-500/10 text-red-400 border border-red-500/20'
                }`}>
                  {cluster.isApproved ? 'Approved' : 'Rejected'} ({cluster.decisions.length})
                </span>
                {typeDisplay && (
                  <span className={`px-2 py-0.5 rounded-md text-xs font-medium ${typeDisplay.bgColor} ${typeDisplay.color}`}>
                    {typeDisplay.emoji} {typeDisplay.label}
                  </span>
                )}
                <div className="flex items-center gap-1.5 px-2 py-0.5 bg-violet-500/10 text-violet-300 rounded-md text-xs">
                  <Zap size={12} />
                  Iteration
                </div>
              </div>
              <span className="text-xs text-slate-500 flex items-center gap-1.5 flex-shrink-0">
                <Clock size={12} />
                {formatDate(cluster.startTime)} - {formatTime(cluster.endTime)}
              </span>
            </div>
            
            {isExpanded ? (
              <div className="mt-4 space-y-2">
                <div className="flex items-center gap-2 text-xs text-slate-500 mb-2">
                  <span className="text-slate-600">▸</span>
                  {cluster.decisions.length} related changes
                </div>
                {cluster.decisions.map((d) => renderDecision(d, true))}
              </div>
            ) : (
              <div className="mt-2 flex items-center gap-2 text-xs text-slate-400">
                <span className="text-slate-600">▸</span>
                {cluster.decisions.length} files • {cluster.decisions.map(d => d.file.split('/').pop()).slice(0, 2).join(', ')}
                {cluster.decisions.length > 2 && ` +${cluster.decisions.length - 2} more`}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="p-4 flex flex-col h-full">
      <div className="flex items-center justify-between mb-4">
        <div className="text-xs text-slate-500 uppercase tracking-wider font-semibold">
          Timeline ({decisions.length})
        </div>
        <button
          onClick={() => setClusterMode(!clusterMode)}
          className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
            clusterMode 
              ? 'bg-violet-500/20 text-violet-300 border border-violet-500/30' 
              : 'bg-slate-800/50 text-slate-400 border border-white/5 hover:bg-slate-800 hover:text-slate-300'
          }`}
          title="Toggle grouping related changes"
        >
          <Zap size={14} />
          Group by iteration
        </button>
      </div>
      
      <div className="flex-1 overflow-y-auto relative">
        <div className="absolute left-5 top-4 bottom-4 w-0.5 bg-gradient-to-b from-indigo-500 via-violet-500 to-slate-700" />
        
        <div className="space-y-3">
          {clusterMode ? (
            items.map((item) => renderCluster(item as DecisionCluster))
          ) : (
            decisions.map((decision) => renderDecision(decision))
          )}
        </div>
      </div>
    </div>
  );
}