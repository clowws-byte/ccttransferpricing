// TP Documentation workbench API (Transfer Pricing project).
// Access follows CCTaxLab, as for the TP Server Check-Up: the caller signs in through the CCTaxLab portal, this
// function verifies that sign-in with CCTaxLab and allows approved staff who can see the TP Documentation
// application there (link containing "ccttransferpricing/tpd"), plus CCTaxLab admins.
// Client years are shared by everyone with access. Data lives in public.tpd_jobs and public.tpd_files.
// AI reading and drafting uses Google Gemini (secret GEMINI_API_KEY, optional GEMINI_MODEL).
// Deploy with verify_jwt = false: the bearer token is a CCTaxLab token, checked below.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const CCT_URL = "https://orszbsqshrzhjgtlihzc.supabase.co";
const CCT_KEY = "sb_publishable_by4wqCu53U9son8u0kp1qA_Uij0ysHW"; // CCTaxLab public (publishable) key
const APP_MATCH = Deno.env.get("TPD_PORTAL_URL_MATCH") ?? "ccttransferpricing/tpd";

const GEMINI_KEY = ["GEMINI_API_KEY", "GOOGLE_API_KEY", "GOOGLE_GEMINI_API_KEY", "GEMINI_KEY"].map(n => Deno.env.get(n)).find(Boolean) || "";
const GEMINI = "https://generativelanguage.googleapis.com";
const GEMINI_MODELS = [...new Set([Deno.env.get("GEMINI_MODEL"), "gemini-flash-latest", "gemini-flash-lite-latest"].filter(Boolean) as string[])];

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

async function cct(path: string, token: string) {
  const r = await fetch(CCT_URL + path, { headers: { apikey: CCT_KEY, Authorization: `Bearer ${token}` } });
  return r.ok ? await r.json() : null;
}
async function identify(token: string) {
  if (!token) return { error: "signin" };
  const user = await cct("/auth/v1/user", token);
  if (!user?.id) return { error: "signin" };
  const [profs, tools] = await Promise.all([
    cct(`/rest/v1/portal_profiles?select=full_name,email,status,is_admin,branch&id=eq.${user.id}`, token),
    cct(`/rest/v1/portal_tools?select=id,name&url=ilike.*${encodeURIComponent(APP_MATCH)}*`, token),
  ]);
  const profile = Array.isArray(profs) ? profs[0] : null;
  if (!profile || profile.status !== "approved") return { error: "not_approved", user, profile };
  const access = !!profile.is_admin || (Array.isArray(tools) && tools.length > 0);
  if (!access) return { error: "no_access", user, profile };
  return { user, profile };
}

async function retryFetch(url: string, init: RequestInit, tries = 3) {
  let wait = 3000;
  for (let i = 1; ; i++) {
    const r = await fetch(url, init);
    if ((r.status !== 429 && r.status < 500) || i >= tries) return r;
    await r.body?.cancel();
    await new Promise(res => setTimeout(res, wait));
    wait *= 2;
  }
}
function geminiError(status: number, text: string) {
  if (status === 429) return "Google Gemini is refusing requests on the key (quota or rate limit). Try again shortly.";
  if (status === 400 && /API key not valid|API_KEY_INVALID/i.test(text)) return "Google rejected the Gemini API key saved in Supabase secrets.";
  if (status === 403) return "The Gemini API key is not allowed to use this API.";
  return `Gemini failed (${status}): ${text.slice(0, 200)}`;
}
async function gemini(parts: unknown[], wantJson: boolean, maxTokens = 16384) {
  if (!GEMINI_KEY) return { error: "No Gemini API key is set in Supabase Edge Function secrets (GEMINI_API_KEY)." };
  let lastErr = "";
  for (const model of GEMINI_MODELS) {
    const r = await retryFetch(`${GEMINI}/v1beta/models/${model}:generateContent`, {
      method: "POST", headers: { "x-goog-api-key": GEMINI_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ contents: [{ role: "user", parts }],
        generationConfig: { temperature: 0.2, maxOutputTokens: maxTokens, ...(wantJson ? { responseMimeType: "application/json" } : {}) } }),
    });
    if (!r.ok) {
      const t = await r.text();
      console.log(`gemini ${model} ${r.status}: ${t.slice(0, 500)}`);
      lastErr = geminiError(r.status, t);
      if (r.status === 404 || r.status === 429) continue;
      return { error: lastErr };
    }
    const out = await r.json();
    const text = (out.candidates?.[0]?.content?.parts || []).map((p: any) => p.text || "").join("");
    const reason = String(out.candidates?.[0]?.finishReason || out.promptFeedback?.blockReason || "empty");
    if (!text) return { error: `Gemini returned no text (${reason}).` };
    return { text, model, truncated: reason === "MAX_TOKENS" };
  }
  return { error: lastErr || "No Gemini model was available. Set GEMINI_MODEL in Supabase secrets." };
}

const ID = /^[A-Za-z0-9_-]{4,40}$/;
// Postgres text and jsonb cannot hold NUL characters (often found in text read from PDFs) or lone surrogates.
const cleanText = (s: string) => s.replace(/\u0000/g, "").replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, "");
const cleanData = (v: unknown): unknown => typeof v === "string" ? cleanText(v) : Array.isArray(v) ? v.map(cleanData)
  : v && typeof v === "object" ? Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, x]) => [cleanText(k), cleanData(x)])) : v;
const KINDS = ["fs", "prior", "queries", "soa", "bench", "master", "other"];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Use POST." }, 405);
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const who = await identify(token);
  const action = new URL(req.url).searchParams.get("action") ?? "";

  if (action === "me") {
    return json({ ok: !who.error, reason: who.error ?? null,
      profile: who.profile ? { name: who.profile.full_name, email: who.profile.email, admin: !!who.profile.is_admin } : null });
  }
  if (who.error) {
    const msg = who.error === "signin" ? "Please sign in to CCTaxLab again." : who.error === "not_approved" ? "Your CCTaxLab account is not approved." : "You don't have access to TP Documentation. Ask an admin to make it visible to you in CCTaxLab → Admin → Visibility.";
    return json({ error: msg, reason: who.error }, who.error === "signin" ? 401 : 403);
  }
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const name = String(who.profile.full_name || who.profile.email || who.user.email || "");
  const b = await req.json().catch(() => ({}));

  try {
    if (action === "list") {
      const { data, error } = await db.from("tpd_jobs").select("id,data,updated_at,updated_by").order("updated_at", { ascending: false });
      if (error) throw error;
      return json({ jobs: data });
    }
    if (action === "save") {
      if (!ID.test(String(b.id || ""))) return json({ error: "Bad id." }, 400);
      if (!b.data || typeof b.data !== "object") return json({ error: "Nothing to save." }, 400);
      if (JSON.stringify(b.data).length > 2_000_000) return json({ error: "This client year is too large to save." }, 413);
      const { data: cur, error: e1 } = await db.from("tpd_jobs").select("updated_at,updated_by").eq("id", b.id).maybeSingle();
      if (e1) throw e1;
      if (cur && b.base && new Date(cur.updated_at).getTime() > new Date(b.base).getTime() + 1000 && cur.updated_by !== name) {
        return json({ error: `${cur.updated_by || "Someone"} changed this client year since you opened it. Reload to see their changes.`, reason: "conflict" }, 409);
      }
      const now = new Date().toISOString();
      const row: Record<string, unknown> = { id: b.id, data: cleanData(b.data), client: String(b.data.client || "").slice(0, 200), fye: String(b.data.fye || "").slice(0, 10), updated_at: now, updated_by: name };
      if (!cur) { row.created_by = name; row.created_by_id = who.user.id; }
      const { error } = await db.from("tpd_jobs").upsert(row);
      if (error) throw error;
      return json({ ok: true, updated_at: now });
    }
    if (action === "delete") {
      if (!ID.test(String(b.id || ""))) return json({ error: "Bad id." }, 400);
      const { error } = await db.from("tpd_jobs").delete().eq("id", b.id);
      if (error) throw error;
      return json({ ok: true });
    }
    if (action === "files") {
      const { data, error } = await db.from("tpd_files").select("id,job_id,name,kind,chars,scanned,added_at").eq("job_id", String(b.jobId || "")).order("added_at");
      if (error) throw error;
      return json({ files: (data || []).map(f => ({ id: f.id, jobId: f.job_id, name: f.name, kind: f.kind, chars: f.chars, scanned: f.scanned, addedAt: new Date(f.added_at).getTime() })) });
    }
    if (action === "file_put") {
      const f = b.file || {};
      if (!ID.test(String(f.id || "")) || !ID.test(String(f.jobId || ""))) return json({ error: "Bad file id." }, 400);
      const row: Record<string, unknown> = { id: f.id, job_id: f.jobId, name: cleanText(String(f.name || "")).slice(0, 300), kind: KINDS.includes(f.kind) ? f.kind : "other", chars: Number(f.chars) || 0, scanned: !!f.scanned };
      if (typeof f.text === "string") row.text = cleanText(f.text).slice(0, 400000);
      const { data: exists } = await db.from("tpd_files").select("id").eq("id", f.id).maybeSingle();
      if (!exists) { row.added_by = name; row.added_at = new Date(Number(f.addedAt) || Date.now()).toISOString(); }
      const { error } = exists ? await db.from("tpd_files").update(row).eq("id", f.id) : await db.from("tpd_files").insert(row);
      if (error) throw error;
      return json({ ok: true });
    }
    if (action === "file_text") {
      const { data, error } = await db.from("tpd_files").select("text").eq("id", String(b.id || "")).maybeSingle();
      if (error) throw error;
      return json({ text: data?.text || "" });
    }
    if (action === "file_delete") {
      const { error } = await db.from("tpd_files").delete().eq("id", String(b.id || ""));
      if (error) throw error;
      return json({ ok: true });
    }
    if (action === "ai") {
      const prompt = String(b.prompt || "");
      if (!prompt) return json({ error: "Nothing to ask." }, 400);
      if (prompt.length > 400000) return json({ error: "The request is too long." }, 413);
      const parts: unknown[] = [{ text: prompt }];
      for (const img of (Array.isArray(b.images) ? b.images.slice(0, 16) : [])) {
        if (typeof img === "string" && img.length < 4_000_000) parts.push({ inline_data: { mime_type: "image/jpeg", data: img } });
      }
      const out = await gemini(parts, b.json !== false);
      if (out.error) return json({ error: out.error, reason: /quota|rate/i.test(out.error) ? "rate_limited" : "ai_failed" }, 502);
      return json({ text: out.text, model: out.model, truncated: !!out.truncated });
    }
    return json({ error: "Unknown action." }, 400);
  } catch (e) {
    console.log("tpd-api error", e);
    return json({ error: "The server could not complete that: " + ((e as Error).message || String(e)) }, 500);
  }
});
