/**
 * Combined Cloudflare Worker for ThreadVault:
 *  - Serves static marketing site & legal pages from ./site via env.ASSETS
 *  - Handles POST /api/verify to validate Whop license keys using secret WHOP_API_KEY
 *
 * Set your secret once in Cloudflare Dashboard (Workers -> threadvault -> Settings -> Variables & Secrets)
 * or via CLI: wrangler secret put WHOP_API_KEY
 */
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const corsHeaders = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    };

    if (url.pathname === '/api/verify') {
      if (request.method === 'OPTIONS') {
        return new Response(null, { status: 204, headers: corsHeaders });
      }
      if (request.method !== 'POST') {
        return Response.json({ valid: false, message: 'Method not allowed' }, { status: 405, headers: corsHeaders });
      }

      try {
        if (!env.WHOP_API_KEY) {
          return Response.json(
            { valid: false, message: 'Server WHOP_API_KEY secret is not configured yet' },
            { status: 500, headers: corsHeaders }
          );
        }

        const { licenseKey } = await request.json();
        const key = String(licenseKey || '').trim();
        if (!key) {
          return Response.json({ valid: false, message: 'License key is required' }, { status: 400, headers: corsHeaders });
        }

        const whopRes = await fetch(`https://api.whop.com/api/v1/memberships/${encodeURIComponent(key)}`, {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${env.WHOP_API_KEY}`,
            'Content-Type': 'application/json'
          }
        });

        if (!whopRes.ok) {
          return Response.json({ valid: false, message: 'Invalid or expired license key' }, { status: 400, headers: corsHeaders });
        }

        const membership = await whopRes.json();
        const active = membership.status === 'active' || membership.status === 'trialing';

        return Response.json(
          {
            valid: active,
            status: membership.status,
            validUntil: membership.expires_at || membership.renewal_period_end || null,
            product: membership.product?.title || 'ThreadVault Pro'
          },
          { status: 200, headers: corsHeaders }
        );
      } catch {
        return Response.json({ valid: false, message: 'Verification error' }, { status: 500, headers: corsHeaders });
      }
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response('Not found', { status: 404 });
  }
};
