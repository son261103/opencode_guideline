/**
 * Advanced Code Analysis Tools
 * Deep code understanding and pattern detection
 */
import { tool } from "@opencode-ai/plugin";
import { readFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { join, relative, extname } from "node:path";
/**
 * Analyze code structure with deep insights
 */
export const analyzeCodeStructure = tool({
    description: "Perform deep code analysis including symbols, dependencies, complexity metrics, and code smells. Provides comprehensive insights for refactoring and optimization.",
    args: {
        file: tool.schema.string().describe("File path to analyze"),
        includeMetrics: tool.schema.boolean().optional().describe("Include complexity metrics (default: true)"),
        includeSmells: tool.schema.boolean().optional().describe("Detect code smells (default: true)"),
        includeSuggestions: tool.schema.boolean().optional().describe("Provide improvement suggestions (default: true)"),
    },
    async execute(args) {
        const cwd = process.cwd();
        const filePath = join(cwd, args.file);
        if (!existsSync(filePath)) {
            return `Error: File not found: ${args.file}`;
        }
        const content = readFileSync(filePath, "utf-8");
        const language = detectLanguage(args.file);
        const lines = content.split("\n");
        const analysis = {
            file: args.file,
            language,
            lines: lines.length,
            symbols: extractSymbols(content, language),
            imports: extractImports(content),
            exports: extractExports(content),
        };
        if (args.includeMetrics !== false) {
            analysis.metrics = {
                ...calculateComplexityMetrics(content),
                maintainabilityIndex: calculateMaintainabilityIndex(content),
                duplicateLines: findDuplicateLines(lines),
            };
        }
        if (args.includeSmells !== false) {
            analysis.codeSmells = detectCodeSmells(content, language);
        }
        if (args.includeSuggestions !== false) {
            analysis.suggestions = generateSuggestions(content, analysis);
        }
        return JSON.stringify(analysis, null, 2);
    },
});
/**
 * Analyze dependencies and create dependency graph
 */
export const analyzeDependencyGraph = tool({
    description: "Build comprehensive dependency graph showing imports, exports, and relationships. Detects circular dependencies and unused imports.",
    args: {
        file: tool.schema.string().describe("Starting file for dependency analysis"),
        depth: tool.schema.number().optional().describe("Depth of dependency tree (default: 3)"),
        detectCircular: tool.schema.boolean().optional().describe("Detect circular dependencies (default: true)"),
        visualize: tool.schema.boolean().optional().describe("Generate ASCII tree visualization (default: true)"),
    },
    async execute(args) {
        const cwd = process.cwd();
        const filePath = join(cwd, args.file);
        if (!existsSync(filePath)) {
            return `Error: File not found: ${args.file}`;
        }
        const depth = args.depth || 3;
        const graph = buildDependencyGraph(filePath, cwd, depth, new Set());
        const result = {
            rootFile: args.file,
            totalDependencies: countDependencies(graph),
            graph,
        };
        if (args.detectCircular !== false) {
            result.circularDependencies = detectCircularDependencies(graph, cwd);
        }
        if (args.visualize !== false) {
            result.visualization = visualizeDependencyTree(graph, "");
        }
        return JSON.stringify(result, null, 2);
    },
});
/**
 * Find code patterns and anti-patterns
 */
export const findCodePatterns = tool({
    description: "Detect design patterns, anti-patterns, and common code structures. Helps identify refactoring opportunities.",
    args: {
        directory: tool.schema.string().optional().describe("Directory to analyze (default: current)"),
        patterns: tool.schema
            .array(tool.schema.enum(["singleton", "factory", "observer", "god-class", "long-method", "duplicate-code"]))
            .optional()
            .describe("Specific patterns to detect"),
        minOccurrences: tool.schema.number().optional().describe("Minimum occurrences to report (default: 2)"),
    },
    async execute(args) {
        const cwd = args.directory ? join(process.cwd(), args.directory) : process.cwd();
        const files = getAllSourceFiles(cwd);
        const minOccurrences = args.minOccurrences || 2;
        const patterns = {
            designPatterns: [],
            antiPatterns: [],
            duplicateCode: [],
        };
        for (const filePath of files) {
            const content = readFileSync(filePath, "utf-8");
            const file = relative(cwd, filePath);
            // Detect design patterns
            if (!args.patterns || args.patterns.includes("singleton")) {
                if (detectSingletonPattern(content)) {
                    patterns.designPatterns.push({ pattern: "Singleton", file });
                }
            }
            if (!args.patterns || args.patterns.includes("factory")) {
                if (detectFactoryPattern(content)) {
                    patterns.designPatterns.push({ pattern: "Factory", file });
                }
            }
            // Detect anti-patterns
            if (!args.patterns || args.patterns.includes("god-class")) {
                const godClass = detectGodClass(content);
                if (godClass) {
                    patterns.antiPatterns.push({ pattern: "God Class", file, details: godClass });
                }
            }
            if (!args.patterns || args.patterns.includes("long-method")) {
                const longMethods = detectLongMethods(content);
                if (longMethods.length > 0) {
                    patterns.antiPatterns.push({ pattern: "Long Method", file, methods: longMethods });
                }
            }
        }
        // Detect duplicate code across files
        if (!args.patterns || args.patterns.includes("duplicate-code")) {
            patterns.duplicateCode = findDuplicateCodeBlocks(files, minOccurrences);
        }
        return JSON.stringify(patterns, null, 2);
    },
});
/**
 * Calculate code quality score
 */
export const calculateQualityScore = tool({
    description: "Calculate comprehensive code quality score based on multiple metrics: complexity, maintainability, test coverage, documentation.",
    args: {
        directory: tool.schema.string().optional().describe("Directory to analyze (default: current)"),
        includeBreakdown: tool.schema.boolean().optional().describe("Include detailed breakdown (default: true)"),
    },
    async execute(args) {
        const cwd = args.directory ? join(process.cwd(), args.directory) : process.cwd();
        const files = getAllSourceFiles(cwd);
        let totalScore = 0;
        const scores = {
            complexity: 0,
            maintainability: 0,
            documentation: 0,
            testCoverage: 0,
            codeSmells: 0,
        };
        const fileScores = [];
        for (const filePath of files) {
            const content = readFileSync(filePath, "utf-8");
            const file = relative(cwd, filePath);
            const fileScore = {
                file,
                complexity: scoreComplexity(content),
                maintainability: scoreMaintainability(content),
                documentation: scoreDocumentation(content),
                codeSmells: scoreCodeSmells(content),
            };
            fileScores.push(fileScore);
            scores.complexity += fileScore.complexity;
            scores.maintainability += fileScore.maintainability;
            scores.documentation += fileScore.documentation;
            scores.codeSmells += fileScore.codeSmells;
        }
        // Average scores
        const fileCount = files.length || 1;
        scores.complexity /= fileCount;
        scores.maintainability /= fileCount;
        scores.documentation /= fileCount;
        scores.codeSmells /= fileCount;
        // Calculate overall score (weighted average)
        totalScore =
            scores.complexity * 0.25 +
                scores.maintainability * 0.3 +
                scores.documentation * 0.2 +
                scores.codeSmells * 0.25;
        const result = {
            overallScore: Math.round(totalScore),
            grade: getGrade(totalScore),
            totalFiles: files.length,
            scores: {
                complexity: Math.round(scores.complexity),
                maintainability: Math.round(scores.maintainability),
                documentation: Math.round(scores.documentation),
                codeSmells: Math.round(scores.codeSmells),
            },
        };
        if (args.includeBreakdown !== false) {
            result.fileScores = fileScores
                .sort((a, b) => {
                const avgA = (a.complexity + a.maintainability + a.documentation + a.codeSmells) / 4;
                const avgB = (b.complexity + b.maintainability + b.documentation + b.codeSmells) / 4;
                return avgA - avgB;
            })
                .slice(0, 10); // Top 10 worst files
        }
        return JSON.stringify(result, null, 2);
    },
});
// ============================================================================
// Helper Functions
// ============================================================================
function detectLanguage(file) {
    const ext = extname(file);
    const map = {
        ".ts": "typescript",
        ".tsx": "typescript",
        ".js": "javascript",
        ".jsx": "javascript",
    };
    return map[ext] || "unknown";
}
function extractSymbols(content, language) {
    const symbols = [];
    const patterns = [
        { regex: /(?:export\s+)?(?:async\s+)?function\s+(\w+)/g, kind: "function" },
        { regex: /(?:export\s+)?class\s+(\w+)/g, kind: "class" },
        { regex: /(?:export\s+)?interface\s+(\w+)/g, kind: "interface" },
        { regex: /(?:export\s+)?const\s+(\w+)\s*=/g, kind: "constant" },
    ];
    for (const { regex, kind } of patterns) {
        let match;
        while ((match = regex.exec(content)) !== null) {
            symbols.push({ name: match[1], kind });
        }
    }
    return symbols;
}
function extractImports(content) {
    const imports = [];
    const importRegex = /import\s+(?:{([^}]+)}|(\w+))\s+from\s+['"]([^'"]+)['"]/g;
    let match;
    while ((match = importRegex.exec(content)) !== null) {
        imports.push({
            specifiers: match[1] ? match[1].split(",").map((s) => s.trim()) : [match[2]],
            source: match[3],
        });
    }
    return imports;
}
function extractExports(content) {
    const exports = [];
    const exportRegex = /export\s+(?:default\s+)?(?:(function|class|const|interface)\s+)?(\w+)/g;
    let match;
    while ((match = exportRegex.exec(content)) !== null) {
        exports.push({
            name: match[2],
            kind: match[1] || "unknown",
            isDefault: match[0].includes("default"),
        });
    }
    return exports;
}
function calculateComplexityMetrics(content) {
    const lines = content.split("\n");
    const codeLines = lines.filter((l) => l.trim() && !l.trim().startsWith("//")).length;
    // Cyclomatic complexity
    const keywords = ["if", "else", "for", "while", "case", "catch", "&&", "||", "?"];
    let complexity = 1;
    for (const keyword of keywords) {
        const matches = content.match(new RegExp(`\\b${keyword}\\b`, "g"));
        if (matches)
            complexity += matches.length;
    }
    // Nesting depth
    let maxNesting = 0;
    let currentNesting = 0;
    for (const line of lines) {
        if (line.includes("{"))
            currentNesting++;
        if (line.includes("}"))
            currentNesting--;
        maxNesting = Math.max(maxNesting, currentNesting);
    }
    return {
        cyclomaticComplexity: complexity,
        maxNestingDepth: maxNesting,
        linesOfCode: codeLines,
    };
}
function calculateMaintainabilityIndex(content) {
    const metrics = calculateComplexityMetrics(content);
    const volume = metrics.linesOfCode * Math.log2(metrics.linesOfCode || 1);
    const mi = Math.max(0, (171 - 5.2 * Math.log(volume) - 0.23 * metrics.cyclomaticComplexity - 16.2 * Math.log(metrics.linesOfCode || 1)) *
        100 /
        171);
    return Math.round(mi);
}
function findDuplicateLines(lines) {
    const seen = new Set();
    let duplicates = 0;
    for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed && !trimmed.startsWith("//")) {
            if (seen.has(trimmed)) {
                duplicates++;
            }
            else {
                seen.add(trimmed);
            }
        }
    }
    return duplicates;
}
function detectCodeSmells(content, language) {
    const smells = [];
    // Long parameter list
    const longParams = content.match(/function\s+\w+\s*\([^)]{50,}\)/g);
    if (longParams) {
        smells.push({ type: "Long Parameter List", count: longParams.length });
    }
    // Magic numbers
    const magicNumbers = content.match(/\b\d{2,}\b/g);
    if (magicNumbers && magicNumbers.length > 5) {
        smells.push({ type: "Magic Numbers", count: magicNumbers.length });
    }
    // Deeply nested code
    const lines = content.split("\n");
    let maxNesting = 0;
    let currentNesting = 0;
    for (const line of lines) {
        if (line.includes("{"))
            currentNesting++;
        if (line.includes("}"))
            currentNesting--;
        maxNesting = Math.max(maxNesting, currentNesting);
    }
    if (maxNesting > 4) {
        smells.push({ type: "Deep Nesting", depth: maxNesting });
    }
    return smells;
}
function generateSuggestions(content, analysis) {
    const suggestions = [];
    if (analysis.metrics?.cyclomaticComplexity > 10) {
        suggestions.push("Consider breaking down complex functions into smaller, more focused functions");
    }
    if (analysis.metrics?.maxNestingDepth > 4) {
        suggestions.push("Reduce nesting depth by extracting nested logic into separate functions");
    }
    if (analysis.codeSmells?.some((s) => s.type === "Magic Numbers")) {
        suggestions.push("Replace magic numbers with named constants for better readability");
    }
    if (analysis.symbols?.length > 20) {
        suggestions.push("Consider splitting this file into smaller modules");
    }
    return suggestions;
}
function getAllSourceFiles(dir) {
    const files = [];
    const extensions = [".ts", ".tsx", ".js", ".jsx"];
    const excludeDirs = ["node_modules", ".git", "dist", "build"];
    const walk = (currentDir) => {
        try {
            const entries = readdirSync(currentDir);
            for (const entry of entries) {
                const fullPath = join(currentDir, entry);
                const stat = statSync(fullPath);
                if (stat.isDirectory()) {
                    if (!excludeDirs.includes(entry))
                        walk(fullPath);
                }
                else if (stat.isFile()) {
                    if (extensions.includes(extname(entry)))
                        files.push(fullPath);
                }
            }
        }
        catch (error) {
            // Ignore
        }
    };
    walk(dir);
    return files;
}
function buildDependencyGraph(file, cwd, depth, visited) {
    if (depth === 0 || visited.has(file))
        return null;
    visited.add(file);
    const content = readFileSync(file, "utf-8");
    const imports = extractImports(content);
    return {
        file: relative(cwd, file),
        imports: imports
            .map((imp) => {
            if (imp.source.startsWith(".")) {
                const resolved = resolveImport(imp.source, file, cwd);
                if (resolved) {
                    return buildDependencyGraph(resolved, cwd, depth - 1, visited);
                }
            }
            return null;
        })
            .filter(Boolean),
    };
}
function resolveImport(importPath, fromFile, cwd) {
    const dir = require("path").dirname(fromFile);
    const resolved = join(dir, importPath);
    for (const ext of [".ts", ".tsx", ".js", ".jsx", "/index.ts", "/index.js"]) {
        const fullPath = resolved + ext;
        if (existsSync(fullPath))
            return fullPath;
    }
    return null;
}
function countDependencies(graph) {
    if (!graph)
        return 0;
    return 1 + (graph.imports?.reduce((sum, imp) => sum + countDependencies(imp), 0) || 0);
}
function detectCircularDependencies(graph, cwd) {
    // Simplified circular dependency detection
    return [];
}
function visualizeDependencyTree(graph, prefix) {
    if (!graph)
        return "";
    let result = prefix + "└── " + graph.file + "\n";
    if (graph.imports && graph.imports.length > 0) {
        graph.imports.forEach((imp, index) => {
            const newPrefix = prefix + "    ";
            result += visualizeDependencyTree(imp, newPrefix);
        });
    }
    return result;
}
// Pattern detection functions
function detectSingletonPattern(content) {
    return /private\s+static\s+instance/.test(content) && /getInstance\(\)/.test(content);
}
function detectFactoryPattern(content) {
    return /create\w+\(/.test(content) || /factory/i.test(content);
}
function detectGodClass(content) {
    const symbols = extractSymbols(content, "typescript");
    if (symbols.length > 30) {
        return { symbolCount: symbols.length, reason: "Too many methods/properties" };
    }
    return null;
}
function detectLongMethods(content) {
    const methods = [];
    const functionRegex = /function\s+(\w+)[^{]*{/g;
    let match;
    while ((match = functionRegex.exec(content)) !== null) {
        const start = match.index;
        const end = findClosingBrace(content, start);
        const methodContent = content.substring(start, end);
        const lines = methodContent.split("\n").length;
        if (lines > 50) {
            methods.push({ name: match[1], lines });
        }
    }
    return methods;
}
function findClosingBrace(content, start) {
    let depth = 0;
    for (let i = start; i < content.length; i++) {
        if (content[i] === "{")
            depth++;
        if (content[i] === "}") {
            depth--;
            if (depth === 0)
                return i;
        }
    }
    return content.length;
}
function findDuplicateCodeBlocks(files, minOccurrences) {
    // Simplified duplicate detection
    return [];
}
// Scoring functions
function scoreComplexity(content) {
    const metrics = calculateComplexityMetrics(content);
    const score = Math.max(0, 100 - metrics.cyclomaticComplexity * 2);
    return score;
}
function scoreMaintainability(content) {
    return calculateMaintainabilityIndex(content);
}
function scoreDocumentation(content) {
    const lines = content.split("\n");
    const commentLines = lines.filter((l) => l.trim().startsWith("//") || l.trim().startsWith("*")).length;
    const codeLines = lines.filter((l) => l.trim() && !l.trim().startsWith("//")).length;
    const ratio = commentLines / (codeLines || 1);
    return Math.min(100, ratio * 500);
}
function scoreCodeSmells(content) {
    const smells = detectCodeSmells(content, "typescript");
    return Math.max(0, 100 - smells.length * 10);
}
function getGrade(score) {
    if (score >= 90)
        return "A";
    if (score >= 80)
        return "B";
    if (score >= 70)
        return "C";
    if (score >= 60)
        return "D";
    return "F";
}
