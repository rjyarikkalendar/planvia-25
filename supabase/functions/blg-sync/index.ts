import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3';
import { cleanHtml } from './clean.ts';

const API = 'https://api.babylovegrowth.ai/api/integrations';
const PROJECT_PUBLIC_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im51aGlxYWhwYmFxYmxjcmFhenduIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Mzk4OTgxMTMsImV4cCI6MjA1NTQ3NDExM30.iDGhNvIpdWWDP8Q2BbWBHX7siQJ2G6NHj45MLvH1cAA';
const Body = z.object({ chain: z.number().int().min(0).max(25).default(0), signature: z.string().optional() });
const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, Math.max(0, ms)));
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
const Article = z.object({ id: z.number().int(), slug: z.string().min(1).regex(/^[\p{L}\p{N}_-]+$/u), title: z.string(), hero_image_url: z.string().nullable().optional(), languageCode: z.string().nullable().optional(), meta_description: z.string().nullable().optional(), created_at: z.string().nullable().optional(), updated_at: z.string().nullable().optional(), content_html: z.string().optional(), jsonLd: z.unknown().optional(), faqJsonLd: z.unknown().optional() }).passthrough();

async function sign(key: string, chain: number) {
  const cryptoKey = await crypto.subtle.importKey('raw', new TextEncoder().encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return Array.from(new Uint8Array(await crypto.subtle.sign('HMAC', cryptoKey, new TextEncoder().encode(`blg:${chain}`))), b => b.toString(16).padStart(2, '0')).join('');
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: 'invalid_body' }, 400);
  const { chain, signature } = parsed.data;
  const url = Deno.env.get('SUPABASE_URL');
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const key = Deno.env.get('BABYLOVEGROWTH_API_KEY');
  const anon = Deno.env.get('SUPABASE_ANON_KEY');
  if (!url || !service || !key || !anon) return json({ error: 'import_not_configured' }, 503);
  const db = createClient(url, service);
  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
  const continuation = chain > 0 && signature === await sign(service, chain);
  let admin = false;
  if (token && token !== anon && !continuation) {
    const { data } = await db.auth.getUser(token);
    if (data.user) { const result = await db.rpc('has_role', { _user_id: data.user.id, _role: 'admin' }); admin = result.data === true; }
  }
  // Public scheduled kickoff performs only this fixed, globally hour-gated import;
  // signed continuations cannot be forged with the publishable key.
  if (!continuation && !admin && (chain !== 0 || ![anon, PROJECT_PUBLIC_KEY].includes(req.headers.get('apikey') ?? ''))) return json({ error: 'forbidden' }, 403);
  const claim = await db.rpc('blg_claim_lease');
  if (claim.error) return json({ error: 'lease_failed' }, 500);
  const state = claim.data?.[0];
  if (!state) return json({ skipped: 'locked' });
  let synced = 0, calls = 0, details = 0, remaining = 0, progress = false, limited = false, fatal = false;
  const started = Date.now();
  let errorStatus = 200;
  let errorCode: string | undefined;
  let offset = state.list_offset;
  let complete = false;
  let next = state.next_allowed_at ? Date.parse(state.next_allowed_at) : 0;
  let streak = state.consecutive_429;
  const gone = new Set<number>(state.gone_ids ?? []);
  const update = async (values: Record<string, unknown>) => {
    const result = await db.from('blg_sync_state').update(values).eq('id', 1);
    if (result.error) throw new Error('state_write_failed');
  };
  const apiFetch = async (path: string) => {
    await sleep(next - Date.now());
    calls++;
    let response: Response;
    try {
      response = await fetch(`${API}${path}`, { headers: { 'X-API-Key': key, 'Content-Type': 'application/json', 'User-Agent': 'PlanVIA/1.0' }, signal: AbortSignal.timeout(15000) });
    } finally {
      next = Date.now() + 2100;
      await update({ next_allowed_at: new Date(next).toISOString(), lease_until: new Date(Date.now() + 180000).toISOString() });
    }
    if (response.status === 429) {
      limited = true;
      streak++;
      const retry = Number(response.headers.get('Retry-After'));
      next = Date.now() + (retry > 0 ? retry * 1000 : Math.min(3600000, 60000 * 2 ** (streak - 1)));
      await update({ next_allowed_at: new Date(next).toISOString(), consecutive_429: streak });
    } else if (response.ok) { streak = 0; await update({ consecutive_429: 0 }); }
    return response;
  };
  try {
    if (!admin && !continuation && state.last_run_at && Date.now() - Date.parse(state.last_run_at) < 55 * 60000) return json({ skipped: 'hourly_cooldown' });
    await update({ list_complete: false, ...(chain === 0 ? { last_run_at: new Date().toISOString() } : {}) });
    if (next - Date.now() > 90000) return json({ synced: 0, remaining: 0, listComplete: state.list_complete, done: false, cooldown: true });
    while (calls < 25 && details < 20 && Date.now() - started < 90000) {
      const response = await apiFetch(`/v1/articles?limit=50&offset=${offset}`);
      if (limited) break;
      if (!response.ok) { errorStatus = response.status; errorCode = `provider_${response.status}`; fatal = true; break; }
      const payload = await response.json();
      const raw = Array.isArray(payload) ? payload : payload.articles ?? payload.data?.articles ?? payload.data;
      const articles = z.array(Article).parse(raw);
      const stored = await db.from('blg_articles').select('id,slug,previous_slugs,article_updated_at').in('id', articles.map(a => a.id));
      if (stored.error) throw new Error('articles_read_failed');
      const existing = new Map((stored.data ?? []).map(a => [a.id, a]));
      const needed = articles.filter(a => {
        if (gone.has(a.id)) return false;
        const old = existing.get(a.id);
        return !old || (a.updated_at && Date.parse(a.updated_at) > Date.parse(old.article_updated_at ?? '1970-01-01'));
      });
      remaining = needed.length;
      for (const summary of needed) {
        if (calls >= 25 || details >= 20 || Date.now() - started >= 90000) break;
        details++;
        const detail = await apiFetch(`/v1/articles/${summary.id}`);
        if (limited) break;
        if (detail.status === 404) {
          gone.add(summary.id);
          await update({ gone_ids: [...gone] });
          remaining--; progress = true;
          continue;
        }
        if (!detail.ok) { errorStatus = detail.status; errorCode = `provider_${detail.status}`; fatal = true; break; }
        const data = await detail.json();
        const article = Article.parse(data.article ?? data.data ?? data);
        if (article.id !== summary.id || typeof article.content_html !== 'string' || !article.content_html.trim()) throw new Error('invalid_article_detail');
        const old = existing.get(article.id);
        const previous = new Set(old?.previous_slugs ?? []);
        if (old && old.slug !== article.slug) previous.add(old.slug);
        previous.delete(article.slug);
        const result = await db.from('blg_articles').upsert({ id: article.id, slug: article.slug, previous_slugs: [...previous], title: article.title, meta_description: article.meta_description ?? summary.meta_description, hero_image_url: article.hero_image_url ?? summary.hero_image_url, language_code: article.languageCode ?? summary.languageCode, content_html: cleanHtml(article.content_html), json_ld: article.jsonLd ?? null, faq_json_ld: article.faqJsonLd ?? null, article_created_at: article.created_at ?? summary.created_at, article_updated_at: article.updated_at ?? summary.updated_at, synced_at: new Date().toISOString() }, { onConflict: 'id' });
        if (result.error) throw new Error('article_write_failed');
        synced++; remaining--; progress = true;
      }
      if (remaining > 0 || limited || fatal) break;
      progress = true;
      if (articles.length < 50) { complete = true; offset = 0; await update({ list_complete: true, list_offset: 0 }); break; }
      offset += 50;
      await update({ list_offset: offset });
    }
  } catch (err) { fatal = true; errorCode = err instanceof z.ZodError ? 'unexpected_provider_format' : 'import_failed'; errorStatus = 502; }
  finally { await update({ lease_until: null }); }
  const done = complete && remaining === 0;
  if (!done && progress && !limited && !fatal && chain < 25) {
    const signature = await sign(service, chain + 1);
    EdgeRuntime.waitUntil((async () => {
      await sleep(next - Date.now());
      const response = await fetch(`${url}/functions/v1/blg-sync`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: anon, Authorization: `Bearer ${anon}` }, body: JSON.stringify({ chain: chain + 1, signature }) });
      await response.text();
    })());
  }
  return json({ synced, remaining, listComplete: complete, done, ...(limited ? { cooldown: true } : {}), ...(errorCode ? { error: errorCode } : {}) }, errorStatus);
});