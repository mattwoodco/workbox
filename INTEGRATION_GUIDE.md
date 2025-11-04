# Integration Guide: Adding Dynamic Workflows with Artifacts

This guide shows how to integrate the artifact system and human confirmation hooks into your existing Workbox flight booking application.

---

## Prerequisites

1. **Install Vercel Blob** (for artifact storage):
```bash
npm install @vercel/blob
```

2. **Set up environment variables** (add to `.env`):
```bash
# Vercel Blob (get from Vercel dashboard)
BLOB_READ_WRITE_TOKEN=vercel_blob_...

# Workflow API Key (if using external hooks)
WORKFLOW_API_KEY=your_workflow_api_key
```

---

## Step 1: Add Artifact Store

### 1.1 Copy the artifact store implementation

```bash
mkdir -p lib/artifacts
cp examples/artifact-store.ts lib/artifacts/store.ts
```

### 1.2 Update imports in `lib/artifacts/store.ts`

Since you're using Vercel Blob, make sure the imports are correct:

```typescript
import { put, del } from "@vercel/blob";
```

---

## Step 2: Add API Routes

### 2.1 Create artifact API routes

```bash
mkdir -p app/api/artifacts/{[id]}
```

### 2.2 Create `app/api/artifacts/route.ts`

```typescript
import { NextRequest, NextResponse } from "next/server";
import { artifactStore } from "@/lib/artifacts/store";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { type, language, content, metadata, workflowRunId } = body;

    if (!type || !content) {
      return NextResponse.json(
        { error: "Missing required fields: type, content" },
        { status: 400 }
      );
    }

    const artifact = await artifactStore.create({
      type,
      language,
      content,
      metadata,
      workflowRunId,
    });

    return NextResponse.json(artifact, { status: 201 });
  } catch (error) {
    console.error("Error creating artifact:", error);
    return NextResponse.json(
      { error: "Failed to create artifact" },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const type = searchParams.get("type") || undefined;
    const workflowRunId = searchParams.get("workflowRunId") || undefined;
    const limit = searchParams.get("limit")
      ? Number.parseInt(searchParams.get("limit")!)
      : undefined;

    const artifacts = await artifactStore.list({ type, workflowRunId, limit });
    return NextResponse.json(artifacts);
  } catch (error) {
    console.error("Error listing artifacts:", error);
    return NextResponse.json(
      { error: "Failed to list artifacts" },
      { status: 500 }
    );
  }
}
```

### 2.3 Create `app/api/artifacts/[id]/route.ts`

```typescript
import { NextRequest, NextResponse } from "next/server";
import { artifactStore } from "@/lib/artifacts/store";

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const artifact = await artifactStore.get(params.id);

    if (!artifact) {
      return NextResponse.json({ error: "Artifact not found" }, { status: 404 });
    }

    return NextResponse.json(artifact);
  } catch (error) {
    console.error("Error fetching artifact:", error);
    return NextResponse.json(
      { error: "Failed to fetch artifact" },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const body = await request.json();
    const { content, metadata } = body;

    const artifact = await artifactStore.update(params.id, {
      content,
      metadata,
    });

    if (!artifact) {
      return NextResponse.json({ error: "Artifact not found" }, { status: 404 });
    }

    return NextResponse.json(artifact);
  } catch (error) {
    console.error("Error updating artifact:", error);
    return NextResponse.json(
      { error: "Failed to update artifact" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const deleted = await artifactStore.delete(params.id);

    if (!deleted) {
      return NextResponse.json({ error: "Artifact not found" }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error deleting artifact:", error);
    return NextResponse.json(
      { error: "Failed to delete artifact" },
      { status: 500 }
    );
  }
}
```

### 2.4 Create `app/api/hooks/[token]/route.ts` (for human confirmations)

```typescript
import { NextRequest, NextResponse } from "next/server";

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
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      throw new Error("Failed to send hook response");
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Hook error:", error);
    return NextResponse.json(
      { error: "Failed to process confirmation" },
      { status: 500 }
    );
  }
}
```

---

## Step 3: Add Workflows

### 3.1 Create artifact workflow directory

```bash
mkdir -p workflows/artifacts
cp examples/workflows/artifact-execution.ts workflows/artifacts/execution.ts
```

### 3.2 Update imports in workflow file

```typescript
import { DurableAgent } from "@workflow/ai/agent";
import { createHook } from "workflow";
import { artifactStore } from "@/lib/artifacts/store";
```

---

## Step 4: Enhance Existing Chat Workflow

### 4.1 Add artifact generation to chat workflow

Edit `workflows/chat/index.ts` to add artifact generation capability:

```typescript
import { DurableAgent } from "@workflow/ai/agent";
import { WorkflowChatTransport } from "@workflow/ai/transport";
import { artifactStore } from "@/lib/artifacts/store";
import type { UIMessage } from "@/schemas/chat";
import { FLIGHT_ASSISTANT_PROMPT } from "./prompts";
import { flightBookingTools } from "./steps/tools";

export async function chat(messages: UIMessage[]) {
  "use workflow";

  // Add artifact creation tool
  const artifactTools = {
    createCodeArtifact: async ({
      code,
      language,
      description,
    }: {
      code: string;
      language: string;
      description?: string;
    }) => {
      "use step";

      const artifact = await artifactStore.create({
        type: "code",
        language,
        content: code,
        metadata: {
          description,
          source: "chat",
          createdBy: "flight-assistant",
        },
      });

      return {
        success: true,
        artifactId: artifact.id,
        url: `/artifacts/${artifact.id}`,
        message: `Code artifact created! View at /artifacts/${artifact.id}`,
      };
    },
  };

  const agent = new DurableAgent({
    model: "bedrock/claude-4-sonnet-20250514-v1",
    system: FLIGHT_ASSISTANT_PROMPT + "\n\nYou can also create code artifacts using the createCodeArtifact tool when users ask for code examples or scripts.",
    tools: {
      ...flightBookingTools,
      ...artifactTools,
    },
  });

  const transport = new WorkflowChatTransport();

  await agent.run({
    messages,
    transport,
  });
}
```

---

## Step 5: Add UI Components

### 5.1 Create artifact viewer page

Create `app/artifacts/[id]/page.tsx`:

```typescript
"use client";

import { ArtifactViewer } from "@/components/artifact-viewer";

export default function ArtifactPage({ params }: { params: { id: string } }) {
  return (
    <div className="container mx-auto py-8">
      <ArtifactViewer artifactId={params.id} />
    </div>
  );
}
```

### 5.2 Create artifact list page

Create `app/artifacts/page.tsx`:

```typescript
"use client";

import { ArtifactList } from "@/components/artifact-list";

export default function ArtifactsPage() {
  return (
    <div className="container mx-auto py-8">
      <h1 className="text-3xl font-bold mb-8">Artifacts</h1>
      <ArtifactList />
    </div>
  );
}
```

### 5.3 Copy UI components

```bash
cp examples/ui-components.tsx components/artifact-list.tsx
# Then split into individual component files as needed
```

---

## Step 6: Test the Integration

### 6.1 Test artifact creation via API

```bash
curl -X POST http://localhost:3000/api/artifacts \
  -H "Content-Type: application/json" \
  -d '{
    "type": "code",
    "language": "javascript",
    "content": "console.log(\"Hello from artifact!\");"
  }'
```

### 6.2 Test artifact retrieval

```bash
curl http://localhost:3000/api/artifacts/{artifact-id}
```

### 6.3 Test chat with artifact creation

Ask the flight assistant:

> "Can you create a Python script that calculates the total cost of a multi-city flight itinerary?"

The agent should create a code artifact and return the artifact ID.

---

## Step 7: Add Human Confirmation Example

### 7.1 Create a booking confirmation workflow

Create `workflows/booking-confirmation.ts`:

```typescript
import { DurableAgent } from "@workflow/ai/agent";
import { createHook } from "workflow";

interface BookingConfirmation {
  approved: boolean;
  notes?: string;
  paymentMethod?: "credit_card" | "debit_card" | "paypal";
}

export async function bookFlightWithConfirmation(
  flightNumber: string,
  passengerName: string,
  seatPreference: string,
  price: number
) {
  "use workflow";

  console.log("📋 Preparing booking confirmation...");

  // Create confirmation hook
  const confirmationHook = createHook<BookingConfirmation>();

  console.log("\n=== BOOKING CONFIRMATION REQUIRED ===");
  console.log("Flight:", flightNumber);
  console.log("Passenger:", passengerName);
  console.log("Seat:", seatPreference);
  console.log("Price:", `$${price}`);
  console.log("\n📎 Confirmation Token:", confirmationHook.token);
  console.log("🔗 Confirm at: POST /api/hooks/" + confirmationHook.token);
  console.log("=====================================\n");

  // Wait for confirmation (with 5-minute timeout)
  let confirmation: BookingConfirmation;

  try {
    confirmation = await Promise.race([
      confirmationHook,
      new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error("Confirmation timeout")), 300000);
      }),
    ]);
  } catch (error) {
    console.log("⏱️ Confirmation timeout - booking cancelled");
    return {
      status: "timeout",
      message: "No confirmation received within 5 minutes",
    };
  }

  if (!confirmation.approved) {
    console.log("❌ Booking rejected");
    return {
      status: "rejected",
      notes: confirmation.notes,
    };
  }

  console.log("✅ Booking approved!");
  console.log("💳 Processing payment via", confirmation.paymentMethod);

  // Simulate payment processing
  await new Promise((resolve) => setTimeout(resolve, 2000));

  const confirmationNumber = `CONF-${Math.random().toString(36).substr(2, 9).toUpperCase()}`;

  return {
    status: "confirmed",
    confirmationNumber,
    flight: flightNumber,
    passenger: passengerName,
    seat: seatPreference,
    price,
    paymentMethod: confirmation.paymentMethod,
  };
}
```

### 7.2 Create confirmation UI component

Create `components/booking-confirmation.tsx`:

```typescript
"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";

interface BookingConfirmationProps {
  token: string;
  booking: {
    flight: string;
    passenger: string;
    seat: string;
    price: number;
  };
}

export function BookingConfirmation({ token, booking }: BookingConfirmationProps) {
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
          paymentMethod: approved ? paymentMethod : undefined,
        }),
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
            <span className="font-semibold">{booking.flight}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Passenger:</span>
            <span className="font-semibold">{booking.passenger}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Seat:</span>
            <span className="font-semibold">{booking.seat}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Price:</span>
            <span className="font-semibold text-green-600">${booking.price}</span>
          </div>
        </div>

        <div className="space-y-2">
          <label className="text-sm font-medium">Payment Method</label>
          <select
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value as any)}
            className="w-full border rounded px-3 py-2"
          >
            <option value="credit_card">Credit Card</option>
            <option value="debit_card">Debit Card</option>
            <option value="paypal">PayPal</option>
          </select>
        </div>

        <div className="space-y-2">
          <label className="text-sm font-medium">Notes (optional)</label>
          <Textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Any special requests..."
            rows={3}
          />
        </div>

        <div className="flex gap-2">
          <Button
            onClick={() => handleSubmit(true)}
            disabled={submitting}
            className="flex-1"
          >
            ✅ Confirm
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

### 7.3 Create confirmation page

Create `app/confirm/[token]/page.tsx`:

```typescript
"use client";

import { BookingConfirmation } from "@/components/booking-confirmation";

// In a real app, you'd fetch booking details from the workflow
// For now, we'll use mock data
export default function ConfirmationPage({ params }: { params: { token: string } }) {
  const mockBooking = {
    flight: "AA123",
    passenger: "John Doe",
    seat: "12A",
    price: 450,
  };

  return (
    <div className="container mx-auto py-8">
      <BookingConfirmation token={params.token} booking={mockBooking} />
    </div>
  );
}
```

---

## Step 8: Update Navigation

### 8.1 Add links to the main layout

Edit `app/layout.tsx` to add navigation:

```typescript
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <nav className="border-b">
          <div className="container mx-auto flex gap-4 py-4">
            <a href="/" className="hover:underline">
              Chat
            </a>
            <a href="/artifacts" className="hover:underline">
              Artifacts
            </a>
          </div>
        </nav>
        {children}
      </body>
    </html>
  );
}
```

---

## Complete File Structure

After integration, your project should look like this:

```
workbox/
├── app/
│   ├── api/
│   │   ├── artifacts/
│   │   │   ├── [id]/
│   │   │   │   └── route.ts
│   │   │   └── route.ts
│   │   ├── chat/
│   │   │   ├── [id]/
│   │   │   │   └── stream/
│   │   │   │       └── route.ts
│   │   │   └── route.ts
│   │   └── hooks/
│   │       └── [token]/
│   │           └── route.ts
│   ├── artifacts/
│   │   ├── [id]/
│   │   │   └── page.tsx
│   │   └── page.tsx
│   ├── confirm/
│   │   └── [token]/
│   │       └── page.tsx
│   ├── layout.tsx
│   └── page.tsx
├── components/
│   ├── artifact-list.tsx
│   ├── artifact-viewer.tsx
│   ├── booking-confirmation.tsx
│   └── ...
├── lib/
│   └── artifacts/
│       └── store.ts
├── workflows/
│   ├── artifacts/
│   │   └── execution.ts
│   ├── booking-confirmation.ts
│   └── chat/
│       ├── index.ts
│       └── steps/
│           └── tools.ts
├── examples/               # Reference implementations
│   ├── artifact-store.ts
│   ├── api-routes.ts
│   ├── ui-components.tsx
│   └── workflows/
│       └── artifact-execution.ts
├── DYNAMIC_WORKFLOWS_REFLECTION.md
├── INTEGRATION_GUIDE.md
└── package.json
```

---

## Usage Examples

### Example 1: Create artifact via chat

User message:
> "Create a Python script to calculate flight costs with tax"

The agent will use `createCodeArtifact` tool and respond with an artifact ID.

### Example 2: Book flight with confirmation

```typescript
import { start } from "workflow";
import { bookFlightWithConfirmation } from "@/workflows/booking-confirmation";

const run = await start(bookFlightWithConfirmation, [
  "AA123",
  "John Doe",
  "12A",
  450
]);

// User receives confirmation link via console/notification
// They visit /confirm/{token} and approve/reject
```

### Example 3: Execute artifact with approval

```typescript
import { start } from "workflow";
import { executeArtifactWorkflow } from "@/workflows/artifacts/execution";

const run = await start(executeArtifactWorkflow, ["artifact-id-here"]);

// Workflow analyzes code and requests approval if needed
// User reviews at /confirm/{token}
```

---

## Next Steps

1. **Add Database**: Replace in-memory metadata store with Postgres/SQLite
2. **Add Authentication**: Secure artifact access with user authentication
3. **Add Notifications**: Send email/Slack when hooks are created
4. **Add Sandboxing**: Implement proper code execution sandbox (Judge0, isolated-vm)
5. **Add Versioning**: Track artifact versions with timestamps
6. **Add Search**: Full-text search for artifact content
7. **Add Sharing**: Generate shareable artifact links

---

## Troubleshooting

### Vercel Blob not working

Make sure you've set the environment variable:
```bash
BLOB_READ_WRITE_TOKEN=vercel_blob_...
```

Get it from: Vercel Dashboard → Storage → Blob → Settings

### Hook timeout

Increase the timeout in the workflow:
```typescript
setTimeout(() => reject(new Error("Timeout")), 600000); // 10 minutes
```

### Workflow not resuming

Check that workflow run IDs are being stored correctly:
```typescript
localStorage.setItem("workflow-run-id", run.id);
```

---

## Production Checklist

- [ ] Set up Vercel Blob storage
- [ ] Add database for metadata (Postgres/SQLite)
- [ ] Implement authentication
- [ ] Add rate limiting to API routes
- [ ] Set up monitoring/logging
- [ ] Implement proper error handling
- [ ] Add input validation/sanitization
- [ ] Set up automated backups
- [ ] Add CORS configuration
- [ ] Implement code execution sandbox
- [ ] Add webhook notifications
- [ ] Set up CI/CD pipeline

---

## Resources

- [Workflow SDK Docs](https://useworkflow.dev)
- [Vercel Blob Docs](https://vercel.com/docs/storage/vercel-blob)
- [DurableAgent Guide](https://useworkflow.dev/docs/ai/agent)
- [Hooks Reference](https://useworkflow.dev/docs/foundations/hooks)
