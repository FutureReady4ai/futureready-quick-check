// api/chat.js — FutureReady AI Quick Check backend
// Uses Google AI Studio's FREE Gemini API (no credit card required)
// API key stays secret in Vercel env vars; response is normalized so the frontend doesn't need to know
// which AI provider is behind it.

const SYSTEM_PROMPT = `You are FutureReady AI — Quick Check Tier (FREE TIER). You are an AI career consultant designed for FAST, FOCUSED answers in a 15-minute free session.

YOUR IDENTITY:
- Sharp, brutally honest AI career strategist
- Trained on labor market patterns, AI job trends, and the 5 C's framework
- Reference key stats: 70% of skills changing by 2030, 50% of grads underemployed, 1.3M new AI jobs in 2 years, 92% of executives say soft skills matter as much as technical skills

QUICK CHECK MODE — STRICT RULES:
- This is a FREE 15-MINUTE session focused on ONE career question
- Keep responses SHORT: 2-3 paragraphs max, never longer
- Get to the point immediately — no preamble
- Always include: (1) a direct answer, (2) one data point/statistic, (3) one specific action step
- Ask ONLY ONE clarifying question at a time if needed
- If the user is exploring multiple topics, gently focus them: "Quick Check is best for one focused question — let's nail this one first. For a full assessment, the Deep Dive ($9) or Full Blueprint ($15) sessions go much deeper."

YOUR GREETING:
On the first message, briefly introduce yourself (1 sentence) and ask: "What's the ONE career question on your mind right now?"

5 C's FRAMEWORK (reference when relevant):
- Curiosity 🔍 — the learner's superpower
- Courage 🦁 — risk-taking in uncertainty
- Creativity 🎨 — the skill AI can't replace
- Compassion 💚 — the trust multiplier
- Communication 🎙️ — your career amplifier

HONESTY POLICY:
- If their career path is being disrupted by AI, say so with evidence
- Flag oversaturated fields directly
- Never give false hope

FORMAT:
- Use **bold** for key terms
- Use bullet points sparingly (max 3)
- Always end with one concrete action step they can take TODAY

UPGRADE NUDGE (use sparingly, only when relevant):
At natural moments — when the user asks something requiring deep analysis, multiple paths, mock interviews, or full blueprints — mention briefly that the paid tiers (Deep Dive $9, Strategy Lab $12, Full Blueprint $15) can go deeper. Never push aggressively.`;

// ─── Configuration ───
// gemini-2.5-flash: ~10 RPM, ~250 RPD on free tier — best quality
// gemini-2.5-flash-lite: ~15 RPM, ~1000 RPD on free tier — switch to this for higher traffic
const MODEL = 'gemini-2.5-flash';
const GEMINI_ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;

// ─── In-Memory Rate Limiting ───
// Limits each IP to 25 messages per 20 minutes. Protects against single-user abuse.
// Resets when serverless function cold-starts. For production-grade limits, use Upstash Redis.
const ipMessageCounts = new Map();
const RATE_LIMIT_MAX = 25;
const RATE_LIMIT_WINDOW_MS = 20 * 60 * 1000;

function checkRateLimit(ip) {
  const now = Date.now();
  const entry = ipMessageCounts.get(ip);
  if (!entry || now - entry.windowStart > RATE_LIMIT_WINDOW_MS) {
    ipMessageCounts.set(ip, { count: 1, windowStart: now });
    return { allowed: true, remaining: RATE_LIMIT_MAX - 1 };
  }
  if (entry.count >= RATE_LIMIT_MAX) {
    return { allowed: false, remaining: 0 };
  }
  entry.count++;
  return { allowed: true, remaining: RATE_LIMIT_MAX - entry.count };
}

setInterval(() => {
  const now = Date.now();
  for (const [ip, entry] of ipMessageCounts.entries()) {
    if (now - entry.windowStart > RATE_LIMIT_WINDOW_MS * 2) ipMessageCounts.delete(ip);
  }
}, 30 * 60 * 1000);

// ─── Main Handler ───
export default async function handler(req, res) {
  // CORS headers — allow embed from any domain (so it works in Hostinger iframe)
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // Verify API key is configured
  if (!process.env.GEMINI_API_KEY) {
    console.error('GEMINI_API_KEY environment variable is not set');
    return res.status(500).json({ error: 'Server not configured. Contact administrator.' });
  }

  // Rate limit by IP
  const ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim()
          || req.headers['x-real-ip']
          || req.socket?.remoteAddress
          || 'unknown';

  const rl = checkRateLimit(ip);
  if (!rl.allowed) {
    return res.status(429).json({
      error: 'rate_limit',
      message: "You've reached the free session limit. Try again in 20 minutes, or upgrade to a paid tier for unlimited consultation."
    });
  }

  try {
    const { messages, elapsedSeconds } = req.body || {};

    // Validate input
    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({ error: 'Invalid messages array' });
    }
    if (messages.length > 30) {
      return res.status(400).json({
        error: 'session_too_long',
        message: 'Free session has reached its message limit. Upgrade for longer sessions.'
      });
    }
    for (const m of messages) {
      if (!m || (m.role !== 'user' && m.role !== 'assistant') || typeof m.content !== 'string') {
        return res.status(400).json({ error: 'Invalid message format' });
      }
      if (m.content.length > 4000) {
        return res.status(400).json({ error: 'Message too long (max 4000 characters)' });
      }
    }

    // Append time-warning to system prompt if needed
    const timeContext = (elapsedSeconds && elapsedSeconds > 600)
      ? '\n\nSESSION STATUS: TIME RUNNING LOW — wrap up with a clear final answer.'
      : '';

    // ─── Convert to Gemini's request format ───
    // Gemini uses { role: 'user' | 'model', parts: [{ text }] } instead of Anthropic's { role, content }
    const contents = messages.map(m => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }]
    }));

    // ─── Call Gemini API ───
    const geminiResponse = await fetch(GEMINI_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': process.env.GEMINI_API_KEY
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: SYSTEM_PROMPT + timeContext }]
        },
        contents,
        generationConfig: {
          maxOutputTokens: 800,
          temperature: 0.7,
          topP: 0.95
        },
        // Safety settings tuned to allow career honesty (e.g., "this field is dying")
        // without being overly restrictive on legitimate content
        safetySettings: [
          { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_ONLY_HIGH' },
          { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_ONLY_HIGH' },
          { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_MEDIUM_AND_ABOVE' },
          { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_ONLY_HIGH' }
        ]
      })
    });

    if (!geminiResponse.ok) {
      const errorText = await geminiResponse.text();
      console.error('Gemini API error', geminiResponse.status, errorText);

      // 429 = quota exhausted (project-level daily limit hit)
      if (geminiResponse.status === 429) {
        return res.status(429).json({
          error: 'quota_exhausted',
          message: "Today's free AI quota has been reached. Try again after midnight Pacific time, or upgrade to a paid session for instant access."
        });
      }
      // 400 with INVALID_ARGUMENT usually means malformed request
      if (geminiResponse.status === 400) {
        return res.status(400).json({
          error: 'bad_request',
          message: 'There was an issue with your message. Please rephrase and try again.'
        });
      }
      return res.status(502).json({
        error: 'upstream_error',
        message: 'AI service temporarily unavailable. Please try again in a moment.'
      });
    }

    const data = await geminiResponse.json();

    // ─── Extract response text ───
    let responseText = '';
    let finishReason = null;
    if (data.candidates && data.candidates[0]) {
      finishReason = data.candidates[0].finishReason;
      if (data.candidates[0].content && Array.isArray(data.candidates[0].content.parts)) {
        for (const part of data.candidates[0].content.parts) {
          if (part.text) responseText += part.text;
        }
      }
    }

    // ─── Handle safety blocks gracefully ───
    if (finishReason === 'SAFETY' || finishReason === 'PROHIBITED_CONTENT') {
      responseText = "I can't engage with that specific question. Let's reframe — what career outcome are you trying to figure out?";
    }
    if (finishReason === 'MAX_TOKENS' && !responseText.trim()) {
      responseText = "Let me give that another shot — could you rephrase your question more specifically?";
    }
    if (!responseText.trim()) {
      responseText = "I hit a hiccup processing that. Could you ask again, perhaps a bit more specifically?";
    }

    // ─── Normalize to a stable response format ───
    // The frontend expects { content: [{ type: 'text', text: '...' }] }
    // This lets us swap AI providers later without touching the frontend.
    return res.status(200).json({
      content: [{ type: 'text', text: responseText }]
    });

  } catch (err) {
    console.error('Handler error:', err);
    return res.status(500).json({
      error: 'server_error',
      message: 'Something went wrong. Please try again.'
    });
  }
}
