/**
 * Free-tier Cloudflare Worker proxy for Whop license / membership validation.
 * Keeps your secret WHOP_API_KEY out of the Chrome extension bundle.
 *
 * Deploy free on Cloudflare Workers:
 *   1. Set secret: wrangler secret put WHOP_API_KEY
 *   2. Deploy:     wrangler deploy
 */
export default {
  async fetch(request, env) {
    const corsHeaders = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    };

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders });
    }
    if (request.method !== 'POST') {
      return Response.json({ valid: false, message: 'Method not allowed' }, { status: 405, headers: corsHeaders });
    }

    try {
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
};
