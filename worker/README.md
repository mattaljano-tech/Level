# Coach-workern

En liten server hos Cloudflare som står mellan LEVEL och Claude. Den håller API-nyckeln hemlig, släpper bara in de som har en kod och sätter ett tak per dag. Den sparar ingenting av det som skrivs.

Allt görs i webbläsaren, ingen installation behövs. Räkna med cirka 15 minuter.

## 1. Skapa en API-nyckel hos Anthropic

1. Gå till **https://console.anthropic.com** och logga in eller skapa ett konto.
2. **Billing**: lägg in ett kort och fyll på en liten summa, till exempel 5–10 dollar. Under **Limits** kan du sätta en månadsgräns.
3. **API Keys** → **Create Key** → döp den till `LEVEL coach` → kopiera nyckeln (börjar med `sk-ant-`). Den visas bara en gång.

## 2. Skapa workern hos Cloudflare

1. Logga in på **https://dash.cloudflare.com**.
2. **Workers & Pages** → **Create** → **Create Worker** (Hello World).
3. Döp den till `level-coach` → **Deploy**.
4. **Edit code**: ta bort allt i `worker.js`, klistra in hela innehållet i `coach-worker.js` från det här repot → **Deploy**.
5. Kopiera adressen högst upp, till exempel `https://level-coach.dittnamn.workers.dev`.

## 3. Lägg in nyckel och koder

I workern: **Settings** → **Variables and Secrets** → **Add**:

| Typ | Namn | Värde |
|---|---|---|
| Secret | `ANTHROPIC_API_KEY` | nyckeln från steg 1 |
| Secret | `INVITE_CODES` | två egna koder med komma emellan, t.ex. `mathias-7k2q,sambo-p94x` |

Valfritt: `DAILY_LIMIT` (text, standard 40 frågor per kod och dygn) och `MODEL` (standard `claude-sonnet-5-5`; `claude-haiku-5-5` är billigare).

## 4. Dagstaket (rekommenderas)

1. **Storage & Databases** → **KV** → **Create** → döp till `level-coach-kv`.
2. Tillbaka i workern: **Settings** → **Bindings** → **Add** → **KV namespace** → variabelnamn `COACH_KV`, välj `level-coach-kv` → **Save**.

## 5. Testa

Öppna `https://level-coach.dittnamn.workers.dev/health` – det ska stå `{"ok":true}`.

## 6. I appen

**Inställningar → Coach**: klistra in adressen och din kod, och bocka i **Slå på AI-chatten**. Din sambo gör samma sak på sin telefon med sin kod.

## Om något strular

- **"Koden godtogs inte"**: koden i appen måste stå exakt som i `INVITE_CODES`.
- **"Något gick fel hos coachen"**: kontrollera att `ANTHROPIC_API_KEY` är rätt och att det finns pengar på kontot hos Anthropic.
- Byter du adress för appen (t.ex. till Cloudflare Pages) lägger du till den nya adressen i `ALLOWED_ORIGINS`.
