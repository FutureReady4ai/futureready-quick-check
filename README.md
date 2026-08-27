# FutureReady AI — Free Quick Check Chatbot (Powered by Google Gemini)

A truly **free** 15-minute AI career consultation chatbot for the FutureReady Careers website. Built to convert visitors into paid Deep Dive, Strategy Lab, and Full Blueprint customers — at **$0 monthly cost** for moderate traffic.

## What This Does

- 15-minute free AI career consultation
- One focused career question per session
- 5 C's Framework (Curiosity, Courage, Creativity, Compassion, Communication)
- Brutally honest, data-backed responses
- Upgrade CTAs to paid sessions
- **Zero ongoing AI cost** thanks to Google AI Studio's free Gemini tier

## Architecture

```
[Visitor on Hostinger website]
        │
        ▼ (iframe embed)
[Vercel-hosted chatbot UI]
        │
        ▼ (POST /api/chat)
[Vercel Serverless Function]
        │
        ▼ (HTTPS + secret API key)
[Google Gemini API (FREE tier)]
```

The Gemini API key never touches the browser — it lives as a Vercel environment variable and the serverless function makes the call server-side.

## Why Google Gemini Instead of Anthropic Claude?

- **Free tier with no credit card required** (Anthropic is pay-per-use)
- ~250 requests/day on `gemini-2.5-flash` (~25 free Quick Checks/day)
- ~1,000 requests/day if you switch to `gemini-2.5-flash-lite`
- Indefinite — no expiration date
- Quality is excellent for short focused responses

## Trade-offs to Know

| Aspect | Trade-off |
|--------|-----------|
| **Cost** | $0 forever (vs ~$3/mo on Anthropic at 1k sessions) |
| **Data privacy** | Free tier prompts may be used by Google to improve their models. Add a small disclosure to your site if needed. |
| **Web search** | Removed (Gemini's grounded search is a paid feature). Bot uses its training knowledge instead. |
| **Quota cap** | 250 requests/day on the project — once hit, the bot pauses until midnight Pacific. Switch model to Flash-Lite for 1,000/day. |
| **No SLA** | Free tier has no uptime guarantee. Acceptable for a free lead magnet, not for paid sessions. |

## Quick Start

See **DEPLOYMENT-GUIDE.md** for full step-by-step deployment instructions.

### TL;DR

1. Push this repo to GitHub
2. Import it into Vercel
3. Add `GEMINI_API_KEY` as an environment variable in Vercel
4. Deploy — you'll get a public URL like `https://your-project.vercel.app`
5. Embed that URL in Hostinger Website Builder via iframe

## Files

| File | Purpose |
|------|---------|
| `index.html` | The chatbot UI (calls `/api/chat`) — unchanged from previous version |
| `api/chat.js` | Vercel serverless function (proxies to Gemini with secret key) |
| `vercel.json` | Vercel config — sets function timeout and allows iframe embedding |
| `package.json` | Marks this as a Node.js project |
| `.gitignore` | Prevents secrets from being committed |

## Local Testing

```bash
npm install -g vercel
vercel dev
```

Add a `.env.local` file with:
```
GEMINI_API_KEY=your-google-ai-studio-key-here
```

Then visit `http://localhost:3000`.

## Switching Models for Higher Capacity

Open `api/chat.js`, find this line near the top:

```javascript
const MODEL = 'gemini-2.5-flash';
```

Change to:

```javascript
const MODEL = 'gemini-2.5-flash-lite';  // 1,000 req/day instead of 250
```

Commit. Vercel auto-redeploys in ~30 seconds. Quality drops slightly but is still solid for short consultation answers.

## Customizing

- **System prompt**: Edit `api/chat.js` — change the `SYSTEM_PROMPT` constant
- **Upgrade links**: Edit `index.html` — search for `futureready.ai` and replace with your real upgrade URLs
- **Styling**: All CSS is inline in `index.html`. Color palette uses CSS variables at the top of the `<style>` block.

## Outgrowing the Free Tier?

If you start hitting the daily quota regularly:

1. **First move (free)**: Switch to `gemini-2.5-flash-lite` for 4× capacity
2. **If still hitting limits**: Enable billing on your Google Cloud project. Gemini 2.5 Flash on the paid tier is ~$0.30 per million input tokens — much cheaper than Claude. Even with billing on, you only pay for what you use beyond the free tier.
3. **Or**: Swap back to Anthropic Claude — the architecture is intentionally provider-agnostic. Just rewrite the `fetch()` call in `api/chat.js`.

## License

Proprietary — FutureReady AI Careers
