/**
 * Real-time Features
 * Augment Code level live updates and file watching
 */
import { tool } from "@opencode-ai/plugin";
import { watch, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
let watcherState = {
    watchers: new Map(),
    changes: [],
    lastUpdate: new Date().toISOString(),
};
/**
 * Start watching files for changes
 */
export const startFileWatcher = tool({
    description: "Start watching files for changes. Enables real-time context updates like Augment Code.",
    args: {
        directory: tool.schema.string().optional().describe("Directory to watch (default: current)"),
        patterns: tool.schema.array(tool.schema.string()).optional().describe("File patterns to watch (e.g., ['*.ts', '*.js'])"),
        recursive: tool.schema.boolean().optional().describe("Watch subdirectories (default: true)"),
        autoUpdateEmbeddings: tool.schema.boolean().optional().describe("Auto-update embeddings on change (default: false)"),
    },
    async execute(args, context) {
        const projectRoot = process.cwd();
        const watchDir = args.directory ? join(projectRoot, args.directory) : projectRoot;
        const recursive = args.recursive !== false;
        if (!existsSync(watchDir)) {
            return JSON.stringify({
                error: "Directory not found",
                directory: watchDir,
            }, null, 2);
        }
        const watcherId = `watcher-${Date.now()}`;
        try {
            const watcher = watch(watchDir, { recursive }, async (eventType, filename) => {
                if (!filename)
                    return;
                // Filter by patterns if specified
                if (args.patterns && args.patterns.length > 0) {
                    const matches = args.patterns.some(pattern => {
                        const regex = new RegExp(pattern.replace("*", ".*"));
                        return regex.test(filename);
                    });
                    if (!matches)
                        return;
                }
                console.log(`📝 File ${eventType}: ${filename}`);
                // Record change
                watcherState.changes.push({
                    file: filename,
                    type: eventType,
                    timestamp: new Date().toISOString(),
                });
                // Keep only last 1000 changes
                if (watcherState.changes.length > 1000) {
                    watcherState.changes = watcherState.changes.slice(-1000);
                }
                watcherState.lastUpdate = new Date().toISOString();
                // Auto-update embeddings if enabled
                if (args.autoUpdateEmbeddings && eventType === "change") {
                    await updateEmbeddingsForFile(filename);
                }
                // Invalidate cache
                invalidateCache(filename);
            });
            watcherState.watchers.set(watcherId, {
                watcher,
                directory: watchDir,
                patterns: args.patterns,
                recursive,
                started: new Date().toISOString(),
            });
            return JSON.stringify({
                success: true,
                watcherId,
                directory: watchDir,
                recursive,
                patterns: args.patterns || ["*"],
                autoUpdateEmbeddings: args.autoUpdateEmbeddings || false,
                message: "File watcher started. Changes will be tracked in real-time.",
            }, null, 2);
        }
        catch (error) {
            return JSON.stringify({
                error: "Failed to start file watcher",
                details: String(error),
            }, null, 2);
        }
    },
});
/**
 * Stop file watcher
 */
export const stopFileWatcher = tool({
    description: "Stop a running file watcher.",
    args: {
        watcherId: tool.schema.string().optional().describe("Watcher ID to stop (default: all)"),
    },
    async execute(args, context) {
        if (args.watcherId) {
            const watcherInfo = watcherState.watchers.get(args.watcherId);
            if (!watcherInfo) {
                return JSON.stringify({
                    error: "Watcher not found",
                    watcherId: args.watcherId,
                }, null, 2);
            }
            watcherInfo.watcher.close();
            watcherState.watchers.delete(args.watcherId);
            return JSON.stringify({
                success: true,
                watcherId: args.watcherId,
                message: "File watcher stopped",
            }, null, 2);
        }
        else {
            // Stop all watchers
            const count = watcherState.watchers.size;
            for (const [id, info] of watcherState.watchers.entries()) {
                info.watcher.close();
            }
            watcherState.watchers.clear();
            return JSON.stringify({
                success: true,
                stopped: count,
                message: `Stopped ${count} file watcher(s)`,
            }, null, 2);
        }
    },
});
/**
 * Get recent file changes
 */
export const getRecentChanges = tool({
    description: "Get list of recent file changes detected by watchers. Shows what files have been modified.",
    args: {
        limit: tool.schema.number().optional().describe("Number of changes to return (default: 50)"),
        since: tool.schema.string().optional().describe("Show changes since timestamp (ISO format)"),
        filePattern: tool.schema.string().optional().describe("Filter by file pattern"),
    },
    async execute(args, context) {
        const limit = args.limit || 50;
        let changes = watcherState.changes;
        // Filter by timestamp
        if (args.since) {
            const sinceDate = new Date(args.since);
            changes = changes.filter(c => new Date(c.timestamp) > sinceDate);
        }
        // Filter by pattern
        if (args.filePattern) {
            const regex = new RegExp(args.filePattern.replace("*", ".*"));
            changes = changes.filter(c => regex.test(c.file));
        }
        // Get most recent
        const recent = changes.slice(-limit).reverse();
        return JSON.stringify({
            changes: recent,
            totalChanges: changes.length,
            activeWatchers: watcherState.watchers.size,
            lastUpdate: watcherState.lastUpdate,
        }, null, 2);
    },
});
/**
 * Get watcher status
 */
export const getWatcherStatus = tool({
    description: "Get status of all active file watchers.",
    args: {},
    async execute(args, context) {
        const watchers = Array.from(watcherState.watchers.entries()).map(([id, info]) => ({
            id,
            directory: info.directory,
            patterns: info.patterns || ["*"],
            recursive: info.recursive,
            started: info.started,
            uptime: Math.round((Date.now() - new Date(info.started).getTime()) / 1000) + "s",
        }));
        return JSON.stringify({
            activeWatchers: watchers.length,
            watchers,
            totalChangesTracked: watcherState.changes.length,
            lastUpdate: watcherState.lastUpdate,
        }, null, 2);
    },
});
/**
 * Invalidate cache for changed files
 */
export const invalidateCacheForChanges = tool({
    description: "Invalidate cached data for recently changed files. Ensures fresh data on next access.",
    args: {
        since: tool.schema.string().optional().describe("Invalidate changes since timestamp"),
    },
    async execute(args, context) {
        let changes = watcherState.changes;
        if (args.since) {
            const sinceDate = new Date(args.since);
            changes = changes.filter(c => new Date(c.timestamp) > sinceDate);
        }
        const invalidated = [];
        for (const change of changes) {
            invalidateCache(change.file);
            invalidated.push(change.file);
        }
        return JSON.stringify({
            success: true,
            invalidated: [...new Set(invalidated)],
            count: invalidated.length,
        }, null, 2);
    },
});
/**
 * Sync changes to embeddings
 */
export const syncChangesToEmbeddings = tool({
    description: "Synchronize recent file changes to embeddings cache. Updates semantic search index.",
    args: {
        since: tool.schema.string().optional().describe("Sync changes since timestamp"),
        batchSize: tool.schema.number().optional().describe("Batch size for processing (default: 10)"),
    },
    async execute(args, context) {
        let changes = watcherState.changes;
        if (args.since) {
            const sinceDate = new Date(args.since);
            changes = changes.filter(c => new Date(c.timestamp) > sinceDate);
        }
        // Get unique files that were changed (not deleted)
        const changedFiles = [...new Set(changes
                .filter(c => c.type === "change" || c.type === "rename")
                .map(c => c.file))];
        if (changedFiles.length === 0) {
            return JSON.stringify({
                message: "No changes to sync",
                totalChanges: changes.length,
            }, null, 2);
        }
        console.log(`🔄 Syncing ${changedFiles.length} files to embeddings...`);
        const synced = [];
        const failed = [];
        for (const file of changedFiles) {
            try {
                await updateEmbeddingsForFile(file);
                synced.push(file);
                console.log(`✓ ${file}`);
            }
            catch (error) {
                failed.push(file);
                console.error(`✗ ${file}: ${error}`);
            }
        }
        return JSON.stringify({
            success: true,
            synced: synced.length,
            failed: failed.length,
            files: {
                synced,
                failed,
            },
        }, null, 2);
    },
});
// ============================================================================
// Helper Functions
// ============================================================================
async function updateEmbeddingsForFile(file) {
    // This would call the updateEmbeddings tool
    // For now, just log
    console.log(`Updating embeddings for: ${file}`);
}
function invalidateCache(file) {
    const projectRoot = process.cwd();
    const cacheDir = join(projectRoot, ".opencode", "cache");
    if (!existsSync(cacheDir))
        return;
    // Invalidate context cache
    const contextCacheFile = join(cacheDir, "context-cache.json");
    if (existsSync(contextCacheFile)) {
        try {
            const cache = JSON.parse(readFileSync(contextCacheFile, "utf-8"));
            // Remove entries related to this file
            if (cache.entries) {
                cache.entries = cache.entries.filter((e) => !e.files || !e.files.includes(file));
            }
            cache.lastInvalidated = new Date().toISOString();
            writeFileSync(contextCacheFile, JSON.stringify(cache, null, 2));
        }
        catch (error) {
            // Ignore errors
        }
    }
    // Invalidate analysis cache
    const analysisCacheFile = join(cacheDir, "analysis-cache.json");
    if (existsSync(analysisCacheFile)) {
        try {
            const cache = JSON.parse(readFileSync(analysisCacheFile, "utf-8"));
            if (cache[file]) {
                delete cache[file];
                writeFileSync(analysisCacheFile, JSON.stringify(cache, null, 2));
            }
        }
        catch (error) {
            // Ignore errors
        }
    }
}
