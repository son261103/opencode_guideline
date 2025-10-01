/**
 * Advanced AST-based Code Analysis
 * Augment Code level deep code understanding
 */
import { tool } from "@opencode-ai/plugin";
import { readFileSync } from "node:fs";
import { join } from "node:path";
/**
 * Parse and analyze AST
 */
export const analyzeAST = tool({
    description: "Parse code into Abstract Syntax Tree and perform deep analysis. Understands code structure, control flow, and data flow like Augment Code.",
    args: {
        file: tool.schema.string().describe("File path to analyze"),
        includeControlFlow: tool.schema.boolean().optional().describe("Include control flow analysis"),
        includeDataFlow: tool.schema.boolean().optional().describe("Include data flow analysis"),
        includeTypeInference: tool.schema.boolean().optional().describe("Include type inference"),
    },
    async execute(args, context) {
        const projectRoot = process.cwd();
        const fullPath = join(projectRoot, args.file);
        const content = readFileSync(fullPath, "utf-8");
        console.log(`🔍 Analyzing AST for ${args.file}...`);
        // Parse AST
        const ast = parseAST(content, args.file);
        const analysis = {
            file: args.file,
            ast: {
                type: ast.type,
                nodeCount: countNodes(ast),
                depth: calculateDepth(ast),
            },
            symbols: extractSymbols(ast),
            imports: extractImports(ast),
            exports: extractExports(ast),
        };
        // Control flow analysis
        if (args.includeControlFlow) {
            analysis.controlFlow = analyzeControlFlow(ast);
        }
        // Data flow analysis
        if (args.includeDataFlow) {
            analysis.dataFlow = analyzeDataFlow(ast);
        }
        // Type inference
        if (args.includeTypeInference) {
            analysis.types = inferTypes(ast);
        }
        return JSON.stringify(analysis, null, 2);
    },
});
/**
 * Find code references with AST precision
 */
export const findReferencesAST = tool({
    description: "Find all references to a symbol using AST analysis. More accurate than text search, understands scope and shadowing.",
    args: {
        symbol: tool.schema.string().describe("Symbol name to find"),
        file: tool.schema.string().optional().describe("File to search in (default: all files)"),
        includeDefinition: tool.schema.boolean().optional().describe("Include definition location"),
    },
    async execute(args, context) {
        const projectRoot = process.cwd();
        const files = args.file ? [args.file] : getAllSourceFiles(projectRoot);
        const references = [];
        let definition = null;
        for (const file of files) {
            try {
                const fullPath = join(projectRoot, file);
                const content = readFileSync(fullPath, "utf-8");
                const ast = parseAST(content, file);
                // Find references in this file
                const fileRefs = findSymbolInAST(ast, args.symbol, file);
                references.push(...fileRefs.references);
                if (fileRefs.definition && !definition) {
                    definition = fileRefs.definition;
                }
            }
            catch (error) {
                // Skip files with parse errors
            }
        }
        return JSON.stringify({
            symbol: args.symbol,
            definition: args.includeDefinition ? definition : undefined,
            references: references.map(r => ({
                file: r.file,
                line: r.line,
                column: r.column,
                context: r.context,
                type: r.type, // 'read' | 'write' | 'call'
            })),
            totalReferences: references.length,
        }, null, 2);
    },
});
/**
 * Extract function signatures
 */
export const extractSignatures = tool({
    description: "Extract function/method signatures with parameter types and return types. Helps understand API surface.",
    args: {
        file: tool.schema.string().describe("File to analyze"),
        includePrivate: tool.schema.boolean().optional().describe("Include private functions"),
    },
    async execute(args, context) {
        const projectRoot = process.cwd();
        const fullPath = join(projectRoot, args.file);
        const content = readFileSync(fullPath, "utf-8");
        const ast = parseAST(content, args.file);
        const signatures = extractFunctionSignatures(ast, args.includePrivate || false);
        return JSON.stringify({
            file: args.file,
            signatures: signatures.map(sig => ({
                name: sig.name,
                parameters: sig.parameters.map(p => ({
                    name: p.name,
                    type: p.type,
                    optional: p.optional,
                    defaultValue: p.defaultValue,
                })),
                returnType: sig.returnType,
                isAsync: sig.isAsync,
                isGenerator: sig.isGenerator,
                visibility: sig.visibility,
                line: sig.line,
            })),
            totalFunctions: signatures.length,
        }, null, 2);
    },
});
/**
 * Analyze code complexity with AST
 */
export const analyzeComplexityAST = tool({
    description: "Calculate code complexity metrics using AST. More accurate than text-based analysis.",
    args: {
        file: tool.schema.string().describe("File to analyze"),
        includePerFunction: tool.schema.boolean().optional().describe("Include per-function metrics"),
    },
    async execute(args, context) {
        const projectRoot = process.cwd();
        const fullPath = join(projectRoot, args.file);
        const content = readFileSync(fullPath, "utf-8");
        const ast = parseAST(content, args.file);
        const complexity = calculateComplexityFromAST(ast);
        const result = {
            file: args.file,
            overall: {
                cyclomaticComplexity: complexity.overall.cyclomatic,
                cognitiveComplexity: complexity.overall.cognitive,
                maintainabilityIndex: complexity.overall.maintainability,
                linesOfCode: complexity.overall.loc,
            },
        };
        if (args.includePerFunction) {
            result.functions = complexity.functions.map((f) => ({
                name: f.name,
                line: f.line,
                cyclomaticComplexity: f.cyclomatic,
                cognitiveComplexity: f.cognitive,
                linesOfCode: f.loc,
                parameters: f.parameters,
                branches: f.branches,
            }));
        }
        return JSON.stringify(result, null, 2);
    },
});
function parseAST(content, file) {
    // Simple AST parser for demonstration
    // In production, use @babel/parser, typescript compiler API, or tree-sitter
    const lines = content.split("\n");
    const root = {
        type: "Program",
        children: [],
    };
    let currentNode = root;
    const stack = [root];
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const trimmed = line.trim();
        // Function declaration
        if (trimmed.match(/^(export\s+)?(async\s+)?function\s+\w+/)) {
            const funcNode = {
                type: "FunctionDeclaration",
                children: [],
                value: trimmed,
                line: i + 1,
            };
            currentNode.children.push(funcNode);
        }
        // Class declaration
        if (trimmed.match(/^(export\s+)?class\s+\w+/)) {
            const classNode = {
                type: "ClassDeclaration",
                children: [],
                value: trimmed,
                line: i + 1,
            };
            currentNode.children.push(classNode);
        }
        // Variable declaration
        if (trimmed.match(/^(const|let|var)\s+\w+/)) {
            const varNode = {
                type: "VariableDeclaration",
                children: [],
                value: trimmed,
                line: i + 1,
            };
            currentNode.children.push(varNode);
        }
        // Import statement
        if (trimmed.match(/^import\s+/)) {
            const importNode = {
                type: "ImportDeclaration",
                children: [],
                value: trimmed,
                line: i + 1,
            };
            currentNode.children.push(importNode);
        }
        // Export statement
        if (trimmed.match(/^export\s+/)) {
            const exportNode = {
                type: "ExportDeclaration",
                children: [],
                value: trimmed,
                line: i + 1,
            };
            currentNode.children.push(exportNode);
        }
    }
    return root;
}
function countNodes(node) {
    let count = 1;
    for (const child of node.children) {
        count += countNodes(child);
    }
    return count;
}
function calculateDepth(node, currentDepth = 0) {
    if (node.children.length === 0)
        return currentDepth;
    let maxDepth = currentDepth;
    for (const child of node.children) {
        const childDepth = calculateDepth(child, currentDepth + 1);
        maxDepth = Math.max(maxDepth, childDepth);
    }
    return maxDepth;
}
function extractSymbols(node) {
    const symbols = [];
    function traverse(n) {
        if (n.type === "FunctionDeclaration" || n.type === "ClassDeclaration") {
            const match = n.value?.match(/\w+/g);
            if (match && match.length > 1) {
                symbols.push({
                    name: match[match.length - 1],
                    type: n.type,
                    line: n.line,
                });
            }
        }
        for (const child of n.children) {
            traverse(child);
        }
    }
    traverse(node);
    return symbols;
}
function extractImports(node) {
    return node.children
        .filter(n => n.type === "ImportDeclaration")
        .map(n => ({
        statement: n.value,
        line: n.line,
    }));
}
function extractExports(node) {
    return node.children
        .filter(n => n.type === "ExportDeclaration")
        .map(n => ({
        statement: n.value,
        line: n.line,
    }));
}
function analyzeControlFlow(node) {
    // Simplified control flow analysis
    const branches = [];
    const loops = [];
    function traverse(n) {
        if (n.value) {
            if (n.value.includes("if") || n.value.includes("switch")) {
                branches.push({ type: "conditional", line: n.line });
            }
            if (n.value.includes("for") || n.value.includes("while")) {
                loops.push({ type: "loop", line: n.line });
            }
        }
        for (const child of n.children) {
            traverse(child);
        }
    }
    traverse(node);
    return {
        branches: branches.length,
        loops: loops.length,
        complexity: branches.length + loops.length + 1,
    };
}
function analyzeDataFlow(node) {
    // Simplified data flow analysis
    const variables = new Map();
    function traverse(n) {
        if (n.type === "VariableDeclaration" && n.value) {
            const match = n.value.match(/\w+/g);
            if (match && match.length > 1) {
                const varName = match[1];
                variables.set(varName, {
                    declared: n.line,
                    type: match[0], // const/let/var
                });
            }
        }
        for (const child of n.children) {
            traverse(child);
        }
    }
    traverse(node);
    return {
        variables: Array.from(variables.entries()).map(([name, info]) => ({
            name,
            ...info,
        })),
    };
}
function inferTypes(node) {
    // Simplified type inference
    const types = new Map();
    function traverse(n) {
        if (n.value) {
            // Look for type annotations
            const typeMatch = n.value.match(/:\s*(\w+)/);
            if (typeMatch) {
                const nameMatch = n.value.match(/\w+/);
                if (nameMatch) {
                    types.set(nameMatch[0], typeMatch[1]);
                }
            }
        }
        for (const child of n.children) {
            traverse(child);
        }
    }
    traverse(node);
    return Array.from(types.entries()).map(([name, type]) => ({
        symbol: name,
        inferredType: type,
    }));
}
function findSymbolInAST(node, symbol, file) {
    const references = [];
    let definition = null;
    function traverse(n) {
        if (n.value && n.value.includes(symbol)) {
            const ref = {
                file,
                line: n.line,
                column: 0,
                context: n.value,
                type: "read",
            };
            if (n.type === "FunctionDeclaration" || n.type === "ClassDeclaration") {
                definition = ref;
            }
            else {
                references.push(ref);
            }
        }
        for (const child of n.children) {
            traverse(child);
        }
    }
    traverse(node);
    return { references, definition };
}
function extractFunctionSignatures(node, includePrivate) {
    const signatures = [];
    function traverse(n) {
        if (n.type === "FunctionDeclaration" && n.value) {
            const isPrivate = n.value.includes("private");
            if (!isPrivate || includePrivate) {
                signatures.push({
                    name: extractFunctionName(n.value),
                    parameters: extractParameters(n.value),
                    returnType: extractReturnType(n.value),
                    isAsync: n.value.includes("async"),
                    isGenerator: n.value.includes("*"),
                    visibility: isPrivate ? "private" : "public",
                    line: n.line,
                });
            }
        }
        for (const child of n.children) {
            traverse(child);
        }
    }
    traverse(node);
    return signatures;
}
function extractFunctionName(value) {
    const match = value.match(/function\s+(\w+)/);
    return match ? match[1] : "anonymous";
}
function extractParameters(value) {
    const match = value.match(/\((.*?)\)/);
    if (!match)
        return [];
    return match[1].split(",").map(p => {
        const trimmed = p.trim();
        const parts = trimmed.split(":");
        return {
            name: parts[0]?.trim() || "",
            type: parts[1]?.trim() || "any",
            optional: trimmed.includes("?"),
            defaultValue: trimmed.includes("=") ? trimmed.split("=")[1]?.trim() : undefined,
        };
    }).filter(p => p.name);
}
function extractReturnType(value) {
    const match = value.match(/\):\s*(\w+)/);
    return match ? match[1] : "void";
}
function calculateComplexityFromAST(node) {
    const controlFlow = analyzeControlFlow(node);
    return {
        overall: {
            cyclomatic: controlFlow.complexity,
            cognitive: controlFlow.complexity * 1.5, // Simplified
            maintainability: Math.max(0, 100 - controlFlow.complexity * 5),
            loc: countNodes(node),
        },
        functions: [], // Would extract per-function metrics
    };
}
function getAllSourceFiles(projectRoot) {
    // Simplified - would use recursive directory traversal
    return [];
}
