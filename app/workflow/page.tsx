"use client";

import { useState } from "react";
import { Canvas } from "@/components/ai-elements/canvas";
import { Edge } from "@/components/ai-elements/edge";
import { StatusNode, type StatusNodeData } from "@/components/workflow/status-node";
import type { Node as FlowNode, Edge as FlowEdge } from "@xyflow/react";
import { Button } from "@/components/ui/button";

const nodeTypes = {
  status: StatusNode,
};

const edgeTypes = {
  animated: Edge.Animated,
  temporary: Edge.Temporary,
};

// Initial workflow nodes demonstrating all status types
const initialNodes: FlowNode<StatusNodeData>[] = [
  {
    id: "1",
    type: "status",
    position: { x: 0, y: 100 },
    data: {
      label: "User Request",
      status: "success",
      description: "Request received",
      content: "Flight booking initiated by user",
    },
  },
  {
    id: "2",
    type: "status",
    position: { x: 300, y: 100 },
    data: {
      label: "Validate Input",
      status: "success",
      description: "Input validation",
      content: "Departure and arrival cities validated",
    },
  },
  {
    id: "3",
    type: "status",
    position: { x: 600, y: 0 },
    data: {
      label: "Search Flights",
      status: "running",
      description: "Querying flight database",
      content: "Searching available flights...",
      progress: 65,
    },
  },
  {
    id: "4",
    type: "status",
    position: { x: 600, y: 200 },
    data: {
      label: "Check Availability",
      status: "pending",
      description: "Seat availability check",
      content: "Waiting for search results",
    },
  },
  {
    id: "5",
    type: "status",
    position: { x: 900, y: 100 },
    data: {
      label: "Process Payment",
      status: "idle",
      description: "Payment processing",
      content: "Ready to process payment",
    },
  },
  {
    id: "6",
    type: "status",
    position: { x: 1200, y: 100 },
    data: {
      label: "Send Confirmation",
      status: "idle",
      description: "Email confirmation",
      content: "Ready to send confirmation email",
    },
  },
];

const initialEdges: FlowEdge[] = [
  {
    id: "e1-2",
    source: "1",
    target: "2",
    type: "animated",
    animated: true,
  },
  {
    id: "e2-3",
    source: "2",
    target: "3",
    type: "animated",
    animated: true,
  },
  {
    id: "e2-4",
    source: "2",
    target: "4",
    type: "temporary",
  },
  {
    id: "e3-5",
    source: "3",
    target: "5",
    type: "temporary",
  },
  {
    id: "e4-5",
    source: "4",
    target: "5",
    type: "temporary",
  },
  {
    id: "e5-6",
    source: "5",
    target: "6",
    type: "temporary",
  },
];

export default function WorkflowPage() {
  const [nodes, setNodes] = useState(initialNodes);
  const [edges] = useState(initialEdges);

  // Simulate workflow progression
  const handleSimulateProgress = () => {
    setNodes((prevNodes) => {
      return prevNodes.map((node) => {
        // Advance "Search Flights" progress
        if (node.id === "3" && node.data.status === "running") {
          const currentProgress = node.data.progress || 0;
          if (currentProgress < 100) {
            return {
              ...node,
              data: {
                ...node.data,
                progress: Math.min(currentProgress + 10, 100),
              },
            };
          }
          return {
            ...node,
            data: {
              ...node.data,
              status: "success" as const,
              content: "Found 5 available flights",
            },
          };
        }

        // Advance other nodes based on dependencies
        if (node.id === "4" && node.data.status === "pending") {
          const searchNode = prevNodes.find((n) => n.id === "3");
          if (searchNode?.data.status === "success") {
            return {
              ...node,
              data: {
                ...node.data,
                status: "running" as const,
                content: "Checking seat availability...",
                progress: 30,
              },
            };
          }
        }

        if (node.id === "4" && node.data.status === "running") {
          const currentProgress = node.data.progress || 0;
          if (currentProgress < 100) {
            return {
              ...node,
              data: {
                ...node.data,
                progress: Math.min(currentProgress + 15, 100),
              },
            };
          }
          return {
            ...node,
            data: {
              ...node.data,
              status: "success" as const,
              content: "Seats available",
            },
          };
        }

        if (node.id === "5" && node.data.status === "idle") {
          const checkNode = prevNodes.find((n) => n.id === "4");
          if (checkNode?.data.status === "success") {
            return {
              ...node,
              data: {
                ...node.data,
                status: "running" as const,
                content: "Processing payment...",
                progress: 45,
              },
            };
          }
        }

        if (node.id === "5" && node.data.status === "running") {
          const currentProgress = node.data.progress || 0;
          if (currentProgress < 100) {
            return {
              ...node,
              data: {
                ...node.data,
                progress: Math.min(currentProgress + 20, 100),
              },
            };
          }
          return {
            ...node,
            data: {
              ...node.data,
              status: "success" as const,
              content: "Payment confirmed",
            },
          };
        }

        if (node.id === "6" && node.data.status === "idle") {
          const paymentNode = prevNodes.find((n) => n.id === "5");
          if (paymentNode?.data.status === "success") {
            return {
              ...node,
              data: {
                ...node.data,
                status: "success" as const,
                content: "Confirmation email sent",
              },
            };
          }
        }

        return node;
      });
    });
  };

  const handleReset = () => {
    setNodes(initialNodes);
  };

  return (
    <div className="flex flex-col h-screen w-full">
      <div className="p-4 border-b bg-card">
        <div className="max-w-7xl mx-auto">
          <h1 className="text-2xl font-bold mb-2">Flight Booking Workflow Visualization</h1>
          <p className="text-sm text-muted-foreground mb-4">
            Minimal React Flow implementation with status indication best practices
          </p>
          <div className="flex gap-2">
            <Button onClick={handleSimulateProgress} size="sm">
              Simulate Progress
            </Button>
            <Button onClick={handleReset} variant="outline" size="sm">
              Reset
            </Button>
          </div>
        </div>
      </div>
      <div className="flex-1">
        <Canvas
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          fitView
        />
      </div>
      <div className="p-4 border-t bg-card">
        <div className="max-w-7xl mx-auto">
          <h2 className="text-sm font-semibold mb-2">Status Legend:</h2>
          <div className="flex flex-wrap gap-4 text-xs">
            <div className="flex items-center gap-2">
              <div className="size-3 rounded-full bg-gray-400" />
              <span>Idle - Not started</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="size-3 rounded-full bg-yellow-500" />
              <span>Pending - Waiting for dependencies</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="size-3 rounded-full bg-blue-500" />
              <span>Running - In progress</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="size-3 rounded-full bg-green-500" />
              <span>Success - Completed successfully</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="size-3 rounded-full bg-red-500" />
              <span>Error - Failed with error</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
