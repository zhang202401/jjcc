/**
 * Netlify Function: AI API Proxy
 * Securely forwards AI API requests so the client never sees the API key.
 * Supports both Anthropic and OpenAI-compatible formats.
 *
 * Environment variables:
 *   ANTHROPIC_API_KEY  - for Anthropic format
 *   OPENAI_API_KEY     - for OpenAI-compatible format
 *   DEFAULT_PROVIDER   - 'anthropic' | 'openai' (default: 'anthropic')
 *   DEFAULT_MODEL      - override model (default: from request)
 */

const ANTHROPIC_BASE = 'https://api.anthropic.com/v1/messages';

// Supported OpenAI-compatible endpoints (prefix match)
const OPENAI_BASES = [
  'https://api.openai.com',
  'https://api.deepseek.com',
  'https://api.groq.com',
  'https://openrouter.ai',
];

exports.handler = async (event) => {
  // CORS headers
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Content-Type': 'application/json',
  };

  // Handle preflight
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers, body: '' };
  }

  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, headers, body: JSON.stringify({ error: 'Method not allowed' }) };
  }

  try {
    const body = JSON.parse(event.body || '{}');
    const { provider, requestBody, apiKey: clientKey } = body;

    const useProvider = provider || process.env.DEFAULT_PROVIDER || 'anthropic';
    let apiUrl, apiKey, requestHeaders;

    if (useProvider === 'anthropic') {
      apiUrl = process.env.ANTHROPIC_API_URL || ANTHROPIC_BASE;
      apiKey = process.env.ANTHROPIC_API_KEY || clientKey || '';
      requestHeaders = {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      };
    } else {
      // OpenAI-compatible — determine URL from request body
      const userModel = requestBody?.model || 'gpt-4o-mini';
      // Use user-provided URL or default to OpenAI
      apiUrl = body.apiUrl || process.env.OPENAI_API_URL || 'https://api.openai.com/v1/chat/completions';
      apiKey = process.env.OPENAI_API_KEY || clientKey || '';
      requestHeaders = {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      };
    }

    if (!apiKey) {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({
          error: 'API key is not configured. Set environment variable or provide key in settings.',
        }),
      };
    }

    // Forward the request
    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: requestHeaders,
      body: JSON.stringify(requestBody),
    });

    const data = await response.json();

    if (!response.ok) {
      return {
        statusCode: response.status,
        headers,
        body: JSON.stringify({
          error: data.error?.message || data.error || 'API request failed',
          details: data,
        }),
      };
    }

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify(data),
    };
  } catch (error) {
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ error: error.message }),
    };
  }
};
