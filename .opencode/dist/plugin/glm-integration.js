/**
 * GLM-4.6 Integration Plugin
 * Enhanced integration with Z.AI GLM-4.6 model
 * Provides superior context engineering and code generation
 */
export const GLMIntegration = async ({ project, client, $, directory, worktree }) => {
    console.log("🌟 GLM-4.6 Integration initialized");
    // GLM-4.6 configuration
    const glmConfig = {
        model: "glm-4.6",
        maxTokens: 200000, // GLM-4.6 has 200K context window
        temperature: 0.7,
        topP: 0.9,
    };
    // Context cache for optimization
    const contextCache = new Map();
    return {
        // Enhance prompts with GLM-4.6 specific optimizations
        "message.create.before": async (input, output) => {
            const originalMessage = output.message;
            // Build enhanced context for GLM-4.6
            const enhancedContext = await buildEnhancedContext(originalMessage, directory);
            // Add GLM-4.6 specific instructions
            const glmInstructions = `
You are an expert software engineer using GLM-4.6, a state-of-the-art coding model with:
- 200K token context window for comprehensive codebase understanding
- Advanced reasoning capabilities for complex problem-solving
- Superior code generation with best practices

Current project: ${project?.name || "Unknown"}
Working directory: ${directory}

${enhancedContext}

Please provide detailed, production-ready code with:
1. Comprehensive error handling
2. Clear documentation
3. Type safety
4. Performance optimization
5. Best practices

Original request: ${originalMessage}
`;
            output.message = glmInstructions;
            console.log(`📝 Enhanced prompt for GLM-4.6 (${glmInstructions.length} chars)`);
        },
        // Optimize tool calls for GLM-4.6
        "tool.execute.before": async (input, output) => {
            const toolName = input.tool;
            // Add GLM-4.6 specific parameters
            if (toolName === "buildContext") {
                output.args.maxTokens = glmConfig.maxTokens;
                output.args.optimizeForGLM = true;
            }
            // Cache frequently used contexts
            const cacheKey = `${toolName}:${JSON.stringify(output.args)}`;
            if (contextCache.has(cacheKey)) {
                console.log(`💾 Using cached context for ${toolName}`);
                output.result = contextCache.get(cacheKey);
            }
        },
        // Cache results for future use
        "tool.execute.after": async (input, output) => {
            const toolName = input.tool;
            const cacheKey = `${toolName}:${JSON.stringify(input.args)}`;
            // Cache context-related tool results
            if (["buildContext", "indexCodebase", "analyzeCodeStructure"].includes(toolName)) {
                contextCache.set(cacheKey, output.result);
                console.log(`💾 Cached result for ${toolName}`);
            }
        },
        // Monitor and optimize performance
        event: async ({ event }) => {
            if (event.type === "session.start") {
                console.log("🚀 GLM-4.6 session started");
                console.log(`📊 Context window: ${glmConfig.maxTokens} tokens`);
                contextCache.clear();
            }
            if (event.type === "session.idle") {
                console.log(`💾 Context cache size: ${contextCache.size} entries`);
            }
            if (event.type === "session.end") {
                console.log("🏁 GLM-4.6 session ended");
                console.log(`📈 Total cached contexts: ${contextCache.size}`);
                contextCache.clear();
            }
        },
    };
};
// ============================================================================
// Context Engineering for GLM-4.6
// ============================================================================
async function buildEnhancedContext(message, directory) {
    let context = "";
    // Add project structure overview
    context += "## Project Structure\n";
    context += await getProjectStructure(directory);
    context += "\n\n";
    // Add relevant code context based on message
    const keywords = extractKeywords(message);
    if (keywords.length > 0) {
        context += "## Relevant Context\n";
        context += `Keywords detected: ${keywords.join(", ")}\n`;
        context += "\n";
    }
    // Add coding standards and best practices
    context += "## Coding Standards\n";
    context += getCodingStandards();
    context += "\n\n";
    return context;
}
async function getProjectStructure(directory) {
    try {
        const { readdir, stat } = await import("fs/promises");
        const { join } = await import("path");
        const structure = [];
        const excludeDirs = ["node_modules", ".git", "dist", "build", ".next"];
        async function walk(dir, prefix = "", depth = 0) {
            if (depth > 2)
                return; // Limit depth
            const entries = await readdir(dir);
            for (const entry of entries.slice(0, 20)) {
                // Limit entries
                if (excludeDirs.includes(entry))
                    continue;
                const fullPath = join(dir, entry);
                const stats = await stat(fullPath);
                if (stats.isDirectory()) {
                    structure.push(`${prefix}📁 ${entry}/`);
                    await walk(fullPath, prefix + "  ", depth + 1);
                }
                else {
                    structure.push(`${prefix}📄 ${entry}`);
                }
            }
        }
        await walk(directory);
        return structure.join("\n");
    }
    catch (error) {
        return "Unable to read project structure";
    }
}
function extractKeywords(message) {
    const keywords = [];
    // Extract potential file names
    const filePattern = /\b\w+\.(ts|js|tsx|jsx|py|java|go|rs)\b/g;
    const files = message.match(filePattern);
    if (files)
        keywords.push(...files);
    // Extract potential function/class names (CamelCase or snake_case)
    const namePattern = /\b[A-Z][a-zA-Z0-9]+\b|\b[a-z]+_[a-z_]+\b/g;
    const names = message.match(namePattern);
    if (names)
        keywords.push(...names.slice(0, 5));
    return [...new Set(keywords)];
}
function getCodingStandards() {
    return `- Use TypeScript for type safety
- Follow functional programming principles where appropriate
- Write comprehensive JSDoc comments
- Implement proper error handling with try-catch
- Use async/await for asynchronous operations
- Follow SOLID principles
- Write unit tests for all functions
- Use meaningful variable and function names
- Keep functions small and focused (< 50 lines)
- Avoid code duplication (DRY principle)`;
}
//# sourceMappingURL=glm-integration.js.map