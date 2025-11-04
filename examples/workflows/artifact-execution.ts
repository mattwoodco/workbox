/**
 * Example Workflow: Artifact Execution with DurableAgent
 *
 * This workflow demonstrates:
 * 1. Retrieving an artifact from storage
 * 2. Using DurableAgent to process it
 * 3. Adding human confirmation hooks
 * 4. Executing code safely
 */

import { DurableAgent } from "@workflow/ai/agent";
import { createHook } from "workflow";
import { artifactStore } from "../artifact-store";

interface ExecutionApproval {
  approved: boolean;
  reviewer?: string;
  notes?: string;
}

interface ExecutionResult {
  success: boolean;
  output?: string;
  error?: string;
  executionTime?: number;
}

/**
 * Execute a code artifact with human approval
 */
export async function executeArtifactWorkflow(artifactId: string) {
  "use workflow";

  console.log("🔍 Retrieving artifact:", artifactId);

  // Step 1: Get artifact from storage
  const artifact = await artifactStore.get(artifactId);

  if (!artifact) {
    throw new Error(`Artifact ${artifactId} not found`);
  }

  if (artifact.type !== "code") {
    throw new Error(`Artifact ${artifactId} is not a code artifact`);
  }

  console.log(`📦 Retrieved ${artifact.language} artifact (${artifact.content.length} chars)`);

  // Step 2: Analyze code with DurableAgent
  const agent = new DurableAgent({
    model: "bedrock/claude-4-sonnet-20250514-v1",
    tools: {
      analyzeCode: async ({ code, language }) => {
        "use step";

        // Simple static analysis
        const lines = code.split("\n").length;
        const hasImports = /^(import|from|require)/m.test(code);
        const hasAsync = /async|await|Promise/.test(code);
        const hasFileIO = /fs\.|readFile|writeFile|open\(/.test(code);
        const hasNetwork = /fetch|http|axios|request/.test(code);

        return {
          lines,
          features: {
            imports: hasImports,
            async: hasAsync,
            fileIO: hasFileIO,
            network: hasNetwork,
          },
          riskLevel:
            hasFileIO || hasNetwork ? "high" : hasAsync ? "medium" : "low",
        };
      },
    },
  });

  console.log("🔍 Analyzing code safety...");

  const analysis = await agent.run([
    {
      role: "user",
      content: `Analyze this ${artifact.language} code for safety:\n\`\`\`${artifact.language}\n${artifact.content}\n\`\`\``,
    },
  ]);

  console.log("✅ Analysis complete");

  // Step 3: Request human approval if high risk
  const riskLevel = "medium"; // Extract from analysis
  const requiresApproval = riskLevel === "high" || riskLevel === "medium";

  if (requiresApproval) {
    const approvalHook = createHook<ExecutionApproval>();

    console.log("\n=== EXECUTION APPROVAL REQUIRED ===");
    console.log("Artifact ID:", artifactId);
    console.log("Language:", artifact.language);
    console.log("Risk Level:", riskLevel);
    console.log("Lines of Code:", artifact.content.split("\n").length);
    console.log("\n📎 Approval Token:", approvalHook.token);
    console.log("🔗 Review at: POST /api/hooks/" + approvalHook.token);
    console.log("===================================\n");

    // Wait for approval with timeout
    let approval: ExecutionApproval;

    try {
      approval = await Promise.race([
        approvalHook,
        new Promise<never>((_, reject) => {
          setTimeout(() => reject(new Error("Approval timeout")), 300000); // 5 min
        }),
      ]);
    } catch (error) {
      console.log("⏱️ Approval timeout - execution cancelled");
      return {
        status: "timeout",
        message: "No approval received within 5 minutes",
      };
    }

    if (!approval.approved) {
      console.log("❌ Execution rejected by:", approval.reviewer || "unknown");
      console.log("Reason:", approval.notes || "No reason provided");

      return {
        status: "rejected",
        reviewer: approval.reviewer,
        notes: approval.notes,
      };
    }

    console.log("✅ Execution approved by:", approval.reviewer || "unknown");
  }

  // Step 4: Execute code in sandbox
  console.log("⚙️ Executing code...");

  const startTime = Date.now();
  let result: ExecutionResult;

  try {
    // TODO: Replace with actual sandboxed execution (e.g., VM2, isolated-vm, or external service)
    // This is a placeholder - DO NOT use eval in production!
    const output = await executeSafely(artifact.content, artifact.language);

    result = {
      success: true,
      output,
      executionTime: Date.now() - startTime,
    };

    console.log("✅ Execution successful");
    console.log("Output:", output);
  } catch (error: any) {
    result = {
      success: false,
      error: error.message,
      executionTime: Date.now() - startTime,
    };

    console.log("❌ Execution failed:", error.message);
  }

  // Step 5: Update artifact with execution results
  await artifactStore.update(artifactId, {
    metadata: {
      ...artifact.metadata,
      lastExecution: {
        timestamp: new Date().toISOString(),
        success: result.success,
        executionTime: result.executionTime,
      },
    },
  });

  return {
    status: result.success ? "completed" : "failed",
    artifactId,
    result,
  };
}

/**
 * Placeholder for safe code execution
 * Replace with proper sandboxing in production
 */
async function executeSafely(
  code: string,
  language?: string
): Promise<string> {
  "use step";

  // TODO: Implement actual sandboxed execution
  // Options:
  // 1. Use isolated-vm for Node.js code
  // 2. Use external service like Judge0 API
  // 3. Use Docker containers with resource limits
  // 4. Use WebAssembly runtime

  if (language === "javascript" || language === "typescript") {
    // Example: Use isolated-vm
    // const ivm = require("isolated-vm");
    // const isolate = new ivm.Isolate({ memoryLimit: 128 });
    // const context = await isolate.createContext();
    // const script = await isolate.compileScript(code);
    // const result = await script.run(context);
    // return String(result);

    // For now, just return a mock result
    return "// Code execution disabled in example\n// Implement proper sandboxing";
  }

  if (language === "python") {
    // Example: Call external Python sandbox API
    // const response = await fetch("https://api.judge0.com/submissions", {
    //   method: "POST",
    //   body: JSON.stringify({ source_code: code, language_id: 71 })
    // });
    // const result = await response.json();
    // return result.stdout;

    return "# Python execution not implemented";
  }

  throw new Error(`Unsupported language: ${language}`);
}

/**
 * Simple artifact processing workflow (no approval needed)
 */
export async function processArtifactWorkflow(artifactId: string) {
  "use workflow";

  const artifact = await artifactStore.get(artifactId);

  if (!artifact) {
    throw new Error(`Artifact ${artifactId} not found`);
  }

  const agent = new DurableAgent({
    model: "bedrock/claude-4-sonnet-20250514-v1",
    tools: {
      improveCode: async ({ code, language }) => {
        "use step";

        // Agent will improve the code
        return {
          improved: true,
          suggestions: [
            "Add error handling",
            "Improve variable names",
            "Add comments",
          ],
        };
      },
      formatCode: async ({ code, language }) => {
        "use step";

        // Format the code
        return {
          formatted: code.trim(),
        };
      },
    },
  });

  const result = await agent.run([
    {
      role: "user",
      content: `Improve this ${artifact.language} code:\n\`\`\`${artifact.language}\n${artifact.content}\n\`\`\``,
    },
  ]);

  return {
    status: "completed",
    artifactId,
    result,
  };
}

/**
 * Multi-step artifact pipeline with checkpoints
 */
export async function artifactPipelineWorkflow(artifactId: string) {
  "use workflow";

  const artifact = await artifactStore.get(artifactId);

  if (!artifact) {
    throw new Error(`Artifact ${artifactId} not found`);
  }

  const agent = new DurableAgent({
    model: "bedrock/claude-4-sonnet-20250514-v1",
    tools: {
      validateSyntax: async ({ code, language }) => {
        "use step";
        return { valid: true, errors: [] };
      },
      runTests: async ({ code }) => {
        "use step";
        return { passed: 10, failed: 0 };
      },
      optimizeCode: async ({ code }) => {
        "use step";
        return { optimized: code, improvementPercent: 15 };
      },
    },
  });

  const checkpoints = ["Validate Syntax", "Run Tests", "Optimize Code"];
  const results: any = {};

  for (const checkpoint of checkpoints) {
    console.log(`\n⚙️ Checkpoint: ${checkpoint}`);

    // Execute checkpoint
    const stepResult = await agent.run([
      { role: "user", content: `Execute: ${checkpoint}` },
    ]);

    results[checkpoint] = stepResult;

    // Request approval
    const hook = createHook<{ proceed: boolean }>();

    console.log(`\n=== CHECKPOINT: ${checkpoint} ===`);
    console.log("Results:", JSON.stringify(stepResult, null, 2));
    console.log("\n📎 Token:", hook.token);
    console.log("🔗 Review: POST /api/hooks/" + hook.token);
    console.log("================================\n");

    const approval = await hook;

    if (!approval.proceed) {
      console.log(`❌ Pipeline stopped at: ${checkpoint}`);
      return {
        status: "stopped",
        stoppedAt: checkpoint,
        results,
      };
    }

    console.log(`✅ ${checkpoint} approved, continuing...`);
  }

  return {
    status: "completed",
    results,
  };
}
