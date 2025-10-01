/**
 * Agent Orchestrator Plugin
 * Intelligent multi-agent coordination and task management
 * Integrates with GLM-4.6 for superior code generation
 */
export const AgentOrchestrator = async ({ project, client, $, directory, worktree }) => {
    console.log("🤖 Agent Orchestrator initialized");
    console.log(`📁 Project: ${project?.name || "Unknown"}`);
    console.log(`📂 Directory: ${directory}`);
    // Agent state management
    const agents = new Map();
    // Initialize specialized agents
    initializeAgents(agents);
    return {
        // Hook into message events to orchestrate agents
        "message.create.before": async (input, output) => {
            const userMessage = output.message;
            console.log(`\n🎯 New request: ${userMessage.substring(0, 100)}...`);
            // Analyze request and determine best agent
            const taskType = analyzeTaskType(userMessage);
            const bestAgent = selectBestAgent(agents, taskType);
            console.log(`📌 Task type: ${taskType}`);
            console.log(`👤 Assigned to: ${bestAgent.name}`);
            // Update agent status
            bestAgent.status = "working";
            bestAgent.currentTask = userMessage;
            // Store in agent memory
            bestAgent.memory.push({
                timestamp: new Date().toISOString(),
                task: userMessage,
                type: taskType,
            });
        },
        // Hook into tool execution to add context
        "tool.execute.before": async (input, output) => {
            const toolName = input.tool;
            // Enhance context for specific tools
            if (toolName === "buildContext" || toolName === "analyzeCodeStructure") {
                console.log(`🔍 Enhancing context for ${toolName}...`);
                // Add project-specific context
                if (project) {
                    output.args.projectContext = {
                        name: project.name,
                        directory: directory,
                        worktree: worktree,
                    };
                }
            }
            // Track tool usage
            const agent = Array.from(agents.values()).find((a) => a.status === "working");
            if (agent) {
                agent.toolsUsed.push(toolName);
            }
        },
        // Hook into tool execution completion
        "tool.execute.after": async (input, output) => {
            const toolName = input.tool;
            const result = output.result;
            console.log(`✅ Tool ${toolName} completed`);
            // Update agent state
            const agent = Array.from(agents.values()).find((a) => a.status === "working");
            if (agent) {
                agent.status = "idle";
                agent.currentTask = undefined;
            }
        },
        // Hook into session events
        event: async ({ event }) => {
            if (event.type === "session.start") {
                console.log("🚀 Session started - Agents ready");
                resetAgents(agents);
            }
            if (event.type === "session.idle") {
                console.log("💤 Session idle - Generating summary...");
                const summary = generateSessionSummary(agents);
                console.log(summary);
            }
            if (event.type === "session.end") {
                console.log("🏁 Session ended");
                const stats = generateAgentStats(agents);
                console.log(stats);
            }
        },
    };
};
function initializeAgents(agents) {
    const agentConfigs = [
        {
            id: "orchestrator-1",
            name: "Orchestrator",
            role: "orchestrator",
            status: "idle",
            capabilities: ["task_decomposition", "coordination", "planning"],
            memory: [],
            toolsUsed: [],
            tasksCompleted: 0,
        },
        {
            id: "executor-1",
            name: "Code Executor",
            role: "executor",
            status: "idle",
            capabilities: ["code_generation", "implementation", "refactoring"],
            memory: [],
            toolsUsed: [],
            tasksCompleted: 0,
        },
        {
            id: "analyzer-1",
            name: "Code Analyzer",
            role: "analyzer",
            status: "idle",
            capabilities: ["code_analysis", "dependency_analysis", "impact_analysis"],
            memory: [],
            toolsUsed: [],
            tasksCompleted: 0,
        },
        {
            id: "reviewer-1",
            name: "Code Reviewer",
            role: "reviewer",
            status: "idle",
            capabilities: ["code_review", "quality_check", "best_practices"],
            memory: [],
            toolsUsed: [],
            tasksCompleted: 0,
        },
        {
            id: "tester-1",
            name: "Test Engineer",
            role: "tester",
            status: "idle",
            capabilities: ["test_generation", "test_execution", "coverage_analysis"],
            memory: [],
            toolsUsed: [],
            tasksCompleted: 0,
        },
    ];
    for (const config of agentConfigs) {
        agents.set(config.id, config);
        console.log(`✓ Initialized ${config.name} (${config.role})`);
    }
}
function analyzeTaskType(message) {
    const lower = message.toLowerCase();
    if (lower.includes("test"))
        return "testing";
    if (lower.includes("analyze") || lower.includes("explain"))
        return "analysis";
    if (lower.includes("review") || lower.includes("check"))
        return "review";
    if (lower.includes("refactor"))
        return "refactoring";
    if (lower.includes("fix") || lower.includes("bug"))
        return "debugging";
    if (lower.includes("implement") || lower.includes("create") || lower.includes("add"))
        return "implementation";
    return "general";
}
function selectBestAgent(agents, taskType) {
    const taskAgentMap = {
        testing: "tester",
        analysis: "analyzer",
        review: "reviewer",
        refactoring: "executor",
        debugging: "analyzer",
        implementation: "executor",
        general: "orchestrator",
    };
    const preferredRole = taskAgentMap[taskType] || "orchestrator";
    // Find agent with matching role and idle status
    for (const agent of agents.values()) {
        if (agent.role === preferredRole && agent.status === "idle") {
            return agent;
        }
    }
    // Fallback to any idle agent
    for (const agent of agents.values()) {
        if (agent.status === "idle") {
            return agent;
        }
    }
    // Fallback to orchestrator
    return agents.get("orchestrator-1");
}
function resetAgents(agents) {
    for (const agent of agents.values()) {
        agent.status = "idle";
        agent.currentTask = undefined;
        agent.toolsUsed = [];
    }
}
function generateSessionSummary(agents) {
    let summary = "\n📊 Session Summary\n";
    summary += "─".repeat(50) + "\n\n";
    for (const agent of agents.values()) {
        if (agent.memory.length > 0) {
            summary += `${agent.name}:\n`;
            summary += `  Tasks: ${agent.memory.length}\n`;
            summary += `  Tools used: ${agent.toolsUsed.length}\n`;
            summary += `  Status: ${agent.status}\n\n`;
        }
    }
    return summary;
}
function generateAgentStats(agents) {
    let stats = "\n📈 Agent Statistics\n";
    stats += "─".repeat(50) + "\n\n";
    const totalTasks = Array.from(agents.values()).reduce((sum, a) => sum + a.memory.length, 0);
    const totalTools = Array.from(agents.values()).reduce((sum, a) => sum + a.toolsUsed.length, 0);
    stats += `Total tasks: ${totalTasks}\n`;
    stats += `Total tool calls: ${totalTools}\n\n`;
    stats += "Agent breakdown:\n";
    for (const agent of agents.values()) {
        if (agent.memory.length > 0) {
            stats += `  ${agent.name}: ${agent.memory.length} tasks\n`;
        }
    }
    return stats;
}
//# sourceMappingURL=agent-orchestrator.js.map