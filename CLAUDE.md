# Weight Tracker

Private, selbst gehostete Gewichts-App (Web und PWA) für den Inhaber und seine Familie, meist am Handy.
Leitlinie: **einfach, ruhig, am Handy nützlich.** Mit dem Inhaber Deutsch sprechen, per du.

Stack: TanStack Start/Router/Query, React 19, Tailwind 4, shadcn/ui, Prisma 7 mit PostgreSQL, Better Auth,
Garage (S3) für Fotos, Paraglide (en/de), Vitest, Playwright, Biome. Architektur, Datenmodell und Sicherheit: `README.md`.

## Befehle

| Zweck | Befehl |
| --- | --- |
| Datenbank und Fotospeicher starten | `npm run infra:up` |
| Entwicklung auf Port 3000 | `npm run dev` |
| Linter, Typen | `npm run check`, `npm run typecheck` |
| Unit-Tests, einzelne Datei | `npm run test:unit`, `npx vitest run --project unit <datei>` |
| DB-Tests (immer nur ein Lauf gleichzeitig) | `npm run test:db` |
| E2E | `npm run test:e2e` |
| Texte neu kompilieren | `npm run i18n:compile` |
| Produktions-Build | `npm run build` |
| Demo ohne Server: Port 3100, Build nach `dist-demo/`, Test | `npm run dev:demo`, `build:demo`, `test:demo` |

Vor einem Commit: `check`, `typecheck` und `test:unit`. Bei Serveränderungen auch `test:db`, bei Abläufen auch `test:e2e`.

## Regeln

- **Nur npm.** Zugangsdaten stehen in `.env.local`: nie ausgeben, nie committen.
- **Texte** immer in `messages/en.json` **und** `messages/de.json`, mit kleinem Diff, danach `i18n:compile`.
  Ungenutzte Schlüssel lassen einen Test fehlschlagen. `src/paraglide/`, `src/generated/` und `src/routeTree.gen.ts` nie von Hand ändern.
- **Code:** Tabs, JSDoc auf exportierten Funktionen, kein `any`, Tests neben der Datei.
- **Gewichte** intern immer in kg; lb nur bei Ein- und Ausgabe (`#/lib/units`). Datumswerte über `#/lib/dates`.
  Zahleneingaben mit Komma und Punkt über `#/lib/decimal-input`.
- **Serverfunktionen:** `requireUser()`, `.middleware([safeErrors])`, `.validator(zod)` und ein Eintrag in `src/lib/server-fns.auth.test.ts`.
  Dazu ein Gegenstück für die Demo in `src/demo/overrides/` unter demselben Pfad.
- **Fehler anzeigen:** `toSafeErrorMessage(error, fallback)`, nie `error.message` direkt.
- **Migrationen:** veröffentlichte nie ändern. Der letzte Zeitstempel ist `20270105000000`, neue müssen danach liegen.
- **Commits:** Conventional Commits auf einem Feature-Branch. Pushen, PR und `main` nur auf ausdrücklichen Wunsch.

## Gestaltung

- Freigegebener Look: neutraler Hintergrund, weiße Karten, Petrol als einziger Akzent. Nicht neu erfinden. Farben stehen in `src/styles.css`.
- Gelb bedeutet im Diagramm den 7-Tage-Durchschnitt, nicht für anderes verwenden.
- Bedienelemente am Handy mindestens 40 px hoch. Die Darstellung „ausgewählt“ steht zentral in `ui/toggle.tsx`, nicht überschreiben.
- Sichtbare Änderungen bei 390 und 320 px und am Desktop ansehen, hell und dunkel, mit deutschen Texten.
- Größere Designänderungen dem Inhaber vorher als Bild zeigen.

## Entscheidungen des Inhabers

- Körpermaße waren nie Teil der Idee: optional, standardmäßig aus, nicht weiter ausbauen.
- BMI, Serie und „Letzte Woche“ lassen sich in den Einstellungen ausblenden.
- Die Leiter „Kilo für Kilo“ wurde am 2027-01-02 abgelehnt.

## Stolperfallen

- `src/start.ts` schaltet TanStacks automatischen CSRF-Schutz ab. Die CSRF-Middleware dort muss bleiben.
- Ohne den Adapter in `src/lib/app-error-adapter.ts` verlieren Serverfehler ihren Code. Unit-Tests merken das nicht, nur ein echter Aufruf.
- Better Auth gibt HTTP-Fehler als `{ error }` zurück und wirft nur bei Netzwerkfehlern. Beides behandeln.
- Nach neuen Dateien wie `src/start.ts` oder Änderungen an `vite.config.ts` den Dev-Server neu starten.
- Build und Vitest nie gleichzeitig starten: Der Build schreibt `src/paraglide/` neu, dann fehlen den Tests die Texte (`virtual:paraglide/…`). Nach einem Build vor den Tests `npm run i18n:compile`.
- Das runde Symbol unten rechts ist das TanStack-Entwicklerwerkzeug und fehlt in Produktion.
- E2E-Tests erwarten Englisch (Browsersprache `en-US`) und legen Testkonten in der lokalen Datenbank an.

Audits, Pläne und Übergaben: `docs/product-review/`. Die neueste Übergabe zuerst lesen.
