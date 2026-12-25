import {
  extractRecoveryTokenFromUrl,
  isSupabaseAuthConfigured,
  resendVerificationEmail,
  sendPasswordResetEmail,
  signInWithEmail,
  signUpWithEmail,
  updatePasswordWithToken,
} from '../auth/supabaseAuth';
import { establishSession, getSessionState, isAuthEnforced, type WorkspaceType } from '../auth/session';
import { escapeHtml } from '../core/utils';
import { navigate } from '../core/router';

export type AuthPage = 'signin' | 'signup' | 'forgot-password' | 'reset-password' | 'verify-email';

function shellHtml(title: string, subtitle: string, inner: string): string {
  const configured = isSupabaseAuthConfigured() && isAuthEnforced();
  const s = getSessionState();
  return `
    <div class="auth-page">
      <header class="auth-header">
        <a class="brand" href="#/" aria-label="SequenceSky home">
          <span class="brand-mark" aria-hidden="true"><i></i><i></i><i></i><b></b></span>
          <span>sequence<span class="brand-light">sky</span></span>
        </a>
        <div style="display:flex;gap:10px;align-items:center">
          <a class="btn btn-ghost btn-sm" href="#/pricing">Pricing</a>
          <a class="btn btn-ghost btn-sm" href="#/">Back to site</a>
        </div>
      </header>
      <main class="auth-main">
        <section class="auth-card">
          <div class="auth-kicker">SequenceSky Identity · Supabase Auth</div>
          <h1>${escapeHtml(title)}</h1>
          <p class="auth-sub">${escapeHtml(subtitle)}</p>
          ${
            !configured
              ? `<div class="auth-alert auth-alert-warn" role="status">
                   <strong>Supabase Auth not connected in this build.</strong>
                   Add <code>VITE_SUPABASE_URL</code>, <code>VITE_SUPABASE_ANON_KEY</code>, and <code>VITE_API_BASE_URL</code> in GitHub/Cloudflare build settings to enable live accounts.
                   <div style="margin-top:8px"><a class="btn btn-secondary btn-sm" href="#/app/overview">Continue in local browser-first mode →</a></div>
                 </div>`
              : ''
          }
          ${
            s.expiredReason
              ? `<div class="auth-alert auth-alert-warn" role="alert">${escapeHtml(s.expiredReason)}</div>`
              : ''
          }
          <div id="auth-feedback" aria-live="polite"></div>
          ${inner}
        </section>
      </main>
    </div>
  `;
}

function showFeedback(el: HTMLElement | null, kind: 'error' | 'success' | 'info', msg: string): void {
  if (!el) return;
  const cls = kind === 'error' ? 'auth-alert-error' : kind === 'success' ? 'auth-alert-success' : 'auth-alert-warn';
  el.innerHTML = `<div class="auth-alert ${cls}" role="${kind === 'error' ? 'alert' : 'status'}">${escapeHtml(msg)}</div>`;
}

export function renderAuthPage(root: HTMLElement, page: AuthPage): () => void {
  const configured = isAuthEnforced();

  if (page === 'signin') {
    root.innerHTML = shellHtml(
      'Sign in to SequenceSky',
      'Access your autonomous SEO workspace, approvals, reports, and client portals.',
      `
        <form id="signin-form" class="auth-form" novalidate>
          <label class="field">
            <span>Work email</span>
            <input type="email" name="email" autocomplete="email" required placeholder="you@company.com" />
          </label>
          <label class="field">
            <span>Password</span>
            <input type="password" name="password" autocomplete="current-password" required placeholder="••••••••" />
          </label>
          <div style="display:flex;justify-content:space-between;align-items:center;font-size:13px">
            <a href="#/forgot-password" class="auth-link">Forgot password?</a>
            <a href="#/verify-email" class="auth-link">Resend verification</a>
          </div>
          <button type="submit" class="btn btn-primary" style="width:100%" ${!configured ? 'disabled' : ''}>Sign in</button>
        </form>
        <p class="auth-footer-text">New to SequenceSky? <a href="#/signup" class="auth-link">Create an account</a></p>
      `,
    );
    const feedback = root.querySelector<HTMLElement>('#auth-feedback');
    root.querySelector<HTMLFormElement>('#signin-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget as HTMLFormElement);
      const email = String(fd.get('email') || '').trim();
      const password = String(fd.get('password') || '');
      if (!email || !password) return showFeedback(feedback, 'error', 'Enter both your email and password.');
      const btn = (e.currentTarget as HTMLFormElement).querySelector('button[type="submit"]') as HTMLButtonElement;
      btn.disabled = true;
      btn.textContent = 'Signing in…';
      try {
        const session = await signInWithEmail(email, password);
        await establishSession(session);
        showFeedback(feedback, 'success', 'Signed in. Opening your workspace…');
        navigate('/app/overview');
      } catch (err) {
        showFeedback(feedback, 'error', err instanceof Error ? err.message : 'Sign in failed.');
        btn.disabled = false;
        btn.textContent = 'Sign in';
      }
    });
  } else if (page === 'signup') {
    root.innerHTML = shellHtml(
      'Create your SequenceSky account',
      'One backend and agent runtime for Solo founders, Agencies, and Corporations.',
      `
        <form id="signup-form" class="auth-form" novalidate>
          <label class="field">
            <span>Full name</span>
            <input type="text" name="fullName" autocomplete="name" required placeholder="Alex Rivera" />
          </label>
          <label class="field">
            <span>Work email</span>
            <input type="email" name="email" autocomplete="email" required placeholder="you@company.com" />
          </label>
          <label class="field">
            <span>Password (minimum 8 characters)</span>
            <input type="password" name="password" autocomplete="new-password" minlength="8" required placeholder="Create a strong password" />
          </label>
          <div class="field">
            <span>Workspace type</span>
            <div class="ws-type-grid" role="radiogroup" aria-label="Workspace type">
              <label class="ws-type-card">
                <input type="radio" name="workspaceType" value="individual" checked />
                <strong>Individual / Solo</strong>
                <small>Personal sites, audits, campaigns & approvals.</small>
              </label>
              <label class="ws-type-card">
                <input type="radio" name="workspaceType" value="agency" />
                <strong>Agency</strong>
                <small>Multiple clients, staff assignments & client portal.</small>
              </label>
              <label class="ws-type-card">
                <input type="radio" name="workspaceType" value="corporation" />
                <strong>Business / Corp</strong>
                <small>Multiple brands, departments, teams & hierarchies.</small>
              </label>
            </div>
          </div>
          <label class="field">
            <span>Workspace / organization name</span>
            <input type="text" name="workspaceName" placeholder="e.g. Acme Growth Agency" />
          </label>
          <button type="submit" class="btn btn-primary" style="width:100%" ${!configured ? 'disabled' : ''}>Create account</button>
        </form>
        <p class="auth-footer-text">Already have an account? <a href="#/signin" class="auth-link">Sign in</a></p>
      `,
    );
    const feedback = root.querySelector<HTMLElement>('#auth-feedback');
    root.querySelector<HTMLFormElement>('#signup-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget as HTMLFormElement);
      const fullName = String(fd.get('fullName') || '').trim();
      const email = String(fd.get('email') || '').trim();
      const password = String(fd.get('password') || '');
      const workspaceType = (String(fd.get('workspaceType') || 'individual') as WorkspaceType);
      const workspaceName = String(fd.get('workspaceName') || `${fullName}'s Workspace`).trim();
      if (!fullName || !email || password.length < 8) {
        return showFeedback(feedback, 'error', 'Enter your name, valid email, and a password of at least 8 characters.');
      }
      const btn = (e.currentTarget as HTMLFormElement).querySelector('button[type="submit"]') as HTMLButtonElement;
      btn.disabled = true;
      btn.textContent = 'Creating account…';
      try {
        const res = await signUpWithEmail({ email, password, fullName, workspaceType, workspaceName });
        if (res.needsVerification || !res.session) {
          window.sessionStorage.setItem('ss_pending_verify_email', email);
          window.sessionStorage.setItem('ss_pending_ws', JSON.stringify({ name: workspaceName, type: workspaceType }));
          navigate('/verify-email');
          return;
        }
        await establishSession(res.session, { name: workspaceName, type: workspaceType });
        showFeedback(feedback, 'success', 'Account created! Launching workspace…');
        navigate('/app/overview');
      } catch (err) {
        showFeedback(feedback, 'error', err instanceof Error ? err.message : 'Unable to create account.');
        btn.disabled = false;
        btn.textContent = 'Create account';
      }
    });
  } else if (page === 'forgot-password') {
    root.innerHTML = shellHtml(
      'Reset your password',
      'Enter the email linked to your SequenceSky account and we will send a recovery link.',
      `
        <form id="forgot-form" class="auth-form" novalidate>
          <label class="field">
            <span>Email address</span>
            <input type="email" name="email" autocomplete="email" required placeholder="you@company.com" />
          </label>
          <button type="submit" class="btn btn-primary" style="width:100%" ${!configured ? 'disabled' : ''}>Send reset link</button>
        </form>
        <p class="auth-footer-text"><a href="#/signin" class="auth-link">← Back to sign in</a></p>
      `,
    );
    const feedback = root.querySelector<HTMLElement>('#auth-feedback');
    root.querySelector<HTMLFormElement>('#forgot-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = String(new FormData(e.currentTarget as HTMLFormElement).get('email') || '').trim();
      if (!email) return showFeedback(feedback, 'error', 'Enter your email address.');
      try {
        await sendPasswordResetEmail(email);
        showFeedback(feedback, 'success', 'If an account matches that email, a password reset link has been sent.');
      } catch (err) {
        showFeedback(feedback, 'error', err instanceof Error ? err.message : 'Could not send reset email.');
      }
    });
  } else if (page === 'reset-password') {
    const recoveryToken = extractRecoveryTokenFromUrl();
    root.innerHTML = shellHtml(
      'Set a new password',
      'Choose a new password for your SequenceSky account.',
      `
        ${!recoveryToken ? '<div class="auth-alert auth-alert-warn">No recovery token found in this link. Request a fresh link from Forgot Password.</div>' : ''}
        <form id="reset-form" class="auth-form" novalidate>
          <label class="field">
            <span>New password (minimum 8 characters)</span>
            <input type="password" name="password" minlength="8" required placeholder="New password" />
          </label>
          <label class="field">
            <span>Confirm password</span>
            <input type="password" name="confirm" minlength="8" required placeholder="Repeat new password" />
          </label>
          <button type="submit" class="btn btn-primary" style="width:100%" ${!configured || !recoveryToken ? 'disabled' : ''}>Update password</button>
        </form>
        <p class="auth-footer-text"><a href="#/signin" class="auth-link">← Back to sign in</a></p>
      `,
    );
    const feedback = root.querySelector<HTMLElement>('#auth-feedback');
    root.querySelector<HTMLFormElement>('#reset-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget as HTMLFormElement);
      const pw = String(fd.get('password') || '');
      const cf = String(fd.get('confirm') || '');
      if (pw.length < 8 || pw !== cf) return showFeedback(feedback, 'error', 'Passwords must match and be at least 8 characters.');
      try {
        await updatePasswordWithToken(recoveryToken!, pw);
        showFeedback(feedback, 'success', 'Password updated successfully. You can now sign in.');
        setTimeout(() => navigate('/signin'), 1200);
      } catch (err) {
        showFeedback(feedback, 'error', err instanceof Error ? err.message : 'Unable to update password.');
      }
    });
  } else {
    const pendingEmail = window.sessionStorage.getItem('ss_pending_verify_email') || '';
    root.innerHTML = shellHtml(
      'Verify your email',
      'Check your inbox for a confirmation link before signing in. You can resend it below.',
      `
        <form id="verify-form" class="auth-form" novalidate>
          <label class="field">
            <span>Email address</span>
            <input type="email" name="email" value="${escapeHtml(pendingEmail)}" required placeholder="you@company.com" />
          </label>
          <button type="submit" class="btn btn-primary" style="width:100%" ${!configured ? 'disabled' : ''}>Resend verification email</button>
        </form>
        <p class="auth-footer-text">Already verified? <a href="#/signin" class="auth-link">Sign in</a></p>
      `,
    );
    const feedback = root.querySelector<HTMLElement>('#auth-feedback');
    root.querySelector<HTMLFormElement>('#verify-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = String(new FormData(e.currentTarget as HTMLFormElement).get('email') || '').trim();
      if (!email) return showFeedback(feedback, 'error', 'Enter your email address.');
      try {
        await resendVerificationEmail(email);
        showFeedback(feedback, 'success', 'Verification email sent. Check your inbox and spam folder.');
      } catch (err) {
        showFeedback(feedback, 'error', err instanceof Error ? err.message : 'Unable to resend verification email.');
      }
    });
  }

  return () => {};
}
