import type { DepartmentId } from '../../types/domain';

export type GoalIntent =
  | 'full-audit'
  | 'technical-fixes'
  | 'content-plan'
  | 'guest-post-campaign'
  | 'ai-search-readiness'
  | 'performance-review'
  | 'search-growth';

export interface PlannedStep {
  id: string;
  department: DepartmentId;
  label: string;
  dependsOn: string[];
  parallelGroup: number;
}

export interface WorkflowPlan {
  intent: GoalIntent;
  goal: string;
  summary: string;
  steps: PlannedStep[];
  extractedBudget: number | null;
  extractedUrl: string | null;
  extractedGeo: string | null;
}

export function planFromGoal(goalRaw: string): WorkflowPlan {
  const goal = (goalRaw || '').trim();
  const l = goal.toLowerCase();

  const budgetMatch = goal.match(/(?:\$|USD\s?|budget\s*(?:of\s*)?)(\d{2,6})/i);
  const urlMatch = goal.match(/https?:\/\/[^\s,]+/i);
  const geoMatch = goal.match(/\b(US|USA|UK|India|Canada|Australia|Europe|Global)\b/i);

  let intent: GoalIntent = 'full-audit';
  if (/(guest\s*post|outreach|publisher|publication|editorial|backlink|digital\s*pr|press\s*release|placement|pitch)/.test(l)) {
    intent = 'guest-post-campaign';
  } else if (/(ai\s*search|chatgpt|perplexity|gemini|llm|citation|answer\s*engine|robots.*ai)/.test(l)) {
    intent = 'ai-search-readiness';
  } else if (/(content|brief|topic|cluster|blog|editorial|calendar|internal\s*link)/.test(l)) {
    intent = 'content-plan';
  } else if (/(technical|fix|canonical|schema|broken|meta|title|noindex|redirect)/.test(l)) {
    intent = 'technical-fixes';
  } else if (/(search\s*console|gsc|ctr|clicks|impressions|ranking|opportunit)/.test(l)) {
    intent = 'search-growth';
  } else if (/(speed|performance|lighthouse|cwv|vitals|regression|digest|report)/.test(l)) {
    intent = 'performance-review';
  }

  const plans: Record<GoalIntent, { summary: string; steps: PlannedStep[] }> = {
    'full-audit': {
      summary: 'Run site discovery & bounded audit, then in parallel analyze technical SEO, content, AI-search readiness, and compile the executive report.',
      steps: [
        { id: 'site', department: 'site-intelligence', label: 'Discover & audit website', dependsOn: [], parallelGroup: 0 },
        { id: 'tech', department: 'technical-seo', label: 'Prioritize technical findings', dependsOn: ['site'], parallelGroup: 1 },
        { id: 'content', department: 'content-intelligence', label: 'Analyze content & internal links', dependsOn: ['site'], parallelGroup: 1 },
        { id: 'ai', department: 'ai-search', label: 'Check AI crawler & entity readiness', dependsOn: ['site'], parallelGroup: 1 },
        { id: 'perf', department: 'performance-learning', label: 'Compile evidence digest & report', dependsOn: ['tech', 'content', 'ai'], parallelGroup: 2 },
      ],
    },
    'technical-fixes': {
      summary: 'Audit site signals, diagnose prioritized technical issues with before/after proposals, and queue approval-gated fixes.',
      steps: [
        { id: 'site', department: 'site-intelligence', label: 'Crawl & extract HTML signals', dependsOn: [], parallelGroup: 0 },
        { id: 'tech', department: 'technical-seo', label: 'Generate prioritized technical fixes', dependsOn: ['site'], parallelGroup: 1 },
        { id: 'perf', department: 'performance-learning', label: 'Generate downloadable evidence report', dependsOn: ['tech'], parallelGroup: 2 },
      ],
    },
    'content-plan': {
      summary: 'Inspect existing pages and Search Console imports to build a topical map, content briefs, internal-link suggestions, and schema drafts.',
      steps: [
        { id: 'site', department: 'site-intelligence', label: 'Inventory site pages', dependsOn: [], parallelGroup: 0 },
        { id: 'search', department: 'search-intelligence', label: 'Map imported GSC queries', dependsOn: ['site'], parallelGroup: 1 },
        { id: 'content', department: 'content-intelligence', label: 'Build briefs, gaps & internal links', dependsOn: ['site', 'search'], parallelGroup: 2 },
      ],
    },
    'guest-post-campaign': {
      summary: 'Derive campaign brief from project context automatically, qualify/dedupe supplied prospects, draft outreach, and hold sends for approval.',
      steps: [
        { id: 'market', department: 'marketplace-ops', label: 'Compile campaign & brief automatically', dependsOn: [], parallelGroup: 0 },
        { id: 'authority', department: 'authority-pr', label: 'Qualify, dedupe & prepare outreach drafts', dependsOn: ['market'], parallelGroup: 1 },
        { id: 'perf', department: 'performance-learning', label: 'Record campaign audit digest', dependsOn: ['authority'], parallelGroup: 2 },
      ],
    },
    'ai-search-readiness': {
      summary: 'Check robots rules for AI crawlers, structured data validity, and brand entity consistency across audited pages.',
      steps: [
        { id: 'site', department: 'site-intelligence', label: 'Gather robots.txt & page HTML', dependsOn: [], parallelGroup: 0 },
        { id: 'ai', department: 'ai-search', label: 'Audit AI crawler access & entity profile', dependsOn: ['site'], parallelGroup: 1 },
      ],
    },
    'search-growth': {
      summary: 'Analyze real imported Search Console data, cluster queries, score CTR opportunities, and map to audited pages.',
      steps: [
        { id: 'search', department: 'search-intelligence', label: 'Cluster & score GSC opportunities', dependsOn: [], parallelGroup: 0 },
        { id: 'content', department: 'content-intelligence', label: 'Spot content gaps from demand', dependsOn: ['search'], parallelGroup: 1 },
      ],
    },
    'performance-review': {
      summary: 'Run performance digest, check historical snapshot changes, and flag any regressions or missing connectors.',
      steps: [
        { id: 'perf', department: 'performance-learning', label: 'Compile performance & snapshot diff', dependsOn: [], parallelGroup: 0 },
      ],
    },
  };

  const chosen = plans[intent];
  return {
    intent,
    goal,
    summary: chosen.summary,
    steps: chosen.steps,
    extractedBudget: budgetMatch ? Number(budgetMatch[1]) : null,
    extractedUrl: urlMatch ? urlMatch[0] : null,
    extractedGeo: geoMatch ? geoMatch[1] : null,
  };
}
