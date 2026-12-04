# LEVEL

Tränings-PWA för viktnedgång med bibehållen muskelmassa. Överkropp/underkropp i fyra pass (A–D), dubbel progression, viktsnitt över 7 dagar och proteinmål. All data sparas lokalt på enheten – ingen backend.

**Live:** https://mattaljano-tech.github.io/Level/

## Teknik

- Vite + React + TypeScript
- vite-plugin-pwa (offline först, service worker, manifest)
- IndexedDB via Dexie – all data lokalt, export/import som JSON under Inställningar
- Ikoner: Phosphor (regular-vikt överallt)
- Typsnitt: Barlow Condensed (siffror) och Barlow (brödtext), självhostade via @fontsource

## Kom igång lokalt

```bash
npm install
npm run dev        # http://localhost:5173/Level/
npm run typecheck
npm run build
```

## Driftsättning

Varje push till `main` byggs och publiceras till GitHub Pages via `.github/workflows/deploy.yml`. Pull requests byggs och typkontrolleras men publiceras inte.

Base-path är exakt `/Level/` (stort L) i `vite.config.ts`, och samma värde används för manifestets `start_url`/`scope` och service workerns scope.

### Slå på GitHub Pages (en gång)

1. Öppna repot på GitHub → **Settings**.
2. Klicka på **Pages** i vänstermenyn.
3. Under **Build and deployment** → **Source**: välj **GitHub Actions**.
4. Kör om senaste körningen under fliken **Actions**, eller pusha till `main`.

## Offline och uppdateringar

Allt (kod, typsnitt, ikoner) cachas av service workern, så appen fungerar helt utan nät efter första öppningen. När en ny version publicerats visas en rad högst upp: **Uppdatera** laddar in den – appen laddas aldrig om av sig själv mitt i ett pass.

## Installera på telefonen

- **iPhone (Safari):** öppna adressen → dela-knappen → **Lägg till på hemskärmen**.
- **Android (Chrome):** öppna adressen → menyn ⋮ → **Installera app**.

## Spotify – koppla in din egen app

Appen visar låten som spelas och har knappar för föregående/nästa. Det kräver en egen app hos Spotify. Inget hemligt lagras: appen använder PKCE, och Client ID och token sparas bara på telefonen.

**Krav:** kontot som skapar appen måste ha **Spotify Premium** (gäller alla utvecklarappar sedan 2026). En app i utvecklingsläge kan ha högst fem användare.

1. Gå till **https://developer.spotify.com/dashboard** och logga in med ditt Spotify-konto.
2. Godkänn villkoren om du får frågan.
3. Klicka **Create app**.
4. Fyll i:
   - **App name:** `LEVEL`
   - **App description:** `Tränings-PWA – visar låten som spelas`
   - **Redirect URIs:** `https://mattaljano-tech.github.io/Level/` – klicka **Add**. Exakt så, med stort L och snedstreck på slutet.
   - **Which API/SDKs are you planning to use?** Bocka i **Web API**.
5. Godkänn villkoren och klicka **Save**.
6. Öppna appen i dashboarden → **Settings** och kopiera **Client ID**. Client secret behövs inte.
7. Om du får felet 403 när du kopplar: gå till **User Management** i appens inställningar och lägg till ditt namn och e-postadressen till ditt Spotify-konto.
8. I LEVEL: **Inställningar → Spotify**, klistra in Client ID och tryck **Koppla Spotify**. Godkänn hos Spotify så kommer du tillbaka till appen.

Kontrollera att Redirect URI under Inställningar → Spotify är exakt samma som i dashboarden. Knappen **Kopiera** kopierar den.

Är Spotify inte kopplat syns ingen spelare på startsidan.

## Struktur

```
src/
  styles/tokens.css   Designtokens – alla färger på ett ställe
  styles/base.css     Grundstil, reduced motion
  styles/app.css      Skal, navigation och komponenter
  components/         Nav och UI-komponenter
  screens/            Hem, Pass, Övningar, Analys, Inställningar, Designsystem
  settings.tsx        Tema och menyplacering
  router.ts           Hash-routing (#/pass, #/installningar/design)
  data/               Övningsbibliotek och programmet A–D med hemmavarianter
  db/                 Dexie-schema, export/import
  logic/              Programlogik, datum och statistik
  screens/Onboarding  Första start
public/icons/         Appikoner och ordmärket som SVG
```

## Designanteckningar

- Mörkt tema är standard (grafit `#111214`). En accentfärg (signalorange) för det viktigaste.
- iOS visar statusfältet genomskinligt med vit text. I ljust tema ligger ett grafitband bakom statusfältet så att klocka och batteri syns.
- Ordmärket ligger som vektor i `src/components/logo-path.ts` och följer textfärgen.
- Byte av färger: ändra `src/styles/tokens.css`, `theme_color`/`background_color` i `vite.config.ts` och ikonerna i `public/icons/`.
