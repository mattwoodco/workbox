# Workbox Codebase - Complete Index

## Documentation Files (Read These First!)

### 1. **QUICK_REFERENCE.md** (8.8 KB)
**Purpose**: Fast developer onboarding
**Read Time**: 15-20 minutes
**Contains**:
- Critical file locations
- 30-second architecture overview
- The 5 tools at a glance
- API endpoint contracts
- Key patterns and examples
- How to extend the application
- Common gotchas and performance notes

**Start here if**: You just want to get oriented quickly

---

### 2. **ARCHITECTURE_SUMMARY.txt** (18 KB)
**Purpose**: Visual understanding of system design
**Read Time**: 30-40 minutes
**Contains**:
- Workflow architecture diagram
- Data flow (user message → rendered response)
- Component hierarchy visualization
- API contract details
- State management overview
- External integrations summary
- Execution flow (step-by-step timeline)
- Recovery/resumption flow
- Key concepts explained
- Extension recommendations

**Start here if**: You're a visual learner or need system-level understanding

---

### 3. **CODEBASE_ANALYSIS.md** (15 KB)
**Purpose**: Comprehensive technical deep-dive
**Read Time**: 45-60 minutes
**Contains**:
1. Project summary and stack
2. Current architecture (directory structure, patterns)
3. Workflow SDK & patterns (DurableAgent, state management)
4. Agent functionality (tools, system prompts)
5. UI components (ecosystem, hooks)
6. API routes (endpoints, contracts)
7. External integrations (AI services, frameworks, libraries)
8. Data flow & message types
9. Configuration files
10. Key features (implemented vs available)
11. Code quality standards
12. Implementation recommendations

**Start here if**: You want complete technical details

---

## Source Code Organization

### Core Application Structure
```
workbox/
├── app/                               # Next.js App Router
│   ├── page.tsx                       # Main chat UI (254 lines) ⭐ START HERE
│   ├── layout.tsx                     # Root layout
│   ├── globals.css                    # Global styling
│   └── api/
│       └── chat/
│           ├── route.ts               # POST /api/chat handler
│           └── [id]/stream/route.ts   # GET /api/chat/[id]/stream handler
│
├── workflows/                         # Durable workflow definitions
│   └── chat/
│       ├── index.ts                   # Main workflow with DurableAgent ⭐
│       └── steps/tools.ts             # 5 tools + schemas ⭐
│
├── components/                        # React components
│   ├── ai-elements/                   # 30+ AI chat UI components
│   │   ├── conversation.tsx           # Auto-scrolling message container
│   │   ├── message.tsx                # Individual message bubble
│   │   ├── tool.tsx                   # Tool invocation display
│   │   ├── prompt-input.tsx           # Advanced input form (36 KB)
│   │   ├── response.tsx               # Text response styling
│   │   ├── suggestion.tsx             # Quick action buttons
│   │   ├── shimmer.tsx                # Loading animation
│   │   └── [27 more specialized components]
│   │
│   ├── ui/                            # Base Radix UI components
│   │   ├── button.tsx
│   │   ├── input.tsx
│   │   ├── textarea.tsx
│   │   ├── dialog.tsx
│   │   └── [12 more UI primitives]
│   │
│   └── chat-input.tsx                 # Top-level input wrapper
│
├── schemas/                           # TypeScript/Zod schemas
│   └── chat.ts                        # Message type definitions
│
├── lib/                               # Utilities
│   └── utils.ts                       # Tailwind merge utilities
│
├── public/                            # Static assets
│
├── Configuration Files:
│   ├── next.config.ts                 # Must use withWorkflow() plugin
│   ├── tsconfig.json                  # Must include "workflow" plugin
│   ├── biome.json                     # Code linting/formatting
│   ├── components.json                # Shadcn/ui config
│   └── postcss.config.mjs             # PostCSS for Tailwind
│
└── Dependency Files:
    ├── package.json                   # npm dependencies
    └── bun.lock                       # Bun lock file
```

---

## Key Files at a Glance

### ⭐ Essential Files (Read These First)

**1. /app/page.tsx** (254 lines)
- The entire chat UI in one file
- useChat hook with WorkflowChatTransport
- Message rendering logic
- Tool output custom rendering
- Suggestions and empty state

**2. /workflows/chat/index.ts** (35 lines)
- Main workflow function with "use workflow"
- DurableAgent initialization
- System prompt and tool selection
- Streaming setup

**3. /workflows/chat/steps/tools.ts** (352 lines)
- 5 flight booking tool implementations
- Tool schemas (Zod)
- Mock data generation
- System prompt definition

### Important API Routes

**4. /app/api/chat/route.ts** (24 lines)
- POST handler
- Starts new workflow
- Returns workflow-run-id in headers

**5. /app/api/chat/[id]/stream/route.ts** (24 lines)
- GET handler
- Resumes in-progress workflow
- Supports startIndex for reconnection

### Critical Components

**6. /components/chat-input.tsx** (77 lines)
- Input wrapper
- Delegates to PromptInput
- Manages chat state clearing

**7. /components/ai-elements/conversation.tsx**
- StickToBottom for auto-scrolling
- Message container
- Scroll-to-bottom button

**8. /components/ai-elements/tool.tsx** (173 lines)
- Tool invocation display
- Collapsible interface
- Status badges (Pending/Running/Completed/Error)
- Parameter and output visualization

---

## Navigation by Use Case

### I want to understand the overall architecture
1. Read: QUICK_REFERENCE.md (section: How It Works)
2. Read: ARCHITECTURE_SUMMARY.txt (sections 1-3)
3. Explore: /workflows/chat/index.ts

### I want to add a new tool
1. Reference: QUICK_REFERENCE.md (section: How to Extend)
2. Look at: /workflows/chat/steps/tools.ts (lines 36-99)
3. Follow pattern and add to flightBookingTools object
4. Add rendering in: /app/page.tsx (renderToolOutput function)

### I want to customize the UI
1. Start: /app/page.tsx (main component)
2. Reference: /components/ai-elements/ (component library)
3. Style with: Tailwind CSS v4 classes
4. Icons: lucide-react

### I want to understand the data flow
1. Read: ARCHITECTURE_SUMMARY.txt (section 2)
2. Read: CODEBASE_ANALYSIS.md (section 7)
3. Trace: User input → useChat → POST /api/chat → workflow → response

### I want to add authentication
1. Reference: Global instructions mention better-auth
2. Add user context to workflow
3. Store user_id in chat messages
4. Add user management in database

### I want to persist chats to database
1. Install Drizzle ORM (per global instructions)
2. Create database schema for conversations
3. Replace localStorage with database queries
4. Update API routes to save/load from DB

### I want to add a visual canvas
1. @xyflow/react is already installed!
2. Create new page route: /canvas or /builder
3. Add drag-and-drop tool builder
4. Connect to workflow configuration

---

## Technology Stack Reference

### Core Framework
- **Next.js 16.0.1** - React framework with App Router
- **React 19.2.0** - UI library with compiler enabled
- **TypeScript 5** - Type safety

### Workflow & AI
- **Vercel Workflow SDK 4.0.1-beta.6**
  - DurableAgent for agentic loops
  - "use workflow" / "use step" directives
  - State persistence and recovery
- **Vercel AI SDK 5.0.87** - useChat, streaming, tool calling
- **AWS Bedrock** - Claude 4 Sonnet model endpoint

### UI & Styling
- **Tailwind CSS v4** - Utility-first CSS
- **Radix UI** - Accessible component primitives
- **Lucide React** - Icon library
- **Motion** - Animation library
- **use-stick-to-bottom** - Auto-scroll behavior

### Validation & Utilities
- **Zod 4.1.12** - Schema validation
- **nanoid** - ID generation
- **clsx/tailwind-merge** - CSS class utilities
- **Shiki** - Code syntax highlighting

### Development
- **Biome 2.2.0** - Linter and formatter
- **React Compiler** - Auto-optimization
- **PostCSS** - CSS preprocessing

---

## Architecture Concepts

### Durable Workflows
Workflows that survive timeouts and network failures by checkpointing state.

**Key directive**: `"use workflow"`
**Key directive**: `"use step"` (for atomic sub-operations)

### Tool Calling
LLM decides which tool to use based on user intent.

**Tools in this app**:
1. searchFlights - Find flights
2. checkFlightStatus - Get status updates
3. getAirportInfo - Airport details
4. bookFlight - Reserve seats
5. checkBaggageAllowance - Bag limits

### Streaming Response
Server pushes data to client in real-time using x-ndjson format.

**Benefits**: Immediate feedback, no waterfall delays

### Resumable Workflows
If network interrupts, client auto-reconnects using stored workflow ID.

**Storage**: localStorage.getItem('active-workflow-run-id')
**Recovery**: GET /api/chat/[id]/stream?startIndex=N

---

## Important Implementation Details

### Message Structure
```typescript
UIMessage {
  id: string
  role: 'user' | 'assistant'
  parts: UIMessagePart[]  // Text, tools, data
  metadata: { createdAt: number }
}
```

### Tool Definition Pattern
```typescript
const myTool = {
  description: "...",
  inputSchema: z.object({ ... }),
  execute: async (input) => {
    "use step";
    return result;
  }
}
```

### Streaming Pattern
```typescript
const writable = getWritable<UIMessageChunk>();
await writable.getWriter().write({ ... });
```

---

## File Sizes & Complexity

| File | Size | Complexity | Purpose |
|------|------|-----------|---------|
| prompt-input.tsx | 36 KB | High | Advanced input with all features |
| tools.ts | 352 L | Medium | Tool implementations |
| page.tsx | 399 L | Medium | Main chat UI |
| tool.tsx | 173 L | Low | Simple tool display |
| chat/index.ts | 35 L | Low | Minimal workflow definition |
| route.ts (POST) | 24 L | Low | Simple API handler |
| route.ts (GET) | 24 L | Low | Simple API handler |

---

## Common Tasks

### Run the app
```bash
bun run dev
# Navigate to http://localhost:3000
```

### Add a tool
1. Create function in /workflows/chat/steps/tools.ts
2. Mark with "use step"
3. Add to flightBookingTools object
4. Add Zod schema for inputs
5. Add rendering in /app/page.tsx

### Change the LLM
Edit /workflows/chat/index.ts line 24:
```typescript
model: "different-model-here"
```

### Customize system prompt
Edit /workflows/chat/steps/tools.ts (bottom):
```typescript
export const FLIGHT_ASSISTANT_PROMPT = `...`
```

### Enable advanced features
Use components from /components/ai-elements/:
- Chain-of-thought: <ChainOfThought />
- Artifacts: <Artifact />
- Reasoning: <Reasoning />
- Citations: <InlineCitation />

---

## Learning Path

**For Complete Beginners** (4 hours):
1. Read QUICK_REFERENCE.md (30 min)
2. Read ARCHITECTURE_SUMMARY.txt sections 1-3 (30 min)
3. Explore /app/page.tsx (30 min)
4. Explore /workflows/chat/index.ts (15 min)
5. Explore /workflows/chat/steps/tools.ts (30 min)
6. Run the app and interact with it (30 min)
7. Try adding a simple log to a tool (30 min)

**For Experienced Engineers** (2 hours):
1. Skim QUICK_REFERENCE.md (10 min)
2. Read ARCHITECTURE_SUMMARY.txt (30 min)
3. Explore /workflows/chat/ (20 min)
4. Explore /app/api/ (10 min)
5. Plan next feature (30 min)

**For Architects** (3 hours):
1. Read CODEBASE_ANALYSIS.md (60 min)
2. Read ARCHITECTURE_SUMMARY.txt (60 min)
3. Review all critical files (30 min)
4. Design extensions (30 min)

---

## Quick Troubleshooting

**Issue**: Chat not streaming
- Check: `/app/api/chat/route.ts` returns createUIMessageStreamResponse()
- Check: Browser dev tools network tab for x-ndjson

**Issue**: Tools not calling
- Check: Tool schemas in /workflows/chat/steps/tools.ts
- Check: System prompt mentions the tools
- Check: Tool execute function marked with "use step"

**Issue**: Can't resume on reconnect
- Check: localStorage has 'active-workflow-run-id'
- Check: WorkflowChatTransport configuration
- Check: prepareReconnectToStreamRequest callback

**Issue**: Styles not applying
- Check: Tailwind CSS classes are valid
- Check: globals.css is imported in layout.tsx
- Check: Build includes PostCSS

---

## Additional Resources

- [Vercel Workflow SDK Docs](https://vercel.com/docs/workflow)
- [Next.js 16 Documentation](https://nextjs.org/docs)
- [Vercel AI SDK Docs](https://sdk.vercel.ai)
- [Tailwind CSS v4 Docs](https://tailwindcss.com)
- [Radix UI Components](https://radix-ui.com)

---

**Last Updated**: November 4, 2024
**Analysis Completed By**: Claude Code Analysis
**Project**: Workbox Flight Booking Agent
