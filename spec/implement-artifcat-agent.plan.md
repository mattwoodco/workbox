# Port ai-sdk-workflow-patterns to Individual Workflows

## Shared Code Analysis

All 5 patterns share:

- `globalThis.fetch = fetch` from 'workflow' (enables AI SDK steps)
- AI SDK usage (`generateText`, `generateObject`)
- Zod schemas for structured output
- Input validation needs
- Error handling patterns

## Implementation Plan

### Phase 1: Create Shared Infrastructure

**File: `workflows/shared/config.ts`**

- Lines 1-5: Export `DEFAULT_MODEL = 'openai/gpt-4o-mini'`
- Lines 6-10: Export `LARGE_MODEL = 'openai/gpt-4o'`
- Lines 11-15: Model selection helpers (use env vars if available)

**File: `workflows/shared/schemas.ts`**

- Lines 1-15: Input validation schemas for each workflow (evaluatorInput, orchestratorInput, etc.)
- Lines 16-30: Reusable zod schemas for AI outputs (quality metrics, classification types)

**File: `workflows/shared/errors.ts`**

- Lines 1-10: Error wrapper for AI SDK calls with logging
- Lines 11-20: Standard error response formatter for API routes

### Phase 2: Create Workflow Files

**File: `workflows/evaluator/index.ts`**

- Lines 1-5: Imports (ai, workflow fetch, zod, shared/config)
- Lines 6-8: Function signature `evaluatorWorkflow(text: string, targetLanguage: string)`
- Line 9: `"use workflow"`
- Line 10: `globalThis.fetch = fetch;`
- Lines 11-15: Initial translation with `generateText` (use DEFAULT_MODEL)
- Lines 16-50: Evaluation loop (max 3 iterations) with `generateObject` quality check (use LARGE_MODEL)
- Lines 51-60: Conditional improvement generation if quality < threshold
- Lines 61-65: Return final translation + metadata

**File: `workflows/orchestrator/index.ts`**

- Lines 1-5: Imports (ai, workflow fetch, zod, shared/config)
- Lines 6-8: Function signature `orchestratorWorkflow(featureRequest: string)`
- Line 9: `"use workflow"`
- Line 10: `globalThis.fetch = fetch;`
- Lines 11-25: Generate implementation plan with `generateObject` (files, complexity)
- Lines 26-50: Parallel execution with `Promise.all` - workers process each file change
- Lines 51-55: Return aggregated plan and changes

**File: `workflows/parallel/index.ts`**

- Lines 1-5: Imports (ai, workflow fetch, zod, shared/config)
- Lines 6-8: Function signature `parallelWorkflow(code: string)`
- Line 9: `"use workflow"`
- Line 10: `globalThis.fetch = fetch;`
- Lines 11-70: Three parallel `generateObject` calls wrapped in async IIFEs with logging
  - Security review (vulnerabilities, risk level, suggestions)
  - Performance review (issues, impact, optimizations)
  - Maintainability review (concerns, quality score, recommendations)
- Lines 71-80: Aggregate results with `generateText` summary
- Lines 81-85: Return reviews array and summary

**File: `workflows/routing/index.ts`**

- Lines 1-5: Imports (ai, workflow fetch, zod, shared/config)
- Lines 6-8: Function signature `routingWorkflow(query: string)`
- Line 9: `"use workflow"`
- Line 10: `globalThis.fetch = fetch;`
- Lines 11-25: Classify query with `generateObject` (type: general|refund|technical, complexity: simple|complex)
- Lines 26-35: Select model based on complexity (simple -> DEFAULT_MODEL, complex -> LARGE_MODEL)
- Lines 36-45: Generate response with classification-based system prompt
- Lines 46-50: Return response and classification metadata

**File: `workflows/sequential/index.ts`**

- Lines 1-5: Imports (ai, workflow fetch, zod, shared/config)
- Lines 6-8: Function signature `sequentialWorkflow(input: string)`
- Line 9: `"use workflow"`
- Line 10: `globalThis.fetch = fetch;`
- Lines 11-20: Generate marketing copy with `generateText`
- Lines 21-35: Quality check with `generateObject` (hasCallToAction, emotionalAppeal, clarity scores)
- Lines 36-50: Conditional regeneration with specific instructions if quality fails
- Lines 51-55: Return final copy and quality metrics

### Phase 3: Create API Routes (Start Workflow)

**File: `app/api/workflows/evaluator/route.ts`**

- Lines 1-5: Imports (workflow/api start, evaluatorWorkflow, schemas, errors)
- Lines 6-25: POST handler with try-catch
  - Parse and validate body with `evaluatorInputSchema`
  - Call `start(evaluatorWorkflow, [text, targetLanguage])`
  - Return `{ success: true, runId: run.runId }`
  - Catch: return `{ success: false, error: message }` with 400/500 status

**File: `app/api/workflows/orchestrator/route.ts`**

- Lines 1-5: Imports (workflow/api start, orchestratorWorkflow, schemas, errors)
- Lines 6-25: POST handler with try-catch (validate `featureRequest`, start workflow, return runId)

**File: `app/api/workflows/parallel/route.ts`**

- Lines 1-5: Imports (workflow/api start, parallelWorkflow, schemas, errors)
- Lines 6-25: POST handler with try-catch (validate `code`, start workflow, return runId)

**File: `app/api/workflows/routing/route.ts`**

- Lines 1-5: Imports (workflow/api start, routingWorkflow, schemas, errors)
- Lines 6-25: POST handler with try-catch (validate `query`, start workflow, return runId)

**File: `app/api/workflows/sequential/route.ts`**

- Lines 1-5: Imports (workflow/api start, sequentialWorkflow, schemas, errors)
- Lines 6-25: POST handler with try-catch (validate `input`, start workflow, return runId)

### Phase 4: Create Result Retrieval Routes

**File: `app/api/workflows/evaluator/[runId]/route.ts`**

- Lines 1-5: Imports (workflow/api getRun)
- Lines 6-20: GET handler
  - Extract runId from params
  - Call `getRun(runId)`
  - Check run status (pending/running/completed/failed)
  - Return `{ status, result, error }` with appropriate status code

**File: `app/api/workflows/orchestrator/[runId]/route.ts`**

- Lines 1-5: Imports (workflow/api getRun)
- Lines 6-20: GET handler (same pattern as evaluator)

**File: `app/api/workflows/parallel/[runId]/route.ts`**

- Lines 1-5: Imports (workflow/api getRun)
- Lines 6-20: GET handler (same pattern)

**File: `app/api/workflows/routing/[runId]/route.ts`**

- Lines 1-5: Imports (workflow/api getRun)
- Lines 6-20: GET handler (same pattern)

**File: `app/api/workflows/sequential/[runId]/route.ts`**

- Lines 1-5: Imports (workflow/api getRun)
- Lines 6-20: GET handler (same pattern)

### Phase 5: Validation with curl

**Test workflow start (returns runId):**

```bash
# Evaluator
RUN_ID=$(curl -s -X POST http://localhost:3000/api/workflows/evaluator \
  -H "Content-Type: application/json" \
  -d '{"text":"Hello world","targetLanguage":"Spanish"}' | jq -r '.runId')

# Orchestrator  
curl -X POST http://localhost:3000/api/workflows/orchestrator \
  -H "Content-Type: application/json" \
  -d '{"featureRequest":"Add user authentication"}'

# Parallel
curl -X POST http://localhost:3000/api/workflows/parallel \
  -H "Content-Type: application/json" \
  -d '{"code":"function test() { return 1; }"}'

# Routing
curl -X POST http://localhost:3000/api/workflows/routing \
  -H "Content-Type: application/json" \
  -d '{"query":"I need help with my account"}'

# Sequential
curl -X POST http://localhost:3000/api/workflows/sequential \
  -H "Content-Type: application/json" \
  -d '{"input":"New product launch"}'
```

**Test result retrieval (polls for completion):**

```bash
# Get evaluator result
curl http://localhost:3000/api/workflows/evaluator/$RUN_ID

# Test error handling (invalid input)
curl -X POST http://localhost:3000/api/workflows/evaluator \
  -H "Content-Type: application/json" \
  -d '{}'
```

**Validation checklist:**

1. All 5 workflows start successfully
2. Each returns valid runId
3. Invalid inputs return 400 with error message
4. Result retrieval returns status (pending -> completed)
5. Completed workflows return actual AI-generated results
6. Failed workflows return error details

## File Structure Summary

```
workflows/
  shared/
    config.ts (NEW)
    schemas.ts (NEW)
    errors.ts (NEW)
  evaluator/
    index.ts (NEW)
  orchestrator/
    index.ts (NEW)
  parallel/
    index.ts (NEW)
  routing/
    index.ts (NEW)
  sequential/
    index.ts (NEW)
  chat/ (existing)

app/api/workflows/
  evaluator/
    route.ts (NEW - POST start)
    [runId]/
      route.ts (NEW - GET result)
  orchestrator/
    route.ts (NEW)
    [runId]/route.ts (NEW)
  parallel/
    route.ts (NEW)
    [runId]/route.ts (NEW)
  routing/
    route.ts (NEW)
    [runId]/route.ts (NEW)
  sequential/
    route.ts (NEW)
    [runId]/route.ts (NEW)
```

## Key Principles

1. **Minimal code**: Workflows ~60-80 lines, start routes ~25 lines, result routes ~20 lines
2. **Validated inputs**: All API routes validate with zod schemas
3. **Error handling**: Try-catch in all routes, meaningful error responses
4. **Composable**: Shared config/schemas/errors, independent workflows
5. **Testable**: Start + retrieve pattern, validated with curl end-to-end
6. **Extensible**: Clear pattern for adding new workflows, easy to understand
