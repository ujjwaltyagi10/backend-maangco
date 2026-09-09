import { createClient } from "@supabase/supabase-js";

let _client = null;
function getSupabase() {
  if (!_client) {
    if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
      throw new Error("SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are not configured");
    }
    // Service role key — server-side only, bypasses RLS. Never expose to the frontend.
    _client = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
  }
  return _client;
}

const RESUME_BUCKET = "career-resumes";

export async function uploadResume(buffer, path, mimeType) {
  const supabase = getSupabase();
  const { error } = await supabase.storage.from(RESUME_BUCKET).upload(path, buffer, {
    contentType: mimeType,
    upsert: false,
  });
  if (error) throw error;
  return path;
}

// Resumes are private (PII) — generate a short-lived signed URL on demand
// rather than storing/serving a permanent public link.
export async function getResumeSignedUrl(path, expiresInSeconds = 600) {
  const supabase = getSupabase();
  const { data, error } = await supabase.storage.from(RESUME_BUCKET).createSignedUrl(path, expiresInSeconds);
  if (error) throw error;
  return data.signedUrl;
}
