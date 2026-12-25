import { describe, expect, it } from 'vitest';
import { planFromGoal } from '../src/agents/orchestrator/planner';
import { canTransition } from '../src/agents/orchestrator/stateMachine';
import { withRetry } from '../src/agents/orchestrator/retryPolicy';
import { ALL_AGENTS } from '../src/agents/orchestrator/agentRegistry';
import { invokeTool } from '../src/tools/registry';
import { DEMO_SITE_ORIGIN } from '../src/data/catalog';

describe('Central Orchestrator planner & stateMachine', () => {
  it('routes natural-language goals to the right parallel DAG', () => {
    const audit = planFromGoal('Run a full SEO audit on my website');
    expect(audit.intent).toBe('full-audit');
    expect(audit.steps.map((s) => s.department)).toContain('site-intelligence');
    expect(audit.steps.map((s) => s.department)).toContain('ai-search');

    const camp = planFromGoal('Find relevant publications for guest post outreach in US with a $350 budget');
    expect(camp.intent).toBe('guest-post-campaign');
    expect(camp.extractedBudget).toBe(350);
    expect(camp.extractedGeo).toBe('US');

    const ai = planFromGoal('Check ChatGPT and AI crawler robots.txt readiness');
    expect(ai.intent).toBe('ai-search-readiness');

    const content = planFromGoal('Build a content plan with topic clusters and internal links');
    expect(content.intent).toBe('content-plan');
  });

  it('enforces valid workflow state transitions', () => {
    expect(canTransition('queued', 'started')).toBe(true);
    expect(canTransition('started', 'waiting_approval')).toBe(true);
    expect(canTransition('completed', 'started')).toBe(false);
  });

  it('retries transient errors with bounded backoff and stops on non-transient errors', async () => {
    let attempts = 0;
    const ok = await withRetry(async () => {
      attempts++;
      if (attempts < 2) throw new Error('503 temporary timeout');
      return 'recovered';
    }, { maxAttempts: 3, baseDelayMs: 5 });
    expect(ok).toBe('recovered');
    expect(attempts).toBe(2);

    let fatalAttempts = 0;
    await expect(
      withRetry(async () => {
        fatalAttempts++;
        throw new Error('401 invalid credentials');
      }, { maxAttempts: 3, baseDelayMs: 5 }),
    ).rejects.toThrow(/401/);
    expect(fatalAttempts).toBe(1);
  });

  it('registers all 8 specialist agents with executable tool lists', () => {
    expect(ALL_AGENTS.length).toBe(8);
    for (const a of ALL_AGENTS) {
      expect(a.allowedTools.length).toBeGreaterThan(0);
      expect(typeof a.run).toBe('function');
    }
  });

  it('enforces human approval before creating an order from accepted terms', async () => {
    const brief = {
      id: 'brf_1',
      projectId: 'prj_1',
      clientName: 'Bakery',
      niche: 'Food',
      targetUrl: `${DEMO_SITE_ORIGIN}/`,
      anchorText: 'bakery',
      budgetMax: 200,
      currency: 'USD',
      geography: 'US',
      deadline: '',
      contentRequirements: '',
      exclusions: '',
      status: 'open' as const,
      createdAt: new Date().toISOString(),
    };
    const ctx = { projectId: 'prj_1', projectUrl: brief.targetUrl, projectOrigin: DEMO_SITE_ORIGIN, traceId: 't1', workspaceRole: 'owner' as const };
    const blocked = await invokeTool('orderFromAcceptedTerms', { brief, publisherDomain: 'food.example', agreedPrice: 150, approvalGranted: false }, ctx);
    expect(blocked.ok).toBe(false);
    expect(blocked.needsApproval).toBe(true);

    const allowed = await invokeTool('orderFromAcceptedTerms', { brief, publisherDomain: 'food.example', agreedPrice: 150, approvalGranted: true }, ctx);
    expect(allowed.ok).toBe(true);
    expect((allowed.data as { publisherDomain: string }).publisherDomain).toBe('food.example');
  });
});
