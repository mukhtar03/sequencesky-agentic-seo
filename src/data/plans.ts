export type PlanId = 'starter' | 'solo' | 'agency' | 'agency_pro';

export interface PublicPlan {
  id: PlanId;
  name: string;
  monthlyPriceUsd: number;
  tagline: string;
  highlights: string[];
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
}

/**
 * Centrally configurable proposed plans.
 * Payments/checkout are NOT connected yet — clearly labeled in UI.
 */
export const PROPOSED_PLANS: PublicPlan[] = [
  {
    id: 'starter',
    name: 'Starter',
    monthlyPriceUsd: 0,
    tagline: 'Test core SEO workflows and audits at zero cost.',
    limits: {
      workspaces: 1, members: 1, clients: 0, websites: 1,
      agentRunsPerMonth: 15, reportsPerMonth: 10,
      integrations: false, whiteLabel: false, clientPortalApprovals: false, approvalHierarchies: false,
    },
    highlights: [
      '1 personal workspace & 1 website',
      '15 agent runs & 10 reports / month',
      'Browser-first site audit & HTML import',
      'One-click approval cards (owner)',
    ],
  },
  {
    id: 'solo',
    name: 'Solo',
    monthlyPriceUsd: 19,
    tagline: 'For independent SEO operators and site owners.',
    limits: {
      workspaces: 1, members: 2, clients: 1, websites: 5,
      agentRunsPerMonth: 100, reportsPerMonth: 60,
      integrations: true, whiteLabel: false, clientPortalApprovals: false, approvalHierarchies: false,
    },
    highlights: [
      'Up to 5 websites & 2 members',
      '100 agent runs & 60 reports / month',
      'Full integrations & BYOK model vault',
      'Guest-post & Digital PR campaign workflows',
    ],
  },
  {
    id: 'agency',
    name: 'Agency',
    monthlyPriceUsd: 49,
    tagline: 'Multi-client workspace with staff assignments and client portal.',
    limits: {
      workspaces: 3, members: 10, clients: 15, websites: 50,
      agentRunsPerMonth: 500, reportsPerMonth: 300,
      integrations: true, whiteLabel: false, clientPortalApprovals: true, approvalHierarchies: true,
    },
    highlights: [
      '3 workspaces, 15 clients & 50 websites',
      'Staff-to-client assignment isolation',
      'Restricted client portal & client approvals',
      '500 agent runs & 300 reports / month',
    ],
  },
  {
    id: 'agency_pro',
    name: 'Agency Pro',
    monthlyPriceUsd: 99,
    tagline: 'High-volume agencies & multi-brand corporate organizations.',
    limits: {
      workspaces: 10, members: 50, clients: 100, websites: 250,
      agentRunsPerMonth: 2500, reportsPerMonth: 1500,
      integrations: true, whiteLabel: true, clientPortalApprovals: true, approvalHierarchies: true,
    },
    highlights: [
      '10 workspaces, 100 clients & 250 websites',
      'Multi-brand corporate teams & departments',
      'White-label reporting & approval hierarchies',
      '2,500 agent runs & 1,500 reports / month',
    ],
  },
];
