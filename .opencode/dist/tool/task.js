/**
 * Advanced Task Management Tools
 * Intelligent task decomposition, tracking, and orchestration
 */
import { tool } from "@opencode-ai/plugin";
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
/**
 * Create intelligent task with auto-decomposition
 */
export const createTask = tool({
    description: "Create a new task with intelligent decomposition. Automatically breaks down complex tasks into subtasks and assigns to appropriate agents.",
    args: {
        name: tool.schema.string().describe("Task name"),
        description: tool.schema.string().describe("Detailed task description"),
        type: tool.schema
            .enum(["analysis", "implementation", "testing", "documentation", "refactoring", "debugging"])
            .optional()
            .describe("Task type (auto-detected if not specified)"),
        priority: tool.schema.enum(["critical", "high", "medium", "low"]).optional().describe("Task priority (default: medium)"),
        autoDecompose: tool.schema.boolean().optional().describe("Automatically decompose into subtasks (default: true)"),
    },
    async execute(args) {
        const store = loadTasks();
        const taskType = args.type || inferTaskType(args.description);
        const task = {
            id: `task-${store.next_id}`,
            name: args.name,
            description: args.description,
            status: "pending",
            type: taskType,
            priority: args.priority || "medium",
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
        };
        // Auto-decompose if enabled
        if (args.autoDecompose !== false) {
            task.subtasks = decomposeTask(task);
            task.agent = "orchestrator";
        }
        else {
            task.agent = assignAgent(task);
        }
        store.tasks.push(task);
        store.next_id += 1;
        saveTasks(store);
        return JSON.stringify({
            message: `Created task: ${task.id}`,
            task: {
                id: task.id,
                name: task.name,
                type: task.type,
                priority: task.priority,
                agent: task.agent,
                subtasks: task.subtasks?.length || 0,
            },
        }, null, 2);
    },
});
/**
 * List tasks with advanced filtering and visualization
 */
export const listTasks = tool({
    description: "List all tasks with filtering, sorting, and visualization options. Supports multiple output formats including tree view and kanban board.",
    args: {
        status: tool.schema
            .enum(["pending", "in_progress", "completed", "failed", "blocked"])
            .optional()
            .describe("Filter by status"),
        type: tool.schema
            .enum(["analysis", "implementation", "testing", "documentation", "refactoring", "debugging"])
            .optional()
            .describe("Filter by type"),
        priority: tool.schema.enum(["critical", "high", "medium", "low"]).optional().describe("Filter by priority"),
        format: tool.schema.enum(["list", "tree", "kanban", "timeline"]).optional().describe("Output format (default: list)"),
    },
    async execute(args) {
        const store = loadTasks();
        let tasks = store.tasks;
        // Apply filters
        if (args.status)
            tasks = tasks.filter((t) => t.status === args.status);
        if (args.type)
            tasks = tasks.filter((t) => t.type === args.type);
        if (args.priority)
            tasks = tasks.filter((t) => t.priority === args.priority);
        const format = args.format || "list";
        switch (format) {
            case "tree":
                return formatAsTree(tasks);
            case "kanban":
                return formatAsKanban(tasks);
            case "timeline":
                return formatAsTimeline(tasks);
            default:
                return formatAsList(tasks);
        }
    },
});
/**
 * Update task status with intelligent state management
 */
export const updateTask = tool({
    description: "Update task status with automatic dependency checking, time tracking, and state validation.",
    args: {
        id: tool.schema.string().describe("Task ID to update"),
        status: tool.schema
            .enum(["pending", "in_progress", "completed", "failed", "blocked"])
            .optional()
            .describe("New status"),
        result: tool.schema.string().optional().describe("Task result or output"),
        error: tool.schema.string().optional().describe("Error message if failed"),
    },
    async execute(args) {
        const store = loadTasks();
        const task = store.tasks.find((t) => t.id === args.id);
        if (!task) {
            return `Error: Task ${args.id} not found`;
        }
        const now = new Date().toISOString();
        // Update status with time tracking
        if (args.status) {
            const oldStatus = task.status;
            task.status = args.status;
            if (args.status === "in_progress" && oldStatus !== "in_progress") {
                task.started_at = now;
            }
            if ((args.status === "completed" || args.status === "failed") && task.started_at) {
                task.completed_at = now;
                task.duration_ms = new Date(now).getTime() - new Date(task.started_at).getTime();
            }
            // Check dependencies
            if (args.status === "in_progress" && task.dependencies) {
                const blockedBy = task.dependencies.filter((depId) => {
                    const dep = store.tasks.find((t) => t.id === depId);
                    return dep && dep.status !== "completed";
                });
                if (blockedBy.length > 0) {
                    task.status = "blocked";
                    task.error = `Blocked by: ${blockedBy.join(", ")}`;
                }
            }
        }
        if (args.result)
            task.result = args.result;
        if (args.error)
            task.error = args.error;
        task.updated_at = now;
        saveTasks(store);
        return JSON.stringify({
            message: `Updated task ${task.id}`,
            task: {
                id: task.id,
                status: task.status,
                duration: task.duration_ms ? `${Math.round(task.duration_ms / 1000)}s` : undefined,
                error: task.error,
            },
        }, null, 2);
    },
});
/**
 * Get task analytics and insights
 */
export const getTaskAnalytics = tool({
    description: "Get comprehensive analytics about tasks including completion rates, average duration, bottlenecks, and agent performance.",
    args: {
        timeRange: tool.schema.enum(["today", "week", "month", "all"]).optional().describe("Time range for analytics (default: all)"),
    },
    async execute(args) {
        const store = loadTasks();
        const tasks = filterByTimeRange(store.tasks, args.timeRange || "all");
        const analytics = {
            total: tasks.length,
            byStatus: groupBy(tasks, "status"),
            byType: groupBy(tasks, "type"),
            byPriority: groupBy(tasks, "priority"),
            byAgent: groupBy(tasks, "agent"),
            completionRate: calculateCompletionRate(tasks),
            averageDuration: calculateAverageDuration(tasks),
            bottlenecks: identifyBottlenecks(tasks),
            trends: analyzeTrends(tasks),
        };
        return JSON.stringify(analytics, null, 2);
    },
});
// ============================================================================
// Helper Functions
// ============================================================================
function getTaskFilePath() {
    const projectRoot = process.cwd();
    const opencodeDir = join(projectRoot, ".opencode");
    if (!existsSync(opencodeDir)) {
        mkdirSync(opencodeDir, { recursive: true });
    }
    return join(opencodeDir, "tasks.json");
}
function loadTasks() {
    const filePath = getTaskFilePath();
    if (!existsSync(filePath)) {
        return { tasks: [], next_id: 1 };
    }
    try {
        const content = readFileSync(filePath, "utf-8");
        return JSON.parse(content);
    }
    catch (error) {
        return { tasks: [], next_id: 1 };
    }
}
function saveTasks(store) {
    const filePath = getTaskFilePath();
    writeFileSync(filePath, JSON.stringify(store, null, 2), "utf-8");
}
function inferTaskType(description) {
    const lower = description.toLowerCase();
    if (lower.includes("test"))
        return "testing";
    if (lower.includes("document") || lower.includes("doc"))
        return "documentation";
    if (lower.includes("refactor"))
        return "refactoring";
    if (lower.includes("fix") || lower.includes("bug"))
        return "debugging";
    if (lower.includes("analyze"))
        return "analysis";
    return "implementation";
}
function assignAgent(task) {
    const agentMap = {
        analysis: "analyzer",
        implementation: "executor",
        testing: "tester",
        documentation: "executor",
        refactoring: "executor",
        debugging: "analyzer",
    };
    return agentMap[task.type] || "executor";
}
function decomposeTask(task) {
    const subtasks = [];
    const baseId = task.id;
    switch (task.type) {
        case "implementation":
            subtasks.push({
                id: `${baseId}-1`,
                name: "Analyze Requirements",
                description: "Understand requirements and design approach",
                status: "pending",
                type: "analysis",
                priority: task.priority,
                agent: "analyzer",
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
            }, {
                id: `${baseId}-2`,
                name: "Implement Code",
                description: "Write the implementation",
                status: "pending",
                type: "implementation",
                priority: task.priority,
                agent: "executor",
                dependencies: [`${baseId}-1`],
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
            }, {
                id: `${baseId}-3`,
                name: "Write Tests",
                description: "Create unit tests",
                status: "pending",
                type: "testing",
                priority: task.priority,
                agent: "tester",
                dependencies: [`${baseId}-2`],
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
            });
            break;
        case "refactoring":
            subtasks.push({
                id: `${baseId}-1`,
                name: "Analyze Current Code",
                description: "Understand current implementation",
                status: "pending",
                type: "analysis",
                priority: task.priority,
                agent: "analyzer",
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
            }, {
                id: `${baseId}-2`,
                name: "Execute Refactoring",
                description: "Apply refactoring changes",
                status: "pending",
                type: "refactoring",
                priority: task.priority,
                agent: "executor",
                dependencies: [`${baseId}-1`],
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
            });
            break;
        default:
            // No decomposition for simple tasks
            break;
    }
    return subtasks;
}
function formatAsList(tasks) {
    if (tasks.length === 0)
        return "No tasks found.";
    const output = tasks
        .map((t) => {
        const status = getStatusSymbol(t.status);
        const priority = getPrioritySymbol(t.priority);
        const duration = t.duration_ms ? ` (${Math.round(t.duration_ms / 1000)}s)` : "";
        return `${status} ${priority} ${t.id}: ${t.name}
  Type: ${t.type} | Agent: ${t.agent || "unassigned"}
  ${t.description}${duration}`;
    })
        .join("\n\n");
    return `Total tasks: ${tasks.length}\n\n${output}`;
}
function formatAsTree(tasks) {
    const rootTasks = tasks.filter((t) => !t.dependencies || t.dependencies.length === 0);
    let output = "📋 Task Tree\n\n";
    for (const task of rootTasks) {
        output += renderTaskTree(task, tasks, "");
    }
    return output;
}
function renderTaskTree(task, allTasks, prefix) {
    const status = getStatusSymbol(task.status);
    let result = `${prefix}${status} ${task.name}\n`;
    const dependents = allTasks.filter((t) => t.dependencies?.includes(task.id));
    for (const dep of dependents) {
        result += renderTaskTree(dep, allTasks, prefix + "  ");
    }
    return result;
}
function formatAsKanban(tasks) {
    const columns = {
        pending: tasks.filter((t) => t.status === "pending"),
        in_progress: tasks.filter((t) => t.status === "in_progress"),
        completed: tasks.filter((t) => t.status === "completed"),
        blocked: tasks.filter((t) => t.status === "blocked"),
    };
    let output = "📊 Kanban Board\n\n";
    output += `┌─ PENDING (${columns.pending.length}) ─┬─ IN PROGRESS (${columns.in_progress.length}) ─┬─ COMPLETED (${columns.completed.length}) ─┬─ BLOCKED (${columns.blocked.length}) ─┐\n`;
    const maxRows = Math.max(columns.pending.length, columns.in_progress.length, columns.completed.length, columns.blocked.length);
    for (let i = 0; i < maxRows; i++) {
        const p = columns.pending[i]?.name.substring(0, 15) || "";
        const ip = columns.in_progress[i]?.name.substring(0, 15) || "";
        const c = columns.completed[i]?.name.substring(0, 15) || "";
        const b = columns.blocked[i]?.name.substring(0, 15) || "";
        output += `│ ${p.padEnd(15)} │ ${ip.padEnd(15)} │ ${c.padEnd(15)} │ ${b.padEnd(15)} │\n`;
    }
    output += "└─────────────────┴─────────────────┴─────────────────┴─────────────────┘\n";
    return output;
}
function formatAsTimeline(tasks) {
    const sorted = tasks.filter((t) => t.created_at).sort((a, b) => a.created_at.localeCompare(b.created_at));
    let output = "📅 Timeline\n\n";
    for (const task of sorted) {
        const date = new Date(task.created_at).toLocaleDateString();
        const status = getStatusSymbol(task.status);
        output += `${date} ${status} ${task.name}\n`;
    }
    return output;
}
function getStatusSymbol(status) {
    const symbols = {
        pending: "[ ]",
        in_progress: "[▶]",
        completed: "[✓]",
        failed: "[✗]",
        blocked: "[⊘]",
    };
    return symbols[status];
}
function getPrioritySymbol(priority) {
    const symbols = {
        critical: "🔴",
        high: "🟠",
        medium: "🟡",
        low: "🟢",
    };
    return symbols[priority];
}
function groupBy(tasks, key) {
    const groups = {};
    for (const task of tasks) {
        const value = String(task[key] || "unknown");
        groups[value] = (groups[value] || 0) + 1;
    }
    return groups;
}
function calculateCompletionRate(tasks) {
    if (tasks.length === 0)
        return 0;
    const completed = tasks.filter((t) => t.status === "completed").length;
    return Math.round((completed / tasks.length) * 100);
}
function calculateAverageDuration(tasks) {
    const completed = tasks.filter((t) => t.duration_ms);
    if (completed.length === 0)
        return 0;
    const total = completed.reduce((sum, t) => sum + (t.duration_ms || 0), 0);
    return Math.round(total / completed.length / 1000); // Convert to seconds
}
function identifyBottlenecks(tasks) {
    const blocked = tasks.filter((t) => t.status === "blocked");
    const longRunning = tasks.filter((t) => {
        if (!t.started_at || t.status !== "in_progress")
            return false;
        const elapsed = Date.now() - new Date(t.started_at).getTime();
        return elapsed > 3600000; // > 1 hour
    });
    return [
        ...blocked.map((t) => ({ type: "blocked", task: t.id, reason: t.error })),
        ...longRunning.map((t) => ({ type: "long_running", task: t.id })),
    ];
}
function analyzeTrends(tasks) {
    // Simple trend analysis
    const last7Days = tasks.filter((t) => {
        const created = new Date(t.created_at);
        const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
        return created > weekAgo;
    });
    return {
        tasksCreatedLast7Days: last7Days.length,
        completedLast7Days: last7Days.filter((t) => t.status === "completed").length,
    };
}
function filterByTimeRange(tasks, range) {
    const now = Date.now();
    const ranges = {
        today: 24 * 60 * 60 * 1000,
        week: 7 * 24 * 60 * 60 * 1000,
        month: 30 * 24 * 60 * 60 * 1000,
        all: Infinity,
    };
    const cutoff = now - (ranges[range] || Infinity);
    return tasks.filter((t) => new Date(t.created_at).getTime() > cutoff);
}
