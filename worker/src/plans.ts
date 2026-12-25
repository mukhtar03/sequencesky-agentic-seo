import type { PlanId } from './types';

export interface PlanDefinition {
  id: PlanId;
  name: string;
  monthlyPriceUsd: number;
  proposed: true;
  billingAvailable: false;
  limits: {
    workspaces: number;
    members: number;
    clients: number;
    websites: number;
    agentRunsPerMonth: number;
    reportsPerMonth: number;
    integrations: boolean;
    whiteLabel: boolean;
    clientPortalApprovals: boolean;
    approvalHierarchies: boolean;
  };
  tagline: string;
}

export const PLANS: Record<PlanId, PlanDefinition> = {
  starter: {
    id: 'starter',
    name: 'Starter',
    monthlyPriceUsd: 0,
    proposed: true,
    billingAvailable: false,
    tagline: 'Test core SEO workflows and audits at zero cost.',
    limits: {
      workspaces: 1,
      members: 1,
      clients: 0,
      websites: 1,
      agentRunsPerMonth: 15,
      reportsPerMonth: 10,
      integrations: false,
      whiteLabel: false,
      clientPortalApprovals: false,
      approvalHierarchies: false,
    },
  },
  solo: {
    id: 'solo',
    name: 'Solo',
    monthlyPriceUsd: 19,
    proposed: true,
    billingAvailable: false,
    tagline: 'For independent SEO operators and site owners.',
    limits: {
      workspaces: 1,
      members: 2,
      clients: 1,
      websites: 5,
      agentRunsPerMonth: 100,
      reportsPerMonth: 60,
      integrations: true,
      whiteLabel: false,
      clientPortalApprovals: false,
      approvalHierarchies: false,
    },
  },
  agency: {
    id: 'agency',
    name: 'Agency',
    monthlyPriceUsd: 49,
    proposed: true,
    billingAvailable: false,
    tagline: 'Multi-client workspace with staff assignments and approvals.',
    limits: {
      workspaces: 3,
      members: 10,
      clients: 15,
      websites: 50,
      agentRunsPerMonth: 500,
      reportsPerMonth: 300,
      integrations: true,
      whiteLabel: false,
      clientPortalApprovals: true,
      approvalHierarchies: true,
    },
  },
  agency_pro: {
    id: 'agency_pro',
    name: 'Agency Pro',
    monthlyPriceUsd: 99,
    proposed: true,
    billingAvailable: false,
    tagline: 'High-volume agencies & multi-brand corporate teams.',
    limits: {
      workspaces: 10,
      members: 50,
      clients: 100,
      websites: 250,
      agentRunsPerMonth: 2500,
      reportsPerMonth: 1500,
      integrations: true,
      whiteLabel: true,
      clientPortalApprovals: true,
      approvalHierarchies: true,
    },
  },
};

export function checkNumericLimit(
  planId: PlanId,
  resource: 'workspaces' | 'members' | 'clients' | 'websites' | 'agentRunsPerMonth' | 'reportsPerMonth',
  currentCount: number,
): { allowed: boolean; limit: number; planName: string; message?: string } {
  const plan = PLANS[planId] ?? PLANS.starter;
  const limit = plan.limits[resource];
  if (currentCount >= limit) {
    return {
      allowed: false,
      limit,
      planName: plan.name,
      message: `${plan.name} plan limit reached (${currentCount}/${limit} ${resource}). Upgrade billing is coming soon.`,
    };
  }
  return { allowed: true, limit, planName: plan.name };
}
