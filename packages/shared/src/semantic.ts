/**
 * Semantic analysis of code changes
 * 
 * Extracts meaningful information about what code actually changed:
 * - Function/class names added, modified, or removed
 * - Imports/exports affected
 * - API endpoints touched
 * - Test files related
 */

/**
 * Type of symbol (function, class, interface, etc.)
 */
export type SymbolType = 'function' | 'class' | 'interface' | 'type' | 'variable' | 'constant' | 'module' | 'hook' | 'component';

/**
 * A symbol (function, class, etc.) that was changed
 */
export interface ChangedSymbol {
  name: string;
  type: SymbolType;
  action: 'added' | 'modified' | 'removed';
  lineStart: number;
  lineEnd: number;
}

/**
 * An import/export that was changed
 */
export interface ChangedImport {
  name: string;
  source: string;
  action: 'added' | 'modified' | 'removed';
}

/**
 * API endpoint detected in the change
 */
export interface DetectedEndpoint {
  method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH' | 'OPTIONS';
  path: string;
  action: 'added' | 'modified' | 'removed';
}

/**
 * A test file related to the change
 */
export interface RelatedTest {
  file: string;
  reason: string;
}

/**
 * Result of semantic analysis
 */
export interface SemanticAnalysis {
  /** Symbols that were added */
  addedSymbols: ChangedSymbol[];
  /** Symbols that were modified */
  modifiedSymbols: ChangedSymbol[];
  /** Symbols that were removed */
  removedSymbols: ChangedSymbol[];
  /** Imports/exports that changed */
  changedImports: ChangedImport[];
  /** API endpoints detected */
  endpoints: DetectedEndpoint[];
  /** Related test files */
  relatedTests: RelatedTest[];
  /** Code language/dialect */
  language: string;
  /** Frameworks detected */
  frameworks: string[];
  /** Brief description of what changed */
  summary: string;
}

/**
 * Language-specific patterns for semantic analysis
 */
const LANGUAGE_PATTERNS: Record<string, {
  functionPattern: RegExp;
  classPattern: RegExp;
  importPattern: RegExp;
  exportPattern: RegExp;
  hookPattern?: RegExp;
  componentPattern?: RegExp;
}> = {
  typescript: {
    functionPattern: /(?:export\s+)?(?:async\s+)?function\s+(\w+)|(?:export\s+)?(?:const|let|var)\s+(\w+)\s*=\s*(?:async\s+)?(?:\([^)]*\)|\w+)\s*=>|method\s+(\w+)\s*\(/gi,
    classPattern: /(?:export\s+)?(?:abstract\s+)?class\s+(\w+)/gi,
    importPattern: /import\s+(?:(?:\{[^}]*\}|\*\s+as\s+\w+|default\s+\w+|\w+)\s+)?from\s+['"]([^'"]+)['"]/gi,
    exportPattern: /export\s+(?:default\s+)?(?:const|let|var|function|class|interface|type)\s+/gi,
    hookPattern: /export\s+(?:function|const)\s+(use\w+)/gi,
    componentPattern: /(?:export\s+)?(?:default\s+)?(?:function|const)\s+([A-Z]\w*)/gi,
  },
  javascript: {
    functionPattern: /(?:export\s+)?(?:async\s+)?function\s+(\w+)|(?:export\s+)?(?:const|let|var)\s+(\w+)\s*=\s*(?:async\s+)?(?:\([^)]*\)|\w+)\s*=>|method\s+(\w+)\s*\(/gi,
    classPattern: /(?:export\s+)?class\s+(\w+)/gi,
    importPattern: /import\s+(?:(?:\{[^}]*\}|\*\s+as\s+\w+|default\s+\w+|\w+)\s+)?from\s+['"]([^'"]+)['"]/gi,
    exportPattern: /export\s+(?:default\s+)?(?:const|let|var|function|class)\s+/gi,
  },
  python: {
    functionPattern: /(?:export\s+)?def\s+(\w+)\s*[(:]/gi,
    classPattern: /class\s+(\w+)\s*[:(]/gi,
    importPattern: /(?:from\s+([\w.]+)\s+)?import\s+(?:\{[^}]*\}|\w+)/gi,
    exportPattern: /(?:__all__\s*=|def|class)/gi,
  },
  go: {
    functionPattern: /func\s+(?:\([^)]+\)\s+)?(\w+)\s*[(:]/gi,
    classPattern: /type\s+(\w+)\s+struct/g,
    importPattern: /import\s+(?:\([\s\S]*?\)|['"]([^'"]+)['"])/gi,
    exportPattern: /func|type|const|var/gi,
  },
};

/**
 * Framework detection patterns
 */
const FRAMEWORK_PATTERNS: Record<string, RegExp[]> = {
  react: [/from\s+['"]react['"]/, /from\s+['"]@?react/, /\b(jsx|tsx)\b/],
  vue: [/from\s+['"]vue['"]/, /from\s+['"]@vue/],
  angular: [/from\s+['"]@angular/, /\bNgModule\b/],
  nextjs: [/from\s+['"]next/, /useRouter|usePathname/],
  express: [/from\s+['"]express['"]/, /from\s+['"]@?express/],
  fastify: [/from\s+['"]fastify['"]/],
  next: [/from\s+['"]next/, /getServerSideProps|getStaticProps/],
  prisma: [/from\s+['"]@prisma/, /generator\s+client/],
  typescript: [/\.ts|\.tsx/],
  zod: [/from\s+['"]zod['"]/],
  trpc: [/from\s+['"]@trpc/, /createTRPC/],
};

/**
 * Security-sensitive patterns
 */
const SECURITY_PATTERNS: { pattern: RegExp; type: string }[] = [
  { pattern: /password|passwd|pwd/gi, type: 'password field' },
  { pattern: /secret|apikey|api_key|apiKey/gi, type: 'secret/API key' },
  { pattern: /token|accesstoken|access_token/gi, type: 'token' },
  { pattern: /credential|sensitive/gi, type: 'sensitive data' },
  { pattern: /private.?key|-----BEGIN.*PRIVATE/i, type: 'private key' },
];

/**
 * API endpoint patterns
 */
const API_PATTERNS = [
  /@(Get|Post|Put|Delete|Patch|Options)\(['"]([^'"]+)['"]\)/g,
  /router\.(get|post|put|delete|patch)\(['"]([^'"]+)['"]/g,
  /app\.(get|post|put|delete|patch)\(['"]([^'"]+)['"]/g,
  /@app\.(get|post|put|delete|patch)\(['"]([^'"]+)['"]/g,
];

/**
 * Test file patterns by framework
 */
const TEST_PATTERNS: Record<string, { pattern: RegExp; reason: string }[]> = {
  jest: [
    { pattern: /\.(test|spec)\.(js|ts|tsx)$/, reason: 'Jest test file' },
  ],
  vitest: [
    { pattern: /\.(test|spec)\.(js|ts|tsx)$/, reason: 'Vitest test file' },
  ],
  rtl: [
    { pattern: /\.(test|spec)\.(js|ts|tsx)$/, reason: 'React Testing Library test' },
  ],
  playwright: [
    { pattern: /\.(spec|test)\.(js|ts)$/, reason: 'Playwright test' },
  ],
  python: [
    { pattern: /test_.*\.py$|_test\.py$/, reason: 'Python test file' },
    { pattern: /_test\.py$/, reason: 'pytest test file' },
  ],
};


/**
 * Detect language from file extension
 */
export function detectLanguage(filePath: string): string {
  const ext = filePath.split('.').pop()?.toLowerCase() || '';
  const langMap: Record<string, string> = {
    ts: 'typescript',
    tsx: 'typescript',
    js: 'javascript',
    jsx: 'javascript',
    py: 'python',
    go: 'go',
    rs: 'rust',
    java: 'java',
    rb: 'ruby',
    php: 'php',
    cs: 'csharp',
    swift: 'swift',
    kt: 'kotlin',
  };
  return langMap[ext] || 'unknown';
}

/**
 * Detect frameworks from code content
 */
function detectFrameworks(content: string): string[] {
  const frameworks: string[] = [];
  for (const [name, patterns] of Object.entries(FRAMEWORK_PATTERNS)) {
    for (const pattern of patterns) {
      if (pattern.test(content)) {
        if (!frameworks.includes(name)) {
          frameworks.push(name);
        }
        break;
      }
    }
  }
  return frameworks;
}

/**
 * Extract symbols from code content
 */
function extractSymbols(content: string, language: string, linePrefix: string = '+'): ChangedSymbol[] {
  const symbols: ChangedSymbol[] = [];
  const lines = content.split('\n');
  const patterns = LANGUAGE_PATTERNS[language] || LANGUAGE_PATTERNS.javascript;
  
  let lineNum = 0;
  for (const line of lines) {
    lineNum++;
    // Skip diff markers for analysis
    const cleanLine = line.replace(/^[+-]/, '');
    if (line.startsWith(linePrefix)) {
      // Detect function
      const funcMatch = cleanLine.match(patterns.functionPattern);
      if (funcMatch) {
        const name = funcMatch[1] || funcMatch[2] || funcMatch[3];
        if (name && !name.startsWith('_')) {
          symbols.push({
            name,
            type: 'function',
            action: linePrefix === '+' ? 'added' : 'removed',
            lineStart: lineNum,
            lineEnd: lineNum,
          });
        }
      }
      // Detect class
      const classMatch = cleanLine.match(patterns.classPattern);
      if (classMatch) {
        const name = classMatch[1];
        if (name && !name.startsWith('_')) {
          symbols.push({
            name,
            type: 'class',
            action: linePrefix === '+' ? 'added' : 'removed',
            lineStart: lineNum,
            lineEnd: lineNum,
          });
        }
      }
      // Detect hook (React)
      const hookMatch = cleanLine.match(patterns.hookPattern || /x/);
      if (hookMatch) {
        const name = hookMatch[1];
        if (name) {
          symbols.push({
            name,
            type: 'hook',
            action: linePrefix === '+' ? 'added' : 'removed',
            lineStart: lineNum,
            lineEnd: lineNum,
          });
        }
      }
      // Detect component (React)
      const componentMatch = cleanLine.match(patterns.componentPattern || /x/);
      if (componentMatch) {
        const name = componentMatch[1];
        if (name && !name.startsWith('_')) {
          symbols.push({
            name,
            type: 'component',
            action: linePrefix === '+' ? 'added' : 'removed',
            lineStart: lineNum,
            lineEnd: lineNum,
          });
        }
      }
    }
  }
  return symbols;
}


/**
 * Extract imports from code
 */
function extractImports(content: string, language: string): ChangedImport[] {
  const imports: ChangedImport[] = [];
  const patterns = LANGUAGE_PATTERNS[language] || LANGUAGE_PATTERNS.javascript;
  
  let match;
  const importRegex = new RegExp(patterns.importPattern.source, 'gi');
  while ((match = importRegex.exec(content)) !== null) {
    const name = match[1] || match[2] || 'default';
    const source = match[match.length - 1];
    imports.push({
      name,
      source,
      action: content.includes('+') ? 'added' : 'modified',
    });
  }
  return imports;
}

/**
 * Detect API endpoints from code
 */
function detectEndpoints(content: string): DetectedEndpoint[] {
  const endpoints: DetectedEndpoint[] = [];
  const methodMap: Record<string, DetectedEndpoint['method']> = {
    get: 'GET',
    post: 'POST',
    put: 'PUT',
    delete: 'DELETE',
    patch: 'PATCH',
    options: 'OPTIONS',
  };
  
  for (const pattern of API_PATTERNS) {
    let match;
    while ((match = pattern.exec(content)) !== null) {
      const method = methodMap[match[1].toLowerCase()];
      const path = match[2];
      if (method && path) {
        endpoints.push({
          method,
          path,
          action: content.includes('+') ? 'added' : 'modified',
        });
      }
    }
  }
  return endpoints;
}

/**
 * Find related test files
 */
function findRelatedTests(filePath: string, projectFiles: string[]): RelatedTest[] {
  const related: RelatedTest[] = [];
  const baseName = filePath.replace(/\.[^.]+$/, '');
  
  // Test file naming conventions
  const testPatterns = [
    `${baseName}.test`,
    `${baseName}.spec`,
    `${baseName}.test.ts`,
    `${baseName}.spec.ts`,
    `${baseName}.test.tsx`,
    `${baseName}.spec.tsx`,
    `test/${baseName.split('/').pop()}`,
    `tests/${baseName.split('/').pop()}`,
    `__tests__/${baseName.split('/').pop()}`,
    `${baseName.split('/').pop()}.test.ts`,
    `${baseName.split('/').pop()}.spec.ts`,
  ];
  
  for (const testFile of projectFiles) {
    for (const pattern of testPatterns) {
      if (testFile.includes(pattern.split('/').pop() || '')) {
        related.push({
          file: testFile,
          reason: 'Likely tests for this file',
        });
      }
    }
  }
  return related.slice(0, 3); // Limit to 3 related tests
}


/**
 * Generate a brief summary of what changed
 */
function generateSemanticSummary(
  addedSymbols: ChangedSymbol[],
  modifiedSymbols: ChangedSymbol[],
  removedSymbols: ChangedSymbol[],
  endpoints: DetectedEndpoint[],
  frameworks: string[]
): string {
  const parts: string[] = [];
  
  if (addedSymbols.length > 0) {
    const topAdded = addedSymbols.slice(0, 3).map(s => s.name);
    parts.push(`Added ${topAdded.join(', ')}${addedSymbols.length > 3 ? ` +${addedSymbols.length - 3} more` : ''}`);
  }
  
  if (modifiedSymbols.length > 0) {
    const topModified = modifiedSymbols.slice(0, 3).map(s => s.name);
    parts.push(`Modified ${topModified.join(', ')}${modifiedSymbols.length > 3 ? ` +${modifiedSymbols.length - 3} more` : ''}`);
  }
  
  if (removedSymbols.length > 0) {
    const topRemoved = removedSymbols.slice(0, 2).map(s => s.name);
    parts.push(`Removed ${topRemoved.join(', ')}`);
  }
  
  if (endpoints.length > 0) {
    parts.push(`${endpoints.length} API ${endpoints.length === 1 ? 'endpoint' : 'endpoints'}`);
  }
  
  if (frameworks.length > 0) {
    parts.push(`using ${frameworks.slice(0, 2).join(', ')}`);
  }
  
  if (parts.length === 0) {
    return 'Code modifications';
  }
  
  return parts.join(', ');
}


/**
 * Perform semantic analysis on a code change
 */
export function analyzeSemanticChange(
  originalContent: string,
  newContent: string,
  filePath: string,
  projectFiles: string[] = []
): SemanticAnalysis {
  const language = detectLanguage(filePath);
  const frameworks = detectFrameworks(newContent);
  
  // Extract symbols from added and removed lines
  const addedSymbols = extractSymbols(newContent, language, '+');
  const removedSymbols = extractSymbols(originalContent, language, '-');
  
  // For modified symbols, we'd need more sophisticated analysis
  // For now, we'll mark any symbol that appears in both as modified
  const modifiedSymbols: ChangedSymbol[] = [];
  
  // Extract imports
  const changedImports = extractImports(newContent, language);
  
  // Detect endpoints
  const endpoints = detectEndpoints(newContent);
  
  // Find related tests
  const relatedTests = findRelatedTests(filePath, projectFiles);
  
  // Generate summary
  const summary = generateSemanticSummary(
    addedSymbols,
    modifiedSymbols,
    removedSymbols,
    endpoints,
    frameworks
  );
  
  return {
    addedSymbols,
    modifiedSymbols,
    removedSymbols,
    changedImports,
    endpoints,
    relatedTests,
    language,
    frameworks,
    summary,
  };
}
