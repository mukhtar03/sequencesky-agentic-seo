import type { DepartmentId } from '../../types/domain';
import type { AgentDefinition } from '../contracts';
import { siteIntelligenceAgent } from '../site-intelligence';
import { searchIntelligenceAgent } from '../search-intelligence';
import { technicalSeoAgent } from '../technical-seo';
import { contentIntelligenceAgent } from '../content-intelligence';
import { authorityPrAgent } from '../authority-pr';
import { aiSearchAgent } from '../ai-search';
import { performanceLearningAgent } from '../performance-learning';
import { marketplaceOpsAgent } from '../marketplace-ops';

export const ALL_AGENTS: AgentDefinition[] = [
  siteIntelligenceAgent,
  searchIntelligenceAgent,
  technicalSeoAgent,
  contentIntelligenceAgent,
  authorityPrAgent,
  aiSearchAgent,
  performanceLearningAgent,
  marketplaceOpsAgent,
];

export function getAgentById(id: DepartmentId): AgentDefinition | undefined {
  return ALL_AGENTS.find((a) => a.id === id);
}
