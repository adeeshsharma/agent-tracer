import { useEffect, useRef, useMemo, useCallback, useState } from 'react';
import * as d3 from 'd3';
import type { Decision } from '@agent-tracer/shared';

interface Props {
  decisions: Decision[];
  onSelectFile: (path: string) => void;
  onSelectIteration: (iterationId: string) => void;
  selectedIteration: string | null;
}

interface GraphNode {
  id: string;
  name: string;
  type: 'file' | 'iteration' | 'import';
  decisions: Decision[];
  path?: string;
  iterationId?: string;
  importSource?: string;
  size: number;
  depth: number;
  isEntryPoint: boolean;
  x?: number;
  y?: number;
  fx?: number | null;
  fy?: number | null;
}

interface GraphLink {
  source: string | GraphNode;
  target: string | GraphNode;
  type: 'modifies' | 'imports';
  importSource?: string;
}

interface FileEvolution {
  file: string;
  changes: Decision[];
  totalChanges: number;
  firstChange: string;
  lastChange: string;
}

export default function ForceDirectedGraph({ 
  decisions, 
  onSelectFile,
  onSelectIteration,
  selectedIteration 
}: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [viewMode, setViewMode] = useState<'default' | 'hierarchy'>('hierarchy');
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [showEvolution, setShowEvolution] = useState(false);

  const fileEvolution = useMemo((): FileEvolution | null => {
    if (!selectedFile) return null;
    
    const fileChanges = decisions
      .filter(d => d.file === selectedFile)
      .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
    
    if (fileChanges.length === 0) return null;
    
    return {
      file: selectedFile,
      changes: fileChanges,
      totalChanges: fileChanges.length,
      firstChange: fileChanges[0].timestamp,
      lastChange: fileChanges[fileChanges.length - 1].timestamp,
    };
  }, [selectedFile, decisions]);

  const handleNodeClick = useCallback((d: GraphNode) => {
    if (d.type === 'file' && d.path) {
      setSelectedFile(d.path);
      setShowEvolution(true);
      onSelectFile(d.path);
    } else if (d.type === 'iteration' && d.iterationId) {
      if (d.iterationId === selectedIteration) {
        onSelectIteration('');
      } else {
        onSelectIteration(d.iterationId);
      }
    }
  }, [selectedIteration, onSelectFile, onSelectIteration]);

  const graphData = useMemo(() => {
    const nodes: GraphNode[] = [];
    const links: GraphLink[] = [];
    const nodeMap = new Map<string, GraphNode>();

    const importSources = new Map<string, Set<string>>();

    for (const decision of decisions) {
      const imports = decision.semanticAnalysis?.changedImports || [];
      if (!importSources.has(decision.file)) {
        importSources.set(decision.file, new Set());
      }
      for (const imp of imports) {
        importSources.get(decision.file)!.add(imp.source);
      }
    }

    const calculateDepth = (file: string, visited: Set<string> = new Set()): number => {
      if (visited.has(file)) return 0;
      visited.add(file);
      
      const deps = importSources.get(file);
      if (!deps || deps.size === 0) return 0;
      
      let maxDepth = 0;
      for (const dep of deps) {
        if (!dep.startsWith('.')) continue;
        maxDepth = Math.max(maxDepth, calculateDepth(dep, new Set(visited)) + 1);
      }
      return maxDepth;
    };

    const entryPoints = new Set<string>();
    for (const [file, deps] of importSources) {
      const projectDeps = Array.from(deps).filter(d => d.startsWith('.'));
      if (projectDeps.length === 0) {
        entryPoints.add(file);
      }
    }

    const iterationMap = new Map<string, Decision[]>();
    for (const decision of decisions) {
      if (!iterationMap.has(decision.iterationId)) {
        iterationMap.set(decision.iterationId, []);
      }
      iterationMap.get(decision.iterationId)!.push(decision);
    }

    iterationMap.forEach((decs, iterationId) => {
      nodes.push({
        id: `iteration-${iterationId}`,
        name: `Iteration ${nodes.filter(n => n.type === 'iteration').length + 1}`,
        type: 'iteration',
        iterationId,
        decisions: decs,
        size: decs.length,
        depth: 0,
        isEntryPoint: false,
      });
      nodeMap.set(`iteration-${iterationId}`, nodes[nodes.length - 1]);
    });

    const fileSet = new Set<string>();
    for (const decision of decisions) {
      if (!fileSet.has(decision.file)) {
        fileSet.add(decision.file);
        const depth = viewMode === 'hierarchy' ? calculateDepth(decision.file) : 0;
        nodes.push({
          id: `file-${decision.file}`,
          name: decision.file.split('/').pop() || decision.file,
          type: 'file',
          path: decision.file,
          decisions: decisions.filter(d => d.file === decision.file),
          size: decisions.filter(d => d.file === decision.file).length,
          depth,
          isEntryPoint: entryPoints.has(decision.file),
        });
        nodeMap.set(`file-${decision.file}`, nodes[nodes.length - 1]);
      }
    }

    for (const decision of decisions) {
      const imports = decision.semanticAnalysis?.changedImports || [];
      for (const imp of imports) {
        if (!imp.source.startsWith('.')) continue;
        
        const importNodeId = `import-${imp.source}`;
        if (!nodeMap.has(importNodeId)) {
          nodes.push({
            id: importNodeId,
            name: imp.source.split('/').pop() || imp.source,
            type: 'import',
            importSource: imp.source,
            decisions: [],
            size: 0,
            depth: -1,
            isEntryPoint: false,
          });
          nodeMap.set(importNodeId, nodes[nodes.length - 1]);
        }
        
        links.push({
          source: decision.file,
          target: imp.source,
          type: 'imports',
          importSource: imp.source,
        });
      }
    }

    for (const decision of decisions) {
      const iterNode = nodeMap.get(`iteration-${decision.iterationId}`);
      const fileNode = nodeMap.get(`file-${decision.file}`);
      if (iterNode && fileNode) {
        links.push({
          source: iterNode.id,
          target: fileNode.id,
          type: 'modifies',
        });
      }
    }

    return { nodes, links, nodeMap, importSources };
  }, [decisions, viewMode]);

  useEffect(() => {
    if (!svgRef.current || !containerRef.current || graphData.nodes.length === 0) return;

    const container = containerRef.current;
    const width = container.clientWidth;
    const height = container.clientHeight;

    d3.select(svgRef.current).selectAll('*').remove();

    const svg = d3.select(svgRef.current as SVGSVGElement)
      .attr('width', width)
      .attr('height', height)
      .attr('viewBox', [0, 0, width, height]);

    const g = svg.append('g');
    
    const zoom = d3.zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.2, 5])
      .on('zoom', (event) => {
        g.attr('transform', event.transform);
      });
    
    svg.call(zoom);

    svg.append('defs').append('marker')
      .attr('id', 'arrow')
      .attr('viewBox', '0 -5 10 10')
      .attr('refX', 20)
      .attr('refY', 0)
      .attr('markerWidth', 6)
      .attr('markerHeight', 6)
      .attr('orient', 'auto')
      .append('path')
      .attr('fill', '#6366f1')
      .attr('d', 'M0,-5L10,0L0,5');

    const simulation = d3.forceSimulation<GraphNode>(graphData.nodes)
      .force('link', d3.forceLink<GraphNode, GraphLink>(graphData.links)
        .id(d => d.id)
        .distance((d: GraphLink) => d.type === 'modifies' ? 100 : 60))
      .force('charge', d3.forceManyBody().strength(-400))
      .force('center', d3.forceCenter(width / 2, height / 2))
      .force('collision', d3.forceCollide<GraphNode>().radius(d => Math.sqrt(d.size || 1) * 10 + 25));

    const link = g.append('g')
      .selectAll<SVGLineElement, GraphLink>('line')
      .data(graphData.links)
      .join('line')
      .attr('stroke', d => d.type === 'imports' ? '#22d3ee' : '#6366f1')
      .attr('stroke-opacity', d => d.type === 'imports' ? 0.6 : 0.3)
      .attr('stroke-width', d => d.type === 'imports' ? 2 : 1.5)
      .attr('stroke-dasharray', d => d.type === 'imports' ? '4,2' : 'none')
      .attr('marker-end', d => d.type === 'imports' ? 'url(#arrow)' : '');

    const node = g.append('g')
      .selectAll<SVGGElement, GraphNode>('g')
      .data(graphData.nodes)
      .join('g')
      .attr('cursor', 'pointer')
      .call(d3.drag<SVGGElement, GraphNode>()
        .on('start', (event, d) => {
          if (!event.active) simulation.alphaTarget(0.3).restart();
          d.fx = d.x;
          d.fy = d.y;
        })
        .on('drag', (event, d) => {
          d.fx = event.x;
          d.fy = event.y;
        })
        .on('end', (event, d) => {
          if (!event.active) simulation.alphaTarget(0);
          d.fx = null;
          d.fy = null;
        }));

    node.append('circle')
      .attr('r', d => {
        if (d.type === 'iteration') return 12 + d.size * 2;
        if (d.type === 'import') return 6;
        if (viewMode === 'hierarchy') {
          return 8 + d.depth * 3 + d.size * 0.5;
        }
        return 8 + Math.sqrt(d.size) * 4;
      })
      .attr('fill', d => {
        if (d.type === 'iteration') return '#6366f1';
        if (d.type === 'import') return '#f59e0b';
        if (d.isEntryPoint) return '#22d3ee';
        const depthColors = ['#22d3ee', '#06b6d4', '#0891b2', '#0e7490'];
        return depthColors[Math.min(d.depth, depthColors.length - 1)] || '#22d3ee';
      })
      .attr('stroke', d => {
        if (selectedIteration === d.iterationId) return '#f59e0b';
        if (selectedFile === d.path) return '#22d3ee';
        if (d.isEntryPoint) return '#ffffff';
        return '#1e293b';
      })
      .attr('stroke-width', d => {
        return (selectedIteration === d.iterationId || selectedFile === d.path) ? 3 : 2;
      })
      .attr('opacity', d => d.type === 'import' ? 0.7 : 0.9)
      .on('mouseover', function() {
        d3.select(this)
          .transition()
          .duration(150)
          .attr('opacity', 1)
          .attr('r', function() {
            const parentData = d3.select(this.parentNode as SVGGElement).datum() as GraphNode;
            if (parentData.type === 'iteration') return 14 + parentData.size * 2;
            if (parentData.type === 'import') return 8;
            return (viewMode === 'hierarchy' ? 10 + parentData.depth * 3 + parentData.size * 0.5 : 10 + Math.sqrt(parentData.size) * 4);
          });
      })
      .on('mouseout', function() {
        d3.select(this)
          .transition()
          .duration(150)
          .attr('opacity', 0.9)
          .attr('r', function() {
            const parentData = d3.select(this.parentNode as SVGGElement).datum() as GraphNode;
            if (parentData.type === 'iteration') return 12 + parentData.size * 2;
            if (parentData.type === 'import') return 6;
            if (viewMode === 'hierarchy') {
              return 8 + parentData.depth * 3 + parentData.size * 0.5;
            }
            return 8 + Math.sqrt(parentData.size) * 4;
          });
      })
      .on('click', (event, d) => {
        event.stopPropagation();
        handleNodeClick(d);
      });

    node.append('text')
      .text(d => d.name)
      .attr('text-anchor', 'middle')
      .attr('dy', d => {
        if (d.type === 'iteration') return 30;
        if (d.type === 'import') return 18;
        if (viewMode === 'hierarchy') {
          return 22 + d.depth * 3;
        }
        return Math.sqrt(d.size) * 4 + 22;
      })
      .attr('fill', d => d.type === 'iteration' ? '#a5b4fc' : d.type === 'import' ? '#fcd34d' : '#94a3b8')
      .attr('font-size', d => d.type === 'import' ? '8px' : '10px')
      .attr('font-family', 'monospace')
      .each(function(d) {
        const text = d3.select(this);
        const name = d.name;
        const maxLen = d.type === 'import' ? 15 : 20;
        if (name.length > maxLen) {
          text.text(name.substring(0, maxLen - 2) + '...');
        }
      });

    node.filter(d => d.type === 'file' && d.size > 0)
      .append('text')
      .text(d => d.size.toString())
      .attr('text-anchor', 'middle')
      .attr('dy', 4)
      .attr('fill', 'white')
      .attr('font-size', '10px')
      .attr('font-weight', 'bold')
      .attr('pointer-events', 'none');

    simulation.on('tick', () => {
      link
        .attr('x1', d => ((d as GraphLink).source as GraphNode).x || 0)
        .attr('y1', d => ((d as GraphLink).source as GraphNode).y || 0)
        .attr('x2', d => ((d as GraphLink).target as GraphNode).x || 0)
        .attr('y2', d => ((d as GraphLink).target as GraphNode).y || 0);

      node.attr('transform', d => `translate(${(d as GraphNode).x || 0},${(d as GraphNode).y || 0})`);
    });

    return () => {
      simulation.stop();
    };
  }, [graphData, selectedIteration, selectedFile, handleNodeClick, viewMode]);

  useEffect(() => {
    const handleResize = () => {
      if (svgRef.current && containerRef.current) {
        d3.select(svgRef.current as SVGSVGElement)
          .attr('width', containerRef.current.clientWidth)
          .attr('height', containerRef.current.clientHeight);
      }
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  if (graphData.nodes.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-center p-8">
        <p className="text-sm text-slate-400">No decisions to visualize</p>
        <p className="text-xs text-slate-500 mt-2">Make some changes to see the graph</p>
      </div>
    );
  }

  // Show File Evolution Timeline when a file is selected
  if (showEvolution && fileEvolution) {
    return (
      <div className="w-full h-full bg-slate-950/30 rounded-xl p-6 overflow-auto">
        <div className="mb-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-lg font-semibold text-white">{fileEvolution.file.split('/').pop()}</h2>
              <p className="text-sm text-slate-400 font-mono">{fileEvolution.file}</p>
            </div>
            <button
              onClick={() => setShowEvolution(false)}
              className="px-4 py-2 bg-slate-800 text-slate-300 rounded-lg hover:bg-slate-700 text-sm"
            >
              Back to Graph
            </button>
          </div>
          
          {/* Stats Summary */}
          <div className="grid grid-cols-4 gap-4 mb-6">
            <div className="bg-slate-800/50 rounded-lg p-3 border border-white/5">
              <div className="text-2xl font-bold text-cyan-400">{fileEvolution.totalChanges}</div>
              <div className="text-xs text-slate-400">Total Changes</div>
            </div>
            <div className="bg-slate-800/50 rounded-lg p-3 border border-white/5">
              <div className="text-sm font-medium text-white">{new Date(fileEvolution.firstChange).toLocaleDateString()}</div>
              <div className="text-xs text-slate-400">First Change</div>
            </div>
            <div className="bg-slate-800/50 rounded-lg p-3 border border-white/5">
              <div className="text-sm font-medium text-white">{new Date(fileEvolution.lastChange).toLocaleDateString()}</div>
              <div className="text-xs text-slate-400">Last Change</div>
            </div>
            <div className="bg-slate-800/50 rounded-lg p-3 border border-white/5">
              <div className="text-sm font-medium text-white">
                {Math.round((new Date(fileEvolution.lastChange).getTime() - new Date(fileEvolution.firstChange).getTime()) / (1000 * 60 * 60 * 24)) || 0}d
              </div>
              <div className="text-xs text-slate-400">Timespan</div>
            </div>
          </div>
        </div>

        {/* Timeline */}
        <div className="relative">
          <div className="absolute left-4 top-0 bottom-0 w-0.5 bg-gradient-to-b from-cyan-500 via-indigo-500 to-slate-700" />
          
          <div className="space-y-4">
            {fileEvolution.changes.map((change, index) => {
              const isFirst = index === 0;
              const isLast = index === fileEvolution.changes.length - 1;
              
              return (
                <div key={change.id} className="relative pl-12">
                  {/* Timeline dot */}
                  <div className={`absolute left-2 w-4 h-4 rounded-full border-2 ${
                    change.rating === 'good' ? 'bg-emerald-500 border-emerald-400' :
                    change.rating === 'bad' ? 'bg-red-500 border-red-400' :
                    'bg-slate-600 border-slate-500'
                  } ${isFirst || isLast ? 'ring-2 ring-white/20' : ''}`} />
                  
                  {/* Change card */}
                  <div className={`bg-slate-800/50 rounded-lg p-4 border ${
                    isFirst ? 'border-cyan-500/30' : isLast ? 'border-indigo-500/30' : 'border-white/5'
                  }`}>
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <span className={`px-2 py-0.5 rounded text-xs ${
                          change.rating === 'good' ? 'bg-emerald-500/10 text-emerald-400' :
                          change.rating === 'bad' ? 'bg-red-500/10 text-red-400' :
                          'bg-slate-600/50 text-slate-400'
                        }`}>
                          {change.rating || 'pending'}
                        </span>
                        {isFirst && <span className="px-2 py-0.5 rounded text-xs bg-cyan-500/10 text-cyan-400">First</span>}
                        {isLast && <span className="px-2 py-0.5 rounded text-xs bg-indigo-500/10 text-indigo-400">Latest</span>}
                      </div>
                      <span className="text-xs text-slate-500">
                        {new Date(change.timestamp).toLocaleString()}
                      </span>
                    </div>
                    
                    {change.userPrompt && (
                      <div className="mb-3 p-2 bg-slate-900/50 rounded border-l-2 border-cyan-500">
                        <div className="text-xs text-cyan-400 mb-1">User Prompt</div>
                        <p className="text-sm text-slate-300">{change.userPrompt}</p>
                      </div>
                    )}
                    
                    <div className="mb-3">
                      <div className="text-xs text-slate-500 mb-1">Reasoning</div>
                      <p className="text-sm text-slate-200">{change.reasoning}</p>
                    </div>
                    
                    <div className="flex items-center gap-4 text-xs text-slate-500">
                      <span>Iteration: {change.iterationId?.slice(0, 8) || 'unknown'}...</span>
                      <span>•</span>
                      <span>
                        {change.reasoningAnalysis?.type || 'unknown'} • {change.reasoningAnalysis?.qualityLevel || 'unclear'}
                      </span>
                    </div>
                    
                    {/* Semantic summary */}
                    {change.semanticAnalysis?.summary && (
                      <div className="mt-2 text-xs text-slate-400">
                        {change.semanticAnalysis.summary}
                      </div>
                    )}
                    
                    {/* Security issues */}
                    {change.securityAnalysis?.issues && change.securityAnalysis.issues.length > 0 && (
                      <div className="mt-3 pt-3 border-t border-white/5">
                        <div className="flex items-center gap-2 text-xs text-amber-400 mb-2">
                          <span>⚠️</span>
                          <span>{change.securityAnalysis.issues.length} security issue(s)</span>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {change.securityAnalysis.issues.slice(0, 3).map((issue, i) => (
                            <span key={i} className="px-2 py-0.5 bg-amber-500/10 text-amber-300 rounded text-xs">
                              {issue.category}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="w-full h-full bg-slate-950/30 rounded-xl relative">
      <div className="absolute top-4 right-4 flex gap-2 z-10">
        <button
          onClick={() => setViewMode('hierarchy')}
          className={`px-3 py-1.5 text-xs rounded-lg transition-all ${
            viewMode === 'hierarchy' 
              ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30' 
              : 'bg-slate-800/80 text-slate-400 border border-white/10 hover:bg-slate-700'
          }`}
        >
          Import Hierarchy
        </button>
        <button
          onClick={() => setViewMode('default')}
          className={`px-3 py-1.5 text-xs rounded-lg transition-all ${
            viewMode === 'default' 
              ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30' 
              : 'bg-slate-800/80 text-slate-400 border border-white/10 hover:bg-slate-700'
          }`}
        >
          Default
        </button>
        <button
          onClick={() => setShowEvolution(false)}
          className="px-3 py-1.5 text-xs rounded-lg bg-slate-800/80 text-slate-400 border border-white/10 hover:bg-slate-700 transition-all"
        >
          Back to Graph
        </button>
      </div>

      <svg ref={svgRef} className="w-full h-full" />
      
      <div className="absolute bottom-4 right-4 flex flex-col gap-2 text-xs">
        <div className="flex items-center gap-2 px-3 py-2 bg-slate-800/80 rounded-lg border border-white/10">
          <div className="w-3 h-3 rounded-full bg-indigo-500" />
          <span className="text-slate-400">Iterations</span>
        </div>
        {viewMode === 'hierarchy' ? (
          <>
            <div className="flex items-center gap-2 px-3 py-2 bg-slate-800/80 rounded-lg border border-white/10">
              <div className="w-3 h-3 rounded-full bg-cyan-400" />
              <span className="text-slate-400">Entry Points</span>
            </div>
            <div className="flex items-center gap-2 px-3 py-2 bg-slate-800/80 rounded-lg border border-white/10">
              <div className="w-3 h-3 rounded-full bg-amber-400" />
              <span className="text-slate-400">Imports</span>
            </div>
          </>
        ) : (
          <div className="flex items-center gap-2 px-3 py-2 bg-slate-800/80 rounded-lg border border-white/10">
            <div className="w-3 h-3 rounded-full bg-cyan-400" />
            <span className="text-slate-400">Files</span>
          </div>
        )}
      </div>
      
      <div className="absolute top-4 left-4 text-xs text-slate-500">
        Drag nodes to reposition • Scroll to zoom • Click to select
        {viewMode === 'hierarchy' && ' • Dashed lines show imports'}
      </div>
    </div>
  );
}