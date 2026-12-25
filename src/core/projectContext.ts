import {
  getActiveProject,
  getLatestAuditForProject,
  getState,
} from './store';
import type { AuditRun, GscImport, Project } from '../types/domain';

export interface UnifiedProjectContext {
  project: Project;
  latestAudit: AuditRun | null;
  latestGsc: GscImport | null;
  inferredNiche: string;
  nicheSource: 'user-provided' | 'inferred';
  primaryTargetUrls: string[];
  excludedDomains: string[];
  existingPublisherDomains: string[];
}

export function inferNicheFromAuditOrUrl(project: Project, audit: AuditRun | null): { niche: string; source: 'user-provided' | 'inferred' } {
  if (project.niche && project.niche.trim()) {
    return { niche: project.niche.trim(), source: 'user-provided' };
  }
  const corpus = [
    project.name,
    project.url,
    ...(audit?.pages.map((p) => `${p.title} ${p.metaDescription} ${p.h1s.join(' ')}`) ?? []),
  ]
    .join(' ')
    .toLowerCase();

  const patterns: Array<[RegExp, string]> = [
    [/bakery|sourdough|pastry|coffee|restaurant|cafe|menu|catering/, 'Food & Hospitality (inferred)'],
    [/saas|software|platform|api|dashboard|workflow|cloud|analytics/, 'B2B SaaS / Software (inferred)'],
    [/seo|marketing|agency|backlink|content|search console|growth/, 'SEO / Digital Marketing (inferred)'],
    [/shop|store|product|cart|ecommerce|checkout|shipping/, 'Ecommerce / Retail (inferred)'],
    [/health|clinic|dental|doctor|wellness|therapy|medical/, 'Healthcare & Wellness (inferred)'],
    [/finance|fintech|loan|bank|invest|tax|accounting|insurance/, 'Finance / Fintech (inferred)'],
    [/real estate|property|mortgage|realtor|apartment|homes/, 'Real Estate (inferred)'],
    [/course|school|academy|learning|tutor|education|university/, 'Education (inferred)'],
  ];

  for (const [re, label] of patterns) {
    if (re.test(corpus)) return { niche: label, source: 'inferred' };
  }
  return { niche: 'General Web Business (inferred)', source: 'inferred' };
}

export function getUnifiedProjectContext(projectId?: string): UnifiedProjectContext | null {
  const state = getState();
  const project = projectId
    ? state.projects.find((p) => p.id === projectId) ?? null
    : getActiveProject();
  if (!project) return null;

  const latestAudit = getLatestAuditForProject(project.id);
  const latestGsc = state.gscImports.find((g) => g.projectId === project.id) ?? null;
  const inferred = inferNicheFromAuditOrUrl(project, latestAudit);
  const primaryTargetUrls = latestAudit
    ? latestAudit.pages.filter((p) => !p.fetchError).slice(0, 5).map((p) => p.url)
    : [project.url];
  const excludedDomains = state.publishers
    .filter((p) => p.qualificationStatus === 'excluded')
    .map((p) => p.domain.toLowerCase());
  const existingPublisherDomains = state.publishers.map((p) => p.domain.toLowerCase());

  return {
    project,
    latestAudit,
    latestGsc,
    inferredNiche: inferred.niche,
    nicheSource: inferred.source,
    primaryTargetUrls,
    excludedDomains,
    existingPublisherDomains,
  };
}
