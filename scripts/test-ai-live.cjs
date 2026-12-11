/**
 * Quick live AI checks: LLM health/test + TTS.
 * Usage: node scripts/test-ai-live.cjs [baseUrl]
 */
const BASE = (
  process.argv[2] ||
  process.env.BACKEND_URL ||
  'https://ai-interview-backend-production-0429f361.up.railway.app'
).replace(/\/$/, '');

async function timed(label, fn) {
  const t0 = Date.now();
  try {
    const result = await fn();
    console.log(`[OK] ${label} (${Date.now() - t0}ms)`, typeof result === 'string' ? result.slice(0, 200) : result);
    return result;
  } catch (e) {
    console.error(`[FAIL] ${label} (${Date.now() - t0}ms)`, e.message || e);
    return null;
  }
}

async function main() {
  console.log('Testing AI against', BASE);

  await timed('health', async () => {
    const r = await fetch(`${BASE}/health`);
    return { status: r.status, body: await r.json() };
  });

  await timed('llm/health', async () => {
    const r = await fetch(`${BASE}/api/v1/llm/health`);
    const body = await r.json().catch(() => ({}));
    return { status: r.status, body };
  });

  await timed('llm/test', async () => {
    const r = await fetch(`${BASE}/api/v1/llm/test`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: 'Reply with exactly: AI_OK' }),
    });
    const body = await r.json().catch(() => ({}));
    return { status: r.status, body };
  });

  await timed('ai/tts', async () => {
    const r = await fetch(`${BASE}/api/v1/ai/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: 'Hello, this is a short voice test.',
        language: 'en',
      }),
    });
    const ct = r.headers.get('content-type') || '';
    if (!r.ok) {
      const body = await r.text();
      return { status: r.status, ct, body: body.slice(0, 300) };
    }
    const buf = Buffer.from(await r.arrayBuffer());
    return { status: r.status, ct, bytes: buf.length };
  });

  await timed('ai/tts/voices/en', async () => {
    const r = await fetch(`${BASE}/api/v1/ai/tts/voices/en`);
    return { status: r.status, body: await r.json().catch(() => ({})) };
  });
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
