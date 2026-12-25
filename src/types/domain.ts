export type EvidenceSource =
  | 'first-party'
  | 'browser-crawl'
  | 'customer-import'
  | 'third-party'
  | 'heuristic'
  | 'unavailable';

export const EVIDENCE_LABELS: Record<EvidenceSource, string> = {
  'first-party': 'First-party connected',
  'browser-crawl': 'Browser-crawl observation',
  'customer-import': 'Customer-imported file',
  'third-party': 'Third-party provider',
  heuristic: 'Estimate / heuristic',
  unavailable: 'Unavailable / not connected',
};

export type ActionStatus =
  | 'draft'
  | 'awaiting_approval'
  | 'approved'
  | 'rejected'
  | 'applied'
  | 'verified'
  | 'failed'
  | 'rolled_back';

export type Severity = 'critical' | 'high' | 'medium' | 'low' | 'info';

export type AutonomyLevel = 1 | 2 | 3 | 4 | 5;

export const AUTONOMY_LABELS: Record<AutonomyLevel, { name: string; desc: string }> = {
  1: { name: 'Audit only', desc: 'Read and observe only. Zero drafts or changes.' },
  2: { name: 'Recommend', desc: 'Identify evidence-backed findings and suggest fixes.' },
  3: { name: 'Prepare drafts', desc: 'Generate action plans, briefs, and outreach drafts for review.' },
  4: { name: 'Execute after approval', desc: 'Human approval required before any write or send action.' },
  5: { name: 'Allowlisted low-risk', desc: 'Only explicitly allowlisted low-risk checks (backend required).' },
};

export type DepartmentId =
  | 'site-intelligence'
  | 'search-intelligence'
  | 'technical-seo'
  | 'content-intelligence'
  | 'authority-pr'
  | 'ai-search'
  | 'performance-learning'
  | 'marketplace-ops';

export interface DepartmentDef {
  id: DepartmentId;
  num: string;
  name: string;
  shortName: string;
  headline: string;
  summary: string;
  outputLabel: string;
  glyph: string;
  capabilities: string[];
  status: 'Active in MVP' | 'Import-driven MVP' | 'Workflow MVP' | 'Planned backend';
}

export interface ProjectScope {
  sameOriginOnly: boolean;
  maxPages: number;
  delayMs: number;
  respectRobots: boolean;
  includeSubpaths: string;
  scopeConfirmedAt: string | null;
}

export interface Project {
  id: string;
  name: string;
  url: string;
  origin: string;
  isDemo: boolean;
  niche: string;
  notes: string;
  createdAt: string;
  scope: ProjectScope;
}

export interface HeadingItem {
  level: number;
  text: string;
}

export interface LinkItem {
  href: string;
  text: string;
  internal: boolean;
  rel: string;
  nofollow: boolean;
  sponsored: boolean;
}

export interface ImageItem {
  src: string;
  alt: string;
  hasAlt: boolean;
  loading: string;
}

export interface PageAudit {
  url: string;
  status: number | null;
  source: EvidenceSource;
  fetchedAt: string;
  fetchError?: string;
  contentType?: string;
  title: string;
  titleLength: number;
  metaDescription: string;
  metaDescriptionLength: number;
  canonical: string;
  robotsMeta: string;
  viewport: string;
  lang: string;
  h1s: string[];
  headings: HeadingItem[];
  wordCount: number;
  links: LinkItem[];
  internalLinkCount: number;
  externalLinkCount: number;
  images: ImageItem[];
  imagesMissingAlt: number;
  openGraphTags: Record<string, string>;
  jsonLdTypes: string[];
  jsonLdErrors: number;
  indexable: boolean;
  noindexReason?: string;
  loadTimeMs: number | null;
}

export interface AuditFinding {
  id: string;
  ruleId: string;
  pageUrl: string;
  department: DepartmentId;
  severity: Severity;
  title: string;
  observed: string;
  evidence: string;
  source: EvidenceSource;
  whyItMatters: string;
  proposedAction: string;
  riskAndImpact: string;
  uncertainty: string;
  actionStatus: ActionStatus;
}

export interface RobotsCheckResult {
  fetched: boolean;
  url: string;
  error?: string;
  disallowAll: boolean;
  sitemaps: string[];
  disallowedPaths: string[];
  rawSnippet: string;
}

export interface AuditRun {
  id: string;
  projectId: string;
  mode: 'live-crawl' | 'imported-html' | 'demo-fixture';
  isDemo: boolean;
  startedAt: string;
  completedAt: string;
  scopeConfirmed: boolean;
  maxPages: number;
  pagesAttempted: number;
  pagesSucceeded: number;
  pagesBlocked: number;
  robots: RobotsCheckResult;
  pages: PageAudit[];
  findings: AuditFinding[];
  notes: string[];
}

export interface ActionPlanItem {
  id: string;
  projectId: string;
  findingId?: string;
  title: string;
  pageUrl: string;
  department: DepartmentId;
  severity: Severity;
  proposedAction: string;
  evidence: string;
  source: EvidenceSource;
  riskAndImpact: string;
  status: ActionStatus;
  createdAt: string;
  updatedAt: string;
  decisionNote?: string;
  decidedBy?: string;
}

export interface AuditEvent {
  id: string;
  timestamp: string;
  projectId?: string;
  actor: string;
  department: DepartmentId | 'system';
  action: string;
  detail: string;
  severity: 'info' | 'success' | 'warning' | 'error';
}

export interface GscRow {
  dimension: string;
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
}

export interface GscImport {
  id: string;
  projectId: string;
  filename: string;
  importedAt: string;
  dimensionLabel: string;
  rows: GscRow[];
  totalClicks: number;
  totalImpressions: number;
  avgCtr: number;
  avgPosition: number;
}

export interface AgentTask {
  id: string;
  projectId: string;
  goal: string;
  scope: string;
  department: DepartmentId;
  autonomyLevel: AutonomyLevel;
  status: ActionStatus | 'queued' | 'planned';
  approvalRequired: boolean;
  inputsRef: string;
  outputSummary: string;
  errorOrRetry: string;
  createdAt: string;
  updatedAt: string;
}

export interface BuyerBrief {
  id: string;
  projectId: string;
  clientName: string;
  niche: string;
  targetUrl: string;
  anchorText: string;
  budgetMax: number;
  currency: string;
  geography: string;
  deadline: string;
  contentRequirements: string;
  exclusions: string;
  status: 'open' | 'matching' | 'closed';
  createdAt: string;
}

export interface PublisherRecord {
  id: string;
  domain: string;
  niche: string;
  contactEmail: string;
  askingPrice: number | null;
  currency: string;
  linkAttribute: 'unknown' | 'dofollow' | 'nofollow' | 'sponsored' | 'ugc';
  dataSource: EvidenceSource;
  notes: string;
  qualificationStatus: 'candidate' | 'shortlisted' | 'excluded';
  addedAt: string;
}

export interface OutreachMessage {
  id: string;
  projectId: string;
  briefId?: string;
  publisherDomain: string;
  recipientEmail: string;
  subject: string;
  body: string;
  direction: 'outbound-draft' | 'inbound-note';
  status: ActionStatus;
  negotiationLimit?: string;
  createdAt: string;
}

export interface GuestPostOrder {
  id: string;
  projectId: string;
  briefId?: string;
  publisherDomain: string;
  agreedPrice: number | null;
  currency: string;
  targetUrl: string;
  anchorText: string;
  deadline: string;
  paymentState: 'unpaid' | 'pending-approval' | 'recorded-paid' | 'disputed';
  deliveryState: 'drafting' | 'awaiting-publish' | 'published-unverified' | 'verified' | 'issue';
  liveArticleUrl: string;
  verificationNote?: string;
  verifiedAt?: string;
  createdAt: string;
}

export interface WorkspaceSettings {
  approvalFirst: boolean;
  showDemoSample: boolean;
  reducedMotionOverride: 'auto' | 'reduce' | 'no-preference';
  defaultMaxPages: number;
  defaultCrawlDelayMs: number;
  concurrentWorkflows: number;
  modelCallsPerTask: number;
  autoRetries: number;
  taskTimeoutMinutes: number;
  preferredModels: Partial<Record<DepartmentId, string>>;
}

export interface WorkspaceState {
  version: number;
  activeProjectId: string | null;
  projects: Project[];
  audits: AuditRun[];
  actions: ActionPlanItem[];
  events: AuditEvent[];
  gscImports: GscImport[];
  tasks: AgentTask[];
  briefs: BuyerBrief[];
  publishers: PublisherRecord[];
  outreach: OutreachMessage[];
  orders: GuestPostOrder[];
  settings: WorkspaceSettings;
}
