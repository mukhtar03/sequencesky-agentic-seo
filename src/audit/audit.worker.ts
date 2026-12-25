import { analyzeHtmlPage, generateFindings } from './analyzer';
import type { AuditFinding, EvidenceSource, PageAudit, RobotsCheckResult } from '../types/domain';

export type WorkerRequest =
  | {
      type: 'analyze-page';
      id: string;
      payload: {
        url: string;
        html: string;
        status: number | null;
        source: EvidenceSource;
        loadTimeMs?: number | null;
        contentType?: string;
      };
    }
  | {
      type: 'generate-findings';
      id: string;
      payload: {
        pages: PageAudit[];
        robots?: RobotsCheckResult;
      };
    };

export type WorkerResponse =
  | { type: 'page-result'; id: string; page: PageAudit }
  | { type: 'findings-result'; id: string; findings: AuditFinding[] }
  | { type: 'error'; id: string; message: string };

self.addEventListener('message', (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data;
  try {
    if (msg.type === 'analyze-page') {
      const page = analyzeHtmlPage(msg.payload);
      const reply: WorkerResponse = { type: 'page-result', id: msg.id, page };
      self.postMessage(reply);
    } else if (msg.type === 'generate-findings') {
      const findings = generateFindings(msg.payload.pages, msg.payload.robots);
      const reply: WorkerResponse = { type: 'findings-result', id: msg.id, findings };
      self.postMessage(reply);
    }
  } catch (err) {
    const reply: WorkerResponse = {
      type: 'error',
      id: msg.id,
      message: err instanceof Error ? err.message : 'Worker analysis error',
    };
    self.postMessage(reply);
  }
});
