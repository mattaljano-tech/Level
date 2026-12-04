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

## Installera på telefonen

- **iPhone (Safari):** öppna adressen → dela-knappen → **Lägg till på hemskärmen**.
- **Android (Chrome):** öppna adressen → menyn ⋮ → **Installera app**.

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
