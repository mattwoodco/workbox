# Workbox

Clone of the [Flight Booking App](https://github.com/vercel/workflow-examples/tree/main/flight-booking-app) example with enhanced dynamic workflows and artifact management.

## Features

- **Workflow SDK** - Durable execution with automatic retries
- **Next.js 15** - React Server Components and App Router
- **AI Elements** - Rich UI components for chat and tools
- **DurableAgent** - Claude 4 Sonnet for flight assistance
- **Dynamic Workflows** - Artifact storage and retrieval
- **Human Confirmations** - Approval hooks for critical operations

## 📚 Documentation

### New Implementation Guides

1. **[IMPLEMENTATION_SUMMARY.md](./IMPLEMENTATION_SUMMARY.md)** - Quick overview of dynamic workflows implementation
2. **[DYNAMIC_WORKFLOWS_REFLECTION.md](./DYNAMIC_WORKFLOWS_REFLECTION.md)** - 7 architectural approaches + 3 human confirmation examples
3. **[INTEGRATION_GUIDE.md](./INTEGRATION_GUIDE.md)** - Step-by-step integration instructions

### Example Code

All example implementations are in the `/examples` directory:

- `examples/artifact-store.ts` - Hybrid Vercel Blob + metadata storage
- `examples/api-routes.ts` - REST API endpoints for artifacts
- `examples/workflows/artifact-execution.ts` - DurableAgent workflows with approvals
- `examples/ui-components.tsx` - React components for artifact management

## Quick Start

### 1. Install dependencies

```bash
npm install
```

### 2. Set up environment variables

```bash
cp .env.example .env
# Add your Vercel Blob token and other credentials
```

### 3. Run development server

```bash
npm run dev
```

### 4. Open the app

Navigate to [http://localhost:3000](http://localhost:3000)

## What's New

### Dynamic Workflows with Artifacts

This implementation adds the ability to:

- **Create artifacts** - Store code, documents, sheets, and images
- **Execute workflows** - Process artifacts with DurableAgent
- **Request approvals** - Human-in-the-loop confirmations
- **Track history** - Version control for artifacts

See **[IMPLEMENTATION_SUMMARY.md](./IMPLEMENTATION_SUMMARY.md)** for details.

### Human Confirmation Hooks

Three ready-to-use patterns for human confirmations:

1. **Flight Booking Approval** - User confirms before payment
2. **Code Deployment Review** - Review code before deploying
3. **Multi-Step Checkpoints** - Approve at each pipeline stage

See **[DYNAMIC_WORKFLOWS_REFLECTION.md](./DYNAMIC_WORKFLOWS_REFLECTION.md)** for examples.

## Architecture

### Current Stack

- **Framework**: Next.js 16.0.1 with React 19
- **AI Model**: Claude 4 Sonnet (via AWS Bedrock)
- **Workflow Engine**: Workflow SDK v4.0.1-beta.6
- **Styling**: Tailwind CSS 4
- **Components**: shadcn/ui

### Recommended Additions

For production deployment, add:

- **Database**: Postgres or SQLite for artifact metadata
- **Storage**: Vercel Blob for artifact content
- **Auth**: Clerk or NextAuth for user authentication
- **Monitoring**: Sentry or Datadog for error tracking

## Usage Examples

### Chat with the Flight Assistant

Ask questions like:
- "Find me flights from SFO to JFK on November 15"
- "What's the status of flight AA123?"
- "Book flight UA456 for John Doe in seat 12A"

### Create Code Artifacts

Ask the assistant:
- "Create a Python script to calculate flight costs"
- "Generate a function to parse flight data"

The agent will create artifacts you can view, edit, and execute.

### Approve Bookings

When booking a flight, you'll receive a confirmation link. Visit the link to:
- Review booking details
- Select payment method
- Add special requests
- Approve or cancel

## Project Structure

```
workbox/
├── app/                    # Next.js app directory
│   ├── api/               # API routes
│   │   ├── chat/          # Chat workflow endpoints
│   │   └── artifacts/     # Artifact management (examples)
│   └── page.tsx           # Main chat UI
├── workflows/             # Workflow definitions
│   └── chat/              # Flight assistant workflow
│       ├── index.ts       # Main workflow
│       └── steps/         # Tool implementations
├── components/            # React components
│   ├── ai-elements/       # Rich UI elements
│   └── ui/                # Base components
├── examples/              # Implementation examples
│   ├── artifact-store.ts
│   ├── api-routes.ts
│   ├── workflows/
│   └── ui-components.tsx
├── schemas/               # Type definitions
├── lib/                   # Utilities
└── docs/                  # Documentation
    ├── IMPLEMENTATION_SUMMARY.md
    ├── DYNAMIC_WORKFLOWS_REFLECTION.md
    └── INTEGRATION_GUIDE.md
```

## Development

### Run the app

```bash
npm run dev
```

### Build for production

```bash
npm run build
npm start
```

### Lint and format

```bash
npm run lint
npm run format
```

## Contributing

This is an example implementation. Feel free to:

- Adapt the code to your needs
- Add new tools and workflows
- Extend the artifact system
- Improve the UI components

## Resources

- [Workflow SDK Documentation](https://useworkflow.dev)
- [DurableAgent Guide](https://useworkflow.dev/docs/ai/agent)
- [Vercel Blob Storage](https://vercel.com/docs/storage/vercel-blob)
- [Next.js Documentation](https://nextjs.org/docs)
- [Claude API](https://docs.anthropic.com)

## License

MIT
