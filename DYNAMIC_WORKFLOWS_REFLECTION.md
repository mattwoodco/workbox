# Dynamic Workflows & DurableAgent Human Confirmations
## Implementation Strategies & Architecture Reflection

This document explores 7 implementation approaches for dynamic workflows with code artifacts, plus 3 concrete examples of human confirmation hooks using DurableAgent.

---

## Part 1: Seven Implementation Approaches for Dynamic Workflows with Artifacts

### 1. **Database-Backed Artifact Store with REST API**

**Architecture:**
- Store artifacts as JSON in PostgreSQL/SQLite with metadata
- Expose RESTful endpoints for CRUD operations
- Workflow retrieves artifacts on-demand during execution

**Structure:**
```
artifacts/
  id: uuid (primary key)
  type: 'code' | 'sheet' | 'document' | 'image'
  content: jsonb
  metadata: jsonb (language, dependencies, author)
  created_at: timestamp
  updated_at: timestamp
  workflow_run_id: uuid (optional FK)
```

**API Endpoints:**
```typescript
POST   /api/artifacts              // Create new artifact
GET    /api/artifacts/:id          // Retrieve artifact
PATCH  /api/artifacts/:id          // Update artifact
DELETE /api/artifacts/:id          // Delete artifact
GET    /api/artifacts?type=code    // List/filter artifacts
POST   /api/artifacts/:id/execute  // Execute code artifact
```

**Workflow Integration:**
```typescript
export async function dynamicCodeWorkflow(artifactId: string) {
  "use workflow";

  // Retrieve artifact from storage
  const artifact = await getArtifact(artifactId);

  // Execute with DurableAgent
  const agent = new DurableAgent({
    model: "claude-4-sonnet",
    tools: {
      executeCode: async ({ code, language }) => {
        return await sandbox.execute(code, language);
      },
      updateArtifact: async ({ id, content }) => {
        return await updateArtifact(id, content);
      }
    }
  });

  return await agent.run([
    { role: "user", content: `Execute this ${artifact.language} code: ${artifact.content}` }
  ]);
}
```

**Pros:**
- Persistent storage with queries
- Supports complex filtering/search
- Audit trail built-in
- Scales horizontally

**Cons:**
- Database dependency
- Network latency
- Schema migrations needed
- More infrastructure complexity

---

### 2. **File System Storage with Git Versioning**

**Architecture:**
- Store artifacts as files in `storage/artifacts/`
- Use Git for versioning and history
- Workflow reads from file system directly

**Directory Structure:**
```
storage/
  artifacts/
    {uuid}/
      artifact.json         # Metadata
      content.{ext}         # Actual code/content
      .git/                 # Version history
```

**Artifact Metadata:**
```json
{
  "id": "artifact-123",
  "type": "code",
  "language": "python",
  "created_at": "2025-11-04T10:00:00Z",
  "versions": [
    { "sha": "abc123", "timestamp": "2025-11-04T10:00:00Z", "message": "Initial version" },
    { "sha": "def456", "timestamp": "2025-11-04T11:30:00Z", "message": "Fixed bug" }
  ]
}
```

**Workflow Integration:**
```typescript
import { readFile, writeFile } from "fs/promises";
import { execSync } from "child_process";

export async function versionedArtifactWorkflow(artifactId: string) {
  "use workflow";

  const artifactPath = `storage/artifacts/${artifactId}`;

  // Read artifact
  const content = await readFile(`${artifactPath}/content.py`, "utf-8");
  const metadata = JSON.parse(await readFile(`${artifactPath}/artifact.json`, "utf-8"));

  // Execute with agent
  const agent = new DurableAgent({
    model: "claude-4-sonnet",
    tools: {
      updateCode: async ({ newContent, message }) => {
        await writeFile(`${artifactPath}/content.py`, newContent);
        execSync(`cd ${artifactPath} && git add . && git commit -m "${message}"`);
        return { success: true, sha: execSync("git rev-parse HEAD").toString().trim() };
      },
      revertToVersion: async ({ sha }) => {
        execSync(`cd ${artifactPath} && git checkout ${sha} content.py`);
        return { success: true };
      }
    }
  });

  return await agent.run([
    { role: "user", content: `Improve this code:\n${content}` }
  ]);
}
```

**Pros:**
- Built-in versioning
- Familiar Git workflow
- Diffing and rollback
- Works offline
- No database needed

**Cons:**
- File system dependency
- Harder to scale horizontally
- No advanced queries
- Git overhead for large files

---

### 3. **In-Memory Cache with Persistence Layer**

**Architecture:**
- Use Redis/Valkey for fast in-memory access
- Background sync to S3/database for durability
- Workflow SDK state store integration

**Implementation:**
```typescript
import { Redis } from "ioredis";
import { S3Client, PutObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";

class ArtifactStore {
  private redis: Redis;
  private s3: S3Client;

  constructor() {
    this.redis = new Redis(process.env.REDIS_URL);
    this.s3 = new S3Client({ region: "us-east-1" });
  }

  async set(id: string, artifact: Artifact): Promise<void> {
    // Write to Redis for fast access
    await this.redis.set(
      `artifact:${id}`,
      JSON.stringify(artifact),
      "EX", 3600 // 1 hour TTL
    );

    // Async persist to S3
    await this.s3.send(new PutObjectCommand({
      Bucket: "artifacts-store",
      Key: `${id}.json`,
      Body: JSON.stringify(artifact),
      ContentType: "application/json"
    }));
  }

  async get(id: string): Promise<Artifact | null> {
    // Try Redis first
    const cached = await this.redis.get(`artifact:${id}`);
    if (cached) {
      return JSON.parse(cached);
    }

    // Fallback to S3
    try {
      const response = await this.s3.send(new GetObjectCommand({
        Bucket: "artifacts-store",
        Key: `${id}.json`
      }));

      const artifact = JSON.parse(await response.Body!.transformToString());

      // Warm cache
      await this.redis.set(`artifact:${id}`, JSON.stringify(artifact), "EX", 3600);

      return artifact;
    } catch (error) {
      return null;
    }
  }
}

export async function cachedArtifactWorkflow(artifactId: string) {
  "use workflow";

  const store = new ArtifactStore();
  const artifact = await store.get(artifactId);

  if (!artifact) {
    throw new Error(`Artifact ${artifactId} not found`);
  }

  const agent = new DurableAgent({
    model: "claude-4-sonnet",
    tools: {
      executeCode: async ({ code }) => {
        return await sandbox.execute(code);
      }
    }
  });

  return await agent.run([
    { role: "user", content: `Execute: ${artifact.content}` }
  ]);
}
```

**Pros:**
- Ultra-fast reads (<1ms)
- Scales to millions of artifacts
- Survives restarts (S3 backup)
- Low latency

**Cons:**
- More infrastructure
- Cache invalidation complexity
- Eventual consistency
- Memory costs

---

### 4. **Workflow State Store Integration (Built-in)**

**Architecture:**
- Store artifacts directly in Workflow SDK state
- No external storage needed
- Artifacts co-located with workflow execution state

**Implementation:**
```typescript
import { WorkflowStateStore } from "workflow";

export async function stateStoreArtifactWorkflow() {
  "use workflow";

  // Store artifact in workflow state
  const stateStore = new WorkflowStateStore();

  // Create artifact inline
  const artifactId = crypto.randomUUID();
  await stateStore.set(`artifact:${artifactId}`, {
    type: "code",
    language: "typescript",
    content: `
      export function greet(name: string) {
        return \`Hello, \${name}!\`;
      }
    `,
    createdAt: new Date().toISOString()
  });

  // Retrieve later in workflow
  const artifact = await stateStore.get(`artifact:${artifactId}`);

  const agent = new DurableAgent({
    model: "claude-4-sonnet",
    tools: {
      readArtifact: async ({ id }) => {
        return await stateStore.get(`artifact:${id}`);
      },
      updateArtifact: async ({ id, content }) => {
        const existing = await stateStore.get(`artifact:${id}`);
        await stateStore.set(`artifact:${id}`, {
          ...existing,
          content,
          updatedAt: new Date().toISOString()
        });
        return { success: true };
      }
    }
  });

  return await agent.run([
    { role: "user", content: `Improve the greet function in artifact ${artifactId}` }
  ]);
}

// API endpoint to start workflow with artifact
export async function POST(request: Request) {
  const { artifactId } = await request.json();

  const run = await start(stateStoreArtifactWorkflow, [artifactId]);

  return new Response(JSON.stringify({ workflowRunId: run.id }), {
    headers: { "Content-Type": "application/json" }
  });
}
```

**Pros:**
- Zero external dependencies
- Automatic durability
- Tied to workflow lifecycle
- Simple to implement

**Cons:**
- Limited query capabilities
- Not accessible outside workflows
- State store size limits
- No cross-workflow sharing

---

### 5. **Hybrid: Vercel Blob Storage + Metadata Database**

**Architecture:**
- Store large artifacts (code, images) in Vercel Blob
- Store metadata in Postgres/SQLite for querying
- Best of both worlds: cheap storage + fast metadata access

**Schema:**
```sql
CREATE TABLE artifacts (
  id UUID PRIMARY KEY,
  type VARCHAR(20) NOT NULL,
  language VARCHAR(20),
  blob_url TEXT NOT NULL,
  size_bytes INTEGER,
  hash VARCHAR(64),
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  workflow_run_id UUID,
  metadata JSONB
);

CREATE INDEX idx_artifacts_type ON artifacts(type);
CREATE INDEX idx_artifacts_workflow ON artifacts(workflow_run_id);
CREATE INDEX idx_artifacts_created ON artifacts(created_at DESC);
```

**Implementation:**
```typescript
import { put, head } from "@vercel/blob";
import { db } from "./db";

class HybridArtifactStore {
  async create(artifact: Omit<Artifact, "id">): Promise<Artifact> {
    const id = crypto.randomUUID();

    // Upload to Blob storage
    const blob = await put(`artifacts/${id}`, JSON.stringify(artifact.content), {
      access: "public",
      addRandomSuffix: false
    });

    // Store metadata in database
    const result = await db.query(`
      INSERT INTO artifacts (id, type, language, blob_url, size_bytes, hash, metadata)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING *
    `, [
      id,
      artifact.type,
      artifact.language,
      blob.url,
      blob.size,
      await hash(JSON.stringify(artifact.content)),
      artifact.metadata
    ]);

    return {
      id,
      ...artifact,
      blobUrl: blob.url
    };
  }

  async get(id: string): Promise<Artifact | null> {
    // Get metadata from database
    const result = await db.query("SELECT * FROM artifacts WHERE id = $1", [id]);

    if (result.rows.length === 0) {
      return null;
    }

    const row = result.rows[0];

    // Fetch content from Blob
    const response = await fetch(row.blob_url);
    const content = await response.json();

    return {
      id: row.id,
      type: row.type,
      language: row.language,
      content,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      metadata: row.metadata
    };
  }

  async list(filters?: { type?: string; workflowRunId?: string }): Promise<Artifact[]> {
    let query = "SELECT * FROM artifacts WHERE 1=1";
    const params: any[] = [];

    if (filters?.type) {
      params.push(filters.type);
      query += ` AND type = $${params.length}`;
    }

    if (filters?.workflowRunId) {
      params.push(filters.workflowRunId);
      query += ` AND workflow_run_id = $${params.length}`;
    }

    query += " ORDER BY created_at DESC LIMIT 50";

    const result = await db.query(query, params);

    // Note: Not fetching full content for list view (performance)
    return result.rows.map(row => ({
      id: row.id,
      type: row.type,
      language: row.language,
      blobUrl: row.blob_url,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      metadata: row.metadata
    }));
  }
}

export async function hybridArtifactWorkflow(artifactId: string) {
  "use workflow";

  const store = new HybridArtifactStore();
  const artifact = await store.get(artifactId);

  if (!artifact) {
    throw new Error(`Artifact ${artifactId} not found`);
  }

  const agent = new DurableAgent({
    model: "claude-4-sonnet",
    tools: {
      executeCode: async ({ code }) => {
        return await sandbox.execute(code);
      },
      listArtifacts: async ({ type }) => {
        return await store.list({ type });
      }
    }
  });

  return await agent.run([
    { role: "user", content: `Process artifact: ${artifact.content}` }
  ]);
}

// API Routes
export async function POST(request: Request) {
  const { type, language, content } = await request.json();

  const store = new HybridArtifactStore();
  const artifact = await store.create({ type, language, content });

  return Response.json(artifact);
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");

  if (!id) {
    return Response.json({ error: "Missing id parameter" }, { status: 400 });
  }

  const store = new HybridArtifactStore();
  const artifact = await store.get(id);

  if (!artifact) {
    return Response.json({ error: "Artifact not found" }, { status: 404 });
  }

  return Response.json(artifact);
}
```

**Pros:**
- Cheap blob storage (Vercel Blob is cost-effective)
- Fast metadata queries
- Scales to millions of artifacts
- CDN-backed artifact delivery
- Dedupe via hash

**Cons:**
- Two systems to maintain
- Network calls for content
- Blob URL management
- Slightly more complex

---

### 6. **Event-Sourced Artifact Store**

**Architecture:**
- Store all artifact changes as events
- Rebuild current state from event log
- Full audit trail and time-travel capability

**Event Schema:**
```typescript
type ArtifactEvent =
  | { type: "ARTIFACT_CREATED"; id: string; content: string; language: string; timestamp: string }
  | { type: "ARTIFACT_UPDATED"; id: string; changes: Partial<Artifact>; timestamp: string }
  | { type: "ARTIFACT_EXECUTED"; id: string; result: any; timestamp: string }
  | { type: "ARTIFACT_DELETED"; id: string; timestamp: string };

interface EventStore {
  events: ArtifactEvent[];
}
```

**Implementation:**
```typescript
class EventSourcedArtifactStore {
  private events: ArtifactEvent[] = [];

  // Append-only event log
  async append(event: ArtifactEvent): Promise<void> {
    this.events.push(event);

    // Persist to durable storage
    await db.query(
      "INSERT INTO artifact_events (id, type, data, timestamp) VALUES ($1, $2, $3, $4)",
      [crypto.randomUUID(), event.type, JSON.stringify(event), event.timestamp]
    );
  }

  // Rebuild artifact state from events
  async getById(id: string): Promise<Artifact | null> {
    const events = await db.query(
      "SELECT * FROM artifact_events WHERE data->>'id' = $1 ORDER BY timestamp ASC",
      [id]
    );

    let artifact: Artifact | null = null;

    for (const row of events.rows) {
      const event = JSON.parse(row.data) as ArtifactEvent;

      switch (event.type) {
        case "ARTIFACT_CREATED":
          artifact = {
            id: event.id,
            content: event.content,
            language: event.language,
            createdAt: event.timestamp,
            updatedAt: event.timestamp
          };
          break;

        case "ARTIFACT_UPDATED":
          if (artifact) {
            artifact = { ...artifact, ...event.changes, updatedAt: event.timestamp };
          }
          break;

        case "ARTIFACT_DELETED":
          artifact = null;
          break;
      }
    }

    return artifact;
  }

  // Get artifact at specific point in time
  async getAtTime(id: string, timestamp: string): Promise<Artifact | null> {
    const events = await db.query(
      "SELECT * FROM artifact_events WHERE data->>'id' = $1 AND timestamp <= $2 ORDER BY timestamp ASC",
      [id, timestamp]
    );

    // Rebuild state up to that timestamp
    // ... (same logic as getById)
  }

  // Get full history
  async getHistory(id: string): Promise<ArtifactEvent[]> {
    const events = await db.query(
      "SELECT data FROM artifact_events WHERE data->>'id' = $1 ORDER BY timestamp ASC",
      [id]
    );

    return events.rows.map(row => JSON.parse(row.data));
  }
}

export async function eventSourcedWorkflow(artifactId: string) {
  "use workflow";

  const store = new EventSourcedArtifactStore();
  const artifact = await store.getById(artifactId);

  if (!artifact) {
    throw new Error(`Artifact ${artifactId} not found`);
  }

  const agent = new DurableAgent({
    model: "claude-4-sonnet",
    tools: {
      updateArtifact: async ({ id, changes }) => {
        await store.append({
          type: "ARTIFACT_UPDATED",
          id,
          changes,
          timestamp: new Date().toISOString()
        });
        return { success: true };
      },
      executeCode: async ({ id, code }) => {
        const result = await sandbox.execute(code);

        await store.append({
          type: "ARTIFACT_EXECUTED",
          id,
          result,
          timestamp: new Date().toISOString()
        });

        return result;
      },
      getHistory: async ({ id }) => {
        return await store.getHistory(id);
      },
      timeTravel: async ({ id, timestamp }) => {
        return await store.getAtTime(id, timestamp);
      }
    }
  });

  return await agent.run([
    { role: "user", content: `Process artifact ${artifactId}` }
  ]);
}
```

**Pros:**
- Complete audit trail
- Time-travel queries
- Undo/redo built-in
- Debugging capabilities
- Event replay for testing

**Cons:**
- Query complexity
- Storage grows indefinitely
- Snapshot strategy needed
- More complex to implement

---

### 7. **Streaming Artifacts with WebSocket Updates**

**Architecture:**
- Real-time artifact creation/updates via WebSocket
- Agent streams code generation incrementally
- Client receives live updates as code is written

**Implementation:**
```typescript
import { WebSocketServer } from "ws";

const wss = new WebSocketServer({ port: 8080 });

// Track active artifact streams
const artifactStreams = new Map<string, Set<WebSocket>>();

export async function streamingArtifactWorkflow(prompt: string, clientId: string) {
  "use workflow";

  const artifactId = crypto.randomUUID();

  const agent = new DurableAgent({
    model: "claude-4-sonnet",
    tools: {
      streamCode: async ({ code, language, progress }) => {
        // Broadcast to all connected clients
        const clients = artifactStreams.get(clientId) || new Set();

        for (const client of clients) {
          if (client.readyState === WebSocket.OPEN) {
            client.send(JSON.stringify({
              type: "ARTIFACT_CHUNK",
              artifactId,
              chunk: code,
              language,
              progress, // 0-100
              timestamp: Date.now()
            }));
          }
        }

        return { sent: clients.size };
      },
      finalizeArtifact: async ({ code, language }) => {
        // Save final version
        await saveArtifact(artifactId, { code, language });

        // Notify completion
        const clients = artifactStreams.get(clientId) || new Set();
        for (const client of clients) {
          if (client.readyState === WebSocket.OPEN) {
            client.send(JSON.stringify({
              type: "ARTIFACT_COMPLETE",
              artifactId,
              url: `/api/artifacts/${artifactId}`
            }));
          }
        }

        return { artifactId };
      }
    }
  });

  // System prompt for streaming
  const systemPrompt = `You are a code generator. When generating code:
1. Use the streamCode tool frequently to send incremental updates
2. Send chunks of ~50-100 lines at a time
3. Report progress percentage
4. Call finalizeArtifact when complete`;

  return await agent.run([
    { role: "system", content: systemPrompt },
    { role: "user", content: prompt }
  ]);
}

// WebSocket server
wss.on("connection", (ws, request) => {
  const url = new URL(request.url!, `http://${request.headers.host}`);
  const clientId = url.searchParams.get("clientId");

  if (!clientId) {
    ws.close(1008, "Missing clientId");
    return;
  }

  // Register client
  if (!artifactStreams.has(clientId)) {
    artifactStreams.set(clientId, new Set());
  }
  artifactStreams.get(clientId)!.add(ws);

  ws.on("close", () => {
    artifactStreams.get(clientId)?.delete(ws);
  });

  // Client can request artifact generation
  ws.on("message", async (data) => {
    const message = JSON.parse(data.toString());

    if (message.type === "GENERATE_ARTIFACT") {
      await start(streamingArtifactWorkflow, [message.prompt, clientId]);
    }
  });
});

// React component for receiving streams
function ArtifactStreamViewer({ clientId }: { clientId: string }) {
  const [artifacts, setArtifacts] = useState<Map<string, string>>(new Map());

  useEffect(() => {
    const ws = new WebSocket(`ws://localhost:8080?clientId=${clientId}`);

    ws.onmessage = (event) => {
      const message = JSON.parse(event.data);

      switch (message.type) {
        case "ARTIFACT_CHUNK":
          setArtifacts(prev => {
            const next = new Map(prev);
            const existing = next.get(message.artifactId) || "";
            next.set(message.artifactId, existing + message.chunk);
            return next;
          });
          break;

        case "ARTIFACT_COMPLETE":
          console.log("Artifact completed:", message.artifactId);
          break;
      }
    };

    return () => ws.close();
  }, [clientId]);

  return (
    <div>
      {Array.from(artifacts.entries()).map(([id, code]) => (
        <CodeBlock key={id} code={code} />
      ))}
    </div>
  );
}
```

**Pros:**
- Real-time updates
- Great UX (see code being written)
- Low latency
- Efficient bandwidth use (incremental)

**Cons:**
- WebSocket infrastructure
- Connection management
- State synchronization
- More client complexity

---

## Comparison Matrix

| Approach | Persistence | Scalability | Complexity | Query Capability | Real-time | Cost |
|----------|-------------|-------------|------------|------------------|-----------|------|
| 1. Database REST | ✅ High | ✅ High | Medium | ✅ Excellent | ❌ No | Medium |
| 2. Git Versioning | ✅ High | ⚠️ Medium | Low | ❌ Limited | ❌ No | Low |
| 3. Redis + S3 | ✅ High | ✅ Excellent | High | ⚠️ Limited | ⚠️ Pub/Sub | Medium |
| 4. Workflow State | ⚠️ Medium | ⚠️ Medium | ✅ Very Low | ❌ None | ❌ No | ✅ Very Low |
| 5. Blob + DB | ✅ High | ✅ Excellent | Medium | ✅ Excellent | ❌ No | ✅ Low |
| 6. Event Sourcing | ✅ Excellent | ⚠️ Medium | ⚠️ High | ⚠️ Complex | ❌ No | Medium |
| 7. WebSocket Stream | ⚠️ Medium | ⚠️ Medium | High | N/A | ✅ Excellent | Medium |

---

## Recommended Approach for Current Setup

**Best for Workbox:** **Approach #5 (Hybrid: Vercel Blob + Postgres)**

**Reasoning:**
- You're already on Vercel (easy Blob integration)
- Need persistent storage beyond workflow lifecycle
- Want to query/list artifacts (metadata DB)
- Cost-effective for large code artifacts
- Simple to add to existing Next.js app
- Scales well without major infrastructure

**Implementation Steps:**
1. Add Vercel Blob package: `npm install @vercel/blob`
2. Set up Postgres (Vercel Postgres or Neon)
3. Create artifacts table schema
4. Build HybridArtifactStore class
5. Add REST API routes (`/api/artifacts`)
6. Integrate with existing DurableAgent workflows
7. Update UI to display/execute artifacts

---

## Part 2: DurableAgent with Human Confirmation Hooks

### Core Hook Pattern

```typescript
import { createHook } from "workflow";

// Generic human confirmation hook
async function waitForHumanConfirmation<T>(
  message: string,
  timeout?: number
): Promise<T> {
  "use step";

  const hook = createHook<T>();

  console.log("🔔 Human confirmation required:", message);
  console.log("📎 Confirmation token:", hook.token);
  console.log("📍 Send response to: POST /api/hooks/" + hook.token);

  if (timeout) {
    const timeoutPromise = new Promise<never>((_, reject) => {
      setTimeout(() => reject(new Error("Confirmation timeout")), timeout);
    });

    return await Promise.race([hook, timeoutPromise]);
  }

  return await hook;
}
```

---

### Example 1: Flight Booking Confirmation

**Scenario:** User must confirm booking details before payment is processed.

```typescript
import { DurableAgent } from "@workflow/ai/agent";
import { createHook } from "workflow";

interface BookingConfirmation {
  approved: boolean;
  notes?: string;
  paymentMethod?: "credit_card" | "debit_card" | "paypal";
}

export async function flightBookingWithConfirmation(
  flightNumber: string,
  passengerName: string,
  seatPreference: string
) {
  "use workflow";

  const agent = new DurableAgent({
    model: "bedrock/claude-4-sonnet-20250514-v1",
    tools: {
      searchFlights: async ({ from, to, date }) => {
        // Search flights...
        return {
          flights: [
            { number: "AA123", price: 450, departure: "10:00 AM" },
            { number: "UA456", price: 380, departure: "2:30 PM" }
          ]
        };
      }
    }
  });

  // Step 1: Search and present options
  const searchResult = await agent.run([
    { role: "user", content: `Find flights from SFO to JFK on 2025-11-10` }
  ]);

  console.log("✈️ Flight search completed");

  // Step 2: Request human confirmation
  const confirmationHook = createHook<BookingConfirmation>();

  console.log("\n=== CONFIRMATION REQUIRED ===");
  console.log("Flight:", flightNumber);
  console.log("Passenger:", passengerName);
  console.log("Seat:", seatPreference);
  console.log("Price: $450");
  console.log("\n📎 Confirmation Token:", confirmationHook.token);
  console.log("🔗 Confirm at: POST /api/hooks/" + confirmationHook.token);
  console.log("===========================\n");

  // Workflow pauses here until human confirms
  const confirmation = await confirmationHook;

  // Step 3: Process based on confirmation
  if (!confirmation.approved) {
    console.log("❌ Booking rejected by user");
    console.log("Reason:", confirmation.notes || "No reason provided");

    return {
      status: "rejected",
      message: "Booking cancelled by user"
    };
  }

  console.log("✅ Booking approved!");
  console.log("Payment method:", confirmation.paymentMethod);

  // Step 4: Process payment and finalize booking
  const confirmationNumber = `CONF-${Math.random().toString(36).substr(2, 9).toUpperCase()}`;

  console.log("💳 Processing payment...");
  await new Promise(resolve => setTimeout(resolve, 2000)); // Simulate payment

  console.log("🎟️ Booking confirmed:", confirmationNumber);

  return {
    status: "confirmed",
    confirmationNumber,
    flight: flightNumber,
    passenger: passengerName,
    seat: seatPreference,
    paymentMethod: confirmation.paymentMethod
  };
}

// API endpoint to handle confirmations
export async function POST(
  request: Request,
  { params }: { params: { token: string } }
) {
  const { approved, notes, paymentMethod } = await request.json();

  // Send confirmation to hook
  await fetch(`https://hooks.workflow.dev/${params.token}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ approved, notes, paymentMethod })
  });

  return Response.json({ success: true });
}
```

**UI Component for Confirmation:**

```tsx
"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Select } from "@/components/ui/select";

interface BookingConfirmationUIProps {
  token: string;
  bookingDetails: {
    flight: string;
    passenger: string;
    seat: string;
    price: number;
  };
}

export function BookingConfirmationUI({ token, bookingDetails }: BookingConfirmationUIProps) {
  const [notes, setNotes] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"credit_card" | "debit_card" | "paypal">("credit_card");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (approved: boolean) => {
    setSubmitting(true);

    try {
      await fetch(`/api/hooks/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          approved,
          notes: notes || undefined,
          paymentMethod: approved ? paymentMethod : undefined
        })
      });

      alert(approved ? "Booking confirmed!" : "Booking cancelled");
    } catch (error) {
      alert("Error submitting confirmation");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card className="max-w-md mx-auto mt-8">
      <CardHeader>
        <CardTitle>Confirm Your Booking</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <div className="flex justify-between">
            <span className="text-muted-foreground">Flight:</span>
            <span className="font-semibold">{bookingDetails.flight}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Passenger:</span>
            <span className="font-semibold">{bookingDetails.passenger}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Seat:</span>
            <span className="font-semibold">{bookingDetails.seat}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Price:</span>
            <span className="font-semibold text-green-600">${bookingDetails.price}</span>
          </div>
        </div>

        <div className="space-y-2">
          <label className="text-sm font-medium">Payment Method</label>
          <Select
            value={paymentMethod}
            onValueChange={(value) => setPaymentMethod(value as any)}
          >
            <option value="credit_card">Credit Card</option>
            <option value="debit_card">Debit Card</option>
            <option value="paypal">PayPal</option>
          </Select>
        </div>

        <div className="space-y-2">
          <label className="text-sm font-medium">Notes (optional)</label>
          <Textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Any special requests or notes..."
            rows={3}
          />
        </div>

        <div className="flex gap-2">
          <Button
            onClick={() => handleSubmit(true)}
            disabled={submitting}
            className="flex-1"
          >
            ✅ Confirm Booking
          </Button>
          <Button
            onClick={() => handleSubmit(false)}
            disabled={submitting}
            variant="destructive"
            className="flex-1"
          >
            ❌ Cancel
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
```

---

### Example 2: Code Deployment Approval

**Scenario:** Developer must review and approve code changes before deployment.

```typescript
import { DurableAgent } from "@workflow/ai/agent";
import { createHook } from "workflow";

interface DeploymentApproval {
  approved: boolean;
  reviewer: string;
  comments?: string;
  environment: "staging" | "production";
}

export async function codeDeploymentWithReview(
  artifactId: string,
  targetEnvironment: "staging" | "production"
) {
  "use workflow";

  const agent = new DurableAgent({
    model: "bedrock/claude-4-sonnet-20250514-v1",
    tools: {
      analyzeCode: async ({ code }) => {
        // Static analysis
        return {
          linesChanged: 150,
          filesModified: 8,
          testsAdded: 12,
          securityIssues: 0,
          complexity: "medium"
        };
      },
      runTests: async () => {
        // Run test suite
        await new Promise(resolve => setTimeout(resolve, 3000));
        return {
          passed: 45,
          failed: 0,
          coverage: 92
        };
      }
    }
  });

  // Step 1: Get artifact
  const artifact = await getArtifact(artifactId);
  console.log("📦 Retrieved artifact:", artifactId);

  // Step 2: Analyze code
  const analysis = await agent.run([
    { role: "user", content: `Analyze this code for deployment:\n${artifact.content}` }
  ]);

  console.log("🔍 Code analysis completed");

  // Step 3: Run automated tests
  console.log("🧪 Running test suite...");
  const testResults = await agent.run([
    { role: "user", content: "Run all tests" }
  ]);

  // Step 4: Request human review
  const reviewHook = createHook<DeploymentApproval>();

  console.log("\n=== DEPLOYMENT REVIEW REQUIRED ===");
  console.log("Artifact ID:", artifactId);
  console.log("Target:", targetEnvironment);
  console.log("Changes:", "150 lines across 8 files");
  console.log("Tests:", "✅ 45 passed, ❌ 0 failed");
  console.log("Coverage:", "92%");
  console.log("\n📎 Review Token:", reviewHook.token);
  console.log("🔗 Review at: POST /api/hooks/" + reviewHook.token);
  console.log("===================================\n");

  // Wait for review (with 1 hour timeout)
  let approval: DeploymentApproval;

  try {
    approval = await Promise.race([
      reviewHook,
      new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error("Review timeout")), 3600000); // 1 hour
      })
    ]);
  } catch (error) {
    console.log("⏱️ Review timeout - deployment cancelled");
    return {
      status: "timeout",
      message: "No reviewer response within 1 hour"
    };
  }

  // Step 5: Process approval
  if (!approval.approved) {
    console.log("❌ Deployment rejected by:", approval.reviewer);
    console.log("Feedback:", approval.comments || "No feedback provided");

    return {
      status: "rejected",
      reviewer: approval.reviewer,
      comments: approval.comments
    };
  }

  console.log("✅ Deployment approved by:", approval.reviewer);

  // Step 6: Deploy
  console.log(`🚀 Deploying to ${targetEnvironment}...`);
  await new Promise(resolve => setTimeout(resolve, 5000)); // Simulate deployment

  const deploymentId = `deploy-${Date.now()}`;
  console.log("✅ Deployment successful:", deploymentId);

  return {
    status: "deployed",
    deploymentId,
    environment: targetEnvironment,
    reviewer: approval.reviewer,
    timestamp: new Date().toISOString()
  };
}
```

**UI Component:**

```tsx
"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";

interface CodeReviewUIProps {
  token: string;
  deployment: {
    artifactId: string;
    environment: string;
    changes: {
      linesChanged: number;
      filesModified: number;
      testsAdded: number;
    };
    tests: {
      passed: number;
      failed: number;
      coverage: number;
    };
  };
}

export function CodeReviewUI({ token, deployment }: CodeReviewUIProps) {
  const [reviewer, setReviewer] = useState("");
  const [comments, setComments] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleApprove = async (approved: boolean) => {
    if (!reviewer.trim()) {
      alert("Please enter your name");
      return;
    }

    setSubmitting(true);

    try {
      await fetch(`/api/hooks/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          approved,
          reviewer: reviewer.trim(),
          comments: comments || undefined,
          environment: deployment.environment
        })
      });

      alert(approved ? "Deployment approved!" : "Deployment rejected");
    } catch (error) {
      alert("Error submitting review");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card className="max-w-2xl mx-auto mt-8 p-6">
      <h2 className="text-2xl font-bold mb-4">Code Deployment Review</h2>

      <div className="space-y-4 mb-6">
        <div>
          <Badge variant="outline" className="mr-2">{deployment.environment}</Badge>
          <Badge>{deployment.artifactId}</Badge>
        </div>

        <div className="grid grid-cols-3 gap-4">
          <div className="border rounded p-3">
            <div className="text-sm text-muted-foreground">Lines Changed</div>
            <div className="text-2xl font-bold">{deployment.changes.linesChanged}</div>
          </div>
          <div className="border rounded p-3">
            <div className="text-sm text-muted-foreground">Files Modified</div>
            <div className="text-2xl font-bold">{deployment.changes.filesModified}</div>
          </div>
          <div className="border rounded p-3">
            <div className="text-sm text-muted-foreground">Tests Added</div>
            <div className="text-2xl font-bold">{deployment.changes.testsAdded}</div>
          </div>
        </div>

        <div className="border rounded p-4 bg-green-50">
          <div className="font-semibold mb-2">Test Results</div>
          <div className="grid grid-cols-3 gap-2 text-sm">
            <div>✅ Passed: <strong>{deployment.tests.passed}</strong></div>
            <div>❌ Failed: <strong>{deployment.tests.failed}</strong></div>
            <div>📊 Coverage: <strong>{deployment.tests.coverage}%</strong></div>
          </div>
        </div>
      </div>

      <div className="space-y-4">
        <div>
          <label className="text-sm font-medium">Your Name</label>
          <input
            type="text"
            value={reviewer}
            onChange={(e) => setReviewer(e.target.value)}
            placeholder="Enter your name"
            className="w-full border rounded px-3 py-2 mt-1"
          />
        </div>

        <div>
          <label className="text-sm font-medium">Review Comments</label>
          <Textarea
            value={comments}
            onChange={(e) => setComments(e.target.value)}
            placeholder="Provide feedback on the code changes..."
            rows={4}
            className="mt-1"
          />
        </div>

        <div className="flex gap-2">
          <Button
            onClick={() => handleApprove(true)}
            disabled={submitting || !reviewer.trim()}
            className="flex-1 bg-green-600 hover:bg-green-700"
          >
            ✅ Approve Deployment
          </Button>
          <Button
            onClick={() => handleApprove(false)}
            disabled={submitting || !reviewer.trim()}
            variant="destructive"
            className="flex-1"
          >
            ❌ Reject Changes
          </Button>
        </div>
      </div>
    </Card>
  );
}
```

---

### Example 3: Multi-Step Data Processing with Checkpoints

**Scenario:** Long-running data pipeline requires approval at each stage.

```typescript
import { DurableAgent } from "@workflow/ai/agent";
import { createHook } from "workflow";

interface CheckpointApproval {
  proceed: boolean;
  skipRemaining?: boolean;
  adjustments?: Record<string, any>;
}

export async function dataProcessingPipeline(datasetId: string) {
  "use workflow";

  const agent = new DurableAgent({
    model: "bedrock/claude-4-sonnet-20250514-v1",
    tools: {
      loadData: async ({ id }) => {
        return { records: 10000, size: "50MB" };
      },
      cleanData: async ({ data }) => {
        return { recordsCleaned: 9850, duplicatesRemoved: 150 };
      },
      transformData: async ({ data }) => {
        return { recordsTransformed: 9850, errors: 0 };
      },
      validateData: async ({ data }) => {
        return { valid: 9800, invalid: 50 };
      },
      exportData: async ({ data, format }) => {
        return { exportPath: "/exports/dataset-123.csv" };
      }
    }
  });

  const checkpoints = [
    { name: "Data Loaded", step: "load" },
    { name: "Data Cleaned", step: "clean" },
    { name: "Data Transformed", step: "transform" },
    { name: "Data Validated", step: "validate" }
  ];

  let results: any = {};

  // Process each checkpoint with approval
  for (const checkpoint of checkpoints) {
    console.log(`\n⚙️ Processing: ${checkpoint.name}`);

    // Execute step
    const stepResult = await agent.run([
      { role: "user", content: `Execute ${checkpoint.step} step for dataset ${datasetId}` }
    ]);

    results[checkpoint.step] = stepResult;
    console.log(`✅ ${checkpoint.name} completed`);

    // Request approval before continuing
    const approvalHook = createHook<CheckpointApproval>();

    console.log(`\n=== CHECKPOINT: ${checkpoint.name} ===`);
    console.log("Results:", JSON.stringify(stepResult, null, 2));
    console.log("\n📎 Approval Token:", approvalHook.token);
    console.log("🔗 Review at: POST /api/hooks/" + approvalHook.token);
    console.log("===============================\n");

    // Wait for approval
    const approval = await approvalHook;

    if (!approval.proceed) {
      console.log(`❌ Pipeline stopped at: ${checkpoint.name}`);
      console.log("Reason: User did not approve checkpoint");

      return {
        status: "stopped",
        stoppedAt: checkpoint.name,
        completedSteps: Object.keys(results),
        results
      };
    }

    if (approval.skipRemaining) {
      console.log("⏭️ Skipping remaining checkpoints");
      break;
    }

    if (approval.adjustments) {
      console.log("🔧 Applying adjustments:", approval.adjustments);
      // Apply user adjustments to next step
    }

    console.log(`✅ Checkpoint approved, continuing...`);
  }

  // Final export
  console.log("\n📤 Exporting final data...");
  const exportResult = await agent.run([
    { role: "user", content: `Export processed data for dataset ${datasetId}` }
  ]);

  return {
    status: "completed",
    completedSteps: Object.keys(results),
    results,
    export: exportResult
  };
}
```

**UI Component:**

```tsx
"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";

interface CheckpointUIProps {
  token: string;
  checkpoint: {
    name: string;
    results: any;
    progress: number; // 0-100
  };
}

export function CheckpointUI({ token, checkpoint }: CheckpointUIProps) {
  const [skipRemaining, setSkipRemaining] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleDecision = async (proceed: boolean) => {
    setSubmitting(true);

    try {
      await fetch(`/api/hooks/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          proceed,
          skipRemaining: proceed ? skipRemaining : undefined
        })
      });

      alert(proceed ? "Checkpoint approved" : "Pipeline stopped");
    } catch (error) {
      alert("Error submitting decision");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card className="max-w-lg mx-auto mt-8 p-6">
      <div className="mb-4">
        <h2 className="text-xl font-bold">{checkpoint.name}</h2>
        <div className="w-full bg-gray-200 rounded-full h-2 mt-2">
          <div
            className="bg-blue-600 h-2 rounded-full transition-all"
            style={{ width: `${checkpoint.progress}%` }}
          />
        </div>
        <div className="text-sm text-muted-foreground mt-1">
          {checkpoint.progress}% complete
        </div>
      </div>

      <div className="bg-gray-50 border rounded p-4 mb-4">
        <div className="text-sm font-medium mb-2">Step Results:</div>
        <pre className="text-xs overflow-auto max-h-40">
          {JSON.stringify(checkpoint.results, null, 2)}
        </pre>
      </div>

      <div className="flex items-center space-x-2 mb-4">
        <Checkbox
          id="skip"
          checked={skipRemaining}
          onCheckedChange={(checked) => setSkipRemaining(checked as boolean)}
        />
        <label htmlFor="skip" className="text-sm">
          Skip remaining checkpoints and complete now
        </label>
      </div>

      <div className="flex gap-2">
        <Button
          onClick={() => handleDecision(true)}
          disabled={submitting}
          className="flex-1"
        >
          ✅ Approve & Continue
        </Button>
        <Button
          onClick={() => handleDecision(false)}
          disabled={submitting}
          variant="destructive"
          className="flex-1"
        >
          ⏸️ Stop Pipeline
        </Button>
      </div>
    </Card>
  );
}
```

---

## Integration Pattern: Hook Management API

```typescript
// app/api/hooks/[token]/route.ts
import { NextRequest } from "next/server";

export async function POST(
  request: NextRequest,
  { params }: { params: { token: string } }
) {
  try {
    const payload = await request.json();

    // Forward to Workflow SDK hook endpoint
    const response = await fetch(`https://hooks.workflow.dev/${params.token}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${process.env.WORKFLOW_API_KEY}`
      },
      body: JSON.stringify(payload)
    });

    if (!response.ok) {
      throw new Error("Failed to send hook response");
    }

    // Optional: Log confirmation event
    await logEvent({
      type: "HOOK_CONFIRMED",
      token: params.token,
      payload,
      timestamp: new Date().toISOString()
    });

    return Response.json({ success: true });
  } catch (error) {
    console.error("Hook error:", error);
    return Response.json(
      { error: "Failed to process confirmation" },
      { status: 500 }
    );
  }
}

// GET endpoint to retrieve hook status
export async function GET(
  request: NextRequest,
  { params }: { params: { token: string } }
) {
  try {
    // Check if hook has been fulfilled
    const status = await checkHookStatus(params.token);

    return Response.json({
      token: params.token,
      fulfilled: status.fulfilled,
      fulfilledAt: status.fulfilledAt,
      payload: status.payload
    });
  } catch (error) {
    return Response.json(
      { error: "Failed to get hook status" },
      { status: 500 }
    );
  }
}
```

---

## Best Practices for Human Confirmations

### 1. **Timeout Handling**
Always set reasonable timeouts to prevent workflows from waiting indefinitely:

```typescript
const TIMEOUT_DURATIONS = {
  critical: 5 * 60 * 1000,      // 5 minutes
  standard: 60 * 60 * 1000,     // 1 hour
  batch: 24 * 60 * 60 * 1000    // 24 hours
};

const approval = await Promise.race([
  hook,
  new Promise((_, reject) =>
    setTimeout(() => reject(new Error("Timeout")), TIMEOUT_DURATIONS.standard)
  )
]);
```

### 2. **Notification Integration**
Send notifications when hooks are created:

```typescript
async function notifyUser(hookToken: string, message: string) {
  // Email
  await sendEmail({
    to: user.email,
    subject: "Action Required",
    body: `${message}\n\nConfirm at: https://app.example.com/confirm/${hookToken}`
  });

  // Slack
  await slackClient.postMessage({
    channel: user.slackChannel,
    text: message,
    blocks: [
      {
        type: "actions",
        elements: [
          {
            type: "button",
            text: { type: "plain_text", text: "Approve" },
            url: `https://app.example.com/confirm/${hookToken}?action=approve`
          }
        ]
      }
    ]
  });
}
```

### 3. **Audit Trail**
Log all confirmation events:

```typescript
await db.insert("hook_events", {
  token: hook.token,
  workflowRunId: workflowRunId,
  createdAt: new Date(),
  fulfilledAt: null,
  userId: null,
  decision: null
});

// After confirmation
await db.update("hook_events", {
  fulfilledAt: new Date(),
  userId: confirmation.userId,
  decision: confirmation.approved ? "approved" : "rejected"
}).where({ token: hook.token });
```

### 4. **Conditional Confirmations**
Only require confirmation for high-risk operations:

```typescript
const requiresConfirmation =
  targetEnvironment === "production" ||
  amount > 10000 ||
  affectedUsers > 1000;

if (requiresConfirmation) {
  const approval = await waitForHumanConfirmation("High-risk operation detected");
  if (!approval.approved) return;
}
```

### 5. **Fallback Strategies**
Provide default behavior when timeout occurs:

```typescript
try {
  const approval = await Promise.race([hook, timeout]);
} catch (error) {
  if (error.message === "Timeout") {
    // Auto-reject or use default
    console.log("Timeout: Using default rejection");
    return { status: "auto-rejected", reason: "timeout" };
  }
}
```

---

## Summary

This reflection provides:

1. **7 architectural approaches** for implementing dynamic workflows with artifacts, from simple (Workflow State Store) to sophisticated (Event Sourcing, Streaming)

2. **3 practical examples** of human confirmation hooks:
   - Flight booking approval
   - Code deployment review
   - Multi-step pipeline checkpoints

3. **Production-ready patterns** including:
   - Timeout handling
   - Notification integration
   - Audit logging
   - Conditional confirmations
   - Fallback strategies

The recommended approach for your current Workbox setup is **Hybrid Blob + Database** (Approach #5), which balances cost, scalability, and implementation complexity while leveraging your existing Vercel infrastructure.

All examples use the Workflow SDK's `createHook()` primitive and integrate seamlessly with DurableAgent workflows, providing a robust foundation for building human-in-the-loop AI applications.
