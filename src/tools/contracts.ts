import type { DepartmentId, EvidenceSource } from '../types/domain';

export type RegistryStatus =
  | 'LIVE'
  | 'LOCAL'
  | 'CONNECTED'
  | 'NEEDS_CONNECTION'
  | 'NEEDS_APPROVAL'
  | 'DEMO'
  | 'UNAVAILABLE'
  | 'PLANNED';

export const STATUS_DISPLAY: Record<RegistryStatus, string> = {
  LIVE: 'LIVE',
  LOCAL: 'LOCAL',
  CONNECTED: 'CONNECTED',
  NEEDS_CONNECTION: 'NEEDS CONNECTION',
  NEEDS_APPROVAL: 'NEEDS APPROVAL',
  DEMO: 'DEMO',
  UNAVAILABLE: 'UNAVAILABLE',
  PLANNED: 'PLANNED',
};

export type ToolExecutionMode = 'browser' | 'server' | 'background' | 'import';

export interface EvidenceRecord {
  id: string;
  sourceType: EvidenceSource;
  sourceName: string;
  sourceUrl?: string;
  observedAt: string;
  confidence: number; // 0..1 documented score
  confidenceReason: string;
  methodVersion: string;
  rawRef: string;
  projectId: string;
  affectedEntity: string;
  freshness: 'fresh' | 'recent' | 'stale' | 'unknown';
}

export interface ToolRuntimeMeta {
  lastRunAt: string | null;
  lastStatus: 'never' | 'success' | 'failed';
  lastLatencyMs: number | null;
  lastError: string | null;
  runCount: number;
  failureCount: number;
}

export interface ToolContext {
  projectId: string;
  projectUrl: string;
  projectOrigin: string;
  traceId: string;
  workspaceRole: 'owner' | 'admin' | 'editor' | 'viewer';
  signal?: AbortSignal;
  emitProgress?: (message: string, pct?: number) => void;
}

export interface ToolResult<TOutput = unknown> {
  ok: boolean;
  data: TOutput;
  evidence: EvidenceRecord[];
  summary: string;
  warnings: string[];
  error?: string;
  needsConnection?: string;
  needsApproval?: boolean;
  latencyMs: number;
}

export interface ToolDefinition<TInput = unknown, TOutput = unknown> {
  id: string;
  name: string;
  ownerAgent: DepartmentId;
  description: string;
  executionMode: ToolExecutionMode;
  status: RegistryStatus;
  statusReason: string;
  requiredPermissions: string[];
  requiredIntegration?: string;
  evidenceType: EvidenceSource;
  inputSchemaSummary: string;
  outputSchemaSummary: string;
  limitations: string[];
  testRef: string;
  sourcePath: string;
  requiresApproval?: boolean;
  execute: (input: TInput, ctx: ToolContext) => Promise<ToolResult<TOutput>>;
}

export function makeEvidence(params: {
  id?: string;
  sourceType: EvidenceSource;
  sourceName: string;
  sourceUrl?: string;
  confidence: number;
  confidenceReason: string;
  methodVersion?: string;
  rawRef: string;
  projectId: string;
  affectedEntity: string;
  freshness?: EvidenceRecord['freshness'];
}): EvidenceRecord {
  return {
    id: params.id ?? `ev_${Math.random().toString(36).slice(2, 10)}`,
    sourceType: params.sourceType,
    sourceName: params.sourceName,
    sourceUrl: params.sourceUrl,
    observedAt: new Date().toISOString(),
    confidence: Math.max(0, Math.min(1, Number(params.confidence.toFixed(2)))),
    confidenceReason: params.confidenceReason,
    methodVersion: params.methodVersion ?? 'sequencesky-tool/1.0',
    rawRef: params.rawRef,
    projectId: params.projectId,
    affectedEntity: params.affectedEntity,
    freshness: params.freshness ?? 'fresh',
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function runWithTiming<TOutput = any>(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  fn: () => Promise<Omit<ToolResult<any>, 'latencyMs'>>,
): Promise<ToolResult<TOutput>> {
  const start = performance.now();
  try {
    const res = await fn();
    return {
      ...res,
      latencyMs: Math.max(0, Math.round(performance.now() - start)),
    };
  } catch (err) {
    return {
      ok: false,
      data: null as unknown as TOutput,
      evidence: [],
      summary: 'Tool execution failed',
      warnings: [],
      error: err instanceof Error ? err.message : String(err),
      latencyMs: Math.max(0, Math.round(performance.now() - start)),
    };
  }
}
