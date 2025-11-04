/**
 * Example UI Components for Artifact Management
 *
 * These components demonstrate how to:
 * 1. Display artifact lists
 * 2. View artifact details
 * 3. Execute artifacts
 * 4. Handle human confirmations
 */

"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import CodeBlock from "@/components/ai-elements/code-block";

// ============================================================================
// Artifact List Component
// ============================================================================

interface ArtifactMetadata {
  id: string;
  type: string;
  language?: string;
  blobUrl: string;
  createdAt: string;
  updatedAt: string;
}

export function ArtifactList() {
  const [artifacts, setArtifacts] = useState<ArtifactMetadata[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<string>("");

  useEffect(() => {
    loadArtifacts();
  }, [filter]);

  const loadArtifacts = async () => {
    try {
      const params = new URLSearchParams();
      if (filter) params.set("type", filter);

      const response = await fetch(`/api/artifacts?${params}`);
      const data = await response.json();

      setArtifacts(data);
    } catch (error) {
      console.error("Failed to load artifacts:", error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return <div className="text-center py-8">Loading artifacts...</div>;
  }

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <Button
          variant={filter === "" ? "default" : "outline"}
          onClick={() => setFilter("")}
        >
          All
        </Button>
        <Button
          variant={filter === "code" ? "default" : "outline"}
          onClick={() => setFilter("code")}
        >
          Code
        </Button>
        <Button
          variant={filter === "sheet" ? "default" : "outline"}
          onClick={() => setFilter("sheet")}
        >
          Sheets
        </Button>
        <Button
          variant={filter === "document" ? "default" : "outline"}
          onClick={() => setFilter("document")}
        >
          Documents
        </Button>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {artifacts.map((artifact) => (
          <ArtifactCard key={artifact.id} artifact={artifact} />
        ))}
      </div>

      {artifacts.length === 0 && (
        <div className="text-center py-12 text-muted-foreground">
          No artifacts found
        </div>
      )}
    </div>
  );
}

// ============================================================================
// Artifact Card Component
// ============================================================================

function ArtifactCard({ artifact }: { artifact: ArtifactMetadata }) {
  const [executing, setExecuting] = useState(false);

  const handleExecute = async () => {
    if (artifact.type !== "code") return;

    setExecuting(true);

    try {
      const response = await fetch(`/api/artifacts/${artifact.id}/execute`, {
        method: "POST",
      });

      const data = await response.json();

      if (data.workflowRunId) {
        alert(`Execution started! Workflow Run ID: ${data.workflowRunId}`);
      }
    } catch (error) {
      console.error("Execution failed:", error);
      alert("Failed to execute artifact");
    } finally {
      setExecuting(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between">
          <CardTitle className="text-sm font-mono truncate">
            {artifact.id.slice(0, 8)}...
          </CardTitle>
          <Badge variant="outline">{artifact.type}</Badge>
        </div>
        {artifact.language && (
          <Badge variant="secondary" className="w-fit">
            {artifact.language}
          </Badge>
        )}
      </CardHeader>
      <CardContent>
        <div className="text-xs text-muted-foreground mb-4">
          Created: {new Date(artifact.createdAt).toLocaleDateString()}
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" className="flex-1" asChild>
            <a href={`/artifacts/${artifact.id}`}>View</a>
          </Button>
          {artifact.type === "code" && (
            <Button
              size="sm"
              className="flex-1"
              onClick={handleExecute}
              disabled={executing}
            >
              {executing ? "Executing..." : "Execute"}
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

// ============================================================================
// Artifact Viewer Component
// ============================================================================

interface Artifact {
  id: string;
  type: string;
  language?: string;
  content: string;
  createdAt: string;
  updatedAt: string;
}

export function ArtifactViewer({ artifactId }: { artifactId: string }) {
  const [artifact, setArtifact] = useState<Artifact | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadArtifact();
  }, [artifactId]);

  const loadArtifact = async () => {
    try {
      const response = await fetch(`/api/artifacts/${artifactId}`);
      if (!response.ok) {
        throw new Error("Artifact not found");
      }

      const data = await response.json();
      setArtifact(data);
    } catch (error) {
      console.error("Failed to load artifact:", error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return <div className="text-center py-8">Loading artifact...</div>;
  }

  if (!artifact) {
    return (
      <div className="text-center py-8 text-muted-foreground">
        Artifact not found
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold font-mono">{artifact.id}</h2>
          <div className="flex gap-2 mt-2">
            <Badge>{artifact.type}</Badge>
            {artifact.language && <Badge variant="secondary">{artifact.language}</Badge>}
          </div>
        </div>
        <div className="text-sm text-muted-foreground text-right">
          <div>Created: {new Date(artifact.createdAt).toLocaleString()}</div>
          <div>Updated: {new Date(artifact.updatedAt).toLocaleString()}</div>
        </div>
      </div>

      <Card>
        <CardContent className="pt-6">
          {artifact.type === "code" ? (
            <CodeBlock
              code={artifact.content}
              language={artifact.language || "text"}
            />
          ) : (
            <pre className="whitespace-pre-wrap text-sm">{artifact.content}</pre>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

// ============================================================================
// Execution Approval Component
// ============================================================================

interface ExecutionApprovalProps {
  token: string;
  artifact: {
    id: string;
    language?: string;
    lines: number;
    riskLevel: "low" | "medium" | "high";
  };
}

export function ExecutionApproval({ token, artifact }: ExecutionApprovalProps) {
  const [reviewer, setReviewer] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (approved: boolean) => {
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
          notes: notes || undefined,
        }),
      });

      alert(approved ? "Execution approved!" : "Execution rejected");
    } catch (error) {
      console.error("Failed to submit approval:", error);
      alert("Error submitting approval");
    } finally {
      setSubmitting(false);
    }
  };

  const getRiskColor = (level: string) => {
    switch (level) {
      case "low":
        return "bg-green-100 text-green-800";
      case "medium":
        return "bg-yellow-100 text-yellow-800";
      case "high":
        return "bg-red-100 text-red-800";
      default:
        return "bg-gray-100 text-gray-800";
    }
  };

  return (
    <Card className="max-w-2xl mx-auto mt-8">
      <CardHeader>
        <CardTitle>Code Execution Approval</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-3 gap-4">
          <div className="border rounded p-3">
            <div className="text-sm text-muted-foreground">Artifact ID</div>
            <div className="font-mono text-sm truncate">{artifact.id}</div>
          </div>
          <div className="border rounded p-3">
            <div className="text-sm text-muted-foreground">Language</div>
            <div className="font-semibold">{artifact.language || "Unknown"}</div>
          </div>
          <div className="border rounded p-3">
            <div className="text-sm text-muted-foreground">Lines</div>
            <div className="font-semibold">{artifact.lines}</div>
          </div>
        </div>

        <div className={`border rounded p-4 ${getRiskColor(artifact.riskLevel)}`}>
          <div className="font-semibold mb-1">Risk Level: {artifact.riskLevel.toUpperCase()}</div>
          <div className="text-sm">
            {artifact.riskLevel === "high" &&
              "This code performs file I/O or network operations"}
            {artifact.riskLevel === "medium" &&
              "This code uses async operations or external dependencies"}
            {artifact.riskLevel === "low" &&
              "This code appears safe with no high-risk operations"}
          </div>
        </div>

        <div className="space-y-2">
          <label className="text-sm font-medium">Your Name</label>
          <input
            type="text"
            value={reviewer}
            onChange={(e) => setReviewer(e.target.value)}
            placeholder="Enter your name"
            className="w-full border rounded px-3 py-2"
          />
        </div>

        <div className="space-y-2">
          <label className="text-sm font-medium">Notes (optional)</label>
          <Textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Any concerns or comments..."
            rows={3}
          />
        </div>

        <div className="flex gap-2">
          <Button
            onClick={() => handleSubmit(true)}
            disabled={submitting || !reviewer.trim()}
            className="flex-1 bg-green-600 hover:bg-green-700"
          >
            ✅ Approve Execution
          </Button>
          <Button
            onClick={() => handleSubmit(false)}
            disabled={submitting || !reviewer.trim()}
            variant="destructive"
            className="flex-1"
          >
            ❌ Reject
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

// ============================================================================
// Create Artifact Component
// ============================================================================

export function CreateArtifact() {
  const [type, setType] = useState<"code" | "sheet" | "document">("code");
  const [language, setLanguage] = useState("javascript");
  const [content, setContent] = useState("");
  const [creating, setCreating] = useState(false);

  const handleCreate = async () => {
    if (!content.trim()) {
      alert("Please enter content");
      return;
    }

    setCreating(true);

    try {
      const response = await fetch("/api/artifacts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type,
          language: type === "code" ? language : undefined,
          content,
        }),
      });

      const artifact = await response.json();

      alert(`Artifact created! ID: ${artifact.id}`);
      setContent("");
    } catch (error) {
      console.error("Failed to create artifact:", error);
      alert("Error creating artifact");
    } finally {
      setCreating(false);
    }
  };

  return (
    <Card className="max-w-2xl mx-auto mt-8">
      <CardHeader>
        <CardTitle>Create New Artifact</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="text-sm font-medium">Type</label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as any)}
              className="w-full border rounded px-3 py-2 mt-1"
            >
              <option value="code">Code</option>
              <option value="sheet">Sheet</option>
              <option value="document">Document</option>
            </select>
          </div>
          {type === "code" && (
            <div>
              <label className="text-sm font-medium">Language</label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full border rounded px-3 py-2 mt-1"
              >
                <option value="javascript">JavaScript</option>
                <option value="typescript">TypeScript</option>
                <option value="python">Python</option>
                <option value="rust">Rust</option>
                <option value="go">Go</option>
              </select>
            </div>
          )}
        </div>

        <div>
          <label className="text-sm font-medium">Content</label>
          <Textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder={`Enter your ${type === "code" ? language : type} content here...`}
            rows={12}
            className="font-mono text-sm mt-1"
          />
        </div>

        <Button onClick={handleCreate} disabled={creating} className="w-full">
          {creating ? "Creating..." : "Create Artifact"}
        </Button>
      </CardContent>
    </Card>
  );
}
