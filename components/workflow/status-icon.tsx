"use client";

import { Check, X, Circle, Clock, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { NodeStatus } from "./status-node";

interface StatusIconProps {
  status: NodeStatus;
  className?: string;
}

export const StatusIcon = ({ status, className }: StatusIconProps) => {
  switch (status) {
    case "running":
      return (
        <Loader2
          className={cn("size-4 text-blue-600 animate-spin", className)}
        />
      );
    case "success":
      return (
        <div className={cn("size-4 rounded-full bg-green-500 flex items-center justify-center", className)}>
          <Check className="size-3 text-white" strokeWidth={3} />
        </div>
      );
    case "error":
      return (
        <div className={cn("size-4 rounded-full bg-red-500 flex items-center justify-center", className)}>
          <X className="size-3 text-white" strokeWidth={3} />
        </div>
      );
    case "pending":
      return (
        <Clock className={cn("size-4 text-yellow-600", className)} />
      );
    case "idle":
    default:
      return (
        <Circle className={cn("size-4 text-gray-400 fill-gray-400", className)} />
      );
  }
};
