/**
 * Intelligent Memory System
 * Augment Code level agent memory and learning
 */

import { tool } from "@opencode-ai/plugin";
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";

interface Memory {
  sessions: SessionMemory[];
  userPreferences: UserPreferences;
  learnedPatterns: LearnedPatterns;
  projectKnowledge: ProjectKnowledge;
  version: string;
  lastUpdated: string;
}

interface SessionMemory {
  id: string;
  timestamp: string;
  duration: number;
  interactions: Interaction[];
  context: any;
  outcomes: string[];
}

interface Interaction {
  timestamp: string;
  type: "query" | "tool_call" | "code_generation" | "analysis";
  input: string;
  output: string;
  success: boolean;
  metadata: any;
}

interface UserPreferences {
  codingStyle: {
    indentation: "tabs" | "spaces";
    spacesCount: number;
    quotes: "single" | "double";
    semicolons: boolean;
    trailingComma: boolean;
  };
  preferredPatterns: string[];
  avoidPatterns: string[];
  preferredLibraries: string[];
  language: string;
  framework: string;
}

interface LearnedPatterns {
  commonTasks: Array<{
    task: string;
    frequency: number;
    lastUsed: string;
    successRate: number;
  }>;
  frequentFiles: Array<{
    file: string;
    accessCount: number;
    lastAccessed: string;
  }>;
  codePatterns: Array<{
    pattern: string;
    usage: number;
    context: string;
  }>;
}

interface ProjectKnowledge {
  architecture: {
    type: string;
    layers: string[];
    patterns: string[];
  };
  dependencies: Map<string, string>;
  conventions: {
    naming: string;
    fileStructure: string;
    testing: string;
  };
  hotspots: Array<{
    file: string;
    reason: string;
    importance: number;
  }>;
}

/**
 * Store interaction in memory
 */
export const rememberInteraction = tool({
  description: "Store an interaction in agent memory for learning and context. Helps agent remember what worked and what didn't.",
  args: {
    type: tool.schema.enum(["query", "tool_call", "code_generation", "analysis"]).describe("Type of interaction"),
    input: tool.schema.string().describe("Input/query from user"),
    output: tool.schema.string().describe("Output/result from agent"),
    success: tool.schema.boolean().describe("Whether the interaction was successful"),
    metadata: tool.schema.any().optional().describe("Additional metadata"),
  },
  async execute(args, context) {
    const memory = loadMemory();
    
    // Get or create current session
    let session = getCurrentSession(memory);
    if (!session) {
      session = createNewSession(context);
      memory.sessions.push(session);
    }

    // Add interaction
    const interaction: Interaction = {
      timestamp: new Date().toISOString(),
      type: args.type,
      input: args.input,
      output: args.output,
      success: args.success,
      metadata: args.metadata || {},
    };

    session.interactions.push(interaction);

    // Learn from interaction
    if (args.success) {
      learnFromSuccess(memory, interaction);
    }

    // Update session duration
    const start = new Date(session.timestamp);
    const now = new Date();
    session.duration = now.getTime() - start.getTime();

    memory.lastUpdated = new Date().toISOString();
    saveMemory(memory);

    return JSON.stringify({
      success: true,
      sessionId: session.id,
      interactionCount: session.interactions.length,
      sessionDuration: Math.round(session.duration / 1000) + "s",
    }, null, 2);
  },
});

/**
 * Recall relevant memories
 */
export const recallMemory = tool({
  description: "Recall relevant memories based on current context. Retrieves past interactions, learned patterns, and project knowledge.",
  args: {
    query: tool.schema.string().describe("What to recall (e.g., 'authentication implementation', 'recent errors')"),
    limit: tool.schema.number().optional().describe("Max memories to return (default: 10)"),
    type: tool.schema.enum(["all", "sessions", "patterns", "preferences", "knowledge"]).optional().describe("Type of memory to recall"),
  },
  async execute(args, context) {
    const memory = loadMemory();
    const limit = args.limit || 10;
    const type = args.type || "all";

    const results: any = {
      query: args.query,
      recalled: {},
    };

    // Recall sessions
    if (type === "all" || type === "sessions") {
      const relevantSessions = findRelevantSessions(memory, args.query, limit);
      results.recalled.sessions = relevantSessions.map(s => ({
        id: s.id,
        timestamp: s.timestamp,
        interactions: s.interactions.length,
        duration: Math.round(s.duration / 1000) + "s",
        preview: s.interactions.slice(0, 3).map(i => ({
          type: i.type,
          input: i.input.substring(0, 100),
          success: i.success,
        })),
      }));
    }

    // Recall patterns
    if (type === "all" || type === "patterns") {
      results.recalled.patterns = {
        commonTasks: memory.learnedPatterns.commonTasks
          .filter(t => t.task.toLowerCase().includes(args.query.toLowerCase()))
          .slice(0, limit),
        frequentFiles: memory.learnedPatterns.frequentFiles
          .slice(0, limit),
        codePatterns: memory.learnedPatterns.codePatterns
          .filter(p => p.pattern.toLowerCase().includes(args.query.toLowerCase()))
          .slice(0, limit),
      };
    }

    // Recall preferences
    if (type === "all" || type === "preferences") {
      results.recalled.preferences = memory.userPreferences;
    }

    // Recall project knowledge
    if (type === "all" || type === "knowledge") {
      results.recalled.knowledge = {
        architecture: memory.projectKnowledge.architecture,
        conventions: memory.projectKnowledge.conventions,
        hotspots: memory.projectKnowledge.hotspots.slice(0, limit),
      };
    }

    return JSON.stringify(results, null, 2);
  },
});

/**
 * Update user preferences
 */
export const updatePreferences = tool({
  description: "Update user coding preferences. Agent will remember and apply these preferences in future interactions.",
  args: {
    codingStyle: tool.schema.object({
      indentation: tool.schema.enum(["tabs", "spaces"]).optional(),
      spacesCount: tool.schema.number().optional(),
      quotes: tool.schema.enum(["single", "double"]).optional(),
      semicolons: tool.schema.boolean().optional(),
      trailingComma: tool.schema.boolean().optional(),
    }).optional(),
    preferredPatterns: tool.schema.array(tool.schema.string()).optional().describe("Design patterns to prefer"),
    avoidPatterns: tool.schema.array(tool.schema.string()).optional().describe("Patterns to avoid"),
    preferredLibraries: tool.schema.array(tool.schema.string()).optional().describe("Libraries to prefer"),
    language: tool.schema.string().optional().describe("Primary programming language"),
    framework: tool.schema.string().optional().describe("Primary framework"),
  },
  async execute(args, context) {
    const memory = loadMemory();

    // Update preferences
    if (args.codingStyle) {
      memory.userPreferences.codingStyle = {
        ...memory.userPreferences.codingStyle,
        ...args.codingStyle,
      };
    }

    if (args.preferredPatterns) {
      memory.userPreferences.preferredPatterns = args.preferredPatterns;
    }

    if (args.avoidPatterns) {
      memory.userPreferences.avoidPatterns = args.avoidPatterns;
    }

    if (args.preferredLibraries) {
      memory.userPreferences.preferredLibraries = args.preferredLibraries;
    }

    if (args.language) {
      memory.userPreferences.language = args.language;
    }

    if (args.framework) {
      memory.userPreferences.framework = args.framework;
    }

    memory.lastUpdated = new Date().toISOString();
    saveMemory(memory);

    return JSON.stringify({
      success: true,
      preferences: memory.userPreferences,
    }, null, 2);
  },
});

/**
 * Get memory statistics
 */
export const getMemoryStats = tool({
  description: "Get statistics about agent memory. Shows what the agent has learned and remembered.",
  args: {},
  async execute(args, context) {
    const memory = loadMemory();

    const stats = {
      sessions: {
        total: memory.sessions.length,
        totalInteractions: memory.sessions.reduce((sum, s) => sum + s.interactions.length, 0),
        averageInteractionsPerSession: 0,
        successRate: 0,
      },
      patterns: {
        commonTasks: memory.learnedPatterns.commonTasks.length,
        frequentFiles: memory.learnedPatterns.frequentFiles.length,
        codePatterns: memory.learnedPatterns.codePatterns.length,
      },
      knowledge: {
        architectureType: memory.projectKnowledge.architecture.type,
        hotspots: memory.projectKnowledge.hotspots.length,
      },
      lastUpdated: memory.lastUpdated,
    };

    if (memory.sessions.length > 0) {
      stats.sessions.averageInteractionsPerSession = 
        stats.sessions.totalInteractions / memory.sessions.length;

      const successfulInteractions = memory.sessions
        .flatMap(s => s.interactions)
        .filter(i => i.success).length;

      stats.sessions.successRate = 
        Math.round((successfulInteractions / stats.sessions.totalInteractions) * 100);
    }

    return JSON.stringify(stats, null, 2);
  },
});

// ============================================================================
// Helper Functions
// ============================================================================

function getMemoryPath(): string {
  const projectRoot = process.cwd();
  const memoryDir = join(projectRoot, ".opencode", "memory");
  
  if (!existsSync(memoryDir)) {
    mkdirSync(memoryDir, { recursive: true });
  }
  
  return join(memoryDir, "agent-memory.json");
}

function loadMemory(): Memory {
  const memoryPath = getMemoryPath();
  
  if (!existsSync(memoryPath)) {
    return createDefaultMemory();
  }
  
  try {
    return JSON.parse(readFileSync(memoryPath, "utf-8"));
  } catch (error) {
    console.error("Failed to load memory, creating new:", error);
    return createDefaultMemory();
  }
}

function saveMemory(memory: Memory): void {
  const memoryPath = getMemoryPath();
  writeFileSync(memoryPath, JSON.stringify(memory, null, 2));
}

function createDefaultMemory(): Memory {
  return {
    sessions: [],
    userPreferences: {
      codingStyle: {
        indentation: "spaces",
        spacesCount: 2,
        quotes: "double",
        semicolons: true,
        trailingComma: true,
      },
      preferredPatterns: [],
      avoidPatterns: [],
      preferredLibraries: [],
      language: "typescript",
      framework: "",
    },
    learnedPatterns: {
      commonTasks: [],
      frequentFiles: [],
      codePatterns: [],
    },
    projectKnowledge: {
      architecture: {
        type: "unknown",
        layers: [],
        patterns: [],
      },
      dependencies: new Map(),
      conventions: {
        naming: "",
        fileStructure: "",
        testing: "",
      },
      hotspots: [],
    },
    version: "1.0",
    lastUpdated: new Date().toISOString(),
  };
}

function getCurrentSession(memory: Memory): SessionMemory | null {
  if (memory.sessions.length === 0) return null;
  
  const lastSession = memory.sessions[memory.sessions.length - 1];
  const now = new Date();
  const sessionStart = new Date(lastSession.timestamp);
  
  // Session expires after 1 hour of inactivity
  const hoursSinceStart = (now.getTime() - sessionStart.getTime()) / (1000 * 60 * 60);
  
  if (hoursSinceStart < 1) {
    return lastSession;
  }
  
  return null;
}

function createNewSession(context: any): SessionMemory {
  return {
    id: `session-${Date.now()}`,
    timestamp: new Date().toISOString(),
    duration: 0,
    interactions: [],
    context: {
      agent: context.agent,
      sessionID: context.sessionID,
    },
    outcomes: [],
  };
}

function learnFromSuccess(memory: Memory, interaction: Interaction): void {
  // Learn common tasks
  const taskMatch = memory.learnedPatterns.commonTasks.find(
    t => t.task === interaction.input
  );
  
  if (taskMatch) {
    taskMatch.frequency++;
    taskMatch.lastUsed = interaction.timestamp;
    taskMatch.successRate = (taskMatch.successRate * (taskMatch.frequency - 1) + 1) / taskMatch.frequency;
  } else {
    memory.learnedPatterns.commonTasks.push({
      task: interaction.input,
      frequency: 1,
      lastUsed: interaction.timestamp,
      successRate: 1,
    });
  }
  
  // Keep only top 100 tasks
  memory.learnedPatterns.commonTasks.sort((a, b) => b.frequency - a.frequency);
  memory.learnedPatterns.commonTasks = memory.learnedPatterns.commonTasks.slice(0, 100);
}

function findRelevantSessions(memory: Memory, query: string, limit: number): SessionMemory[] {
  const queryLower = query.toLowerCase();
  
  return memory.sessions
    .filter(s => 
      s.interactions.some(i => 
        i.input.toLowerCase().includes(queryLower) ||
        i.output.toLowerCase().includes(queryLower)
      )
    )
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
    .slice(0, limit);
}

