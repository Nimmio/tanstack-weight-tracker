# Umsetzungsplan zum Audit Januar 2027

Grundlage: `04-audit-2027-01.md`. Umfang: B1–B10, B12, N1, N2. Keine Schema-Migration.
Vier Pakete laufen gleichzeitig **im selben Checkout**. Jede Datei gehört genau einem Paket.

## Regeln für alle Pakete

- Nur eigene Dateien ändern. Nicht committen, stashen oder Branches wechseln; das macht der Koordinator.
- `messages/*.json` und `src/paraglide/` nicht anfassen. Alle Schlüssel sind vor dem Start eingetragen.
- Test zuerst. JSDoc auf exportierten Funktionen, kein `any`, Gewichte in kg, Datumswerte über `#/lib/dates`.
- Während der Arbeit nur eigene Dateien prüfen: `npx vitest run --project unit <dateien>` und `npx biome check <dateien>`.
  Fehler im Gesamt-Typecheck können aus fremden, halbfertigen Dateien stammen.
- DB-Tests führt nur Paket B aus (gemeinsame Testdatenbank). e2e-Tests schreibt Paket A, ausführen tut sie der Koordinator.
- `src/lib/messages.test.ts` meldet unbenutzte Schlüssel, bis alle Pakete fertig sind. Das ist erwartet.

## Korrekturen am Audit

| Punkt | Befund im Code | Folge |
| --- | --- | --- |
| B4 | `cookie` in die Paraglide-Strategie aufzunehmen wäre falsch. Hinter `url` wird das Cookie nie gelesen, weil das englische Muster jede Adresse erfasst. Vor `url` leitet es `/de/...` auf Englisch um. In beiden Fällen schreibt schon der erste `getLocale()`-Aufruf im Browser ein Cookie, auch ohne Wahl (Widerspruch zu E1). | `vite.config.ts` bleibt unverändert. Cookie nur bei ausdrücklicher Wahl setzen, eigene Umleitung in `src/server.ts`. |
| B2 | Der Fehler sitzt auch im Schema: `updateWeightSchema` erlaubt kein `null`. Die Korrektur gehört in den Bearbeiten-Dialog (`WeightTable.tsx:432`), nicht in `WeightForm`. | `undefined` = behalten, `null` = löschen. Schnelleintrag bleibt damit unverändert richtig. |
| B3 | Ein reiner Wechsel auf `type="text"` würde in deutschen Browsern aus der Anzeige „80,7“ ein „80.7“ machen. | Vorbelegte Werte über `formatDecimalInput` ausgeben. |
| B8 | `calc.ts` (`isGainingGoal`) bestimmt die Richtung aus dem **Startgewicht**, nicht aus dem aktuellen Gewicht. | Hinweis vergleicht Ziel mit Start, ersatzweise mit dem aktuellen Gewicht. |
| B12 | Die ISO-Daten kommen aus `photo-labels.ts`, nicht aus `PhotoCompare.tsx`. | Beide Dateien bei Paket B. |

## Gemeinsame Schnittstelle: Zahlen-Parser

**Paket B legt `src/lib/decimal-input.ts` als allererstes an**, mit genau diesem Inhalt. C und D programmieren sofort dagegen.

```ts
import { getLocale } from "#/paraglide/runtime";

/**
 * Parses a decimal typed by the user. Accepts a comma or a dot as the decimal
 * separator and never returns NaN or Infinity.
 *
 * @param raw - The raw input value.
 * @returns A finite number, or null when the input is empty or invalid.
 */
export function parseDecimalInput(raw: string): number | null {
	const trimmed = raw.trim();
	if (!/^-?(?:\d+(?:[.,]\d*)?|[.,]\d+)$/.test(trimmed)) return null;
	const numeric = Number(trimmed.replace(",", "."));
	return Number.isFinite(numeric) ? numeric : null;
}

/**
 * Formats a number as an editable input value in the app language, without
 * grouping or forced decimals.
 *
 * @param value - The number to show.
 * @returns For example "80.7", or "80,7" in German.
 */
export function formatDecimalInput(value: number): string {
	const text = String(value);
	return getLocale() === "de" ? text.replace(".", ",") : text;
}
```

Verhalten: `80,7` und `80.7` → 80.7; `80,` → 80; `,5` → 0.5; `-1,5` → -1.5; leer, `abc`, `1,2,3`, `1.234,5` → `null`. Grenzen prüfen weiter die Zod-Schemas.

## Paket A – Mobile Navigation und Sprache (B1, B4)

**Ziel:** „+“ sitzt mobil in der Tab-Leiste. Eine gewählte Sprache gilt auch beim Öffnen von `/`.

**Dateien:** `src/components/`: `Header.tsx`, `Header.test.tsx`, `AddMenu.tsx`, `AddMenu.test.tsx`, `AccountMenu.tsx`, `AccountMenu.test.tsx`, `AuthPreferences.tsx`; `src/features/settings/components/AppearanceSection.tsx` und `.test.tsx`; `src/server.ts`; neu: `src/lib/locale-preference.ts`, `src/lib/locale-redirect.ts` (je mit Test); `e2e/navigation.spec.ts`, `e2e/language.spec.ts`.

**Schritte**

1. B1, `Header.tsx:22`: Hintergrund und `backdrop-blur-lg` vom `<header>` entfernen. Als erstes Kind `<div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-[var(--header-bg)] backdrop-blur-lg" />` einfügen. `sticky top-0 z-50` bleibt und bildet den Stapelkontext. `AddMenu.tsx` braucht voraussichtlich keine Änderung.
2. `locale-preference.ts`: `chooseLocale(locale: "en" | "de"): void` schreibt das Cookie mit `cookieName` und `cookieMaxAge` aus `#/paraglide/runtime` (`path=/; samesite=lax`, bei https zusätzlich `secure`) und ruft danach `setLocale(locale)` auf.
3. `setLocale` ersetzen in `AccountMenu.tsx:130`, `AuthPreferences.tsx:52`, `AppearanceSection.tsx:48`. In `AccountMenu` und `AppearanceSection` `updateLocale.mutate` **vor** `chooseLocale` aufrufen, weil der Sprachwechsel die Seite neu lädt.
4. `locale-redirect.ts`: `localeRedirectPath(request: Request): string | null`. Liefert `"/de" + pathname + search`, wenn alles zutrifft:
   - Methode GET oder HEAD, `Accept` enthält `text/html`
   - Cookie ist `de` (`emailLocaleFromCookie` aus `#/lib/email` verwenden)
   - Pfad ist nicht `/de` oder `/de/...`, nicht unter `/api`, `/_serverFn`, `/assets` und hat keine Dateiendung
5. `server.ts`: vor `paraglideMiddleware` prüfen und mit 307 antworten. `Location` **relativ** (hinter einem Proxy kann der Host in `request.url` falsch sein), dazu `Cache-Control: no-store` und `Vary: Cookie`.

**Tests**

- Unit Redirect: `/` → `/de/`, `/history?x=1` → `/de/history?x=1`; keine Umleitung bei Cookie `en`, ohne Cookie, bei `/de/...`, `/api/...`, `/_serverFn/...`, `/manifest.webmanifest`, POST, `Accept: application/json`.
- Unit `chooseLocale`: Cookie gesetzt, `setLocale` aufgerufen.
- e2e B1 bei 375 × 720: Knopf „Add“ vollständig im Bild, in der unteren Hälfte, Mitte innerhalb der Tab-Leiste; Menü öffnet sich.
- e2e B4: Deutsch wählen, `/login` öffnen → `/de/login`; zurück auf Englisch, `/login` öffnen → bleibt `/login`. Ein direkter Aufruf von `/de/history` ohne Wahl setzt kein Cookie.

**Akzeptanz:** Tests oben grün; die zwei bestehenden Sprachtests bleiben unverändert grün; `start_url` bleibt `/`.

**Risiken**

- Nicht auf `Sec-Fetch-Dest: document` prüfen: Der Header fehlt bei HTTP im Heimnetz, und der Service Worker reicht ihn nicht zuverlässig weiter. Deshalb `Accept`.
- Umleitungsschleife: `/de` und `/de/` dürfen nie umgeleitet werden.
- `persistLocaleFromRequest` wertet das Cookie als ausdrückliche Wahl für die E-Mail-Sprache. Das bleibt nur richtig, wenn ausschließlich `chooseLocale` es schreibt.

## Paket B – Formulare und Darstellung (B2, B3 ohne GoalForm, B12 Diagramm und Fotos)

**Ziel:** Notizen sind löschbar, Dezimalkomma funktioniert überall, deutsche Darstellung stimmt.

**Dateien:** neu `src/lib/decimal-input.ts` und `.test.ts`; `src/features/weights/`: `schemas.ts`, `schemas.test.ts`, `server/weights.repo.ts`, `server/weights.repo.db.test.ts`, `components/WeightForm.tsx`, `WeightForm.test.tsx`, `WeightTable.tsx`, `WeightTable.test.tsx`, `QuickAddWeight.tsx`, `QuickAddWeight.test.tsx`; `src/features/progress/components/WelcomeCard.tsx` und `.test.tsx`; `src/features/settings/components/HeightForm.tsx` und `.test.tsx`; `src/features/chart/components/WeightChartAxes.tsx`, `WeightChart.test.tsx`; `src/features/photos/components/photo-labels.ts`, `PhotoCompare.tsx`, `PhotoCompare.test.tsx`.

**Schritte**

1. `decimal-input.ts` anlegen (Inhalt oben), danach den Test.
2. B2: in `schemas.ts:51` für `updateWeightSchema` nach `...weightFields` `note: z.string().trim().max(500).nullish()` setzen. `createWeightSchema` bleibt. `updateWeightEntry` reicht `null` bereits richtig an Prisma weiter; nur JSDoc ergänzen (`undefined` behält, `null` löscht).
3. `WeightTable.tsx:432`: `note: entryValues.note ?? null` nach `...entryValues`. `QuickAddWeight.tsx:120` **nicht** umstellen; dort bleibt `undefined`.
4. B3: `WeightForm.tsx:192`, `WelcomeCard.tsx:93`, `HeightForm.tsx:109/126/140` auf `type="text"`; `step`, `min`, `max` und `onWheel` entfernen, `inputMode` behalten. Alle `Number(x.replace(...))` durch `parseDecimalInput` ersetzen (`WeightForm.tsx:104/116`, `WelcomeCard.tsx:42`, `HeightForm.tsx:71/77/78`).
5. Vorbelegung und +/−-Schritte über `formatDecimalInput` (`WeightForm.tsx:69/107`, `HeightForm.tsx:33/47/59`).
6. `HeightForm`: ungültiger Text zeigt `m.check_values()` statt als 0 zu zählen. Ist nur eines der Felder Fuß/Zoll leer, zählt es weiter als 0.
7. B12: `WeightChartAxes.tsx:41` `tickFormatter` mit `formatNumber(value, Number.isInteger(value) ? 0 : 1)`.
8. B12: `photoOptionLabel` nutzt `formatDate(takenOn, "medium")`, Winkel wie bisher. `PhotoCompare.tsx:302`: Auswahl auf `grid-cols-1 sm:grid-cols-2`. ISO-Erwartungen in `PhotoCompare.test.tsx:136–155` anpassen.

**Tests:** Parser-Tabelle inkl. Deutsch; `80,7` in Gewicht, Willkommenskarte, cm und Zoll; +/− nach Kommaeingabe; Bearbeiten mit geleerter Notiz sendet `null`; Schnelleintrag ohne Notiz an vorhandenem Tag sendet kein `null`; DB: `null` löscht, `undefined` behält, fremder Nutzer kann nichts ändern.

**Akzeptanz:** Notiz löschen und neu laden → leer. „Gewicht eintragen“ an vorhandenem Tag behält die Notiz. Kein `type="number"` mehr in den eigenen Dateien.

**Risiken:** Tests mit `toHaveValue(80.7)` erwarten bei Textfeldern jetzt `"80.7"`. „Rückgängig“ beim Löschen nutzt `create` und muss weiter `note ?? undefined` senden.

## Paket C – Ziele (B6, B7, B8, N2, B3 in GoalForm, B12 „Verbleibend“)

**Ziel:** Zielphasen bleiben im Verlauf, der Halte-Modus ist ruhig, ein Phasenwechsel ist jederzeit möglich.

**Dateien:** `src/features/goal/components/`: `GoalDialog.tsx`, `GoalDialog.test.tsx`, `GoalForm.tsx`, `GoalForm.test.tsx`; neu `src/features/goal/direction.ts` und `.test.ts`; `src/features/goal/server/goal.repo.db.test.ts` (nur schreiben, Koordinator führt aus); `src/features/dashboard/components/Dashboard.tsx` und `.test.tsx`; `src/features/progress/components/`: `StatsCards.tsx`, `StatsCards.test.tsx`, `StatCard.tsx`.

**Schritte**

1. B6, `Dashboard.tsx:155–172`: `useStartNewGoal` statt `useUpsertGoal`; Eingabe `{ targetWeightKg: weightKg, startWeightKg: weightKg, targetDate: null, type: "MAINTAIN", bandKg: null }` (Server setzt ±1 kg). `maintaining` aus `startNewGoal.isPending`.
2. B7, `StatsCards.tsx:263–270`: bei `MAINTAIN` und `reached` `m.goal_in_band()` statt `m.goal_reached()`. Zeile 335: Knöpfe nur, wenn `goal.type !== "MAINTAIN"`.
3. N2, `GoalDialog.tsx`: Zustand `phaseMode`, `const isNewPhase = startNew || phaseMode`; überall statt `startNew` verwenden. Bei vorhandenem Ziel und `!isNewPhase` Knopf `m.goal_new_phase()` (outline, sm) über dem Formular. `GoalForm` bekommt `key={isNewPhase ? "new" : "edit"}`, damit die Felder neu starten. Alle Wege zum Schließen (X, Abbrechen, Speichern) setzen `phaseMode` zurück.
4. B8, `direction.ts`: `suggestGoalType(type: GoalType, targetKg: number, referenceKg: number): "CUT" | "BULK" | null`. CUT mit Ziel über Referenz → `BULK`; BULK mit Ziel unter Referenz → `CUT`; sonst `null`. Referenz ist das eingegebene Startgewicht, sonst `currentWeightKg`.
5. `GoalForm.tsx`: Hinweis mit `role="status"` unter dem Zielfeld: `m.goal_direction_hint_bulk()` bzw. `_cut()` plus Knopf `m.goal_direction_switch({ type })`, der den Typ setzt. Speichern bleibt möglich.
6. B3, `GoalForm.tsx:219/236/260` auf `type="text"` ohne `step`; Parser in Zeile 103, 127, 137; Vorbelegung (69, 76, 82) mit `formatDecimalInput`. `target` kann jetzt `null` sein: Rate und Pflichtprüfung anpassen.
7. B12, `StatCard.tsx`: Innenabstand von `CardHeader` und `CardContent` auf `px-4 sm:px-6`, damit „Verbleibend“ bei 375 px nicht umbricht.

**Tests:** Halten ruft `startNewGoal` mit obigen Werten, `upsert` nicht; `Dashboard.test.tsx:103` braucht dafür einen prüfbaren Mock, die Fälle bei 491 und 626 umstellen; MAINTAIN im Band ohne Knöpfe; CUT erreicht weiter mit Knöpfen; Phase aus dem Dialog ruft `startNewGoal`, nach Schließen wieder Bearbeiten-Modus; Richtungstabelle; Hinweis sperrt Speichern nicht; `75,5` im Ziel; DB: altes Ziel bleibt `DONE` mit `endedAt`.

**Akzeptanz:** Nach „Aktuelles Gewicht halten“ stehen beide Phasen im Zielverlauf. Im Zielband gibt es keine Aufforderung mehr.

**Risiken:** Bis B `decimal-input.ts` angelegt hat, schlagen Importe kurz fehl. `openGoal(true)` aus `StatsCards` muss weiter direkt im Neu-Modus öffnen.

## Paket D – Körpermaße und CSV-Import (B5/N1, B9, B10)

**Ziel:** Messwerte sind einsehbar und löschbar, Überschreiben wird angekündigt. CSV-Kopf bestimmt die Einheit, deutsche Spalten funktionieren.

**Dateien:** alles unter `src/features/measurements/` (neu `components/MeasurementsList.tsx` und `.test.tsx`); `src/features/weights/import.ts`, `import.test.ts`, `components/ImportWeightsDialog.tsx`, `ImportWeightsDialog.test.tsx`.

**Schritte**

1. N1: `MeasurementsList` mit Props `entries`, `typeLabel`, `formatValue: (value: number) => string`. Überschrift `m.measurements_list_title()`, neueste zuerst, `max-h-64 overflow-y-auto`, Datum, Wert und Löschknopf (40 px) mit `m.measurement_delete_aria({ type, date })`.
2. Löschen über `useRemoveMeasurement`, danach Toast `m.measurement_deleted()` mit `m.undo()`, das den Wert über `useSaveMeasurement` wiederherstellt. Fehler: `m.measurement_delete_error()`.
3. B5, `MeasurementsCard.tsx:56`: vorhandenen Wert für Datum und Maß suchen; Hinweis `m.measurement_already_logged({ value })` im Stil von `WeightForm.tsx:255`. Liste unter dem Diagramm, nur wenn Werte vorhanden sind.
4. B12: `YAxis` bei Zeile 234 mit `tickFormatter` wie in Paket B, Schritt 7, Einheit beibehalten.
5. B10, `import.ts:156–161`: Kopf in eine Hilfsfunktion `readImportHeader(cells)` ziehen. Aliasse: `date|datum`, `weight|gewicht` mit optional `(kg)`/`(lb)`, `note|notiz`.
6. B9: `detectImportUnit(text: string): WeightUnit | null` exportieren, nutzt dieselbe Hilfsfunktion.
7. `ImportWeightsDialog.tsx:104`: nach dem Lesen erkannte Einheit setzen und `unitFromHeader` merken; Hinweis `m.import_unit_from_header()` unter der Auswahl. Manuelle Wahl gewinnt und blendet den Hinweis aus. Folgt eine Datei ohne Einheit, auf `defaultUnit` zurücksetzen, falls die alte Einheit aus einem Kopf kam.
8. Zuletzt: `parseMeasurementInput` durch `parseDecimalInput` ersetzen und die alte Datei samt Test löschen.

**Tests:** Liste sortiert und nach Maß gefiltert; Löschen ruft die richtige ID auf; Rückgängig speichert den alten Wert; Fehlerfall; Hinweis nur bei gleichem Tag **und** Maß; Zoll-Anzeige. Import: `Datum;Gewicht;Notiz`, `Gewicht (lb)`, `weight (lb)` bei Auswahl kg ergibt 190 lb = 86,18 kg, manuelle Umstellung, zweite Datei ohne Einheit.

**Akzeptanz:** Tippfehler lässt sich löschen. Ein lb-Export wird bei Profil kg richtig importiert. Der Export bleibt englisch.

**Risiken:** Der Mock in `MeasurementsCard.test.tsx:27` braucht `useRemoveMeasurement`. `parseWeightImportCsv` behält Signatur und Ergebnisform (wird auch von `weights.service.db.test.ts` genutzt).

## Übersetzungen (Koordinator, vor dem Start)

Alles einfache Texte ohne Pluralform. Nur `already_logged` besteht schon; geändert wird dort nur Deutsch.

| Schlüssel | Englisch | Deutsch | Paket |
| --- | --- | --- | --- |
| `already_logged` | You already logged {weight} on this date. Saving will replace it. *(unverändert)* | Du hast an diesem Datum bereits {weight} eingetragen. Speichern ersetzt den Eintrag. | – |
| `goal_in_band` | Within target band | Im Zielband | C |
| `goal_new_phase` | Start a new phase | Neue Phase beginnen | C |
| `goal_direction_hint_bulk` | This target is above your starting weight. | Dieses Ziel liegt über deinem Ausgangsgewicht. | C |
| `goal_direction_hint_cut` | This target is below your starting weight. | Dieses Ziel liegt unter deinem Ausgangsgewicht. | C |
| `goal_direction_switch` | Switch to "{type}" | Zu „{type}“ wechseln | C |
| `measurements_list_title` | Recorded values | Erfasste Werte | D |
| `measurement_already_logged` | You already saved {value} on this date. Saving will replace it. | An diesem Datum ist bereits {value} gespeichert. Speichern ersetzt den Wert. | D |
| `measurement_delete_aria` | Delete {type} from {date} | {type} vom {date} löschen | D |
| `measurement_deleted` | Measurement deleted | Messung gelöscht | D |
| `measurement_delete_error` | Unable to delete measurement | Messung konnte nicht gelöscht werden | D |
| `import_unit_from_header` | Unit taken from the column header. You can change it. | Einheit aus der Kopfzeile übernommen. Du kannst sie ändern. | D |

## Integration und Prüfung

1. **Vorher:** Schlüssel in beide Dateien eintragen, `npm run i18n:compile`, committen. Dann alle vier Pakete starten.
2. **Nachher:** Mit `git status` prüfen, dass nur zugewiesene Dateien geändert sind.
3. `npm run check`, `npm run typecheck`, `npm run test:unit`, dann `npm run test:db`.
4. Je Paket committen, B zuerst (gemeinsamer Parser), danach C, D, A. Innerhalb eines Pakets möglichst ein Commit pro Audit-Punkt.
5. `npm run test:e2e`, mindestens `navigation`, `language`, `units`, `photos`, `a11y`, `pwa`. Danach `npm run build`.
6. Kurz im Browser bei 375 px auf Deutsch: „+“, Notiz löschen, `80,7`, Halten, Messwert löschen, `/` öffnen.

## Wenn die Zeit knapp wird

Streichen in dieser Reihenfolge, jeweils mit den zugehörigen Schlüsseln, weil `messages.test.ts` unbenutzte Schlüssel ablehnt:

1. B12 Darstellung (Achsen, Fotoauswahl, `StatCard`); die Textkorrektur bleibt
2. Paket D, Schritt 8 (alten Parser ersetzen)
3. B8 Hinweis zur Zielrichtung
4. B10, dann B9
5. N2

Nicht streichen: B1–B7 und N1. Halbfertiges zurücknehmen statt einbauen.

## Später (nicht geplant)

B11, B13, B14, N3, N4, N5, N6. N7 bleibt zurückgestellt.

## Umsetzungsstand (2027-01-01)

Alle geplanten Punkte sind umgesetzt: B1–B10, B12, N1, N2. Zusätzlich aus „Later“:

- **B11** maßstäbliche Zeitachse im Gewichtsdiagramm
- **B13** Trend und Zieldatum beziehen sich auf heute
- **N5** CSV-Import kann vorhandene Tage überspringen oder ersetzen

Bei der Browserprüfung gefunden und behoben: Die Knopfleiste im mobilen Bearbeiten-Dialog lag über dem Foto-Feld, und lange Knöpfe im Zieldialog sprengten die Breite.

**Geprüft:** Biome, Typecheck, 914 Unit-Tests, 161 DB-Tests, Produktions-Build, Kernabläufe im Browser (Deutsch, 375 px).
**Nicht ausgeführt:** Playwright-Tests, auch die neuen in `e2e/navigation.spec.ts` und `e2e/language.spec.ts` (kein Chromium installiert).

**Offen:** B14, N3, N4, N6.
