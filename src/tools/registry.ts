import type { ToolContext, ToolDefinition, ToolResult, ToolRuntimeMeta } from './contracts';

// Site (18)
import { discoverSiteTool } from './site/discoverSite';
import { crawlSiteTool } from './site/crawlSite';
import { parseRobotsTool } from './site/parseRobots';
import { parseSitemapTool } from './site/parseSitemap';
import { extractPageSignalsTool } from './site/extractPageSignals';
import { detectCmsTool } from './site/detectCms';
import { detectStructuredDataTool } from './site/detectStructuredData';
import { detectBrokenLinksTool } from './site/detectBrokenLinks';
import { detectRedirectsTool } from './site/detectRedirects';
import { detectCanonicalIssuesTool } from './site/detectCanonicalIssues';
import { detectIndexabilityTool } from './site/detectIndexability';
import { detectMobileSignalsTool } from './site/detectMobileSignals';
import { detectImageIssuesTool } from './site/detectImageIssues';
import { detectInternalLinkIssuesTool } from './site/detectInternalLinkIssues';
import { detectDuplicateMetadataTool } from './site/detectDuplicateMetadata';
import { detectThinContentTool } from './site/detectThinContent';
import { detectOrphanCandidatesTool } from './site/detectOrphanCandidates';
import { generateTechnicalReportTool } from './site/generateTechnicalReport';

// Search (9)
import { importGscCsvTool } from './search/importGscCsv';
import { googleSearchConsoleTool } from './search/googleSearchConsole';
import { googleAnalyticsTool } from './search/googleAnalytics';
import { bingWebmasterTool } from './search/bingWebmaster';
import { keywordClusterTool } from './search/keywordCluster';
import { queryPageMapperTool } from './search/queryPageMapper';
import { opportunityScorerTool } from './search/opportunityScorer';
import { serpProviderTool } from './search/serpProvider';
import { rankTrackingTool } from './search/rankTracking';

// Content (9)
import { contentBriefTool } from './content/contentBrief';
import { contentGapTool } from './content/contentGap';
import { intentClassifierTool } from './content/intentClassifier';
import { topicalMapTool } from './content/topicalMap';
import { contentOptimizerTool } from './content/contentOptimizer';
import { internalLinkSuggestionsTool } from './content/internalLinkSuggestions';
import { schemaGeneratorTool } from './content/schemaGenerator';
import { editorialCalendarTool } from './content/editorialCalendar';
import { contentQualityCheckTool } from './content/contentQualityCheck';

// Authority / PR (16)
import { publisherDiscoveryTool } from './authority/publisherDiscovery';
import { publisherEnrichmentTool } from './authority/publisherEnrichment';
import { publisherQualificationTool } from './authority/publisherQualification';
import { contactDiscoveryTool } from './authority/contactDiscovery';
import { contactVerificationTool } from './authority/contactVerification';
import { prospectDeduplicationTool } from './authority/prospectDeduplication';
import { outreachPersonalizerTool } from './authority/outreachPersonalizer';
import { outreachSequenceTool } from './authority/outreachSequence';
import { inboxSyncTool } from './authority/inboxSync';
import { replyClassifierTool } from './authority/replyClassifier';
import { negotiationAssistantTool } from './authority/negotiationAssistant';
import { placementVerifierTool } from './authority/placementVerifier';
import { linkMonitorTool } from './authority/linkMonitor';
import { digitalPrResearchTool } from './authority/digitalPrResearch';
import { pressReleaseBriefTool } from './authority/pressReleaseBrief';
import { pressReleaseDraftTool } from './authority/pressReleaseDraft';

// AI Search (6)
import { entityProfileTool } from './ai-search/entityProfile';
import { llmCrawlerAccessTool } from './ai-search/llmCrawlerAccess';
import { brandMentionResearchTool } from './ai-search/brandMentionResearch';
import { citationEvidenceTool } from './ai-search/citationEvidence';
import { answerVisibilityImportTool } from './ai-search/answerVisibilityImport';
import { aiSearchReportTool } from './ai-search/aiSearchReport';

// Performance (6)
import { pageSpeedTool } from './performance/pageSpeed';
import { lighthouseImportTool } from './performance/lighthouseImport';
import { changeImpactTool } from './performance/changeImpact';
import { anomalyDetectionTool } from './performance/anomalyDetection';
import { scheduledChecksTool } from './performance/scheduledChecks';
import { reportingTool } from './performance/reporting';

// Marketplace (5)
import { campaignFromGoalTool } from './marketplace/campaignFromGoal';
import { briefCompilerTool } from './marketplace/briefCompiler';
import { orderFromAcceptedTermsTool } from './marketplace/orderFromAcceptedTerms';
import { campaignTimelineTool } from './marketplace/campaignTimeline';
import { deliveryVerificationTool } from './marketplace/deliveryVerification';

// Execution Adapters (3)
import { wordpressAdapterTool } from './integrations/wordpress';
import { githubPrAdapterTool } from './integrations/githubPr';
import { emailOAuthAdapterTool } from './integrations/emailOAuth';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const ALL_TOOLS: Array<ToolDefinition<any, any>> = [
  // Site
  discoverSiteTool, crawlSiteTool, parseRobotsTool, parseSitemapTool, extractPageSignalsTool,
  detectCmsTool, detectStructuredDataTool, detectBrokenLinksTool, detectRedirectsTool,
  detectCanonicalIssuesTool, detectIndexabilityTool, detectMobileSignalsTool, detectImageIssuesTool,
  detectInternalLinkIssuesTool, detectDuplicateMetadataTool, detectThinContentTool,
  detectOrphanCandidatesTool, generateTechnicalReportTool,
  // Search
  importGscCsvTool, googleSearchConsoleTool, googleAnalyticsTool, bingWebmasterTool,
  keywordClusterTool, queryPageMapperTool, opportunityScorerTool, serpProviderTool, rankTrackingTool,
  // Content
  contentBriefTool, contentGapTool, intentClassifierTool, topicalMapTool, contentOptimizerTool,
  internalLinkSuggestionsTool, schemaGeneratorTool, editorialCalendarTool, contentQualityCheckTool,
  // Authority / PR
  publisherDiscoveryTool, publisherEnrichmentTool, publisherQualificationTool, contactDiscoveryTool,
  contactVerificationTool, prospectDeduplicationTool, outreachPersonalizerTool, outreachSequenceTool,
  inboxSyncTool, replyClassifierTool, negotiationAssistantTool, placementVerifierTool, linkMonitorTool,
  digitalPrResearchTool, pressReleaseBriefTool, pressReleaseDraftTool,
  // AI Search
  entityProfileTool, llmCrawlerAccessTool, brandMentionResearchTool, citationEvidenceTool,
  answerVisibilityImportTool, aiSearchReportTool,
  // Performance
  pageSpeedTool, lighthouseImportTool, changeImpactTool, anomalyDetectionTool, scheduledChecksTool, reportingTool,
  // Marketplace
  campaignFromGoalTool, briefCompilerTool, orderFromAcceptedTermsTool, campaignTimelineTool, deliveryVerificationTool,
  // Integration Adapters
  wordpressAdapterTool, githubPrAdapterTool, emailOAuthAdapterTool,
];

const RUNTIME_STORAGE_KEY = 'sequencesky.tool_runtime.v1';

function loadRuntime(): Record<string, ToolRuntimeMeta> {
  try {
    const raw = typeof window !== 'undefined' ? window.localStorage.getItem(RUNTIME_STORAGE_KEY) : null;
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, ToolRuntimeMeta>;
  } catch {
    return {};
  }
}

const runtimeMap: Record<string, ToolRuntimeMeta> = loadRuntime();

function saveRuntime(): void {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(RUNTIME_STORAGE_KEY, JSON.stringify(runtimeMap));
    }
  } catch {
    // ignore storage errors
  }
}

export function getToolById(id: string) {
  return ALL_TOOLS.find((t) => t.id === id);
}

export function getToolRuntime(id: string): ToolRuntimeMeta {
  return runtimeMap[id] ?? {
    lastRunAt: null,
    lastStatus: 'never',
    lastLatencyMs: null,
    lastError: null,
    runCount: 0,
    failureCount: 0,
  };
}

export function getToolCounts() {
  const total = ALL_TOOLS.length;
  const local = ALL_TOOLS.filter((t) => t.status === 'LOCAL' || t.status === 'LIVE').length;
  const needsConnection = ALL_TOOLS.filter((t) => t.status === 'NEEDS_CONNECTION').length;
  const unavailable = ALL_TOOLS.filter((t) => t.status === 'UNAVAILABLE').length;
  return { total, local, needsConnection, unavailable };
}

export async function invokeTool<TInput = unknown, TOutput = unknown>(
  toolId: string,
  input: TInput,
  ctx: ToolContext,
): Promise<ToolResult<TOutput>> {
  const tool = getToolById(toolId);
  if (!tool) {
    return {
      ok: false,
      data: null as unknown as TOutput,
      evidence: [],
      summary: `Unknown tool: ${toolId}`,
      warnings: [],
      error: `Tool "${toolId}" is not registered.`,
      latencyMs: 0,
    };
  }
  const result = (await tool.execute(input, ctx)) as ToolResult<TOutput>;
  const prev = getToolRuntime(toolId);
  runtimeMap[toolId] = {
    lastRunAt: new Date().toISOString(),
    lastStatus: result.ok ? 'success' : 'failed',
    lastLatencyMs: result.latencyMs,
    lastError: result.error ?? null,
    runCount: prev.runCount + 1,
    failureCount: prev.failureCount + (result.ok ? 0 : 1),
  };
  saveRuntime();
  return result;
}
