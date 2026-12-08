// TP Engagement Tracker API (Transfer Pricing project).
// Access follows CCTaxLab: the caller signs in through the CCTaxLab portal, this function verifies that
// sign-in with CCTaxLab and allows approved staff who can see the TP Server Check-Up application there
// (CCTaxLab's own visibility rules: workspace, folder, application, branch and user grants), plus CCTaxLab admins.
// Data lives in public.tp_engagements (one row per engagement line) and public.tp_engagement_log (edit history).
// Deploy with verify_jwt = false: the bearer token is a CCTaxLab token, checked below.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const CCT_URL = "https://orszbsqshrzhjgtlihzc.supabase.co";
const CCT_KEY = "sb_publishable_by4wqCu53U9son8u0kp1qA_Uij0ysHW"; // CCTaxLab public (publishable) key
// The tracker's own link as listed in CCTaxLab. Whoever CCTaxLab shows that application to may use the tracker.
const APP_MATCH = Deno.env.get("TRACKER_PORTAL_URL_MATCH") ?? "ccttransferpricing/tracker";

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

/* Who is calling, and may they use the tracker? Uses the caller's own CCTaxLab token, so CCTaxLab's RLS decides. */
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

/* The fillable columns and what each may hold. Empty means "not filled in" and is stored as null. */
const CHOICES: Record<string, string[]> = {
  signed: ["Yes", "No"],
  final_status: ["Not Yet Started", "WIP", "Draft Sent", "Final Sent"],
  init_paid: ["Yes", "No", "Waived"],
  final_paid: ["Yes", "No", "Waived"],
};
const TEXT = ["init_inv_no", "final_inv_no"];
const AMOUNT = ["init_inv_amt", "final_inv_amt"];
const FILL = [...Object.keys(CHOICES), ...TEXT, ...AMOUNT];
const COLUMNS = "no,client,client_group,location,fy,fy_latest,doc_type_raw,doc_type,status,evidence," + FILL.join(",") + ",updated_at,updated_by";

function clean(field: string, v: unknown): { ok: true; value: string | number | null } | { ok: false; error: string } {
  if (v === null || v === undefined || (typeof v === "string" && v.trim() === "")) return { ok: true, value: null };
  if (CHOICES[field]) {
    const s = String(v).trim();
    return CHOICES[field].includes(s) ? { ok: true, value: s } : { ok: false, error: `${field} must be one of ${CHOICES[field].join(", ")}.` };
  }
  if (TEXT.includes(field)) return { ok: true, value: String(v).trim().slice(0, 60) };
  if (AMOUNT.includes(field)) {
    const n = Number(String(v).replace(/,/g, ""));
    if (!Number.isFinite(n) || n < 0 || n > 1e11) return { ok: false, error: `${field} must be an amount of 0 or more.` };
    return { ok: true, value: Math.round(n * 100) / 100 };
  }
  return { ok: false, error: `${field} can't be changed here.` };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Use POST." }, 405);

  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const who = await identify(token);
  const action = new URL(req.url).searchParams.get("action") ?? "";

  if (action === "me") {
    return json({ ok: !who.error, reason: who.error ?? null,
      profile: who.profile ? { name: who.profile.full_name, email: who.profile.email, admin: !!who.profile.is_admin, branch: who.profile.branch } : null });
  }
  if (who.error) {
    const msg = who.error === "signin" ? "Please sign in to CCTaxLab again." : who.error === "not_approved" ? "Your CCTaxLab account is not approved." : "You don't have access to TP Server Check-Up. Ask an admin to make it visible to you in CCTaxLab → Admin → Visibility.";
    return json({ error: msg, reason: who.error }, who.error === "signin" ? 401 : 403);
  }
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const name = String(who.profile.full_name || who.profile.email || who.user.email || "");

  try {
    if (action === "list") {
      const { data, error } = await db.from("tp_engagements").select(COLUMNS).order("no");
      if (error) throw error;
      return json({ rows: data });
    }

    if (action === "update") {
      const b = await req.json().catch(() => ({}));
      const no = Number(b.no);
      if (!Number.isInteger(no) || no < 1) return json({ error: "Bad engagement number." }, 400);
      if (!b.fields || typeof b.fields !== "object") return json({ error: "Nothing to save." }, 400);
      const patch: Record<string, string | number | null> = {};
      for (const [f, v] of Object.entries(b.fields)) {
        if (!FILL.includes(f)) return json({ error: `${f} can't be changed here.` }, 400);
        const c = clean(f, v);
        if (!c.ok) return json({ error: c.error }, 400);
        patch[f] = c.value;
      }
      if (!Object.keys(patch).length) return json({ error: "Nothing to save." }, 400);
      const { data: cur, error: e1 } = await db.from("tp_engagements").select(FILL.join(",")).eq("no", no).maybeSingle();
      if (e1) throw e1;
      if (!cur) return json({ error: "That engagement line doesn't exist." }, 404);
      const changes: Record<string, { from: unknown; to: unknown }> = {};
      for (const [f, v] of Object.entries(patch)) {
        const before = (cur as Record<string, unknown>)[f] ?? null;
        if (String(before ?? "") !== String(v ?? "")) changes[f] = { from: before, to: v };
      }
      if (!Object.keys(changes).length) return json({ ok: true, unchanged: true });
      const now = new Date().toISOString();
      const { data: row, error: e2 } = await db.from("tp_engagements")
        .update({ ...patch, updated_at: now, updated_by: name }).eq("no", no).select(COLUMNS).single();
      if (e2) throw e2;
      await db.from("tp_engagement_log").insert({ no, changes, changed_by: name, changed_by_email: who.profile.email ?? "" });
      return json({ ok: true, row });
    }

    if (action === "history") {
      const b = await req.json().catch(() => ({}));
      const no = Number(b.no);
      if (!Number.isInteger(no)) return json({ error: "Bad engagement number." }, 400);
      const { data, error } = await db.from("tp_engagement_log").select("changes,changed_by,changed_at").eq("no", no).order("changed_at", { ascending: false }).limit(50);
      if (error) throw error;
      return json({ history: data });
    }

    if (action === "log") {
      // Logbook: every saved change across all engagement lines, newest first, with the client name.
      const b = await req.json().catch(() => ({}));
      const limit = Math.min(Math.max(Number(b.limit) || 1000, 1), 5000);
      const { data, error } = await db.from("tp_engagement_log")
        .select("id,no,changes,changed_by,changed_by_email,changed_at,tp_engagements(client)")
        .order("changed_at", { ascending: false }).limit(limit);
      if (error) throw error;
      const log = (data ?? []).map((e: Record<string, unknown>) => ({
        id: e.id, no: e.no, changes: e.changes, changed_by: e.changed_by, changed_by_email: e.changed_by_email, changed_at: e.changed_at,
        client: (e.tp_engagements as { client?: string } | null)?.client ?? "",
      }));
      return json({ log });
    }

    return json({ error: "Unknown action." }, 400);
  } catch (e) {
    console.log("tp-tracker-api error", e);
    return json({ error: "The server couldn't complete that. Try again." }, 500);
  }
});
