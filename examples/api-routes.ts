/**
 * Example API Routes for Artifact Management
 *
 * Place these in your Next.js app/api directory:
 * - app/api/artifacts/route.ts (POST, GET list)
 * - app/api/artifacts/[id]/route.ts (GET, PATCH, DELETE)
 * - app/api/artifacts/[id]/execute/route.ts (POST)
 */

import { NextRequest, NextResponse } from "next/server";
import { artifactStore, type Artifact } from "./artifact-store";
import { start } from "workflow";
import { executeArtifactWorkflow } from "../workflows/artifact-execution";

// ============================================================================
// POST /api/artifacts - Create new artifact
// GET  /api/artifacts - List artifacts
// ============================================================================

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

// ============================================================================
// GET    /api/artifacts/[id] - Get artifact by ID
// PATCH  /api/artifacts/[id] - Update artifact
// DELETE /api/artifacts/[id] - Delete artifact
// ============================================================================

export async function GET_by_id(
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

// ============================================================================
// POST /api/artifacts/[id]/execute - Execute code artifact
// ============================================================================

export async function POST_execute(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const artifact = await artifactStore.get(params.id);

    if (!artifact) {
      return NextResponse.json({ error: "Artifact not found" }, { status: 404 });
    }

    if (artifact.type !== "code") {
      return NextResponse.json(
        { error: "Only code artifacts can be executed" },
        { status: 400 }
      );
    }

    // Start workflow to execute artifact
    const run = await start(executeArtifactWorkflow, [params.id]);

    return NextResponse.json({
      workflowRunId: run.id,
      status: "started",
      streamUrl: `/api/artifacts/${params.id}/execute/stream?runId=${run.id}`,
    });
  } catch (error) {
    console.error("Error executing artifact:", error);
    return NextResponse.json(
      { error: "Failed to execute artifact" },
      { status: 500 }
    );
  }
}

// ============================================================================
// Example: Human Confirmation Hook Endpoint
// POST /api/hooks/[token] - Submit confirmation
// ============================================================================

export async function POST_hook(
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
        Authorization: `Bearer ${process.env.WORKFLOW_API_KEY}`,
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      throw new Error("Failed to send hook response");
    }

    // Optional: Log confirmation event
    console.log("Hook confirmed:", {
      token: params.token,
      payload,
      timestamp: new Date().toISOString(),
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Hook error:", error);
    return NextResponse.json(
      { error: "Failed to process confirmation" },
      { status: 500 }
    );
  }
}
