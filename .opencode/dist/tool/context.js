/**
 * Advanced Context Engineering Tools
 * Provides intelligent context gathering and analysis for GLM-4.6
 */
import { tool } from "@opencode-ai/plugin";
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, relative, extname, dirname } from "node:path";
/**
 * Build intelligent context window for a query
 * Uses multi-stage ranking similar to Augment Code
 */
export const buildContext = tool({
    description: "Build comprehensive context window for a query using intelligent ranking and relevance scoring. Gathers code, dependencies, tests, and documentation.",
    args: {
        query: tool.schema.string().describe("Natural language query or task description"),
        focusFiles: tool.schema.array(tool.schema.string()).optional().describe("Files to prioritize in context"),
        maxFiles: tool.schema.number().optional().describe("Maximum number of files to include (default: 20)"),
        includeTests: tool.schema.boolean().optional().describe("Include test files (default: true)"),
        includeDocs: tool.schema.boolean().optional().describe("Include documentation (default: true)"),
        maxTokens: tool.schema.number().optional().describe("Maximum tokens for context (default: 150000)"),
    },
    async execute(args) {
        const cwd = process.cwd();
        const maxFiles = args.maxFiles || 20;
        const maxTokens = args.maxTokens || 150000;
        // Stage 1: Gather candidates
        const candidates = [];
        // Priority 1: Focus files
        if (args.focusFiles) {
            for (const file of args.focusFiles) {
                const fullPath = join(cwd, file);
                if (existsSync(fullPath)) {
                    candidates.push({
                        file,
                        content: readFileSync(fullPath, "utf-8"),
                        priority: 10,
                        relevanceScore: 1.0,
                        type: "code",
                    });
                }
            }
        }
        // Priority 2: Semantic search
        const allFiles = getAllSourceFiles(cwd, args.includeTests !== false);
        const queryTokens = tokenize(args.query.toLowerCase());
        for (const filePath of allFiles.slice(0, 100)) {
            const content = readFileSync(filePath, "utf-8");
            const score = calculateRelevanceScore(content, queryTokens);
            if (score > 0.1) {
                candidates.push({
                    file: relative(cwd, filePath),
                    content,
                    priority: 5,
                    relevanceScore: score,
                    type: detectFileType(filePath),
                });
            }
        }
        // Priority 3: Dependencies
        if (args.focusFiles) {
            for (const file of args.focusFiles) {
                const deps = analyzeDependencies(join(cwd, file), cwd);
                for (const dep of deps.slice(0, 10)) {
                    if (existsSync(dep)) {
                        candidates.push({
                            file: relative(cwd, dep),
                            content: readFileSync(dep, "utf-8"),
                            priority: 7,
                            relevanceScore: 0.8,
                            type: "dependency",
                        });
                    }
                }
            }
        }
        // Stage 2: Rank by composite score
        const ranked = candidates.sort((a, b) => {
            const scoreA = a.relevanceScore * 100 + a.priority * 10;
            const scoreB = b.relevanceScore * 100 + b.priority * 10;
            return scoreB - scoreA;
        });
        // Stage 3: Optimize for token budget
        const optimized = [];
        let totalTokens = 0;
        for (const candidate of ranked) {
            const tokens = estimateTokens(candidate.content);
            if (totalTokens + tokens <= maxTokens && optimized.length < maxFiles) {
                optimized.push(candidate);
                totalTokens += tokens;
            }
        }
        // Stage 4: Format output
        const contextWindow = {
            query: args.query,
            totalFiles: optimized.length,
            totalTokens,
            maxTokens,
            contexts: optimized.map((c) => ({
                file: c.file,
                type: c.type,
                priority: c.priority,
                relevanceScore: c.relevanceScore,
                tokens: estimateTokens(c.content),
                preview: c.content.split("\n").slice(0, 5).join("\n") + "\n...",
            })),
        };
        return JSON.stringify(contextWindow, null, 2);
    },
});
/**
 * Analyze codebase structure and create index
 */
export const indexCodebase = tool({
    description: "Index entire codebase for fast semantic search. Extracts symbols, dependencies, and metadata from all source files.",
    args: {
        directory: tool.schema.string().optional().describe("Directory to index (default: current)"),
        includeTests: tool.schema.boolean().optional().describe("Include test files (default: true)"),
        verbose: tool.schema.boolean().optional().describe("Show detailed progress (default: false)"),
    },
    async execute(args) {
        const cwd = args.directory ? join(process.cwd(), args.directory) : process.cwd();
        const files = getAllSourceFiles(cwd, args.includeTests !== false);
        const index = [];
        let processed = 0;
        for (const filePath of files) {
            try {
                const content = readFileSync(filePath, "utf-8");
                const language = detectLanguage(filePath);
                const symbols = extractSymbols(content, language);
                const imports = extractImports(content);
                const metrics = calculateMetrics(content);
                index.push({
                    file: relative(cwd, filePath),
                    language,
                    symbols: symbols.length,
                    imports: imports.length,
                    lines: metrics.totalLines,
                    complexity: metrics.complexity,
                    symbolNames: symbols.map((s) => s.name),
                });
                processed++;
                if (args.verbose && processed % 10 === 0) {
                    console.log(`Indexed ${processed}/${files.length} files...`);
                }
            }
            catch (error) {
                // Skip files with errors
            }
        }
        return JSON.stringify({
            totalFiles: index.length,
            totalSymbols: index.reduce((sum, f) => sum + f.symbols, 0),
            languages: [...new Set(index.map((f) => f.language))],
            index: index.slice(0, 50), // Show first 50 for readability
        }, null, 2);
    },
});
/**
 * Find symbol references with context
 */
export const findSymbolReferences = tool({
    description: "Find all references to a symbol across codebase with surrounding context. Shows usage patterns and call sites.",
    args: {
        symbol: tool.schema.string().describe("Symbol name to search for"),
        contextLines: tool.schema.number().optional().describe("Lines of context around each reference (default: 3)"),
        maxResults: tool.schema.number().optional().describe("Maximum results to return (default: 50)"),
    },
    async execute(args) {
        const cwd = process.cwd();
        const files = getAllSourceFiles(cwd, true);
        const contextLines = args.contextLines || 3;
        const maxResults = args.maxResults || 50;
        const references = [];
        for (const filePath of files) {
            const content = readFileSync(filePath, "utf-8");
            const lines = content.split("\n");
            lines.forEach((line, index) => {
                // Match whole word only
                const regex = new RegExp(`\\b${args.symbol}\\b`);
                if (regex.test(line)) {
                    const start = Math.max(0, index - contextLines);
                    const end = Math.min(lines.length, index + contextLines + 1);
                    const context = lines.slice(start, end);
                    references.push({
                        file: relative(cwd, filePath),
                        line: index + 1,
                        column: line.indexOf(args.symbol),
                        context: context.join("\n"),
                        usage: inferUsageType(line, args.symbol),
                    });
                }
            });
            if (references.length >= maxResults)
                break;
        }
        return JSON.stringify({
            symbol: args.symbol,
            totalReferences: references.length,
            references: references.slice(0, maxResults),
        }, null, 2);
    },
});
function getAllSourceFiles(dir, includeTests) {
    const files = [];
    const extensions = [".ts", ".tsx", ".js", ".jsx", ".py", ".java", ".go", ".rs"];
    const excludeDirs = ["node_modules", ".git", "dist", "build", ".next", "coverage"];
    const walk = (currentDir) => {
        try {
            const entries = readdirSync(currentDir);
            for (const entry of entries) {
                const fullPath = join(currentDir, entry);
                const stat = statSync(fullPath);
                if (stat.isDirectory()) {
                    if (!excludeDirs.includes(entry) && !entry.startsWith(".")) {
                        walk(fullPath);
                    }
                }
                else if (stat.isFile()) {
                    const ext = extname(entry);
                    const isTest = entry.includes(".test.") || entry.includes(".spec.");
                    if (extensions.includes(ext) && (includeTests || !isTest)) {
                        files.push(fullPath);
                    }
                }
            }
        }
        catch (error) {
            // Ignore permission errors
        }
    };
    walk(dir);
    return files;
}
function tokenize(text) {
    return text.toLowerCase().split(/\W+/).filter(Boolean);
}
function calculateRelevanceScore(content, queryTokens) {
    const contentLower = content.toLowerCase();
    const contentTokens = tokenize(content);
    let score = 0;
    for (const token of queryTokens) {
        // Exact match bonus
        if (contentLower.includes(token)) {
            score += 5;
        }
        // Token match
        if (contentTokens.includes(token)) {
            score += 2;
        }
    }
    return score / Math.max(queryTokens.length, 1);
}
function detectFileType(filePath) {
    if (filePath.includes(".test.") || filePath.includes(".spec."))
        return "test";
    if (filePath.includes("README") || filePath.includes(".md"))
        return "documentation";
    if (filePath.includes("config"))
        return "configuration";
    return "code";
}
function analyzeDependencies(filePath, cwd) {
    if (!existsSync(filePath))
        return [];
    const content = readFileSync(filePath, "utf-8");
    const imports = extractImports(content);
    const deps = [];
    for (const imp of imports) {
        if (imp.source.startsWith(".")) {
            const resolved = resolveImport(imp.source, filePath, cwd);
            if (resolved)
                deps.push(resolved);
        }
    }
    return deps;
}
function extractImports(content) {
    const imports = [];
    const importRegex = /import\s+.*?from\s+['"]([^'"]+)['"]/g;
    let match;
    while ((match = importRegex.exec(content)) !== null) {
        imports.push({ source: match[1] });
    }
    return imports;
}
function resolveImport(importPath, fromFile, cwd) {
    const dir = dirname(fromFile);
    const resolved = join(dir, importPath);
    for (const ext of [".ts", ".tsx", ".js", ".jsx", "/index.ts", "/index.js"]) {
        const fullPath = resolved + ext;
        if (existsSync(fullPath))
            return fullPath;
    }
    return null;
}
function estimateTokens(text) {
    return Math.ceil(text.length / 4);
}
function detectLanguage(file) {
    const ext = extname(file);
    const map = {
        ".ts": "typescript",
        ".tsx": "typescript",
        ".js": "javascript",
        ".jsx": "javascript",
        ".py": "python",
    };
    return map[ext] || "unknown";
}
function extractSymbols(content, language) {
    const symbols = [];
    const patterns = [
        { regex: /(?:export\s+)?(?:async\s+)?function\s+(\w+)/g, kind: "function" },
        { regex: /(?:export\s+)?class\s+(\w+)/g, kind: "class" },
        { regex: /(?:export\s+)?interface\s+(\w+)/g, kind: "interface" },
        { regex: /(?:export\s+)?const\s+(\w+)/g, kind: "constant" },
    ];
    for (const { regex, kind } of patterns) {
        let match;
        while ((match = regex.exec(content)) !== null) {
            symbols.push({ name: match[1], kind });
        }
    }
    return symbols;
}
function calculateMetrics(content) {
    const lines = content.split("\n");
    const codeLines = lines.filter((l) => l.trim() && !l.trim().startsWith("//")).length;
    // Simple complexity estimation
    const keywords = ["if", "else", "for", "while", "case", "catch"];
    let complexity = 1;
    for (const keyword of keywords) {
        const matches = content.match(new RegExp(`\\b${keyword}\\b`, "g"));
        if (matches)
            complexity += matches.length;
    }
    return {
        totalLines: lines.length,
        codeLines,
        complexity,
    };
}
function inferUsageType(line, symbol) {
    if (line.includes(`function ${symbol}`) || line.includes(`const ${symbol} =`)) {
        return "definition";
    }
    if (line.includes(`import`) && line.includes(symbol)) {
        return "import";
    }
    if (line.includes(`${symbol}(`)) {
        return "call";
    }
    return "reference";
}
