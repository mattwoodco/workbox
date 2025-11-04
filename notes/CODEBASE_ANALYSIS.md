# Workbox Codebase Architecture Overview

## Project Summary
This is a **Flight Booking Application** built on **Vercel Workflow SDK** with Next.js 16 and React 19. It demonstrates a durable agent pattern for handling complex multi-step workflows (flight searches, bookings, status checks) with streaming responses and client-side recovery capabilities.

**Key Technologies:**
- Next.js 16.0.1 with React 19.2.0
- Vercel Workflow SDK (4.0.1-beta.6) - Durable agent execution framework
- @ai-sdk/react (2.0.60) - Vercel AI SDK for React
- TypeScript with strict mode
- Tailwind CSS v4 with PostCSS
- Radix UI components
- Biome for code linting/formatting

---

## 1. Current Architecture

### Directory Structure
```
workbox/
├── app/                              # Next.js App Router
│   ├── page.tsx                      # Main chat UI
│   ├── layout.tsx                    # Root layout with fonts
│   ├── api/
│   │   └── chat/
│   │       ├── route.ts              # POST - Start workflow
│   │       └── [id]/stream/route.ts  # GET - Resume workflow stream
│   └── .well-known/workflow/v1/      # Workflow framework endpoints (auto-generated)
│       ├── flow/
│       ├── step/
│       └── webhook/
├── workflows/                        # Workflow definitions
│   └── chat/
│       ├── index.ts                  # Main chat workflow with DurableAgent
│       └── steps/tools.ts            # Tool definitions and implementations
├── components/
│   ├── ai-elements/                  # 30+ AI chat UI components
│   │   ├── conversation.tsx          # Message container (StickToBottom)
│   │   ├── message.tsx               # User/assistant message display
│   │   ├── tool.tsx                  # Tool invocation display
│   │   ├── prompt-input.tsx          # Advanced input with file/attachment support
│   │   ├── suggestion.tsx            # Quick suggestion buttons
│   │   ├── response.tsx              # Text response rendering
│   │   ├── shimmer.tsx               # Loading animation
│   │   └── [others]                  # chain-of-thought, reasoning, artifact, etc.
│   ├── ui/                           # Base Radix UI components (button, input, etc.)
│   └── chat-input.tsx                # Top-level chat input wrapper
├── lib/
│   └── utils.ts                      # Tailwind merge utilities
├── schemas/
│   └── chat.ts                       # TypeScript schemas (Zod)
├── public/                           # Static assets
├── next.config.ts                    # Next.js config with Workflow plugin
├── tsconfig.json                     # TypeScript config (includes "workflow" plugin)
├── package.json                      # Dependencies
└── biome.json                        # Code formatter config
```

---

## 2. Workflow SDK & Patterns

### Core Workflow Implementation
**File:** `/workflows/chat/index.ts`

```typescript
export async function chat(messages: UIMessage[]) {
  "use workflow";  // Marks this as a Workflow function
  
  const writable = getWritable<UIMessageChunk>();
  await markStartStream(writable);  // Marked with "use step"
  
  const agent = new DurableAgent({
    model: "bedrock/claude-4-sonnet-20250514-v1",  // Uses AWS Bedrock
    system: FLIGHT_ASSISTANT_PROMPT,
    tools: flightBookingTools,
  });
  
  await agent.stream({
    messages: convertToModelMessages(messages),
    writable,  // Streams results back to client
  });
}
```

**Key Patterns:**
- `"use workflow"` - Marks a function as a durable workflow (survives Vercel Function timeouts)
- `"use step"` - Marks individual steps within a workflow (atomic units)
- `DurableAgent` - Agentic loop that uses tools, handles retries, persists state
- `getWritable()` - Returns a WritableStream to send data back to client during execution
- Tool-based execution with Zod schema validation

### Workflow State Management
The app implements a **resumable workflow pattern**:
1. Client sends message → POST `/api/chat` starts workflow
2. Server returns `x-workflow-run-id` in response headers
3. Client stores `workflow-run-id` in localStorage
4. If network interrupts, client reconnects via GET `/api/chat/[id]/stream`
5. `getRun(id).getReadable()` resumes from last checkpoint

**Files involved:**
- `app/page.tsx` - Lines 60-101: WorkflowChatTransport configuration
- `app/api/chat/route.ts` - Lines 10-23: Workflow start
- `app/api/chat/[id]/stream/route.ts` - Lines 8-19: Workflow resume

---

## 3. Agent Functionality

### DurableAgent Architecture
**From:** `@workflow/ai` package (v4.0.1-beta.6)

**Capabilities:**
- Agentic loop with tool calling
- Automatic retry with exponential backoff (handles transient failures)
- State persistence across function invocations
- Streaming responses to client
- Error handling with FatalError vs retriable errors

### Available Tools
**File:** `/workflows/chat/steps/tools.ts`

5 Flight booking tools defined:

```typescript
1. searchFlights({ from, to, date })
   - Search for available flights with pricing
   - Returns 3 flights with different price points

2. checkFlightStatus({ flightNumber })
   - Check current flight status (10% failure rate for demo)
   - Returns detailed flight info with gates, delays

3. getAirportInfo({ airportCode })
   - Get airport details for 6 major US airports
   - Returns timezone, terminals, average delays

4. bookFlight({ flightNumber, passengerName, seatPreference })
   - Book a flight with seat preferences (window/aisle/middle)
   - 5% chance of seat unavailable (FatalError)

5. checkBaggageAllowance({ airline, ticketClass })
   - Check baggage limits by class (economy/business/first)
   - Returns carry-on, checked bag counts, weight limits
```

**Tool Definition Pattern:**
```typescript
const flightBookingTools = {
  toolName: {
    description: "Human-readable description",
    inputSchema: z.object({ ... }),  // Zod schema
    execute: asyncFunction,           // Step-marked async function
  }
}
```

### System Prompt
```
"You are a helpful flight booking assistant. You can help users:
- Search for flights between cities
- Check flight status
- Get airport information
- Book flights
- Check baggage allowances

Be friendly and professional..."
```

---

## 4. UI Components

### Component Ecosystem (30+ components)

**Conversation Flow Components:**
- `Conversation` - StickToBottom wrapper for auto-scrolling
- `ConversationContent` - Message container
- `ConversationScrollButton` - Jump-to-bottom button
- `Message` - Message wrapper (user vs assistant styling)
- `MessageContent` - Message bubble content
- `MessageAvatar` - User/assistant avatar

**Input Components:**
- `PromptInput` - Advanced input form with providers/hooks
- `PromptInputTextarea` - Main text input field
- `PromptInputSubmit` - Send button with loading state
- `PromptInputTools` - Secondary action buttons
- File/attachment upload support with context management

**Tool Rendering:**
- `Tool` - Collapsible tool invocation display
- `ToolHeader` - Title + status badge (Pending/Running/Completed/Error)
- `ToolContent` - Collapsible body
- `ToolInput` - Shows tool parameters (JSON display)
- `ToolOutput` - Shows tool result or error

**Response Components:**
- `Response` - Text response wrapper
- `Suggestion` - Quick-action suggestion button
- `Suggestions` - Grid of suggestions
- `Shimmer` - Pulse animation for "thinking" state
- `CodeBlock` - Syntax-highlighted code display

**Advanced Components (not used in current UI but available):**
- `ChainOfThought` - LLM reasoning display
- `Reasoning` - Extended thinking visualization
- `Artifact` - Generated content display
- `Confirmation` - User approval prompts
- `Branch` - Branching conversation tree
- `WebPreview` - Web content preview
- `InlineCitation` - Source citations
- `OpenInChat` - Artifact-to-chat actions

### Custom Hooks
```typescript
usePromptInputController()      // Access prompt input state/methods
useProviderAttachments()        // Manage file attachments
useOptionalPromptInputController() // Safe access (no throw)
useStickToBottomContext()       // Chat scroll position
```

---

## 5. API Routes

### POST `/api/chat`
**Purpose:** Start a new chat/workflow

```typescript
// Request body
{ messages: UIMessage[] }

// Response
- Content-Type: application/x-ndjson (streaming)
- Headers: { "x-workflow-run-id": string }
- Body: Stream of UIMessageChunk objects

// What it does:
1. Receives user messages
2. Calls workflow/api.start(chat, [messages])
3. Executes chat() function with DurableAgent
4. Returns readable stream + workflow run ID
```

### GET `/api/chat/[id]/stream`
**Purpose:** Resume/reconnect to an in-progress workflow

```typescript
// Path params
[id] = workflow run ID from localStorage

// Query params
?startIndex=N  // Resume from Nth chunk (for reconnection)

// Response
- Same as POST (streaming, x-ndjson)
- Resumes from last checkpoint

// What it does:
1. Retrieves workflow run by ID
2. Gets readable stream starting from startIndex
3. Streams remaining chunks to client
```

### .well-known/workflow/v1/* (Auto-generated)
These are framework endpoints created by the Workflow SDK:
- `/flow` - Handles workflow execution/persistence
- `/step` - Handles individual step execution
- `/webhook` - Handles async callbacks/webhooks

**Not manually coded - generated by `withWorkflow()` Next.js plugin**

---

## 6. External Integrations & Frameworks

### AI/LLM Services
- **AWS Bedrock** - Model endpoint: `bedrock/claude-4-sonnet-20250514-v1`
- **Vercel AI SDK** - Streaming, tool calling, message conversion utilities
- **OpenTelemetry** (@opentelemetry/api, @vercel/otel) - Tracing/observability

### Workflow Framework
- **Vercel Workflow SDK** (workflow + @workflow/ai)
  - `DurableAgent` - Agentic loop with tool use
  - `WorkflowChatTransport` - Client-side transport layer
  - Workflow/step execution model with checkpointing
  - tsconfig plugin for TypeScript support

### UI/Component Libraries
- **Radix UI** - Unstyled, accessible component primitives
- **Class Variance Authority (CVA)** - Component variant system
- **Motion** - Animation library
- **Tailwind CSS v4** - Utility CSS with PostCSS
- **Shiki** - Syntax highlighting
- **Lucide React** - Icon library
- **cmdk** - Command palette/dropdown
- **use-stick-to-bottom** - Auto-scroll chat behavior
- **embla-carousel-react** - Carousel component
- **tokenlens** - Token counting utilities

### Utilities
- **Zod** - TypeScript schema validation
- **nanoid** - ID generation
- **clsx/tailwind-merge** - Dynamic CSS class management
- **streamdown** - Stream utilities
- **Biome** - Code linting and formatting

### Development
- **TypeScript 5** - Strict type checking
- **Next.js 16** - React framework with App Router
- **React Compiler** - Automatic optimization plugin (enabled)
- **Babel React Compiler** - Compilation tool

---

## 7. Data Flow & Message Types

### Message Structure
**File:** `schemas/chat.ts`

```typescript
export type MyUIMessage = UIMessage<
  MyMessageMetadata,
  UIDataTypes
>;

MyMessageMetadata = {
  createdAt: number  // Timestamp
}

// UIMessage has:
{
  id: string,
  role: 'user' | 'assistant',
  parts: UIMessagePart[],  // Text, tool calls, data
  metadata: MyMessageMetadata,
}

// UIMessagePart types:
- text: { type: 'text', text: string }
- toolCall: { type: 'tool-<name>', toolCallId: string, input, state }
- data: { type: 'data-workflow', data: { message: string } }
```

### Client-Server Message Flow

```
1. User types + clicks Send
   ↓
2. ChatInput calls sendMessage()
   ↓
3. useChat hook via WorkflowChatTransport
   ↓
4. POST /api/chat with { messages: UIMessage[] }
   ↓
5. Server starts workflow, returns x-workflow-run-id header
   ↓
6. Client stores run ID in localStorage
   ↓
7. Server streams chunks:
   - "data-workflow" messages (status updates)
   - "text" messages (assistant responses)
   - "tool-*" messages (tool invocations with input/output/state)
   ↓
8. Client renders each chunk in real-time
   ↓
9. On completion: remove run ID from localStorage
   ↓
10. On network error: reconnect via GET /api/chat/[id]/stream?startIndex=N
```

### LocalStorage Usage
```typescript
localStorage.setItem('chat-history', JSON.stringify(messages))
localStorage.setItem('active-workflow-run-id', runId)
```

---

## 8. Configuration Files

### next.config.ts
```typescript
import { withWorkflow } from "workflow/next";

export default withWorkflow({
  reactCompiler: true,
});
```
**What it does:**
- Registers Workflow SDK plugin with Next.js
- Enables React Compiler optimization
- Auto-generates `.well-known/workflow` routes

### tsconfig.json
```json
{
  "plugins": [
    { "name": "next" },
    { "name": "workflow" }
  ]
}
```
- Adds TypeScript support for `"use workflow"` and `"use step"` directives
- Enables type checking for workflow functions

### biome.json
```json
{
  // Configured for strict linting
  // Code formatting standards
}
```

### components.json
- Shadcn/ui configuration (though using manual Radix UI setup)

---

## 9. Key Features Implemented

### Working Features:
1. ✅ Real-time streaming chat with DurableAgent
2. ✅ Tool calling with automatic retry
3. ✅ Workflow resumption on disconnect/timeout
4. ✅ Rich UI with tool parameter/output display
5. ✅ Auto-scroll conversation with scroll-to-bottom button
6. ✅ Suggestions for quick actions
7. ✅ Loading states and animations
8. ✅ LocalStorage persistence of chat history
9. ✅ Multiple tool support with type-safe schemas
10. ✅ Error handling with FatalError distinction

### Available but Unused:
- File attachment support (prompt-input.tsx has it)
- Advanced components (artifacts, chains-of-thought, reasoning, web preview)
- Image uploads
- Markdown rendering (CodeBlock available)
- Citation system
- Branching conversations

---

## 10. Deployment & Runtime

### Environment
- **Runtime:** Node.js (Next.js 16)
- **Deployment:** Vercel (optimized with Workflow SDK)
- **Max Duration:** Currently 8s per function (commented out in route.ts)

### Production Considerations:
- Workflow SDK handles persistent state on Vercel KV
- Long-running agents can timeout - client auto-reconnects
- Rate limiting: Not explicitly configured
- Error boundary: Handled by transport layer

---

## 11. Code Quality

### Tools
- **Biome** for linting and formatting
- **TypeScript** with strict mode enabled
- **React Compiler** for automatic optimizations

### Patterns
- Server Components (App Router) with "use client" for interactivity
- Type-safe props with TypeScript interfaces
- Zod schema validation for tools
- Context API for component state (PromptInputController)
- Hooks for reusable logic (useChat from @ai-sdk/react)

### Naming Conventions
- PascalCase for components and types
- camelCase for functions and variables
- Prefixed hook names: `use*`
- Descriptive event handler names: `onChatSendMessage`, `onChatEnd`

---

## Implementation Recommendations Summary

1. **Canvas/Visual Builder**: No existing canvas yet - opportunity to add workflow visualization
2. **Agent Customization**: Currently hardcoded to flight booking - could make generic
3. **Storage**: Uses localStorage - could integrate with database (Drizzle)
4. **Auth**: No authentication - could add better-auth
5. **Monitoring**: OpenTelemetry hooks exist but not fully utilized
6. **File Uploads**: Infrastructure exists but UI isn't using it
7. **Advanced Features**: Reasoning, chain-of-thought, artifacts available but not displayed
