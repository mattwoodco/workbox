"use client";

import { Handle, Position } from "@xyflow/react";
import type { ComponentProps } from "react";
import {
  Node,
  NodeHeader,
  NodeTitle,
  NodeContent,
  NodeFooter,
} from "@/components/ai-elements/node";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import { StatusIcon } from "./status-icon";

export type NodeStatus = "pending" | "running" | "success" | "error" | "idle";

const statusColors: Record<NodeStatus, string> = {
  pending: "border-yellow-400 bg-yellow-50/5",
  running: "border-blue-400 bg-blue-50/5",
  success: "border-green-400 bg-green-50/5",
  error: "border-red-400 bg-red-50/5",
  idle: "border-gray-300 bg-gray-50/5",
};

const statusHeaderColors: Record<NodeStatus, string> = {
  pending: "bg-yellow-100/10 border-yellow-400",
  running: "bg-blue-100/10 border-blue-400",
  success: "bg-green-100/10 border-green-400",
  error: "bg-red-100/10 border-red-400",
  idle: "bg-gray-100/10 border-gray-300",
};

export interface StatusNodeData {
  label: string;
  status: NodeStatus;
  content?: string;
  progress?: number;
  description?: string;
}

export interface StatusNodeProps {
  data: StatusNodeData;
}

export const StatusNode = ({ data }: StatusNodeProps) => {
  const showProgress = data.status === "running" && data.progress !== undefined;

  return (
    <Node
      handles={{ target: true, source: true }}
      className={cn("border-2 transition-all duration-300", statusColors[data.status])}
    >
      <NodeHeader className={cn("border-b-2", statusHeaderColors[data.status])}>
        <NodeTitle className="flex items-center gap-2">
          <StatusIcon status={data.status} />
          <span>{data.label}</span>
        </NodeTitle>
      </NodeHeader>
      <NodeContent>
        {data.description && (
          <p className="text-sm text-muted-foreground mb-2">{data.description}</p>
        )}
        {data.content && <p className="text-sm">{data.content}</p>}
      </NodeContent>
      {showProgress && (
        <NodeFooter className="flex flex-col gap-2">
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>Progress</span>
            <span>{data.progress}%</span>
          </div>
          <Progress value={data.progress} />
        </NodeFooter>
      )}
    </Node>
  );
};
