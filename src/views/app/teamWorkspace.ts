import { apiRequest } from '../../api/client';
import { getSessionState, isAuthenticated, loadMe, switchWorkspace, type WorkspaceType } from '../../auth/session';
import { escapeHtml } from '../../core/utils';
import { toast } from '../../core/toast';

export function renderTeamWorkspace(container: HTMLElement): () => void {
  if (!isAuthenticated()) {
    container.innerHTML = `
      <div class="page-head">
        <h1>Team & Multi-Tenant Workspace</h1>
        <p>Sign in with Supabase Auth to create Individual, Agency, or Corporation workspaces, invite staff, isolate clients, and enforce RBAC.</p>
      </div>
      <div class="card"><a class="btn btn-primary btn-sm" href="#/signin">Sign in to manage team →</a></div>`;
    return () => {};
  }

  let disposed = false;
  const session = getSessionState();
  const me = session.me!;
  const wsType = me.activeWorkspace.type;

  const loadAndDraw = async () => {
    container.innerHTML = `<div class="page-head"><h1>Team & Workspace</h1><p>Loading workspace directory…</p></div>`;
    try {
      const [memRes, invRes, clRes, brRes, tmRes] = await Promise.all([
        me.permissions.viewPrivateAgencyData ? apiRequest<{ memberships: Array<Record<string, unknown>> }>('/api/memberships') : Promise.resolve({ memberships: [] }),
        me.permissions.manageMembers ? apiRequest<{ invitations: Array<Record<string, unknown>> }>('/api/invitations') : Promise.resolve({ invitations: [] }),
        wsType === 'agency' ? apiRequest<{ clients: Array<Record<string, unknown>> }>('/api/clients') : Promise.resolve({ clients: [] }),
        wsType === 'corporation' ? apiRequest<{ brands: Array<Record<string, unknown>> }>('/api/brands') : Promise.resolve({ brands: [] }),
        wsType === 'corporation' ? apiRequest<{ teams: Array<Record<string, unknown>> }>('/api/teams') : Promise.resolve({ teams: [] }),
      ]);
      if (disposed) return;

      container.innerHTML = `
        <div class="page-head">
          <div class="badge badge-accent">${escapeHtml(wsType.toUpperCase())} · Role: ${escapeHtml(me.role)}</div>
          <h1 style="margin-top:8px">${escapeHtml(me.activeWorkspace.name)}</h1>
          <p>Manage workspaces, clients, brands, teams, staff assignments, invitations, and role-based access control.</p>
        </div>

        <div class="dash-two-col">
          <section class="card">
            <h3>Create additional workspace</h3>
            <form id="ws-create-form" class="auth-form">
              <label class="field"><span>Workspace name</span><input name="name" required placeholder="e.g. Growth Agency LLC" /></label>
              <label class="field"><span>Type</span>
                <select name="type">
                  <option value="individual">Individual / Solo</option>
                  <option value="agency">Agency</option>
                  <option value="corporation">Business / Corporation</option>
                </select>
              </label>
              <button type="submit" class="btn btn-primary btn-sm">Create workspace</button>
            </form>
          </section>

          <section class="card">
            <h3>Accept an invitation token</h3>
            <form id="inv-accept-form" class="auth-form">
              <label class="field"><span>Invite token</span><input name="token" required placeholder="invtok_..." /></label>
              <button type="submit" class="btn btn-secondary btn-sm">Join workspace</button>
            </form>
          </section>
        </div>

        ${
          wsType === 'agency'
            ? `<section class="card" style="margin-top:16px">
                 <h3>Agency Clients (${clRes.clients.length})</h3>
                 ${
                   me.permissions.manageClients
                     ? `<form id="client-create-form" class="dash-filter-bar" style="padding:0;border:none;background:none;margin-bottom:12px">
                          <input name="name" placeholder="Client name" required />
                          <input name="industry" placeholder="Industry" />
                          <label style="display:flex;align-items:center;gap:6px;font-size:13px"><input type="checkbox" name="portalEnabled" /> Enable client portal</label>
                          <button type="submit" class="btn btn-primary btn-sm">Add client</button>
                        </form>`
                     : ''
                 }
                 ${clRes.clients.length === 0 ? '<p class="empty-muted">No clients yet.</p>' : `<div class="list-stack">${clRes.clients.map((c) => `<div class="list-item" style="display:flex;justify-content:space-between;align-items:center"><div><strong>${escapeHtml(String(c.name))}</strong><div style="font-size:12px;color:var(--muted)">${escapeHtml(String(c.industry || 'General'))} · ID: ${escapeHtml(String(c.id))} · Portal: ${c.portal_enabled ? 'enabled' : 'off'}</div></div></div>`).join('')}</div>`}
               </section>`
            : ''
        }

        ${
          wsType === 'corporation'
            ? `<div class="dash-two-col" style="margin-top:16px">
                 <section class="card">
                   <h3>Brands (${brRes.brands.length})</h3>
                   ${me.permissions.manageBrandsTeams ? `<form id="brand-create-form" class="dash-filter-bar" style="padding:0;border:none;background:none;margin-bottom:10px"><input name="name" placeholder="Brand name" required /><button type="submit" class="btn btn-primary btn-sm">Add brand</button></form>` : ''}
                   ${brRes.brands.length === 0 ? '<p class="empty-muted">No brands yet.</p>' : brRes.brands.map((b) => `<div class="list-item"><strong>${escapeHtml(String(b.name))}</strong></div>`).join('')}
                 </section>
                 <section class="card">
                   <h3>Departments & Teams (${tmRes.teams.length})</h3>
                   ${me.permissions.manageBrandsTeams ? `<form id="team-create-form" class="dash-filter-bar" style="padding:0;border:none;background:none;margin-bottom:10px"><input name="name" placeholder="Team name" required /><input name="department" placeholder="Department" /><button type="submit" class="btn btn-primary btn-sm">Add team</button></form>` : ''}
                   ${tmRes.teams.length === 0 ? '<p class="empty-muted">No teams yet.</p>' : tmRes.teams.map((t) => `<div class="list-item"><strong>${escapeHtml(String(t.name))}</strong> · <span class="badge">${escapeHtml(String(t.department || 'General'))}</span></div>`).join('')}
                 </section>
               </div>`
            : ''
        }

        ${
          me.permissions.manageMembers
            ? `<section class="card" style="margin-top:16px">
                 <h3>Invite Member / Staff / Client User</h3>
                 <form id="inv-create-form" class="dash-filter-bar" style="padding:0;border:none;background:none">
                   <input name="email" type="email" required placeholder="colleague@company.com" style="min-width:210px" />
                   <select name="role">
                     <option value="admin">Admin</option>
                     <option value="manager">Manager</option>
                     <option value="member" selected>Member / Specialist</option>
                     <option value="client_viewer">Client Viewer</option>
                     <option value="client_approver">Client Approver</option>
                     <option value="billing_manager">Billing Manager</option>
                   </select>
                   ${wsType === 'agency' && clRes.clients.length ? `<select name="clientId"><option value="">No specific client</option>${clRes.clients.map((c) => `<option value="${escapeHtml(String(c.id))}">${escapeHtml(String(c.name))}</option>`).join('')}</select>` : ''}
                   <button type="submit" class="btn btn-primary btn-sm">Create invite</button>
                 </form>
                 <div id="inv-created-token" style="margin-top:10px"></div>
               </section>`
            : ''
        }

        <div class="dash-two-col" style="margin-top:16px">
          <section class="card">
            <h3>Active Members (${memRes.memberships.length})</h3>
            ${
              memRes.memberships.length === 0
                ? '<p class="empty-muted">Member directory hidden for client portal roles.</p>'
                : `<div class="list-stack">${memRes.memberships
                    .map(
                      (m) => `<div class="list-item" style="display:flex;justify-content:space-between;align-items:center">
                        <div><strong>${escapeHtml(String(m.full_name || m.email))}</strong><div style="font-size:12px;color:var(--muted)">${escapeHtml(String(m.email))} · ${escapeHtml(String(m.role))} · ${escapeHtml(String(m.status))}</div></div>
                        ${me.permissions.manageMembers && m.role !== 'owner' && m.status === 'active' ? `<button class="btn btn-ghost btn-sm" data-revoke-mem="${escapeHtml(String(m.id))}">Revoke</button>` : ''}
                      </div>`,
                    )
                    .join('')}</div>`
            }
          </section>
          <section class="card">
            <h3>Invitations (${invRes.invitations.length})</h3>
            ${invRes.invitations.length === 0 ? '<p class="empty-muted">No invitations yet.</p>' : `<div class="list-stack">${invRes.invitations.map((i) => `<div class="list-item" style="display:flex;justify-content:space-between"><div><strong>${escapeHtml(String(i.email))}</strong><div style="font-size:12px;color:var(--muted)">${escapeHtml(String(i.role))} · ${escapeHtml(String(i.status))}</div></div></div>`).join('')}</div>`}
          </section>
        </div>
      `;

      container.querySelector<HTMLFormElement>('#ws-create-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget as HTMLFormElement);
        try {
          const res = await apiRequest<{ workspace: { id: string } }>('/api/workspaces', {
            method: 'POST',
            body: { name: String(fd.get('name') || ''), type: String(fd.get('type') || 'individual') as WorkspaceType },
          });
          toast('Workspace created. Switching…', 'success');
          await switchWorkspace(res.workspace.id);
          void loadAndDraw();
        } catch (err) {
          toast(err instanceof Error ? err.message : 'Failed to create workspace.', 'error');
        }
      });

      container.querySelector<HTMLFormElement>('#inv-accept-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const token = String(new FormData(e.currentTarget as HTMLFormElement).get('token') || '').trim();
        try {
          const res = await apiRequest<{ workspaceId: string }>('/api/invitations/accept', { method: 'POST', body: { token } });
          toast('Invitation accepted!', 'success');
          await loadMe(res.workspaceId);
          void loadAndDraw();
        } catch (err) {
          toast(err instanceof Error ? err.message : 'Invite failed.', 'error');
        }
      });

      container.querySelector<HTMLFormElement>('#client-create-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget as HTMLFormElement);
        try {
          await apiRequest('/api/clients', {
            method: 'POST',
            body: { name: String(fd.get('name') || ''), industry: String(fd.get('industry') || ''), portalEnabled: Boolean(fd.get('portalEnabled')) },
          });
          toast('Client created.', 'success');
          void loadAndDraw();
        } catch (err) {
          toast(err instanceof Error ? err.message : 'Could not create client.', 'error');
        }
      });

      container.querySelector<HTMLFormElement>('#brand-create-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget as HTMLFormElement);
        try {
          await apiRequest('/api/brands', { method: 'POST', body: { name: String(fd.get('name') || '') } });
          toast('Brand created.', 'success');
          void loadAndDraw();
        } catch (err) {
          toast(err instanceof Error ? err.message : 'Could not create brand.', 'error');
        }
      });

      container.querySelector<HTMLFormElement>('#team-create-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget as HTMLFormElement);
        try {
          await apiRequest('/api/teams', { method: 'POST', body: { name: String(fd.get('name') || ''), department: String(fd.get('department') || 'General') } });
          toast('Team created.', 'success');
          void loadAndDraw();
        } catch (err) {
          toast(err instanceof Error ? err.message : 'Could not create team.', 'error');
        }
      });

      container.querySelector<HTMLFormElement>('#inv-create-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget as HTMLFormElement);
        try {
          const res = await apiRequest<{ inviteToken: string }>('/api/invitations', {
            method: 'POST',
            body: { email: String(fd.get('email') || ''), role: String(fd.get('role') || 'member'), clientId: String(fd.get('clientId') || '') || null },
          });
          const out = container.querySelector('#inv-created-token');
          if (out) out.innerHTML = `<div class="auth-alert auth-alert-success">Invite created (email delivery NEEDS_CONNECTION). Share token securely: <code>${escapeHtml(res.inviteToken)}</code></div>`;
          toast('Invitation created.', 'success');
        } catch (err) {
          toast(err instanceof Error ? err.message : 'Could not create invite.', 'error');
        }
      });

      container.querySelectorAll<HTMLButtonElement>('[data-revoke-mem]').forEach((b) =>
        b.addEventListener('click', async () => {
          try {
            await apiRequest(`/api/memberships/${encodeURIComponent(b.dataset.revokeMem!)}`, { method: 'DELETE' });
            toast('Member access revoked immediately.', 'info');
            void loadAndDraw();
          } catch (err) {
            toast(err instanceof Error ? err.message : 'Revoke failed.', 'error');
          }
        }),
      );
    } catch (err) {
      if (!disposed) container.innerHTML = `<div class="card"><h3>Failed to load workspace directory</h3><p>${escapeHtml(err instanceof Error ? err.message : 'Error')}</p></div>`;
    }
  };

  void loadAndDraw();
  return () => { disposed = true; };
}
