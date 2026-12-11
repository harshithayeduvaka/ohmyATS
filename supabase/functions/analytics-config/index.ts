import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

// GA measurement IDs are public browser configuration, not API credentials.
const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Content-Type": "application/json",
};

serve((req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers });
  if (req.method !== "GET" && req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), { status: 405, headers });
  }
  const measurementId = Deno.env.get("GOOGLE_ANALYTICS_MEASUREMENT_ID")?.trim();
  if (!measurementId || !/^G-[A-Z0-9]+$/.test(measurementId)) {
    return new Response(JSON.stringify({ error: "Google Analytics measurement ID is not configured correctly." }), { status: 503, headers });
  }
  return new Response(JSON.stringify({ measurementId }), { headers });
});