# Workbox Quick Reference Guide

## Quick Navigation

### Critical Files (Start Here)
- **Main UI**: `/app/page.tsx` - The entire chat interface (254 lines)
- **Workflow Logic**: `/workflows/chat/index.ts` - Where the agent runs
- **Tools**: `/workflows/chat/steps/tools.ts` - 5 flight booking tools
- **API Entry**: `/app/api/chat/route.ts` - POST /api/chat handler
- **Resume Handler**: `/app/api/chat/[id]/stream/route.ts` - GET to resume

### Component Library (30+ components in `/components/ai-elements/`)
```
conversation.tsx    - Message container with auto-scroll
message.tsx        - Individual message bubble
tool.tsx           - Tool invocation display (collapsible)
prompt-input.tsx   - Main input form (36KB - most complex)
response.tsx       - Text response styling
suggestion.tsx     - Quick action buttons
shimmer.tsx        - Loading animation
```

### Configuration
```
next.config.ts     - Must use withWorkflow() plugin
tsconfig.json      - Must include "workflow" plugin
biome.json         - Code linting rules
```

---

## How It Works (30-Second Version)

```
User Message
    ↓
POST /api/chat
    ↓
workflow/api.start(chat, [messages]) ← Creates durable execution
    ↓
DurableAgent (AWS Bedrock Claude)
    ├─ Calls tools as needed
    ├─ Tools marked with "use step" (automatic retry)
    └─ Streams results via WritableStream
    ↓
Client receives x-ndjson chunks
    ├─ Stores workflow-run-id in localStorage
    ├─ Updates useChat() hook state
    └─ ChatPage re-renders each chunk
    ↓
Displayed to user in real-time
    ├─ Tool calls shown as collapsible boxes
    ├─ LLM responses shown as messages
    └─ Auto-scrolls to bottom

If network fails → Client auto-reconnects using stored run ID
```

---

## The Vercel Workflow SDK

### Key Directives
```typescript
"use workflow"   // Marks function as durable (survives timeouts)
"use step"       // Marks atomic operation (automatic retry)
```

### Key Classes
```typescript
DurableAgent     // Agentic loop with tool calling
WorkflowChatTransport  // Client-side transport with recovery
```

### Key Functions
```typescript
workflow/api.start(chat, [messages])   // Start workflow
workflow/api.getRun(runId)             // Resume workflow
getWritable<UIMessageChunk>()          // Stream to client
getReadable({ startIndex })            // Resume from checkpoint
```

---

## The 5 Tools

| Tool | Input | Output | Mock Data |
|------|-------|--------|-----------|
| `searchFlights` | from, to, date | 3 flights + prices | Random airlines, times, prices |
| `checkFlightStatus` | flightNumber | Status, gate, delays | Random airports, 10% error rate |
| `getAirportInfo` | airportCode | Name, city, timezone, terminals | 6 hardcoded US airports |
| `bookFlight` | flightNumber, passengerName, seatPreference | Confirmation #, seat | Random seats, 5% seat unavailable |
| `checkBaggageAllowance` | airline, ticketClass | Carry-on, checked, weight | Fixed by class (economy/business/first) |

**Location**: `/workflows/chat/steps/tools.ts`

---

## Message Types (TypeScript)

```typescript
MyUIMessage = UIMessage<MyMessageMetadata, UIDataTypes>

UIMessage {
  id: string
  role: 'user' | 'assistant'
  parts: UIMessagePart[]
  metadata: { createdAt: number }
}

// Message parts:
- text: { type: 'text', text: string }
- toolCall: { type: 'tool-{name}', toolCallId, input, state, output, errorText }
- data: { type: 'data-workflow', data: { message: string } }
```

---

## API Endpoints

### POST /api/chat (Start New Workflow)
```
Request:
  Content-Type: application/json
  { messages: UIMessage[] }

Response:
  200 OK
  Content-Type: application/x-ndjson
  x-workflow-run-id: {uuid}
  
  Stream (newline-delimited JSON):
  {"type":"text","text":"..."}
  {"type":"tool-searchFlights","state":"output-available",...}
  ...
```

### GET /api/chat/[id]/stream (Resume)
```
Request:
  GET /api/chat/{runId}/stream?startIndex=42

Response:
  Same as above, continuing from checkpoint
```

---

## State Management

### Client-Side
```typescript
// useChat hook (from @ai-sdk/react)
const { messages, sendMessage, status, stop } = useChat()

// localStorage
localStorage.setItem('chat-history', JSON.stringify(messages))
localStorage.setItem('active-workflow-run-id', runId)
```

### Server-Side
```typescript
// Workflow SDK stores:
- Execution state (Vercel KV)
- Step completion status
- Tool results
- Stream position for resume
```

---

## Key Patterns

### Tool Definition
```typescript
const myTool = {
  description: "What it does",
  inputSchema: z.object({ param: z.string() }),
  execute: async ({ param }) => {
    "use step";  // Mark as atomic
    return result;
  }
}
```

### Streaming Response
```typescript
const writable = getWritable<UIMessageChunk>();
const writer = writable.getWriter();

await writer.write({
  id: generateId(),
  type: "text",
  text: "Message content"
});

writer.releaseLock();
```

### Client Handling Network Recovery
```typescript
const transport = new WorkflowChatTransport({
  onChatSendMessage: (response) => {
    const runId = response.headers.get("x-workflow-run-id");
    localStorage.setItem("active-workflow-run-id", runId);
  },
  prepareReconnectToStreamRequest: ({ id, api }) => {
    const runId = localStorage.getItem("active-workflow-run-id");
    return { api: `/api/chat/${runId}/stream` };
  }
});
```

---

## Component Hierarchy

```
<RootLayout>
  <ChatPage> ("use client")
    ├─ <Conversation> (auto-scroll)
    │   └─ <ConversationContent>
    │       └─ messages.map()
    │           └─ <Message>
    │               └─ <MessageContent>
    │                   ├─ <Response> (text)
    │                   ├─ <Tool> (collapsible)
    │                   │   ├─ <ToolHeader>
    │                   │   └─ <ToolContent>
    │                   │       ├─ <ToolInput>
    │                   │       └─ <ToolOutput>
    │                   └─ <div> (data-workflow)
    │
    ├─ <ChatInput>
    │   └─ <PromptInput>
    │       ├─ <PromptInputTextarea>
    │       └─ <PromptInputSubmit>
    │
    └─ <Suggestions> (empty state)
        └─ <Suggestion>
```

---

## How to Extend

### Add a New Tool
1. Create function in `/workflows/chat/steps/tools.ts` with `"use step"`
2. Add to `flightBookingTools` object with Zod schema
3. Update system prompt to mention it
4. Add custom rendering in `/app/page.tsx` renderToolOutput()

### Change the Model
Edit `/workflows/chat/index.ts` line 24:
```typescript
model: "bedrock/claude-4-sonnet-20250514-v1"  // Change this
```

### Customize System Prompt
Edit `/workflows/chat/steps/tools.ts` bottom section:
```typescript
export const FLIGHT_ASSISTANT_PROMPT = `Your custom prompt...`
```

### Enable Advanced Features
- Artifacts: Use `<Artifact>` component (available but unused)
- Reasoning: Use `<Reasoning>` component
- Citations: Use `<InlineCitation>` component
- Chain-of-thought: Use `<ChainOfThought>` component

---

## Development Commands

```bash
bun install        # Install dependencies
bun run dev        # Start dev server (localhost:3000)
bun run build      # Build for production
bun run start      # Run production build
bun run lint       # Run Biome linter
bun run format     # Format with Biome
```

---

## Environment Setup

```bash
# .env.local
# Add Bedrock credentials if not using default AWS config
# Currently empty - relies on AWS CLI/SDK default credentials
```

---

## Useful Packages Already Installed

```
@xyflow/react              - Canvas/visual workflow builder (unused!)
motion                     - Animations
shiki                      - Code syntax highlighting
zod                        - Schema validation
nanoid                     - ID generation
@ai-sdk/react             - Vercel AI SDK (useChat, etc.)
@workflow/ai              - DurableAgent, WorkflowChatTransport
workflow                  - Core workflow SDK
```

---

## Common Gotchas

1. **Turbo builds are cached** - Clear `.turbo/` if seeing stale builds
2. **localStorage race conditions** - Chat state synced in useEffect
3. **Tool state vs render state** - Tool state in parts, UI state in React
4. **Streaming requires x-ndjson** - Each chunk on new line
5. **Resume requires runId** - Must be stored before stream ends

---

## Performance Notes

- React 19 with Compiler enabled - no manual useMemo needed
- StickToBottom auto-scrolls efficiently
- Message rendering uses key={message.id} (not index!)
- Tool rendering switches on part.type (not instanceof)
- Streaming prevents waterfall delays

---

## Deployment

The app is built for Vercel with Workflow SDK support:
- `.well-known/workflow/v1/` routes auto-generated
- Workflow state persisted in Vercel KV
- Long-running agents auto-resume on client reconnect
- No database needed for demo (uses mock data)

---

Last Updated: Nov 4, 2024
