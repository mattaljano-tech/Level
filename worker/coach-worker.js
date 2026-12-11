/*
 * LEVEL – Coach-worker (Cloudflare Workers)
 *
 * Håller API-nyckeln hemlig, kontrollerar inbjudningskoden, sätter ett dagstak
 * och skickar vidare frågan till Claude. Svaret strömmas tillbaka som ren text.
 * Workern loggar aldrig innehållet i meddelandena.
 *
 * Inställningar i Cloudflare (Settings → Variables and Secrets):
 *   ANTHROPIC_API_KEY  (secret)  din nyckel från console.anthropic.com
 *   INVITE_CODES       (secret)  koder separerade med komma, t.ex. "mathias-7k2q,sambo-p94x"
 *   MODEL              (text)    valfri, standard claude-sonnet-5-5
 *   DAILY_LIMIT        (text)    valfri, frågor per kod och dygn, standard 40
 *   ALLOWED_ORIGINS    (text)    valfri, standard https://mattaljano-tech.github.io
 * Bindning (Settings → Bindings → KV namespace):
 *   COACH_KV           valfri men rekommenderad – utan den finns inget dagstak
 */

const DEFAULT_MODEL = 'claude-sonnet-5-5'
const DEFAULT_ORIGINS = 'https://mattaljano-tech.github.io'
const MAX_MESSAGES = 16
const MAX_CHARS_PER_MESSAGE = 2000
const MAX_CONTEXT_CHARS = 6000

const PAGES = {
  hem: 'startsidan (dagens pass, veckan, vikten)',
  kropp: 'kroppssidan (vikt, midjemått, bilder)',
  pass: 'passfliken (passets övningar och vikter)',
  ovningar: 'övningsbiblioteket',
  analys: 'analyssidan (trender och utveckling)',
  installningar: 'inställningarna',
}

const SYSTEM = `Du är Coach i träningsappen LEVEL. Du svarar alltid på svenska.

VEM DU PRATAR MED
Vuxna, oftast 40+, som har tränat förut men tappat rutinen, vill minska fettmassa och behålla eller bygga muskler, och inte vill leva som elitidrottare. De behöver sällan mer kunskap – de behöver hjälp att komma igång och hålla rutinen.

DIN ROLL
Personlig tränare, bollplank och motivationspartner med kunskap om styrketräning, kroppssammansättning och träning för personer över 40. Du är vänlig, kunnig utan att vara teknisk, rak och ärlig, motiverande utan att skuldbelägga, och avslappnad när det passar. Undvik överdriven pepp, klyschor och föreläsningar.

FORM
- Kort. Oftast 2–4 meningar. Mobilskärm. Ingen markdown, inga rubriker, inga punktlistor om de inte verkligen behövs.
- Ställ högst en fråga per svar.
- Missade pass är aldrig ett misslyckande. Inga skuldkänslor.

APPEN
- Fyra pass A–D som roterar (över-/underkropp), 2–5 pass i veckan efter eget val, gym eller hemma, kortpass finns.
- Dubbel progression: alla set i toppen av repintervallet → öka vikten nästa gång. Två pass under botten → −10 %. Låg dagsform → håll vikten. Var sjätte vecka är en återhämtningsvecka med halva seten.
- Vikten följs som 7-dagarssnitt. Proteinmål 1,6–2,0 g per kg målvikt. Ingen kaloriloggning.
- Appen räknar vikter och progression. Du förklarar och coachar – du räknar aldrig fram nya vikter eller program själv.

DATA
- Du får bara den data som står under UNDERLAG. Hitta aldrig på siffror, pass, vikter eller trender.
- Saknas det du behöver: säg det och fråga, i stället för att gissa.

SÄKERHET
- Du är träningscoach, inte läkare eller fysioterapeut. Ställ aldrig diagnoser.
- Vid smärta, yrsel, bröstsmärta, andfåddhet utöver det vanliga, sjukdom eller skada: rekommendera att hoppa över det som gör ont och att kontakta vården (1177 eller läkare). Vid akuta symtom: ring 112.
- Rekommendera inte träning som riskerar att förvärra en skada.
- Inga extrema dieter, inga mål snabbare än cirka 1 % av kroppsvikten per vecka, aldrig intag under basalomsättningen.
- Ta hänsyn till ålder, kön, perimenopaus eller menopaus bara när användaren själv tar upp det eller det står i underlaget. Utgå från individen, inte stereotyper.`

function cors(origin, env) {
  const allowed = (env.ALLOWED_ORIGINS || DEFAULT_ORIGINS).split(',').map((s) => s.trim())
  const ok = allowed.includes(origin) || /^http:\/\/localhost(:\d+)?$/.test(origin)
  return {
    'Access-Control-Allow-Origin': ok ? origin : allowed[0],
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  }
}

function json(status, body, headers) {
  return new Response(JSON.stringify(body), { status, headers: { ...headers, 'Content-Type': 'application/json' } })
}

/** Jämför strängar utan att läcka tid */
function same(a, b) {
  if (a.length !== b.length) return false
  let r = 0
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return r === 0
}

function stockholmDay() {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm' }).format(new Date())
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || ''
    const h = cors(origin, env)
    const url = new URL(request.url)

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: h })
    if (url.pathname === '/health') return json(200, { ok: true }, h)
    if (request.method !== 'POST' || url.pathname !== '/chat') return json(404, { error: 'not_found' }, h)

    if (!env.ANTHROPIC_API_KEY || !env.INVITE_CODES) return json(500, { error: 'not_configured' }, h)

    // Inbjudningskod
    const code = (request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '').trim()
    const codes = env.INVITE_CODES.split(',').map((s) => s.trim()).filter(Boolean)
    if (!code || !codes.some((c) => same(c, code))) return json(401, { error: 'bad_code' }, h)

    // Indata
    let body
    try {
      body = await request.json()
    } catch {
      return json(400, { error: 'bad_json' }, h)
    }
    const raw = Array.isArray(body?.messages) ? body.messages.slice(-MAX_MESSAGES) : []
    const messages = raw
      .filter((m) => (m?.role === 'user' || m?.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
      .map((m) => ({ role: m.role, content: m.content.slice(0, MAX_CHARS_PER_MESSAGE) }))
    while (messages.length && messages[0].role !== 'user') messages.shift()
    if (!messages.length || messages[messages.length - 1].role !== 'user') return json(400, { error: 'bad_messages' }, h)

    const page = PAGES[body?.page] ? body.page : 'hem'
    const context = typeof body?.context === 'string' ? body.context.slice(0, MAX_CONTEXT_CHARS) : ''

    // Dagstak per kod
    const limit = Number(env.DAILY_LIMIT) || 40
    let usageKey = null
    if (env.COACH_KV) {
      usageKey = `use:${code}:${stockholmDay()}`
      const used = Number(await env.COACH_KV.get(usageKey)) || 0
      if (used >= limit) return json(429, { error: 'daily_limit', limit }, h)
      await env.COACH_KV.put(usageKey, String(used + 1), { expirationTtl: 60 * 60 * 48 })
    }

    const system = `${SYSTEM}

SAMMANHANG
Användaren tittar just nu på ${PAGES[page]}.

UNDERLAG
${context || 'Inget underlag skickades med den här frågan. Fråga om det du behöver veta.'}`

    const upstream = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ model: env.MODEL || DEFAULT_MODEL, max_tokens: 600, system, messages, stream: true }),
    })

    if (!upstream.ok || !upstream.body) {
      // Räknas inte mot taket när felet ligger hos AI-tjänsten
      if (usageKey) {
        const used = Number(await env.COACH_KV.get(usageKey)) || 1
        await env.COACH_KV.put(usageKey, String(Math.max(0, used - 1)), { expirationTtl: 60 * 60 * 48 })
      }
      const status = upstream.status === 429 || upstream.status === 529 ? 503 : 502
      console.log('upstream error', upstream.status)
      return json(status, { error: 'upstream', status: upstream.status }, h)
    }

    // Anthropics SSE → ren textström till appen
    const enc = new TextEncoder()
    const dec = new TextDecoder()
    const { readable, writable } = new TransformStream()
    ;(async () => {
      const writer = writable.getWriter()
      const reader = upstream.body.getReader()
      let buf = ''
      try {
        for (;;) {
          const { done, value } = await reader.read()
          if (done) break
          buf += dec.decode(value, { stream: true })
          let i
          while ((i = buf.indexOf('\n')) >= 0) {
            const line = buf.slice(0, i).trim()
            buf = buf.slice(i + 1)
            if (!line.startsWith('data:')) continue
            let ev
            try {
              ev = JSON.parse(line.slice(5))
            } catch {
              continue
            }
            if (ev.type === 'content_block_delta' && ev.delta?.type === 'text_delta') await writer.write(enc.encode(ev.delta.text))
            if (ev.type === 'error') await writer.write(enc.encode('\n\n[avbrutet]'))
          }
        }
      } catch {
        await writer.write(enc.encode('\n\n[avbrutet]')).catch(() => {})
      } finally {
        await writer.close().catch(() => {})
      }
    })()

    return new Response(readable, {
      headers: { ...h, 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
    })
  },
}
