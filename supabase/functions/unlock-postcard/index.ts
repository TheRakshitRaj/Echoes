import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { postcard_id, lat, lng } = await req.json();
    if (
      !postcard_id ||
      typeof lat !== "number" || typeof lng !== "number" ||
      lat < -90 || lat > 90 || lng < -180 || lng > 180
    ) {
      return new Response(JSON.stringify({ error: "Invalid parameters" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const admin = createClient(supabaseUrl, supabaseServiceKey);

    // Verify user JWT
    const { data: { user }, error: authError } = await admin.auth.getUser(
      authHeader.replace("Bearer ", "")
    );
    if (authError || !user) {
      return new Response(JSON.stringify({ error: "Invalid token" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Distance check via PostGIS helper
    const { data: rows, error: rpcError } = await admin.rpc("check_postcard_distance", {
      p_postcard_id: postcard_id, user_lat: lat, user_lng: lng,
    });
    if (rpcError || !rows || rows.length === 0 || rows[0].is_hidden) {
      return new Response(JSON.stringify({ error: "Postcard not found" }), {
        status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { audio_path, image_path, unlock_radius_m, distance_m } = rows[0];
    if (distance_m > unlock_radius_m) {
      return new Response(JSON.stringify({ error: "Too far away", distance_m }), {
        status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Signed URL for main audio (5 minutes)
    const { data: signedData, error: signError } = await admin.storage
      .from("postcards")
      .createSignedUrl(audio_path, 300);
    if (signError || !signedData?.signedUrl) {
      return new Response(JSON.stringify({ error: "Failed to generate audio URL" }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Signed URL for cover image (5 minutes), only if present
    let imageUrl: string | null = null;
    if (image_path) {
      const { data: imgData, error: imgErr } = await admin.storage
        .from("postcards")
        .createSignedUrl(image_path, 300);
      if (!imgErr && imgData?.signedUrl) {
        imageUrl = imgData.signedUrl;
      }
    }

    // Fetch up to 10 newest visible echoes for this postcard.
    // We join profiles separately to avoid the foreign-key relation issue.
    const { data: echoRows } = await admin
      .from("echoes")
      .select("id, user_id, audio_path, duration_sec, created_at")
      .eq("postcard_id", postcard_id)
      .eq("is_hidden", false)
      .order("created_at", { ascending: false })
      .limit(10);

    // Batch-sign echo audio files
    let echoes: object[] = [];
    if (echoRows && echoRows.length > 0) {
      // Collect unique user_ids to fetch usernames in one query
      const userIds = [...new Set(echoRows.map((e: any) => e.user_id))];
      const { data: profiles } = await admin
        .from("profiles")
        .select("id, username")
        .in("id", userIds);

      const usernameMap: Record<string, string> = {};
      (profiles ?? []).forEach((p: any) => { usernameMap[p.id] = p.username; });

      // Batch-sign all echo audio paths at once
      const echoPaths = echoRows.map((e: any) => e.audio_path);
      const { data: signedEchoes } = await admin.storage
        .from("postcards")
        .createSignedUrls(echoPaths, 300);

      // createSignedUrls returns objects with { path, signedUrl, error }
      // The 'path' matches the original path passed in
      const urlMap: Record<string, string> = {};
      (signedEchoes ?? []).forEach((s: any) => {
        if (s.signedUrl && !s.error) {
          urlMap[s.path] = s.signedUrl;
        }
      });

      echoes = echoRows.map((e: any) => ({
        id: e.id,
        username: usernameMap[e.user_id] ?? "anonymous",
        duration_sec: e.duration_sec,
        created_at: e.created_at,
        url: urlMap[e.audio_path] ?? null,
        is_mine: e.user_id === user.id,
      }));
    }

    return new Response(
      JSON.stringify({ url: signedData.signedUrl, image_url: imageUrl, distance_m, echoes }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message || "Internal error" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
