import type { Decision, PendingChange } from '@agent-tracer/shared';
import { useState, useMemo } from 'react';
import { 
  FolderTree, ArrowRight, 
  ChevronDown, ChevronRight, FileCode, MessageSquare,
  Network, Clock, Map
} from 'lucide-react';
import ForceDirectedGraph from './ForceDirectedGraph';

interface Props {
  decisions: Decision[];
  pendingChanges: PendingChange[];
}

type ViewMode = 'graph' | 'tree' | 'timeline';

interface FileNode {
  name: string;
  path: string;
  type: 'file' | 'folder';
  children: FileNode[];
  decisions: Decision[];
  depth: number;
}

interface IterationGroup {
  iterationId: string;
  userPrompt: string;
  files: string[];
  decisions: Decision[];
  timestamp: string;
  isApproved: boolean;
}

function buildFileTree(decisions: Decision[]): FileNode {
  const root: FileNode = { name: '/', path: '', type: 'folder', children: [], decisions: [], depth: 0 };
  
  for (const decision of decisions) {
    const parts = decision.file.split('/');
    let current = root;
    
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      const isFile = i === parts.length - 1;
      const currentPath = parts.slice(0, i + 1).join('/');
      
      let child = current.children.find(c => c.name === part);
      if (!child) {
        child = {
          name: part,
          path: currentPath,
          type: isFile ? 'file' : 'folder',
          children: [],
          decisions: [],
          depth: i + 1,
        };
        current.children.push(child);
      }
      
      if (isFile) {
        child.decisions.push(decision);
      }
      
      current = child;
    }
  }
  
  // Sort: folders first, then files
  const sortNodes = (node: FileNode) => {
    node.children.sort((a, b) => {
      if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
    node.children.forEach(sortNodes);
  };
  sortNodes(root);
  
  return root;
}

function groupByIteration(decisions: Decision[]): IterationGroup[] {
  const groups: Record<string, IterationGroup> = {};
  
  for (const decision of decisions) {
    const id = decision.iterationId;
    if (!groups[id]) {
      groups[id] = {
        iterationId: id,
        userPrompt: decision.userPrompt || '',
        files: [],
        decisions: [],
        timestamp: decision.timestamp,
        isApproved: true,
      };
    }
    const group = groups[id];
    if (!group.files.includes(decision.file)) {
      group.files.push(decision.file);
    }
    group.decisions.push(decision);
    if (decision.rating === 'bad') {
      group.isApproved = false;
    }
  }
  
  const result = Object.values(groups);
  return result.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
}

function TreeNode({ node, onSelectFile, expandedFolders, toggleFolder }: { 
  node: FileNode; 
  onSelectFile: (path: string) => void;
  expandedFolders: Set<string>;
  toggleFolder: (path: string) => void;
}) {
  const isExpanded = expandedFolders.has(node.path);
  const hasChildren = node.children.length > 0;
  
  return (
    <div>
      <div 
        className={`flex items-center gap-2 py-1 px-2 rounded hover:bg-slate-700/50 cursor-pointer ${
          node.type === 'file' ? 'ml-6' : ''
        }`}
        style={{ marginLeft: `${node.depth * 16}px` }}
      >
        {node.type === 'folder' && (
          <button 
            onClick={() => toggleFolder(node.path)}
            className="p-0.5 hover:bg-slate-600 rounded"
          >
            {hasChildren ? (
              isExpanded ? <ChevronDown size={14} className="text-slate-400" /> : <ChevronRight size={14} className="text-slate-400" />
            ) : (
              <span className="w-4" />
            )}
          </button>
        )}
        <FileCode size={14} className={node.type === 'file' ? 'text-cyan-400' : 'text-amber-400'} />
        <span 
          className={`text-sm ${node.type === 'file' ? 'text-slate-300 font-mono' : 'text-slate-400'}`}
          onClick={() => node.type === 'file' && onSelectFile(node.path)}
        >
          {node.name}
        </span>
        {node.type === 'file' && node.decisions.length > 0 && (
          <span className="px-1.5 py-0.5 bg-slate-600/50 text-slate-400 text-xs rounded">
            {node.decisions.length}
          </span>
        )}
      </div>
      {node.type === 'folder' && isExpanded && node.children.map(child => (
        <TreeNode key={child.path} node={child} onSelectFile={onSelectFile} expandedFolders={expandedFolders} toggleFolder={toggleFolder} />
      ))}
    </div>
  );
}

export default function GraphView({ decisions, pendingChanges }: Props) {
  const [viewMode, setViewMode] = useState<ViewMode>('tree');
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(() => new Set(['/']));
  const [selectedIteration, setSelectedIteration] = useState<string | null>(null);
  
  const fileTree = useMemo(() => buildFileTree(decisions), [decisions]);
  const iterations = useMemo(() => groupByIteration(decisions), [decisions]);
  
  const allItems = useMemo(() => [...decisions, ...pendingChanges], [decisions, pendingChanges]);
  
  const toggleFolder = (path: string) => {
    setExpandedFolders(prev => {
      const next = new Set(prev);
      if (next.has(path)) {
        next.delete(path);
      } else {
        next.add(path);
      }
      return next;
    });
  };
  
  const selectedIterData = iterations.find(i => i.iterationId === selectedIteration);
  
  return (
    <div className="h-full flex flex-col">
      {/* View Mode Tabs */}
      <div className="flex items-center gap-2 p-4 border-b border-white/5">
        <button
          onClick={() => setViewMode('tree')}
          className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-all ${
            viewMode === 'tree' 
              ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30' 
              : 'bg-slate-800/50 text-slate-400 border border-white/5 hover:bg-slate-800'
          }`}
        >
          <FolderTree size={16} />
          Directory Tree
        </button>
        <button
          onClick={() => setViewMode('timeline')}
          className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-all ${
            viewMode === 'timeline' 
              ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30' 
              : 'bg-slate-800/50 text-slate-400 border border-white/5 hover:bg-slate-800'
          }`}
        >
          <ArrowRight size={16} />
          Timeline Flow
        </button>
        <button
          onClick={() => setViewMode('graph')}
          className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-all ${
            viewMode === 'graph' 
              ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30' 
              : 'bg-slate-800/50 text-slate-400 border border-white/5 hover:bg-slate-800'
          }`}
        >
          <Network size={16} />
          Graph View
        </button>
      </div>
      
      {/* Content */}
      <div className="flex-1 overflow-hidden flex">
        {/* Main View Area */}
        <div className="flex-1 overflow-auto p-4">
          {viewMode === 'tree' && (
            <div>
              <h3 className="text-sm font-semibold text-slate-300 mb-4 flex items-center gap-2">
                <Map size={16} className="text-indigo-400" />
                Project Structure ({allItems.length} changes)
              </h3>
              <div className="bg-slate-950/30 rounded-xl p-4 border border-white/5">
                {fileTree.children.map(child => (
                  <TreeNode 
                    key={child.path} 
                    node={child} 
                    onSelectFile={(path) => console.log('Selected:', path)}
                    expandedFolders={expandedFolders}
                    toggleFolder={toggleFolder}
                  />
                ))}
              </div>
            </div>
          )}
          
          {viewMode === 'timeline' && (
            <div>
              <h3 className="text-sm font-semibold text-slate-300 mb-4 flex items-center gap-2">
                <Clock size={16} className="text-indigo-400" />
                Iteration Timeline ({iterations.length} iterations)
              </h3>
              <div className="space-y-3">
                {iterations.map((iteration, index) => (
                  <div 
                    key={iteration.iterationId}
                    onClick={() => setSelectedIteration(iteration.iterationId === selectedIteration ? null : iteration.iterationId)}
                    className={`bg-slate-950/30 rounded-xl p-4 border transition-all cursor-pointer ${
                      selectedIteration === iteration.iterationId
                        ? 'border-indigo-500/30 bg-indigo-500/10'
                        : 'border-white/5 hover:border-white/10'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-3">
                        <div className={`w-3 h-3 rounded-full ${
                          iteration.isApproved ? 'bg-emerald-500' : 'bg-red-500'
                        }`} />
                        <span className="text-sm font-medium text-white">
                          Iteration {iterations.length - index}
                        </span>
                        <span className={`px-2 py-0.5 rounded text-xs ${
                          iteration.isApproved 
                            ? 'bg-emerald-500/10 text-emerald-400' 
                            : 'bg-red-500/10 text-red-400'
                        }`}>
                          {iteration.isApproved ? 'Approved' : 'Has Rejections'}
                        </span>
                      </div>
                      <span className="text-xs text-slate-500">
                        {new Date(iteration.timestamp).toLocaleString()}
                      </span>
                    </div>
                    
                    {iteration.userPrompt && (
                      <div className="mb-3 p-3 bg-slate-800/30 rounded-lg border-l-2 border-indigo-500">
                        <div className="flex items-center gap-2 mb-1">
                          <MessageSquare size={12} className="text-indigo-400" />
                          <span className="text-xs text-indigo-400 font-medium">User Prompt</span>
                        </div>
                        <p className="text-sm text-slate-300">{iteration.userPrompt}</p>
                      </div>
                    )}
                    
                    <div className="flex items-center gap-2 text-xs text-slate-400">
                      <span>{iteration.files.length} file(s) changed</span>
                      <span>•</span>
                      <span>{iteration.files.slice(0, 3).map(f => f.split('/').pop()).join(', ')}</span>
                      {iteration.files.length > 3 && (
                        <span className="text-slate-500">+{iteration.files.length - 3} more</span>
                      )}
                    </div>
                    
                    {selectedIteration === iteration.iterationId && (
                      <div className="mt-4 space-y-2">
                        <div className="text-xs text-slate-500 uppercase tracking-wider">Changed Files:</div>
                        {iteration.files.map(file => (
                          <div key={file} className="flex items-center gap-2 p-2 bg-slate-800/30 rounded">
                            <FileCode size={14} className="text-cyan-400" />
                            <span className="text-sm text-slate-300 font-mono">{file}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
          
          {viewMode === 'graph' && decisions.length > 0 && (
            <ForceDirectedGraph 
              decisions={decisions} 
              onSelectFile={(path) => console.log('Selected file:', path)}
              onSelectIteration={(id) => setSelectedIteration(id || null)}
              selectedIteration={selectedIteration}
            />
          )}
        </div>
        
        {/* Side Panel for Timeline/Graph */}
        {(viewMode === 'timeline' || viewMode === 'graph') && selectedIterData && (
          <div className="w-80 border-l border-white/5 p-4 overflow-auto">
            <h4 className="text-xs text-slate-500 uppercase tracking-wider mb-3">Selected Iteration</h4>
            
            {selectedIterData.userPrompt && (
              <div className="mb-4">
                <h5 className="text-xs text-indigo-400 mb-2">User Prompt</h5>
                <p className="text-sm text-slate-300 p-3 bg-slate-800/30 rounded-lg">
                  {selectedIterData.userPrompt}
                </p>
              </div>
            )}
            
            <div className="mb-4">
              <h5 className="text-xs text-slate-500 mb-2">Changed Files</h5>
              <div className="space-y-2">
                {selectedIterData.files.map(file => (
                  <div key={file} className="p-2 bg-slate-800/30 rounded flex items-center gap-2">
                    <FileCode size={14} className="text-cyan-400" />
                    <span className="text-sm text-slate-300 font-mono truncate">{file}</span>
                  </div>
                ))}
              </div>
            </div>
            
            <div>
              <h5 className="text-xs text-slate-500 mb-2">Decisions</h5>
              <div className="space-y-2">
                {selectedIterData.decisions.map(d => (
                  <div key={d.id} className="p-2 bg-slate-800/30 rounded text-xs">
                    <div className="flex items-center gap-2 mb-1">
                      <span className={`w-2 h-2 rounded-full ${d.rating === 'good' ? 'bg-emerald-500' : 'bg-red-500'}`} />
                      <span className="text-slate-400 font-mono truncate">{d.file.split('/').pop()}</span>
                    </div>
                    <p className="text-slate-500 line-clamp-2">{d.reasoning}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}