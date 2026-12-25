export type AvatarState =
  | 'idle'
  | 'listening'
  | 'planning'
  | 'researching'
  | 'collaborating'
  | 'executing'
  | 'waiting_approval'
  | 'verifying'
  | 'completed'
  | 'success'
  | 'warning'
  | 'error';

export interface AvatarStateSpec {
  label: string;
  description: string;
  speed: number;
  filamentSpread: number;
  primaryColor: number;
  secondaryColor: number;
  innerEmissive: number;
  rimIntensity: number;
}

export const AVATAR_STATES: Record<AvatarState, AvatarStateSpec> = {
  idle: {
    label: 'Idle',
    description: 'Ready for a website and goal.',
    speed: 0.45, filamentSpread: 1.0,
    primaryColor: 0x9b87f5, secondaryColor: 0xcbd5e1, innerEmissive: 0x4c3585, rimIntensity: 0.85,
  },
  listening: {
    label: 'Listening',
    description: 'Waiting for your instruction.',
    speed: 0.85, filamentSpread: 1.04,
    primaryColor: 0xa78bfa, secondaryColor: 0x7dd3fc, innerEmissive: 0x6d3fd4, rimIntensity: 1.0,
  },
  planning: {
    label: 'Planning',
    description: 'Mapping goal into department steps.',
    speed: 1.35, filamentSpread: 1.12,
    primaryColor: 0xc4b5fd, secondaryColor: 0x67e8f9, innerEmissive: 0x7c3aed, rimIntensity: 1.15,
  },
  researching: {
    label: 'Researching',
    description: 'Gathering robots, sitemap & page signals.',
    speed: 1.55, filamentSpread: 1.18,
    primaryColor: 0x67e8f9, secondaryColor: 0xa78bfa, innerEmissive: 0x0284c7, rimIntensity: 1.2,
  },
  collaborating: {
    label: 'Collaborating',
    description: 'Coordinating specialist departments.',
    speed: 1.45, filamentSpread: 1.24,
    primaryColor: 0x818cf8, secondaryColor: 0x67e8f9, innerEmissive: 0x4338ca, rimIntensity: 1.22,
  },
  executing: {
    label: 'Executing',
    description: 'Running authorized specialist tools.',
    speed: 1.9, filamentSpread: 1.22,
    primaryColor: 0x7dd3fc, secondaryColor: 0xc084fc, innerEmissive: 0x4f46e5, rimIntensity: 1.25,
  },
  waiting_approval: {
    label: 'Waiting for approval',
    description: 'Paused — human decision required.',
    speed: 0.65, filamentSpread: 1.05,
    primaryColor: 0xfcd34d, secondaryColor: 0xc4b5fd, innerEmissive: 0xb45309, rimIntensity: 1.05,
  },
  verifying: {
    label: 'Verifying',
    description: 'Confirming outcomes with evidence.',
    speed: 0.9, filamentSpread: 1.06,
    primaryColor: 0x6ee7b7, secondaryColor: 0x7dd3fc, innerEmissive: 0x059669, rimIntensity: 1.1,
  },
  completed: {
    label: 'Completed',
    description: 'Workflow completed with persisted evidence.',
    speed: 0.72, filamentSpread: 1.1,
    primaryColor: 0x6ee7b7, secondaryColor: 0xe2e8f0, innerEmissive: 0x10b981, rimIntensity: 1.15,
  },
  success: {
    label: 'Completed',
    description: 'Workflow completed with evidence.',
    speed: 0.75, filamentSpread: 1.1,
    primaryColor: 0x6ee7b7, secondaryColor: 0xe2e8f0, innerEmissive: 0x10b981, rimIntensity: 1.15,
  },
  warning: {
    label: 'Warning',
    description: 'Partial result — check blockers.',
    speed: 0.8, filamentSpread: 1.02,
    primaryColor: 0xfdba74, secondaryColor: 0xfcd34d, innerEmissive: 0xc2410c, rimIntensity: 1.0,
  },
  error: {
    label: 'Error',
    description: 'Step failed — inspect details.',
    speed: 0.55, filamentSpread: 0.94,
    primaryColor: 0xfca5a5, secondaryColor: 0xa78bfa, innerEmissive: 0x991b1b, rimIntensity: 1.0,
  },
};
