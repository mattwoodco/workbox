/**
 * Hybrid Artifact Store Implementation
 *
 * This uses Vercel Blob for storage + in-memory/database for metadata
 * Optimized for the existing Workbox setup
 */

import { put, del, head } from "@vercel/blob";

// Types
export interface Artifact {
  id: string;
  type: "code" | "sheet" | "document" | "image";
  language?: string;
  content: string;
  metadata?: Record<string, any>;
  blobUrl?: string;
  createdAt: string;
  updatedAt: string;
  workflowRunId?: string;
}

export interface ArtifactMetadata {
  id: string;
  type: string;
  language?: string;
  blobUrl: string;
  size: number;
  hash: string;
  createdAt: string;
  updatedAt: string;
  workflowRunId?: string;
  metadata?: Record<string, any>;
}

/**
 * Simple in-memory store (replace with database in production)
 */
class InMemoryMetadataStore {
  private store = new Map<string, ArtifactMetadata>();

  async set(id: string, metadata: ArtifactMetadata): Promise<void> {
    this.store.set(id, metadata);
  }

  async get(id: string): Promise<ArtifactMetadata | null> {
    return this.store.get(id) || null;
  }

  async list(filters?: {
    type?: string;
    workflowRunId?: string;
    limit?: number;
  }): Promise<ArtifactMetadata[]> {
    let results = Array.from(this.store.values());

    if (filters?.type) {
      results = results.filter((a) => a.type === filters.type);
    }

    if (filters?.workflowRunId) {
      results = results.filter((a) => a.workflowRunId === filters.workflowRunId);
    }

    results.sort((a, b) =>
      new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

    return results.slice(0, filters?.limit || 50);
  }

  async delete(id: string): Promise<boolean> {
    return this.store.delete(id);
  }
}

/**
 * Hybrid Artifact Store
 * Combines Vercel Blob (content) + metadata store (queries)
 */
export class ArtifactStore {
  private metadataStore = new InMemoryMetadataStore();

  /**
   * Create a new artifact
   */
  async create(
    artifact: Omit<Artifact, "id" | "createdAt" | "updatedAt" | "blobUrl">
  ): Promise<Artifact> {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();

    // Upload to Vercel Blob
    const blob = await put(
      `artifacts/${id}.json`,
      JSON.stringify({ content: artifact.content }),
      {
        access: "public",
        addRandomSuffix: false,
      }
    );

    // Store metadata
    const metadata: ArtifactMetadata = {
      id,
      type: artifact.type,
      language: artifact.language,
      blobUrl: blob.url,
      size: blob.size,
      hash: await this.hashContent(artifact.content),
      createdAt: now,
      updatedAt: now,
      workflowRunId: artifact.workflowRunId,
      metadata: artifact.metadata,
    };

    await this.metadataStore.set(id, metadata);

    return {
      id,
      ...artifact,
      blobUrl: blob.url,
      createdAt: now,
      updatedAt: now,
    };
  }

  /**
   * Get artifact by ID
   */
  async get(id: string): Promise<Artifact | null> {
    const metadata = await this.metadataStore.get(id);

    if (!metadata) {
      return null;
    }

    // Fetch content from Blob
    const response = await fetch(metadata.blobUrl);
    if (!response.ok) {
      throw new Error(`Failed to fetch artifact content: ${response.statusText}`);
    }

    const { content } = await response.json();

    return {
      id: metadata.id,
      type: metadata.type as Artifact["type"],
      language: metadata.language,
      content,
      metadata: metadata.metadata,
      blobUrl: metadata.blobUrl,
      createdAt: metadata.createdAt,
      updatedAt: metadata.updatedAt,
      workflowRunId: metadata.workflowRunId,
    };
  }

  /**
   * Update artifact content
   */
  async update(
    id: string,
    updates: { content?: string; metadata?: Record<string, any> }
  ): Promise<Artifact | null> {
    const existing = await this.metadataStore.get(id);

    if (!existing) {
      return null;
    }

    let blobUrl = existing.blobUrl;
    let size = existing.size;
    let hash = existing.hash;

    // If content changed, upload new version
    if (updates.content !== undefined) {
      const blob = await put(
        `artifacts/${id}.json`,
        JSON.stringify({ content: updates.content }),
        {
          access: "public",
          addRandomSuffix: false,
        }
      );

      blobUrl = blob.url;
      size = blob.size;
      hash = await this.hashContent(updates.content);
    }

    // Update metadata
    const updatedMetadata: ArtifactMetadata = {
      ...existing,
      blobUrl,
      size,
      hash,
      metadata: updates.metadata || existing.metadata,
      updatedAt: new Date().toISOString(),
    };

    await this.metadataStore.set(id, updatedMetadata);

    // Return full artifact
    return await this.get(id);
  }

  /**
   * List artifacts with filters
   */
  async list(filters?: {
    type?: string;
    workflowRunId?: string;
    limit?: number;
  }): Promise<ArtifactMetadata[]> {
    return await this.metadataStore.list(filters);
  }

  /**
   * Delete artifact
   */
  async delete(id: string): Promise<boolean> {
    const metadata = await this.metadataStore.get(id);

    if (!metadata) {
      return false;
    }

    // Delete from Blob storage
    try {
      await del(metadata.blobUrl);
    } catch (error) {
      console.error("Failed to delete blob:", error);
    }

    // Delete metadata
    return await this.metadataStore.delete(id);
  }

  /**
   * Hash content for deduplication
   */
  private async hashContent(content: string): Promise<string> {
    const encoder = new TextEncoder();
    const data = encoder.encode(content);
    const hashBuffer = await crypto.subtle.digest("SHA-256", data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
  }
}

// Singleton instance
export const artifactStore = new ArtifactStore();
