/**
 * Git Integration Tools
 * Augment Code level git history and context understanding
 */
import { tool } from "@opencode-ai/plugin";
import { execSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
/**
 * Analyze git history for context
 */
export const analyzeGitHistory = tool({
    description: "Analyze git commit history to understand code evolution. Provides context about why code was written the way it is.",
    args: {
        file: tool.schema.string().optional().describe("Specific file to analyze (default: all)"),
        limit: tool.schema.number().optional().describe("Number of commits to analyze (default: 50)"),
        since: tool.schema.string().optional().describe("Analyze commits since date (e.g., '2024-01-01')"),
        author: tool.schema.string().optional().describe("Filter by author"),
    },
    async execute(args, context) {
        const projectRoot = process.cwd();
        if (!isGitRepository(projectRoot)) {
            return JSON.stringify({
                error: "Not a git repository",
                suggestion: "Initialize git with: git init",
            }, null, 2);
        }
        const limit = args.limit || 50;
        let gitCommand = `git log --pretty=format:"%H|%an|%ae|%ad|%s" --date=iso -n ${limit}`;
        if (args.file) {
            gitCommand += ` -- ${args.file}`;
        }
        if (args.since) {
            gitCommand += ` --since="${args.since}"`;
        }
        if (args.author) {
            gitCommand += ` --author="${args.author}"`;
        }
        try {
            const output = execSync(gitCommand, { cwd: projectRoot, encoding: "utf-8" });
            const commits = parseGitLog(output);
            // Analyze patterns
            const analysis = analyzeCommitPatterns(commits);
            return JSON.stringify({
                file: args.file || "all files",
                commits: commits.map(c => ({
                    hash: c.hash.substring(0, 8),
                    author: c.author,
                    date: c.date,
                    message: c.message,
                })),
                analysis: {
                    totalCommits: commits.length,
                    authors: analysis.authors,
                    mostActiveAuthor: analysis.mostActiveAuthor,
                    commitFrequency: analysis.commitFrequency,
                    commonKeywords: analysis.commonKeywords,
                },
            }, null, 2);
        }
        catch (error) {
            return JSON.stringify({
                error: "Failed to analyze git history",
                details: String(error),
            }, null, 2);
        }
    },
});
/**
 * Get git blame for understanding code authorship
 */
export const getGitBlame = tool({
    description: "Get git blame information to understand who wrote each line and when. Helps understand code ownership and history.",
    args: {
        file: tool.schema.string().describe("File to get blame for"),
        startLine: tool.schema.number().optional().describe("Start line number"),
        endLine: tool.schema.number().optional().describe("End line number"),
    },
    async execute(args, context) {
        const projectRoot = process.cwd();
        const fullPath = join(projectRoot, args.file);
        if (!existsSync(fullPath)) {
            return JSON.stringify({
                error: "File not found",
                file: args.file,
            }, null, 2);
        }
        if (!isGitRepository(projectRoot)) {
            return JSON.stringify({
                error: "Not a git repository",
            }, null, 2);
        }
        try {
            let gitCommand = `git blame --line-porcelain ${args.file}`;
            if (args.startLine && args.endLine) {
                gitCommand += ` -L ${args.startLine},${args.endLine}`;
            }
            const output = execSync(gitCommand, { cwd: projectRoot, encoding: "utf-8" });
            const blameInfo = parseGitBlame(output);
            return JSON.stringify({
                file: args.file,
                lines: blameInfo.map(b => ({
                    line: b.line,
                    hash: b.hash.substring(0, 8),
                    author: b.author,
                    date: b.date,
                    content: b.content,
                })),
                summary: {
                    totalLines: blameInfo.length,
                    authors: [...new Set(blameInfo.map(b => b.author))],
                    oldestChange: blameInfo.reduce((oldest, b) => new Date(b.date) < new Date(oldest.date) ? b : oldest).date,
                    newestChange: blameInfo.reduce((newest, b) => new Date(b.date) > new Date(newest.date) ? b : newest).date,
                },
            }, null, 2);
        }
        catch (error) {
            return JSON.stringify({
                error: "Failed to get git blame",
                details: String(error),
            }, null, 2);
        }
    },
});
/**
 * Get commit context for understanding changes
 */
export const getCommitContext = tool({
    description: "Get detailed context about a specific commit. Shows what changed and why.",
    args: {
        hash: tool.schema.string().describe("Commit hash (full or short)"),
        includeDiff: tool.schema.boolean().optional().describe("Include full diff (default: true)"),
    },
    async execute(args, context) {
        const projectRoot = process.cwd();
        if (!isGitRepository(projectRoot)) {
            return JSON.stringify({
                error: "Not a git repository",
            }, null, 2);
        }
        try {
            // Get commit details
            const detailsCommand = `git show --pretty=format:"%H|%an|%ae|%ad|%s|%b" --no-patch ${args.hash}`;
            const details = execSync(detailsCommand, { cwd: projectRoot, encoding: "utf-8" });
            const [hash, author, email, date, subject, body] = details.split("|");
            // Get changed files
            const filesCommand = `git show --name-status --pretty=format:"" ${args.hash}`;
            const filesOutput = execSync(filesCommand, { cwd: projectRoot, encoding: "utf-8" });
            const changedFiles = parseChangedFiles(filesOutput);
            const result = {
                commit: {
                    hash: hash.substring(0, 8),
                    fullHash: hash,
                    author,
                    email,
                    date,
                    subject,
                    body: body.trim(),
                },
                changes: {
                    files: changedFiles,
                    totalFiles: changedFiles.length,
                    additions: changedFiles.filter(f => f.status === "A").length,
                    modifications: changedFiles.filter(f => f.status === "M").length,
                    deletions: changedFiles.filter(f => f.status === "D").length,
                },
            };
            // Include diff if requested
            if (args.includeDiff !== false) {
                const diffCommand = `git show ${args.hash}`;
                const diff = execSync(diffCommand, { cwd: projectRoot, encoding: "utf-8" });
                result.diff = diff;
            }
            return JSON.stringify(result, null, 2);
        }
        catch (error) {
            return JSON.stringify({
                error: "Failed to get commit context",
                details: String(error),
            }, null, 2);
        }
    },
});
/**
 * Compare branches for understanding differences
 */
export const compareBranches = tool({
    description: "Compare two branches to understand differences. Helps with merge planning and code review.",
    args: {
        base: tool.schema.string().describe("Base branch (e.g., 'main')"),
        compare: tool.schema.string().describe("Branch to compare (e.g., 'feature/new-feature')"),
        includeCommits: tool.schema.boolean().optional().describe("Include commit list (default: true)"),
    },
    async execute(args, context) {
        const projectRoot = process.cwd();
        if (!isGitRepository(projectRoot)) {
            return JSON.stringify({
                error: "Not a git repository",
            }, null, 2);
        }
        try {
            // Get commits in compare branch not in base
            const commitsCommand = `git log ${args.base}..${args.compare} --pretty=format:"%H|%an|%ad|%s" --date=iso`;
            const commitsOutput = execSync(commitsCommand, { cwd: projectRoot, encoding: "utf-8" });
            const commits = parseGitLog(commitsOutput);
            // Get file changes
            const diffCommand = `git diff --name-status ${args.base}...${args.compare}`;
            const diffOutput = execSync(diffCommand, { cwd: projectRoot, encoding: "utf-8" });
            const changedFiles = parseChangedFiles(diffOutput);
            // Get statistics
            const statsCommand = `git diff --stat ${args.base}...${args.compare}`;
            const stats = execSync(statsCommand, { cwd: projectRoot, encoding: "utf-8" });
            return JSON.stringify({
                comparison: {
                    base: args.base,
                    compare: args.compare,
                },
                commits: args.includeCommits !== false ? commits.map(c => ({
                    hash: c.hash.substring(0, 8),
                    author: c.author,
                    date: c.date,
                    message: c.message,
                })) : undefined,
                changes: {
                    files: changedFiles,
                    totalFiles: changedFiles.length,
                    additions: changedFiles.filter(f => f.status === "A").length,
                    modifications: changedFiles.filter(f => f.status === "M").length,
                    deletions: changedFiles.filter(f => f.status === "D").length,
                },
                statistics: stats,
            }, null, 2);
        }
        catch (error) {
            return JSON.stringify({
                error: "Failed to compare branches",
                details: String(error),
            }, null, 2);
        }
    },
});
/**
 * Find when a line was changed
 */
export const findLineHistory = tool({
    description: "Find the history of a specific line of code. Traces when and why a line was changed.",
    args: {
        file: tool.schema.string().describe("File path"),
        line: tool.schema.number().describe("Line number"),
        limit: tool.schema.number().optional().describe("Number of changes to show (default: 10)"),
    },
    async execute(args, context) {
        const projectRoot = process.cwd();
        if (!isGitRepository(projectRoot)) {
            return JSON.stringify({
                error: "Not a git repository",
            }, null, 2);
        }
        try {
            const limit = args.limit || 10;
            const command = `git log -L ${args.line},${args.line}:${args.file} --pretty=format:"%H|%an|%ad|%s" --date=iso -n ${limit}`;
            const output = execSync(command, { cwd: projectRoot, encoding: "utf-8" });
            const history = parseLineHistory(output);
            return JSON.stringify({
                file: args.file,
                line: args.line,
                history: history.map(h => ({
                    hash: h.hash.substring(0, 8),
                    author: h.author,
                    date: h.date,
                    message: h.message,
                    change: h.change,
                })),
                totalChanges: history.length,
            }, null, 2);
        }
        catch (error) {
            return JSON.stringify({
                error: "Failed to find line history",
                details: String(error),
            }, null, 2);
        }
    },
});
// ============================================================================
// Helper Functions
// ============================================================================
function isGitRepository(path) {
    return existsSync(join(path, ".git"));
}
function parseGitLog(output) {
    if (!output.trim())
        return [];
    return output.split("\n").map(line => {
        const [hash, author, email, date, message] = line.split("|");
        return { hash, author, email, date, message };
    });
}
function parseGitBlame(output) {
    const lines = [];
    const chunks = output.split("\n\n");
    for (const chunk of chunks) {
        const chunkLines = chunk.split("\n");
        const hashLine = chunkLines[0];
        if (!hashLine)
            continue;
        const hash = hashLine.split(" ")[0];
        let author = "";
        let date = "";
        let content = "";
        for (const line of chunkLines) {
            if (line.startsWith("author ")) {
                author = line.substring(7);
            }
            else if (line.startsWith("author-time ")) {
                const timestamp = parseInt(line.substring(12));
                date = new Date(timestamp * 1000).toISOString();
            }
            else if (line.startsWith("\t")) {
                content = line.substring(1);
            }
        }
        lines.push({
            line: lines.length + 1,
            hash,
            author,
            date,
            content,
        });
    }
    return lines;
}
function parseChangedFiles(output) {
    if (!output.trim())
        return [];
    return output.split("\n")
        .filter(line => line.trim())
        .map(line => {
        const parts = line.split("\t");
        return {
            status: parts[0],
            file: parts[1],
        };
    });
}
function analyzeCommitPatterns(commits) {
    const authors = new Map();
    const keywords = new Map();
    for (const commit of commits) {
        // Count authors
        authors.set(commit.author, (authors.get(commit.author) || 0) + 1);
        // Extract keywords
        const words = commit.message.toLowerCase().split(/\s+/);
        for (const word of words) {
            if (word.length > 3) {
                keywords.set(word, (keywords.get(word) || 0) + 1);
            }
        }
    }
    const mostActiveAuthor = Array.from(authors.entries())
        .sort((a, b) => b[1] - a[1])[0];
    const commonKeywords = Array.from(keywords.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .map(([word, count]) => ({ word, count }));
    return {
        authors: Array.from(authors.entries()).map(([name, count]) => ({ name, commits: count })),
        mostActiveAuthor: mostActiveAuthor ? mostActiveAuthor[0] : "unknown",
        commitFrequency: commits.length,
        commonKeywords,
    };
}
function parseLineHistory(output) {
    const history = [];
    const sections = output.split("\n\n");
    for (const section of sections) {
        const lines = section.split("\n");
        if (lines.length === 0)
            continue;
        const [hash, author, date, message] = lines[0].split("|");
        const change = lines.slice(1).join("\n");
        history.push({
            hash,
            author,
            date,
            message,
            change,
        });
    }
    return history;
}
