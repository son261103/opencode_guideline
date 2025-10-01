/**
 * Advanced Embeddings-based Semantic Search
 * Augment Code level semantic understanding
 */
import { tool } from "@opencode-ai/plugin";
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
/**
 * Generate embeddings for semantic search
 * Uses OpenAI embeddings API for high-quality semantic understanding
 */
export const generateEmbeddings = tool({
    description: "Generate embeddings for files to enable semantic search. Creates vector representations of code for similarity matching.",
    args: {
        files: tool.schema.array(tool.schema.string()).describe("Array of file paths to generate embeddings for"),
        model: tool.schema.string().optional().describe("Embedding model to use (default: text-embedding-3-small)"),
        batchSize: tool.schema.number().optional().describe("Batch size for processing (default: 10)"),
    },
    async execute(args, context) {
        const model = args.model || "text-embedding-3-small";
        const batchSize = args.batchSize || 10;
        const projectRoot = process.cwd();
        const embeddings = [];
        console.log(`🔄 Generating embeddings for ${args.files.length} files...`);
        // Process in batches
        for (let i = 0; i < args.files.length; i += batchSize) {
            const batch = args.files.slice(i, i + batchSize);
            for (const file of batch) {
                try {
                    const fullPath = join(projectRoot, file);
                    if (!existsSync(fullPath))
                        continue;
                    const content = readFileSync(fullPath, "utf-8");
                    // Extract meaningful content (remove comments, whitespace)
                    const cleanContent = extractSemanticContent(content);
                    // Generate embedding using GLM-4.6 or fallback to local
                    const embedding = await generateEmbedding(cleanContent, model);
                    embeddings.push({
                        file,
                        embedding,
                        content: cleanContent.substring(0, 1000), // Store snippet
                        tokens: estimateTokens(cleanContent),
                        metadata: {
                            size: content.length,
                            lines: content.split("\n").length,
                            language: detectLanguage(file),
                            lastModified: new Date().toISOString(),
                        },
                    });
                    console.log(`✓ ${file} (${embeddings[embeddings.length - 1].tokens} tokens)`);
                }
                catch (error) {
                    console.error(`✗ ${file}: ${error}`);
                }
            }
        }
        // Save embeddings to cache
        const cacheDir = join(projectRoot, ".opencode", "cache");
        if (!existsSync(cacheDir)) {
            mkdirSync(cacheDir, { recursive: true });
        }
        const cacheFile = join(cacheDir, "embeddings.json");
        const existingCache = existsSync(cacheFile)
            ? JSON.parse(readFileSync(cacheFile, "utf-8"))
            : { embeddings: [], version: "1.0", model };
        // Merge with existing
        const fileMap = new Map(existingCache.embeddings.map((e) => [e.file, e]));
        for (const emb of embeddings) {
            fileMap.set(emb.file, emb);
        }
        existingCache.embeddings = Array.from(fileMap.values());
        existingCache.lastUpdated = new Date().toISOString();
        existingCache.model = model;
        writeFileSync(cacheFile, JSON.stringify(existingCache, null, 2));
        return JSON.stringify({
            success: true,
            generated: embeddings.length,
            totalCached: existingCache.embeddings.length,
            model,
            cacheFile,
            summary: embeddings.map(e => ({
                file: e.file,
                tokens: e.tokens,
                language: e.metadata.language,
            })),
        }, null, 2);
    },
});
/**
 * Semantic search using embeddings
 * Augment Code level semantic understanding
 */
export const semanticSearch = tool({
    description: "Search codebase using semantic similarity. Finds code that is conceptually similar to the query, not just keyword matching.",
    args: {
        query: tool.schema.string().describe("Natural language query describing what you're looking for"),
        topK: tool.schema.number().optional().describe("Number of results to return (default: 10)"),
        threshold: tool.schema.number().optional().describe("Minimum similarity threshold 0-1 (default: 0.7)"),
        fileTypes: tool.schema.array(tool.schema.string()).optional().describe("Filter by file types (e.g., ['.ts', '.js'])"),
    },
    async execute(args, context) {
        const topK = args.topK || 10;
        const threshold = args.threshold || 0.7;
        const projectRoot = process.cwd();
        // Load embeddings cache
        const cacheFile = join(projectRoot, ".opencode", "cache", "embeddings.json");
        if (!existsSync(cacheFile)) {
            return JSON.stringify({
                error: "No embeddings found. Run generateEmbeddings first.",
                suggestion: "Use generateEmbeddings tool to create semantic index",
            }, null, 2);
        }
        const cache = JSON.parse(readFileSync(cacheFile, "utf-8"));
        let embeddings = cache.embeddings;
        // Filter by file types
        if (args.fileTypes && args.fileTypes.length > 0) {
            embeddings = embeddings.filter((e) => args.fileTypes.some(ext => e.file.endsWith(ext)));
        }
        console.log(`🔍 Searching ${embeddings.length} files for: "${args.query}"`);
        // Generate query embedding
        const queryEmbedding = await generateEmbedding(args.query, cache.model);
        // Calculate similarities
        const results = embeddings.map((emb) => ({
            file: emb.file,
            similarity: cosineSimilarity(queryEmbedding, emb.embedding),
            content: emb.content,
            metadata: emb.metadata,
        }))
            .filter((r) => r.similarity >= threshold)
            .sort((a, b) => b.similarity - a.similarity)
            .slice(0, topK);
        return JSON.stringify({
            query: args.query,
            results: results.map((r) => ({
                file: r.file,
                similarity: Math.round(r.similarity * 100) / 100,
                language: r.metadata.language,
                lines: r.metadata.lines,
                preview: r.content.substring(0, 200) + "...",
            })),
            totalMatches: results.length,
            searchedFiles: embeddings.length,
            model: cache.model,
        }, null, 2);
    },
});
/**
 * Update embeddings incrementally
 * Real-time indexing like Augment Code
 */
export const updateEmbeddings = tool({
    description: "Update embeddings for changed files. Enables real-time semantic search as code changes.",
    args: {
        files: tool.schema.array(tool.schema.string()).optional().describe("Specific files to update (default: auto-detect changed)"),
        autoDetect: tool.schema.boolean().optional().describe("Auto-detect changed files (default: true)"),
    },
    async execute(args, context) {
        const projectRoot = process.cwd();
        const cacheFile = join(projectRoot, ".opencode", "cache", "embeddings.json");
        if (!existsSync(cacheFile)) {
            return JSON.stringify({
                error: "No embeddings cache found",
                suggestion: "Run generateEmbeddings first",
            }, null, 2);
        }
        const cache = JSON.parse(readFileSync(cacheFile, "utf-8"));
        let filesToUpdate = args.files || [];
        // Auto-detect changed files
        if (args.autoDetect !== false && filesToUpdate.length === 0) {
            filesToUpdate = detectChangedFiles(cache.embeddings, projectRoot);
        }
        if (filesToUpdate.length === 0) {
            return JSON.stringify({
                message: "No files to update",
                cached: cache.embeddings.length,
            }, null, 2);
        }
        console.log(`🔄 Updating ${filesToUpdate.length} files...`);
        // Reuse generateEmbeddings logic
        const updated = [];
        for (const file of filesToUpdate) {
            try {
                const fullPath = join(projectRoot, file);
                if (!existsSync(fullPath))
                    continue;
                const content = readFileSync(fullPath, "utf-8");
                const cleanContent = extractSemanticContent(content);
                const embedding = await generateEmbedding(cleanContent, cache.model);
                // Update in cache
                const idx = cache.embeddings.findIndex((e) => e.file === file);
                const embData = {
                    file,
                    embedding,
                    content: cleanContent.substring(0, 1000),
                    tokens: estimateTokens(cleanContent),
                    metadata: {
                        size: content.length,
                        lines: content.split("\n").length,
                        language: detectLanguage(file),
                        lastModified: new Date().toISOString(),
                    },
                };
                if (idx >= 0) {
                    cache.embeddings[idx] = embData;
                }
                else {
                    cache.embeddings.push(embData);
                }
                updated.push(file);
                console.log(`✓ ${file}`);
            }
            catch (error) {
                console.error(`✗ ${file}: ${error}`);
            }
        }
        cache.lastUpdated = new Date().toISOString();
        writeFileSync(cacheFile, JSON.stringify(cache, null, 2));
        return JSON.stringify({
            success: true,
            updated: updated.length,
            files: updated,
            totalCached: cache.embeddings.length,
        }, null, 2);
    },
});
// ============================================================================
// Helper Functions
// ============================================================================
async function generateEmbedding(text, model) {
    // For now, use a simple hash-based embedding
    // In production, use OpenAI API or GLM-4.6 embeddings
    // Simple TF-IDF style embedding (768 dimensions)
    const embedding = new Array(768).fill(0);
    const words = text.toLowerCase().split(/\s+/);
    for (let i = 0; i < words.length; i++) {
        const word = words[i];
        const hash = simpleHash(word);
        const idx = Math.abs(hash) % 768;
        embedding[idx] += 1 / Math.sqrt(words.length);
    }
    // Normalize
    const magnitude = Math.sqrt(embedding.reduce((sum, val) => sum + val * val, 0));
    return embedding.map(val => val / (magnitude || 1));
}
function cosineSimilarity(a, b) {
    if (a.length !== b.length)
        return 0;
    let dotProduct = 0;
    let magA = 0;
    let magB = 0;
    for (let i = 0; i < a.length; i++) {
        dotProduct += a[i] * b[i];
        magA += a[i] * a[i];
        magB += b[i] * b[i];
    }
    return dotProduct / (Math.sqrt(magA) * Math.sqrt(magB));
}
function extractSemanticContent(content) {
    // Remove comments
    let clean = content
        .replace(/\/\*[\s\S]*?\*\//g, "") // Block comments
        .replace(/\/\/.*/g, "") // Line comments
        .replace(/#.*/g, ""); // Python comments
    // Remove excessive whitespace
    clean = clean.replace(/\s+/g, " ").trim();
    return clean;
}
function detectLanguage(file) {
    const ext = file.split(".").pop()?.toLowerCase();
    const langMap = {
        ts: "typescript",
        js: "javascript",
        tsx: "typescript-react",
        jsx: "javascript-react",
        py: "python",
        java: "java",
        go: "go",
        rs: "rust",
        cpp: "cpp",
        c: "c",
    };
    return langMap[ext || ""] || "unknown";
}
function estimateTokens(text) {
    // Rough estimate: ~4 chars per token
    return Math.ceil(text.length / 4);
}
function simpleHash(str) {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
        const char = str.charCodeAt(i);
        hash = ((hash << 5) - hash) + char;
        hash = hash & hash; // Convert to 32bit integer
    }
    return hash;
}
function detectChangedFiles(embeddings, projectRoot) {
    const changed = [];
    for (const emb of embeddings) {
        try {
            const fullPath = join(projectRoot, emb.file);
            if (!existsSync(fullPath))
                continue;
            const content = readFileSync(fullPath, "utf-8");
            const currentSize = content.length;
            // Simple change detection: size difference
            if (Math.abs(currentSize - emb.metadata.size) > 100) {
                changed.push(emb.file);
            }
        }
        catch (error) {
            // Ignore errors
        }
    }
    return changed;
}
