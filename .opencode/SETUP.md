# Setup Guide - Advanced OpenCode Plugin System

## 🚀 Quick Start (5 minutes)

### Step 1: Install OpenCode

```bash
# Install OpenCode globally
curl -fsSL https://opencode.ai/install | bash

# Or with npm
npm install -g opencode-ai
```

### Step 2: Configure Z.AI GLM-4.6

```bash
# Login to Z.AI
opencode auth login

# Select "Z.AI" or "Z.AI Coding Plan"
# Enter your API key from https://z.ai/api-keys
```

### Step 3: Setup Plugin System

```bash
# Navigate to your project
cd /path/to/your/project

# Install dependencies
cd .opencode
npm install

# Build TypeScript files
npm run build
```

### Step 4: Verify Installation

```bash
# Start OpenCode
cd ..
opencode

# Select GLM-4.6 model
/models
# Choose "GLM-4.6"

# Test a tool
Can you use the buildContext tool to analyze this project?
```

## 📋 Detailed Setup

### Prerequisites

- **Node.js**: >= 18.0.0
- **npm**: >= 9.0.0
- **OpenCode**: Latest version
- **Z.AI Account**: With API key

### Installation Steps

#### 1. Install OpenCode

**Option A: Install Script (Recommended)**
```bash
curl -fsSL https://opencode.ai/install | bash
```

**Option B: npm**
```bash
npm install -g opencode-ai
```

**Option C: Manual**
```bash
git clone https://github.com/sst/opencode.git
cd opencode
npm install
npm run build
npm link
```

#### 2. Get Z.AI API Key

1. Go to https://z.ai
2. Sign up or log in
3. Navigate to API Keys section
4. Create a new API key
5. Copy the key (starts with `sk-...`)

**Optional: Subscribe to GLM Coding Plan**
- 3× usage compared to standard plan
- 1/7 cost per token
- Priority access to GLM-4.6

#### 3. Configure OpenCode

```bash
# Login
opencode auth login

# You'll see:
┌  Add credential
│
◆  Select provider
│  ● Z.AI
│  ○ Z.AI Coding Plan  # If subscribed
│  ...
└

# Enter your API key when prompted
```

#### 4. Setup Plugin System

```bash
# Copy .opencode directory to your project
cp -r .opencode /path/to/your/project/

# Navigate to plugin directory
cd /path/to/your/project/.opencode

# Install dependencies
npm install

# Build TypeScript files
npm run build

# Verify build
ls dist/
# Should see: tool/ and plugin/ directories with .js files
```

#### 5. Verify Setup

```bash
# Go back to project root
cd ..

# Start OpenCode
opencode

# Select model
/models
# Choose "GLM-4.6"

# Test context tool
Can you use the buildContext tool with query "test" to verify it works?

# Test task tool
Use createTask to create a test task with name "Setup Verification"

# Test analysis tool
Use indexCodebase to index the current project
```

## 🔧 Configuration

### GLM-4.6 Settings

Edit `.opencode/plugin/glm-integration.ts`:

```typescript
const glmConfig = {
  model: "glm-4.6",           // Model name
  maxTokens: 200000,          // Context window (GLM-4.6 supports 200K)
  temperature: 0.7,           // Creativity (0.0-1.0)
  topP: 0.9,                  // Nucleus sampling
};
```

**Temperature Guide**:
- `0.0-0.3`: Deterministic, focused (good for refactoring)
- `0.4-0.7`: Balanced (good for general coding)
- `0.8-1.0`: Creative (good for brainstorming)

### Context Engine Settings

Edit `.opencode/tool/context.ts`:

```typescript
// In buildContext tool
const maxFiles = args.maxFiles || 20;        // Max files in context
const maxTokens = args.maxTokens || 150000;  // Max tokens (leave room for response)
```

**Token Budget Guide**:
- Small projects: 50K-100K tokens
- Medium projects: 100K-150K tokens
- Large projects: 150K-180K tokens
- Leave 20K-50K for model response

### Agent Configuration

Edit `.opencode/plugin/agent-orchestrator.ts`:

```typescript
// Add or modify agents
const agentConfigs: AgentState[] = [
  {
    id: "custom-agent-1",
    name: "Custom Agent",
    role: "executor",
    capabilities: ["custom_capability"],
    // ...
  },
];
```

## 🎯 Project-Specific Setup

### For TypeScript Projects

```bash
# Ensure tsconfig.json is compatible
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ES2022",
    "moduleResolution": "node"
  }
}
```

### For JavaScript Projects

```bash
# No build step needed
# Just ensure Node.js >= 18

# Optionally disable TypeScript compilation
# Comment out "build" script in package.json
```

### For Monorepos

```bash
# Place .opencode in root
/monorepo-root/
  .opencode/          # Plugin system
  packages/
    package-a/
    package-b/

# Or per-package
/monorepo-root/
  packages/
    package-a/
      .opencode/      # Package-specific plugins
    package-b/
      .opencode/      # Package-specific plugins
```

## 🐛 Troubleshooting

### Issue: Tools not found

**Symptom**: "Tool buildContext not found"

**Solution**:
```bash
# Rebuild tools
cd .opencode
npm run build

# Verify dist/ directory exists
ls dist/tool/
# Should see: context.js, analysis.js, task.js

# Restart OpenCode
```

### Issue: TypeScript errors

**Symptom**: Build fails with TS errors

**Solution**:
```bash
# Check TypeScript version
npx tsc --version
# Should be >= 5.0

# Update if needed
npm install -D typescript@latest

# Clean and rebuild
npm run clean
npm run setup
```

### Issue: Plugin not loading

**Symptom**: Plugins don't execute

**Solution**:
```bash
# Check plugin files exist
ls .opencode/plugin/
# Should see: agent-orchestrator.ts, glm-integration.ts

# Verify they're built
ls .opencode/dist/plugin/
# Should see: agent-orchestrator.js, glm-integration.js

# Check for syntax errors
node .opencode/dist/plugin/agent-orchestrator.js
```

### Issue: API key not working

**Symptom**: "Invalid API key" error

**Solution**:
```bash
# Re-login
opencode auth login

# Verify key format
# Should start with: sk-...

# Check Z.AI dashboard
# Ensure key is active and has credits
```

### Issue: Context too large

**Symptom**: "Context exceeds token limit"

**Solution**:
```typescript
// Reduce maxTokens in buildContext
const maxTokens = 100000;  // Instead of 150000

// Or reduce maxFiles
const maxFiles = 10;  // Instead of 20

// Or be more specific in query
"Find code related to user authentication in src/auth/"
// Instead of: "Find all user code"
```

## 📊 Verification Checklist

- [ ] OpenCode installed and accessible
- [ ] Z.AI API key configured
- [ ] GLM-4.6 model selectable
- [ ] .opencode directory in project
- [ ] npm dependencies installed
- [ ] TypeScript compiled (dist/ exists)
- [ ] buildContext tool works
- [ ] createTask tool works
- [ ] Plugins load without errors
- [ ] Context caching works

## 🎓 Next Steps

1. **Read the README**: Understand all features
2. **Try examples**: Follow USAGE_EXAMPLES.md
3. **Customize**: Modify tools and plugins for your needs
4. **Integrate**: Add to your development workflow
5. **Share**: Help others set up

## 📚 Resources

- **OpenCode Docs**: https://opencode.ai/docs
- **Z.AI Docs**: https://docs.z.ai
- **GLM-4.6 Info**: https://z.ai/blog/glm-4.6
- **Plugin Guide**: https://opencode.ai/docs/plugins
- **Tool Guide**: https://opencode.ai/docs/custom-tools

## 💡 Tips

1. **Start small**: Test with a small project first
2. **Use verbose mode**: Add `verbose: true` to see what's happening
3. **Check logs**: OpenCode logs to `~/.opencode/logs/`
4. **Update regularly**: `npm update -g opencode-ai`
5. **Join community**: Discord at https://opencode.ai/discord

---

**Need help?** Open an issue or ask in the OpenCode Discord!

