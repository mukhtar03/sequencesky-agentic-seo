import type { DepartmentId } from '../types/domain';
import type { EvidenceRecord, ToolContext } from '../tools/contracts';

export interface AgentRunInput {
  goal: string;
  ctx: ToolContext;
  shared: Record<string, unknown>;
  extra?: Record<string, unknown>;
}

export interface AgentToolTrace {
  toolId: string;
  ok: boolean;
  summary: string;
  latencyMs: number;
  error?: string;
}

export interface AgentRunOutput {
  department: DepartmentId;
  agentName: string;
  ok: boolean;
  summary: string;
  outputs: Record<string, unknown>;
  evidence: EvidenceRecord[];
  toolCalls: AgentToolTrace[];
  blockers: string[];
  needsApproval?: boolean;
  needsConnection?: string[];
}

export interface AgentDefinition {
  id: DepartmentId;
  name: string;
  shortName: string;
  description: string;
  allowedTools: string[];
  run: (input: AgentRunInput) => Promise<AgentRunOutput>;
}
