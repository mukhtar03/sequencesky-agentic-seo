export type ProviderId = 'openai' | 'anthropic' | 'gemini' | 'xai' | 'openrouter';

export interface ModelRequest {
  provider: ProviderId;
  model: string;
  apiKey: string;
  prompt: string;
  systemPrompt?: string;
}

export interface ModelResponse {
  ok: boolean;
  provider: ProviderId;
  model: string;
  text: string;
  error?: string;
}

export async function routeModelCall(req: ModelRequest): Promise<ModelResponse> {
  if (!req.apiKey) {
    return { ok: false, provider: req.provider, model: req.model, text: '', error: `Missing API key for ${req.provider}` };
  }
  const sys = req.systemPrompt ?? 'You are a concise, evidence-first SEO planner. Never fabricate metrics.';

  try {
    if (req.provider === 'openai' || req.provider === 'xai' || req.provider === 'openrouter') {
      const endpoint =
        req.provider === 'openai'
          ? 'https://api.openai.com/v1/chat/completions'
          : req.provider === 'xai'
            ? 'https://api.x.ai/v1/chat/completions'
            : 'https://openrouter.ai/api/v1/chat/completions';
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { Authorization: `Bearer ${req.apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: req.model,
          messages: [{ role: 'system', content: sys }, { role: 'user', content: req.prompt }],
        }),
      });
      if (!resp.ok) return { ok: false, provider: req.provider, model: req.model, text: '', error: `HTTP ${resp.status}` };
      const json = (await resp.json()) as { choices?: Array<{ message?: { content?: string } }> };
      return { ok: true, provider: req.provider, model: req.model, text: json.choices?.[0]?.message?.content ?? '' };
    }

    if (req.provider === 'anthropic') {
      const resp = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'x-api-key': req.apiKey,
          'anthropic-version': '2023-06-01',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: req.model,
          max_tokens: 1024,
          system: sys,
          messages: [{ role: 'user', content: req.prompt }],
        }),
      });
      if (!resp.ok) return { ok: false, provider: req.provider, model: req.model, text: '', error: `HTTP ${resp.status}` };
      const json = (await resp.json()) as { content?: Array<{ text?: string }> };
      return { ok: true, provider: req.provider, model: req.model, text: json.content?.[0]?.text ?? '' };
    }

    if (req.provider === 'gemini') {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(req.model)}:generateContent?key=${encodeURIComponent(req.apiKey)}`;
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ parts: [{ text: `${sys}\n\n${req.prompt}` }] }] }),
      });
      if (!resp.ok) return { ok: false, provider: req.provider, model: req.model, text: '', error: `HTTP ${resp.status}` };
      const json = (await resp.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
      return { ok: true, provider: req.provider, model: req.model, text: json.candidates?.[0]?.content?.parts?.[0]?.text ?? '' };
    }

    return { ok: false, provider: req.provider, model: req.model, text: '', error: 'Unsupported provider' };
  } catch (err) {
    return { ok: false, provider: req.provider, model: req.model, text: '', error: err instanceof Error ? err.message : 'Network error' };
  }
}
