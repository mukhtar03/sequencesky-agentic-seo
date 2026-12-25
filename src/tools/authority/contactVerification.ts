import { runWithTiming, type ToolDefinition } from '../contracts';

export const contactVerificationTool: ToolDefinition<{ email: string }, { email: string; syntaxValid: boolean; verifiedDeliverable: boolean }> = {
  id: 'contactVerification',
  name: 'Contact Email Verification',
  ownerAgent: 'authority-pr',
  description: 'Checks email syntax locally; live SMTP/MX deliverability requires connected verification service.',
  executionMode: 'server',
  status: 'NEEDS_CONNECTION',
  statusReason: 'Deliverability check requires connected verification provider.',
  requiredPermissions: ['create:campaign'],
  evidenceType: 'third-party',
  inputSchemaSummary: '{ email: string }',
  outputSchemaSummary: '{ email, syntaxValid, verifiedDeliverable }',
  limitations: ['Syntax check alone cannot prove inbox exists.'],
  testRef: 'tests/tools.test.ts',
  sourcePath: 'src/tools/authority/contactVerification.ts',
  async execute(input) {
    return runWithTiming(async () => {
      const email = (input.email || '').trim().toLowerCase();
      const syntaxValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
      return {
        ok: true,
        data: { email, syntaxValid, verifiedDeliverable: false },
        evidence: [],
        summary: syntaxValid ? `Syntax valid (${email}); deliverability UNVERIFIED (needs provider).` : `Invalid email syntax (${email}).`,
        warnings: ['Connect an email verification API to confirm deliverability.'],
        needsConnection: 'contact-verifier',
      };
    });
  },
};
