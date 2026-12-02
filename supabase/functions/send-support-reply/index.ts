import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info, x-supabase-api-version, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Max-Age': '86400',
};

function response(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

// --- CONFIGURE THESE IN SUPABASE DASHBOARD → EDGE FUNCTIONS → ENV VARIABLES ---
// BREVO_API_KEY: your Brevo SMTP/API key
// BREVO_SENDER_EMAIL: verified sender email (e.g. support@pgbeauty.com)
// BREVO_SENDER_NAME: sender display name (e.g. P&G Beauty Support)
// ------------------------------------------------------------------------------

Deno.serve(async request => {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders });
  if (request.method !== 'POST') return response(405, { error: 'Method not allowed.' });

  const apiKey = Deno.env.get('BREVO_API_KEY');
  const senderEmail = Deno.env.get('BREVO_SENDER_EMAIL') || 'support@pgbeauty.com';
  const senderName = Deno.env.get('BREVO_SENDER_NAME') || 'P&G Beauty Support';
  if (!apiKey) return response(500, { error: 'Support email is not configured. Set BREVO_API_KEY in Edge Function environment variables.' });

  const token = request.headers.get('Authorization')?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return response(401, { error: 'Authentication is required.' });

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  if (!supabaseUrl || !anonKey) return response(500, { error: 'Supabase is not configured.' });

  const authClient = createClient(supabaseUrl, anonKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data: authData, error: authError } = await authClient.auth.getUser(token);
  if (authError || !authData.user) return response(401, { error: 'Authentication is invalid or expired.' });

  let input: { inquiry_id: string; reply_text: string; customer_email: string; customer_name: string; subject: string };
  try {
    input = await request.json();
  } catch {
    return response(400, { error: 'Request body must be valid JSON.' });
  }

  const { inquiry_id, reply_text, customer_email, customer_name, subject } = input;
  if (!inquiry_id || !reply_text || !customer_email) {
    return response(400, { error: 'inquiry_id, reply_text, and customer_email are required.' });
  }

  // Send the email via Brevo REST API
  const brevoPayload = {
    sender: { email: senderEmail, name: senderName },
    to: [{ email: customer_email, name: customer_name || 'Customer' }],
    subject: subject || 'Re: Your support request',
    htmlContent: `<p>Hi ${customer_name || 'Customer'},</p><p>${reply_text.replace(/\n/g, '<br>')}</p><p><br/>Best regards,<br>${senderName}</p>`,
    textContent: `Hi ${customer_name || 'Customer'},\n\n${reply_text}\n\nBest regards,\n${senderName}`,
  };

  let brevoRes: Response;
  try {
    brevoRes = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'accept': 'application/json',
        'api-key': apiKey,
        'content-type': 'application/json',
      },
      body: JSON.stringify(brevoPayload),
    });
  } catch {
    return response(502, { error: 'Unable to reach the email provider.' });
  }

  const brevoBody = await brevoRes.json().catch(() => ({}));
  if (!brevoRes.ok) {
    return response(502, { error: `Email provider rejected the message: ${JSON.stringify(brevoBody)}` });
  }

  // Record the response in the database so it's visible in the Contact Us Report
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!serviceKey) return response(500, { error: 'SUPABASE_SERVICE_ROLE_KEY is not configured.' });

  const adminClient = createClient(supabaseUrl, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });

  const { error: insertError } = await adminClient.from('support_responses').insert({
    inquiry_id,
    customer_name: customer_name || 'Customer',
    email: customer_email,
    response: reply_text,
    sent_at: new Date().toISOString(),
  });
  if (insertError) return response(500, { error: `Email sent but response logging failed: ${insertError.message}` });

  const { error: updateError } = await adminClient.from('support_inquiries')
    .update({ status: 'Resolved', sentiment: 'Positive', support_reply: reply_text, last_reply: 'Just now' })
    .eq('inquiry_id', inquiry_id);
  if (updateError) return response(500, { error: `Email sent but inquiry status update failed: ${updateError.message}` });

  return response(200, { ok: true, message: 'Reply sent and recorded.' });
});
