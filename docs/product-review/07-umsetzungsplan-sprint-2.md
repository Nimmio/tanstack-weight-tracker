# Umsetzungsplan Sprint 2 – Januar 2027
Grundlage: `06-audit-sprint-2.md`, Stand 868174f, Branch `feat/sprint-2027-01-b`. E6–E10 gelten mit dem empfohlenen Standard.
Entscheidung des Inhabers vom 2027-01-02: **D1 Skalen-Karte** und **D2 Skalenband** werden gebaut. **D3 „Kilo für Kilo“ ist nicht im Umfang.** N3 und N4 folgen frühestens im nächsten Sprint. **Keine Migration nötig.**

## Ablauf
Neun Pakete in drei Wellen, höchstens drei Entwickler gleichzeitig im selben Checkout.

| Welle | Pakete |
| --- | --- |
| 0 | Koordinator: gemeinsame Hilfsfunktion, Texte für Welle 1 |
| 1 | **A** Gewichtsdialog (N8, U3, U5, B17, B19, Papierkorb aus U9) · **B** Fehler und Passwort (B15, B16, E10) · **C** Skalen-Karte (D1 = U1, N6, Datum aus B18, Begrüßung aus U9) |
| 2 | **D** Skalenband (D2) · **E** Diagramm (B18, B21, B22, U8) · **F** Tippflächen und Auswahl (U2, U4) |
| 3 | **G** Ziel (N10, B24) · **H** Einstellungen (U6, B20) · **I** Sprache und Texte (N9, B23, U7) |

Eine Datei darf in mehreren Wellen vorkommen, aber nie in zwei Paketen derselben Welle. Die nächste Welle startet erst, wenn die vorige geprüft und committet ist.

## Regeln für alle Pakete
- Nur eigene Dateien ändern. Nicht committen, stashen oder Branches wechseln; das macht der Koordinator.
- `messages/*.json` und `src/paraglide/` nicht anfassen. Fehlt ein Text, melden.
- Test zuerst. JSDoc auf exportierten Funktionen, kein `any`, Gewichte in kg, Datumswerte über `#/lib/dates`.
- Nur eigene Dateien prüfen: `npx vitest run --project unit <dateien>` und `npx biome check <dateien>`. Fehler im Gesamt-Typecheck können aus fremden, halbfertigen Dateien stammen.
- DB-Tests führt nur **ein** Paket je Welle aus: B in Welle 1, G in Welle 3. e2e-Tests schreibt das Paket, ausführen tut sie der Koordinator.
- **Pflichtlektüre für A, C, D, E, F, H:** `/home/bewi/.config/Claude/local-agent-mode-sessions/2688038f-e0f3-49fb-8633-81f40f4682bf/ef1a2d0f-5c72-81d0-8000-094b00194d12/rpm/plugin_011XJXyLY2skJXTKdTJcsNBn/skills/frontend-design/SKILL.md`. Der freigegebene Look bleibt: neutraler Hintergrund, Petrol als einziger Akzent, vorhandene Schriften.
- UI-Pakete prüfen hell und dunkel bei 320, 390 und 1280 px, auf Deutsch.

## Korrekturen am Audit
| Punkt | Befund im Code | Folge |
| --- | --- | --- |
| B15 | Ursache stimmt. Nachgestellt mit den installierten Paketen: Ohne Adapter kommt `name: "Error"`, `code: undefined` an, mit Adapter ein echter `AppError`. Neu: Auch der allgemeine Servertext ist im Browser immer englisch, weil `/_serverFn/…` keinen Sprachpräfix hat. | Serialisierungs-Adapter, und der Browser zeigt nie einen unbekannten Servertext. |
| B15 | Einfach `src/start.ts` anzulegen **schaltet den CSRF-Schutz ab**: TanStack setzt ihn nur automatisch, solange es keine Start-Instanz gibt (`createStartHandler.ts:704`). | `createCsrfMiddleware` ausdrücklich eintragen und testen. |
| B16 | `ResetPasswordForm.tsx:79` zeigt bei jedem Fehler „Der Link ist ungültig oder abgelaufen“. | Nach der Korrektur auch dort die richtige Meldung zeigen. |
| B19 | Mehr Stellen: auch `WeightForm`, `GoalForm`, `ChangePasswordForm`, `ChangeEmailForm`, beide Foto-Meldungen und `ErrorFallback` zeigen Rohtext. | Alle umstellen (A, B, G). |
| B20 | Vermutung passt zum Code: Die Standard-Wiederholungen nach 1, 2 und 4 Sekunden ergeben genau die gemessenen 7 Sekunden (nicht erneut ausgelöst). | Nur bei fremden Sitzungen neu laden. |
| B24 | Immer das aktuelle Gewicht vorzuschlagen wäre falsch: Beim Bearbeiten eines Ziels **ohne** Startgewicht würde Speichern den Fortschritt auf null setzen. | Nur neue Ziele ändern, beim Bearbeiten bleibt der älteste Eintrag. |
| U2 | Foto-Filter und Blickwinkel sind schon 40 px hoch (`min-h-10`). | Nur Schließen, Zeitraum, Zieltyp und kleine Knöpfe ändern. |
| U4 | `toggle.tsx` allein genügt nicht: Fünf Dateien überschreiben die Auswahl mit vollem Petrol. | Überschreibungen entfernen (F). |
| U7 | „Einstellungen“ ist in der Tab-Leiste 75 px breit, Platz sind bei 390 px etwa 71 px. | „Optionen“ bleibt in der Tab-Leiste. |
| U9 | `e2e/helpers.ts:119` sucht nach der Überschrift `/progress/`. Die kürzere Begrüßung bricht sonst den gemeinsamen e2e-Helfer. | Helfer in Paket C anpassen. |
| U8 | Der Rahmen nach dem Antippen ist im Screenshot die Zeichenfläche, nicht das ganze SVG; dessen Umriss ist schon aus. | Ursache erst im Browser bestimmen. |

## Welle 0 – Koordinator
Texte für Welle 1 eintragen und `src/lib/nice-step.ts` mit Test anlegen (genutzt von C und E):

```ts
/** Smallest round axis step (1, 2 or 5 times a power of ten) that fits, or 1 for an empty span. */
export function niceStep(span: number, maxIntervals: number): number {
	if (!(span > 0) || !(maxIntervals > 0)) return 1;
	const raw = span / maxIntervals;
	const power = 10 ** Math.floor(Math.log10(raw));
	const factor = [1, 2, 5].find((item) => item * power >= raw * (1 - 1e-9));
	return (factor ?? 10) * power;
}
```

Test: (10, 5) → 2; (40, 5) → 10; (88, 5) → 20; (3, 5) → 1; (0, 5) → 1.

## Paket A – Gewichtsdialog (Welle 1)
**Ziel:** Tippfehler fallen vor dem Speichern auf. Ersetzen braucht einen Schritt, Foto und Notiz stören nicht, Verbindungsfehler sind verständlich.

**Dateien:** neu `src/features/weights/plausibility.ts` und `.test.ts`; in `src/features/weights/components/`: `WeightForm`, `QuickAddWeight`, `WeightTable`, `ImportWeightsDialog` (je `.tsx` und `.test.tsx`).

```ts
export type UnusualWeight = { date: string; weightKg: number; diffKg: number };
/** Nearest entry when the new weight is implausibly far from it, else null. */
export function findUnusualWeight(candidate: WeightPoint, entries: readonly WeightPoint[]): UnusualWeight | null;
/** Import rows that look unusual next to the imported and stored entries. */
export function findUnusualRows(rows: readonly WeightPoint[], existing: readonly WeightPoint[]): WeightPoint[];
```

`WeightPoint` kommt aus `#/features/progress/calc`.

**Schritte**
1. **N8-Regel:** Grenze = `min(10, 3 + 0,3 × (Tage Abstand − 1))` kg, Warnung nur bei Überschreiten. Verglichen wird mit dem zeitlich nächsten Eintrag, bei gleichem Abstand mit dem, der näher am neuen Wert liegt. Einträge am selben Tag zählen nicht, sonst warnt die Korrektur eines Tippfehlers. Ohne Vergleichseintrag `null`. Für den Import einmal sortieren und Nachbarn vergleichen, nicht jede Zeile gegen alle (bis 5.000 Zeilen).
2. **Im Formular:** neue Prop `comparisonEntries?: WeightPoint[]`. Geprüft wird beim Absenden, nicht beim Tippen. Der erste Versuch zeigt `m.weight_unusual(…)` mit `role="alert"` am Gewichtsfeld und speichert nicht. Der Knopf heißt dann „Trotzdem speichern“, der zweite Versuch speichert. Ändern sich Gewicht oder Datum, beginnt die Prüfung neu.
3. **Bearbeiten:** `WeightTable` bekommt nur die sichtbaren Zeilen, deshalb dort `useWeights()` nutzen und den eigenen Eintrag auslassen. Nur warnen, wenn Gewicht oder Datum geändert wurde. `existingEntries` dort **nicht** setzen: Bearbeiten ersetzt keinen anderen Tag, der Server lehnt das ab.
4. **U3:** `AlertDialog` samt Zuständen aus `QuickAddWeight` entfernen; bei vorhandenem Tag direkt `updateWeight`. Notiz weiter weglassen, wenn leer (`undefined` behält sie). Knopf: Warnung → „Trotzdem speichern“, sonst vorhandener Tag → „Eintrag ersetzen“, sonst „Gewicht speichern“. Der Hinweis `already_logged` bleibt.
5. Meldet der Server `CONFLICT` (Eintrag kam von einem anderen Gerät), Gewichtsliste neu laden. Dann erscheinen Hinweis und „Eintrag ersetzen“.
6. **U5:** zwei gleich breite Knöpfe „Foto“ und „Notiz“ mit `aria-expanded`. Antippen ersetzt den Knopf durch den Bereich und setzt den Fokus hinein. Vorhandene Notiz ist beim Bearbeiten offen. „Notiz ausblenden“ entfällt (bisher wurde ausgeblendeter Text trotzdem gespeichert).
7. **B17:** neue Prop `isPaused`, gespeist aus `createWeight.isPaused || updateWeight.isPaused`. Dann `m.offline_pending()` mit `role="status"`, und „Abbrechen“ heißt „Schließen“, weil der Eintrag trotzdem gesendet wird.
8. **B19:** überall `toSafeErrorMessage(error, fallback)` aus Paket B. Foto-Meldungen: `safeErrorReason(error)`; ist sie `null`, den Text ohne Grund nehmen.
9. **Import:** über der Vorschau `m.import_unusual(…)` mit Anzahl und erstem Datum. Import bleibt möglich.
10. **U9:** Papierkörbe in `WeightTable` in `text-muted-foreground`, Rot nur bei Hover und Fokus.

**Tests zuerst:** Regeltabelle (28,6 zu 82,6 warnt; genau 3,0 kg nicht; 30 Tage Abstand → 10 kg; gleicher Tag; Gleichstand; leer); zwei Versuche bis zum Speichern; Wertänderung setzt zurück; lb; Notiz eines alten Ausreißers ändern warnt nicht; Ersetzen mit einem Klick und ohne `note`; pausiert zeigt Hinweis; `TypeError("Failed to fetch")` erscheint nicht als Text; 5.000 Importzeilen unter 200 ms. Der Test „asks before replacing“ und der Fokus-Test des alten Dialogs entfallen.

**Akzeptanz:** 28,6 statt 82,6 wird nie ohne Rückfrage gespeichert. Bei 390 × 844 px sind Datum, Foto, Notiz und Speichern ohne Scrollen sichtbar.

**Risiken:** `WeightTable.test.tsx` braucht `useWeights` im Mock. Bis B `safeErrorReason` angelegt hat, schlagen Importe kurz fehl.

## Paket B – Fehler und Passwort (Welle 1)
**Ziel:** Bekannte Fehler kommen verständlich und in der App-Sprache an. Geleakte Passwörter werden überall abgelehnt.

**Dateien:** neu `src/start.ts`, `src/lib/app-error-adapter.ts` und `.test.ts`; `src/lib/`: `safe-errors.ts`, `safe-errors.test.ts`, `errors.ts`, `errors.test.ts`, `validation.ts`, `validation.test.ts`, `auth.ts`, `auth.db.test.ts`; neu `src/lib/password-check.ts` und `.test.ts`; `src/components/ErrorFallback.tsx` und `.test.tsx`; `src/features/auth/components/`: `ChangePasswordForm`, `ChangeEmailForm`, `ResetPasswordForm` (je mit Test); `e2e/account.spec.ts`; `src/routeTree.gen.ts` (nur die automatische Änderung).

**So überleben Fehler die Servergrenze** (geprüft: react-start 1.170.0, start-client-core 1.170.39, start-server-core 1.169.45, router-core 1.171.39):

- Der Server serialisiert `{ error }` mit seroval. Das eingebaute `ShallowErrorPlugin` behält nur `message`.
- Eigene Adapter aus `createStart` stehen in `getSerovalPlugins` **vor** diesem Plugin und gewinnen. Server und Browser lesen dieselbe `src/start.ts`; der Router nutzt die Adapter auch beim SSR.

```ts
// src/lib/app-error-adapter.ts
export const appErrorAdapter = createSerializationAdapter({
	key: "AppError",
	test: (value: unknown): value is AppError => isAppError(value),
	toSerializable: (error) => ({ message: error.message, code: error.code }),
	fromSerializable: ({ message, code }) => new AppError(message, code),
});
// src/start.ts
const csrfMiddleware = createCsrfMiddleware({ filter: (ctx) => ctx.handlerType === "serverFn" });
export const startInstance = createStart(() => ({
	serializationAdapters: [appErrorAdapter],
	requestMiddleware: [csrfMiddleware],
}));
```

`createSerializationAdapter` kommt aus `@tanstack/react-router`, der Rest aus `@tanstack/react-start`. Der Filter entspricht dem bisherigen Standard. `src/start.ts` landet im Browser-Bundle: nichts Serverseitiges importieren.

**Schritte**
1. **Zuerst** die Schnittstelle in `safe-errors.ts`, weil A sie braucht:
   `safeErrorReason(error: unknown, unit?: WeightUnit): string | null` und `toSafeErrorMessage(error, fallback, unit?)` = `safeErrorReason(…) ?? fallback`.
   Reihenfolge: Netzwerkfehler (`TypeError` mit „Failed to fetch“, „NetworkError…“ oder „Load failed“) → `auth_error_network`; Code `TOO_MANY_REQUESTS` → `auth_error_too_many_requests`; bekannter `AppError`-Text → Übersetzung; sonst `null`.
2. `validation.ts`: `localizeKnownMessage(message, unit?): string | null` herauslösen; `localizeValidationMessage` bleibt `… ?? message`. Ergänzen: „Entry limit reached“, „An entry for this date already exists“, „Storage limit reached“, „Too many uploads in progress…“, „Unauthorized“ (Schlüssel unten), „Unsupported image type“ → `photo_invalid_type`. „Not found“, „Invalid cursor“ und „Invalid upload“ bleiben unbekannt und führen zum Ersatztext der Aufrufstelle.
3. Adapter und `src/start.ts` anlegen. Kommentar in `safeErrors` berichtigen: Der Servertext ist nur ein Notnagel.
4. `ChangePasswordForm.tsx:89`, `ChangeEmailForm.tsx:83` und `ErrorFallback.tsx:28` auf die neuen Funktionen umstellen.
5. **B16:** `passwordToCheck(path: string | undefined, body: unknown): string | null` in `password-check.ts`: `password` bei `/sign-up/email`, `newPassword` bei `/change-password` und `/reset-password`. `guardAuthRequests` nutzt sie. Bei einem Ausfall des Dienstes wird weiter erlaubt.
6. `ResetPasswordForm`: Code `PASSWORD_COMPROMISED` → `m.password_compromised()`, der Link bleibt benutzbar.
7. **E10:** `revokeOtherSessions` startet mit `true`, auch nach dem Speichern.

**Tests zuerst:** Adapter hin und zurück, einfacher `Error` wird nicht erfasst; Netzwerkfehler aller drei Browser; unbekannter `AppError` → Ersatztext (der bestehende Test „passes through other AppError messages“ kehrt sich um); drei Passwortpfade; Datenleck beim Zurücksetzen. **e2e:** Konto löschen mit falschem Passwort zeigt „Invalid password“; POST an `/_serverFn/x` mit `Sec-Fetch-Site: cross-site` ergibt 403. Der Schalter in `account.spec.ts:20` ist jetzt schon an, der Klick entfällt.

**Akzeptanz:** Auf `/de` zeigt ein falsches Passwort „Ungültiges Passwort“. Die Konsole warnt nicht wegen fehlendem CSRF-Schutz. `photo-not-found.ts` funktioniert ohne Änderung wieder.

## Paket C – Skalen-Karte D1 (Welle 1)
**Ziel:** Eine Karte beantwortet „Wo stehe ich?“. Das Diagramm folgt direkt danach. Löst U1.

**Dateien:** neu `src/features/progress/goal-scale.ts` und `.test.ts`; neu in `src/features/progress/components/`: `HeroCard.tsx`, `GoalScale.tsx`, `SecondaryStats.tsx` (je mit Test); gelöscht: `StatsCards.tsx`, `StatsCards.test.tsx` (Testfälle übernehmen); `StatCard.tsx`; `src/features/dashboard/components/`: `Dashboard.tsx`, `Dashboard.test.tsx`, `DashboardSkeleton.tsx`; `e2e/helpers.ts`.
**Vorlagen:** `vergleich-uebersicht.png`, `m-desktop.png` in `/tmp/claude-1000/s/161869630321/scratchpad/skillmock/`. Bei Widerspruch gilt dieser Text. Die Kilo-Leiter darin entfällt.

```ts
export type GoalScaleModel = {
	min: number; max: number; current: number; goal: number; // display units
	start: number | null;
	covered: { from: number; to: number } | null;
	band: { from: number; to: number } | null;
	ticks: Array<{ value: number; major: boolean }>;
};
export function buildGoalScale(currentKg: number, goal: GoalLike, unit: WeightUnit): GoalScaleModel;
/** Position on the scale from 0 to 100. */
export function scalePercent(model: GoalScaleModel, value: number): number;
```

**Aufbau**
1. Reihenfolge im DOM und mobil: Karte, Diagramm, dann Trend und Serie nebeneinander, BMI darunter in voller Breite. Ab `lg`: Karte über 3 Spalten, Trend/Serie/BMI gestapelt in Spalte 4, Diagramm darunter in voller Breite (Grid-Platzierung, DOM bleibt). Ist nur ein Zusatzwert sichtbar, füllt er die Breite.
2. Karteninhalt: Gewicht (einziges großes Element), Änderung zum letzten Eintrag, „7-Tage-Durchschnitt 82,5 kg“ (N6, letzter Wert aus `movingAverage`, sonst weglassen), Skala, ein Satz, Zieldatum falls gesetzt. Ist der letzte Eintrag älter als 7 Tage, zusätzlich „Stand: 1. Jan. 2027“.
3. Trend: Wert „-0,3“ groß, „kg/Woche“ klein über die Prop `unit`. In einem Stück wäre er 169 px breit und passt nicht in die halbe Karte.
4. Begrüßung nur noch „Hallo {Name}“; `e2e/helpers.ts:119` sucht danach `/^Hi /`.

**Skala**
- Kleinere Werte stehen immer links. Beim Abnehmen ist das Ziel links, beim Zunehmen rechts.
- Ganze Striche: `niceStep(Spanne, 5)`. Kleine Striche: ein Fünftel davon, bei Schritten mit 2 ein Viertel, nie unter 0,1. Alles in der Anzeigeeinheit, also runde lb-Werte. 40 kg Spanne ergibt 10er- und 2er-Striche.
- Ziel und Start zeigen ihren genauen Wert. Strichzahlen, die näher als 12 % an diesen Beschriftungen liegen, entfallen.
- **Zielmarke:** Strich mit kleiner Fahne in `--foreground`. Kein Bernstein: nur 2,56:1 auf Weiß, und im Diagramm steht die Farbe für den Durchschnitt. Nadel in `--primary` (6,4:1 hell, 10,3:1 dunkel). Die getönte Strecke ist nur Ergänzung, der Satz nennt dasselbe.
- SVG mit Prozent-Koordinaten, ohne Breitenmessung und ohne Animation.
- **Zugänglich:** `role="img"` mit `m.scale_aria…`. Die Skala ist nicht bedienbar und bekommt deshalb keinen Tab-Stopp; Gewicht, Rest und Prognose stehen zusätzlich als Text da.

**Zustände**

| Fall | Skala | Satz und Knöpfe |
| --- | --- | --- |
| Ziel lädt / Fehler | keine | „Wird geladen“ bzw. „Nicht verfügbar“ |
| Kein Ziel | keine | `set_goal_prompt` und Knopf „Ziel setzen“ |
| Abnehmen, Zunehmen | Ziel bis Start, Strecke getönt | „6,3 kg geschafft, noch 3,7 kg.“ plus Prognose |
| Start fehlt | ältester Eintrag als Start, wie bisher | wie oben |
| Start gleich Ziel | Ziel bis Gewicht, kein Start, keine Tönung | „Noch 3,7 kg bis zum Ziel.“ |
| Hinter dem Start | bis zum Gewicht verlängert, keine Tönung | „0,8 kg über dem Startgewicht, noch 10,8 kg.“ (Zunehmen: „unter“) |
| Ziel erreicht oder überschritten | bis zum Gewicht verlängert, Strecke bis zum Ziel | „Ziel erreicht 🎉“, Knöpfe „Neues Ziel setzen“ und „Aktuelles Gewicht halten“ (Sperre beim Speichern bleibt) |
| Halten | Ziel ± doppeltes Band, mindestens bis zum Gewicht; Band getönt, kein Start | „Im Zielband“ oder „0,4 kg über/unter dem Zielband.“, keine Knöpfe |

- Prognose nur aus `estimatedGoalDate`. Liegt sie mehr als 365 Tage entfernt, kein Datum, sondern „Bei diesem Tempo dauert es länger als ein Jahr.“ Kein Trend oder falsche Richtung: kein Prognosesatz. Bei „Halten“ nie.
- Die Spanne ist nie null, mindestens 1 Einheit.

**Tests zuerst:** jede Tabellenzeile als Modell- und als Anzeigetest; 40 kg und 88 lb mit höchstens 6 großen Strichen; `scalePercent` bleibt in 0–100; „/Woche“ vorhanden; BMI, Serie oder beide aus; Datum ab Tag 8; Reihenfolge Karte vor Diagramm vor Trend; die bisherigen Fälle zu Zeitumstellung, Pause und flachem Trend.

**Akzeptanz:** Bei 390 px beginnt das Diagramm ohne Starthinweise spätestens bei 620 px (vorher 1.158). Bei 320 px überlappt keine Beschriftung. Kein Layoutsprung beim Laden.

**Risiken:** `Dashboard.test.tsx:141` mockt `StatsCards` und muss auf die neuen Komponenten umgestellt werden.

## Paket D – Skalenband D2 (Welle 2)
**Ziel:** Das Gewicht lässt sich durch Ziehen einstellen. Tippen und +/− bleiben vollwertig.

**Dateien:** neu `src/features/weights/tape.ts` und `.test.ts`; neu `src/features/weights/components/WeightTape.tsx` und `.test.tsx`; `WeightForm.tsx`, `WeightForm.test.tsx`. Vorlage: `vergleich-eintragen.png`.

```ts
export const TAPE_STEP_PX = 10; // one 0.1 step
export function tapeBounds(unit: WeightUnit): { min: number; max: number };
/** Dragging right moves the tape right and lowers the value. */
export function tapeValueAfterDrag(startValue: number, deltaX: number, bounds: { min: number; max: number }): number;
export function tapeTicks(value: number, radius?: number): Array<{ value: number; offsetPx: number; kind: "major" | "half" | "minor" }>;
type WeightTapeProps = { value: number; unit: WeightUnit; disabled?: boolean; onChange: (value: number) => void };
```

**Schritte**
1. Rechnen in ganzen Zehnteln, damit keine Rundungsfehler entstehen. Grenzen aus `MIN_/MAX_WEIGHT_KG`, in lb nach innen gerundet (44,1 bis 1.102,3).
2. Nur ±40 Striche zeichnen, um die Mitte angeordnet. Das reicht auch für den 767 px breiten Drawer und braucht keine Messung.
3. **Wischgesten:** `data-vaul-no-drag` am Band (vaul prüft das in `shouldDrag`), `touch-action: pan-y`, `pointer-events: none` auf dem SVG, Pointer Capture am Band. So scrollt senkrechtes Wischen das Formular, waagerechtes stellt das Gewicht ein, und der Drawer schließt nicht. Bei `pointercancel` gilt wieder der Wert vom Anfang.
4. Antippen ohne Ziehen ändert nichts. Kein Nachlaufen, keine Vibration, keine Übergänge; damit ist reduzierte Bewegung ohne Sonderfall erfüllt.
5. **Zugänglichkeit:** Band ist `aria-hidden="true"` ohne Tab-Stopp. Begründung: Das Textfeld setzt denselben Wert genauer; ein zweiter Regler würde doppelt vorgelesen und einen Tab-Stopp kosten. Dafür ändern im Textfeld Pfeil hoch/runter um 0,1 und Bild hoch/runter um 1.
6. Zahl groß im echten Textfeld. Rahmen darf ruhiger werden, muss aber als Eingabe erkennbar bleiben: sichtbare Grundlinie mit 3:1, voller Fokusring.
7. Gleichlauf: Tippen verschiebt das Band sofort. Ungültiger oder zu großer Text lässt es am letzten gültigen Wert stehen, die Eingabe bleibt unangetastet.
8. **Erster Eintrag ohne Vorwert:** kein Band für diesen Dialog, leeres Feld wie heute. Ein erfundener Startwert würde zu falschen Daten verleiten. Beim Speichern ist das Band gesperrt.

**Tests zuerst:** 10 px = 0,1; 7 px = 0,1; 4 px = 0; Grenzen in kg und lb; 80,9 + 0,1 = 81,0; Abbruch stellt zurück; Komma bleibt auf Deutsch; Pfeiltasten; kein Band ohne Vorwert; Warnung aus N8 setzt sich beim Ziehen zurück.

**Akzeptanz:** In der Geräte-Emulation (Touch, 390 px) schließt waagerechtes Ziehen den Drawer nie, auch direkt nach dem Öffnen. Die Dialoghöhe bleibt unter 80 % bei 844 px. Auf einem echten iPhone und Android noch durch den Inhaber zu prüfen.

## Paket E – Diagramm (Welle 2)
**Ziel:** Achsen sind eindeutig, Lücken ehrlich, ein leerer Zeitraum hilft weiter.

**Dateien:** in `src/features/chart/`: `timeScale.ts`, `timeScale.test.ts`, neu `gaps.ts` und `.test.ts`, `components/useChartModel.ts`, `WeightChart.tsx`, `WeightChart.test.tsx`, `WeightChartAxes.tsx`; `src/components/ui/chart.tsx`, `src/styles.css` (nur falls der Rahmen dort entsteht).

1. **B21:** `needsYearLabels` auch `true`, wenn die Spanne über 180 Tage liegt und zwei Kalenderjahre berührt. Ab 365 Tagen wie bisher.
2. **B22:** `splitAtGaps(points: ChartPoint[], maxDays = 7): { segments: number[]; gaps: Array<[number, number]> }`. Lücke = mehr als 7 Tage Abstand zwischen zwei **eingetragenen** Gewichten; wer wöchentlich wiegt, behält die durchgezogene Linie. `segments` nennt je Punkt die Abschnittsnummer. Reine Fototage in einer Lücke bilden eigene Abschnitte.
3. Zeichnen mit zwei `Line`-Reihen (`weightEven`, `weightOdd`), auf die Abschnitte abwechselnd verteilt, der Rest `null`. Lücken als `ReferenceLine segment`, gerade und gestrichelt. Keine künstlichen Zwischenpunkte, sie stören den Tooltip. Der Punkt-Renderer muss bei `cy` ohne Wert nichts zeichnen; Foto-Markierungen und Tooltip dürfen nicht doppelt erscheinen.
4. **U8:** `getYAxisScale(values, goalValue): { domain: [number, number]; ticks: number[] } | undefined` ersetzt `getYAxisDomain`: 5 % Rand, Schritt `max(0,5; niceStep(Spanne, 4))`, Grenzen auf den Schritt gerundet. Die zwei alten Domain-Tests ersetzen.
5. Tageslinie bei „1 J“ und „Alle“ mit 45 % Deckkraft, Punkte dort weglassen (Foto-Markierungen bleiben).
6. Rahmen nach dem Antippen: Element im Browser bestimmen, nur ohne `:focus-visible` ausblenden. Tastaturfokus muss sichtbar sein.
7. **B18:** Einträge vorhanden, Zeitraum leer: `m.chart_empty_range()` und Knopf `m.view_all()`, der „Alle“ wählt. Statt „Nicht genug Daten“.

**Tests zuerst:** 364 Tage über Neujahr mit Jahr, 90 Tage ohne; 7 Tage keine Lücke, 8 Tage eine; drei Abschnitte, Foto in der Lücke; runde Werte für 81,3–87,2, lb und einen einzelnen Wert; Knopf im leeren Zeitraum.

**Akzeptanz:** Tooltip und Foto-Markierungen arbeiten in allen Abschnitten. 1.139 Einträge bleiben flüssig.

## Paket F – Tippflächen und Auswahl (Welle 2)
**Ziel:** Alles mobil mindestens 40 px. Eine Auswahl sieht überall gleich aus.

**Dateien:** `src/components/ui/`: `button.tsx`, `toggle.tsx`, `dialog.tsx`; `UnitToggle.tsx`, `AppearanceSection.tsx`, `ReminderSettingsCard.tsx`, `MeasurementsCard.tsx`, `ImportWeightsDialog.tsx` (nur Auswahl-Klassen); neu `src/components/ui/toggle.test.tsx`, `dialog.test.tsx`.

1. `button.tsx`: `default` und `sm` mit `max-sm:h-10`. `toggle.tsx`: `default` und `sm` mit `max-sm:h-10 max-sm:min-w-10`. `xs` bleibt.
2. `dialog.tsx`: Schließen als 40 × 40 px (`top-2 right-2 size-10`, Symbol 16 px zentriert). Kopfbereich mobil seitlich einrücken, damit lange Titel nicht darunter laufen.
3. Auswahl zentral: `data-[state=on]:bg-primary/10 dark:data-[state=on]:bg-primary/15 data-[state=on]:text-primary data-[state=on]:inset-ring data-[state=on]:inset-ring-primary`. Der Rahmen macht den Zustand auch ohne Farbflächen erkennbar; `inset-ring` stört den Fokusring nicht. Schriftkontrast berechnet: 5,6:1 hell, 7,5:1 dunkel. Auch Hover auf gewählten Feldern prüfen.
4. Die fünf Überschreibungen `data-[state=on]:bg-primary data-[state=on]:text-primary-foreground` entfernen.

**Tests zuerst:** Größenklassen; kein `data-[state=on]:bg-primary ` mehr in `src`. **Akzeptanz:** 320 px ohne seitliches Überlaufen in Zieldialog, Fotos, Einstellungen und Import (deutsche Texte). Desktop-Größen unverändert.

## Paket G – Ziel beenden und Startgewicht (Welle 3)
**Dateien:** `src/features/goal/`: `queries.ts`, `server/goal.ts`, `server/goal.repo.ts`, `server/goal.repo.db.test.ts`, `components/GoalDialog`, `GoalForm` (je mit Test); `src/lib/server-fns.auth.test.ts`.

1. **N10:** `endActiveGoalForUser(userId: string): Promise<{ ended: boolean }>` setzt `DONE` und `endedAt`, wie in `completeGoalAndStartNew`. Serverfunktion `endGoal` (POST, `safeErrors`, `requireUser`), Hook `useEndGoal()`: Detail-Cache auf `null`, danach `goalKeys.all` neu laden.
2. Knopf „Ziel beenden“ unter dem Formular, ruhig, nur bei vorhandenem Ziel und nicht im Modus „neue Phase“. Bestätigung im `AlertDialog`, weil sich eine beendete Phase nicht wieder öffnen lässt. Danach Toast und Dialog schließen.
3. **B24:** `defaultStartWeightKg={goal && !isNewPhase ? oldestWeight : currentWeight}`.
4. `GoalForm.tsx:199` auf `toSafeErrorMessage`.

**Tests zuerst:** DB: Phase bleibt im Verlauf, fremdes Ziel unberührt, ohne Ziel `ended: false`, danach neues Ziel möglich; erstes Ziel schlägt das aktuelle Gewicht vor; Ziel ohne Start behält den ältesten Eintrag. **Akzeptanz:** Nach dem Beenden zeigt die Übersicht „Ziel setzen“, ohne Neuladen.

## Paket H – Einstellungen (Welle 3)
**Ziel:** Kürzere Seite ohne Unterseiten, vorher 4.437 px.

**Dateien:** neu `src/features/settings/components/SettingsDisclosure.tsx` und `.test.tsx`; `AppearanceSection`, `RemindersSection`, `ProfileSecuritySection`, `HeightForm` (je mit Test); `ReminderSettingsCard` und `WeeklySummarySetting` (je mit Test); `ActiveSessionsCard` (mit Test), `src/features/auth/queries.ts`; `e2e/account.spec.ts`.

1. Einheit, Größe, Sprache, Design als Zeilen in **einer** Karte: Beschriftung links, Auswahl rechts, mobil umbrechend. Größe nur bei sichtbarem BMI.
2. Ohne Mailserver zeigt der Erinnerungsbereich nur `m.email_unavailable()`, die Karte „E-Mail ändern“ entfällt. Gesperrte Formulare und die Prop `emailConfigured` in den beiden Karten entfernen.
3. `SettingsDisclosure({ title, children })` mit `<details>`/`<summary>`, mindestens 40 px, für Passwort und aktive Sitzungen. Zunächst geschlossen.
4. **B20:** `useRevokeSession().onSuccess(result)` lädt nur neu, wenn `!result.current`. Der Ablauf im `ActiveSessionsCard` bleibt.
5. e2e: Passwort- und Sitzungsbereich vor dem Zugriff öffnen (auch „Chrome“ und „Current“ am Testanfang).

**Tests zuerst:** ohne Mail ein Satz und kein Schalter; mit Mail wie bisher; Aufklappen per Tastatur; eigene Sitzung löst kein Neuladen aus, fremde schon. **Akzeptanz:** unter 2.400 px bei 390 px ohne Mailserver; eigene Sitzung beenden führt in unter 2 Sekunden zur Anmeldung.

## Paket I – Sprache und Texte (Welle 3)
**Dateien:** `src/lib/locale-redirect.ts` und `.test.ts`; `public/offline.html`; `e2e/language.spec.ts`, `e2e/pwa.spec.ts`; `PhotoGallery.test.tsx`, `PhotoCompare.test.tsx` (nur Texte).

1. **N9:** `preferredBrowserLocale(header: string | null): "en" | "de"`: `Accept-Language` nach `q` auswerten, erste unterstützte Sprache gewinnt, `q=0` zählt nicht, sonst Englisch. In `localeRedirectPath`: gültiges Cookie, sonst diese Funktion. **Kein Cookie setzen**, es bleibt das Zeichen für eine ausdrückliche Wahl. `Vary: Cookie, Accept, Accept-Language`.
2. **B23:** kurzer Text auf Deutsch und Englisch auf derselben Seite, je mit `lang`, ein Knopf „Erneut versuchen / Try again“. Ohne Skript.
3. **U7:** Testtexte „Untagged“ → „No angle“.

**Tests zuerst:** `de-DE,de;q=0.9,en;q=0.8` → Deutsch; `en-US,de;q=0.5` → Englisch; `fr,de;q=0.7` → Deutsch; fehlend → Englisch; englisches Cookie schlägt deutschen Browser; `/de/…` wird nie umgeleitet; e2e mit `locale: "de-DE"` landet auf `/de/login`, ohne Cookie. **Risiko:** Wer bisher ohne gespeicherte Wahl Englisch in einem deutschen Browser nutzt, landet einmal auf Deutsch.

## Übersetzungen (Koordinator)
Neue und geänderte Texte vor dem Start der jeweiligen Welle eintragen, entfallende erst an ihrem Ende löschen. So kompilieren die Pakete, und `messages.test.ts` ist nach jeder Welle grün. Keine Pluralformen nötig.

**Neu**

| Schlüssel | Englisch | Deutsch | Paket |
| --- | --- | --- | --- |
| `weight_unusual` | That's {diff} away from your entry on {date} ({weight}). Is that right? | Das weicht um {diff} vom Eintrag am {date} ab ({weight}). Stimmt das? | A |
| `save_anyway` | Save anyway | Trotzdem speichern | A |
| `replace_entry` | Replace entry | Eintrag ersetzen | A |
| `photo` | Photo | Foto | A |
| `offline_pending` | No connection. Keep the app open and your entry will be saved once you're back online. | Keine Verbindung. Lass die App offen, dann wird dein Eintrag gespeichert, sobald du wieder online bist. | A |
| `import_unusual` | Unusual values: {count}. They are far from the nearest entry, for example on {date}. Check them before importing. | Auffällige Werte: {count}. Sie weichen stark vom nächsten Eintrag ab, zum Beispiel am {date}. Prüfe sie vor dem Import. | A |
| `error_entry_limit` | You have reached the maximum number of entries. | Du hast die maximale Anzahl an Einträgen erreicht. | B |
| `error_entry_exists` | There is already an entry for this date. | Für dieses Datum gibt es bereits einen Eintrag. | B |
| `error_storage_limit` | Your photo storage is full. Delete photos to add new ones. | Dein Fotospeicher ist voll. Lösche Fotos, um neue hinzuzufügen. | B |
| `error_too_many_uploads` | Too many uploads at once. Wait until the others have finished. | Zu viele Uploads gleichzeitig. Warte, bis die anderen fertig sind. | B |
| `error_signed_out` | You are signed out. Sign in again. | Du bist abgemeldet. Melde dich erneut an. | B |
| `hero_average` | 7-day average {value} | 7-Tage-Durchschnitt {value} | C |
| `hero_as_of` | As of {date} | Stand: {date} | C |
| `hero_done_left` | {done} done, {left} to go. | {done} geschafft, noch {left}. | C |
| `hero_left` | {left} to go. | Noch {left} bis zum Ziel. | C |
| `hero_above_start` | {value} above your starting weight, {left} to go. | {value} über dem Startgewicht, noch {left}. | C |
| `hero_below_start` | {value} below your starting weight, {left} to go. | {value} unter dem Startgewicht, noch {left}. | C |
| `hero_above_band` | {value} above your target band. | {value} über dem Zielband. | C |
| `hero_below_band` | {value} below your target band. | {value} unter dem Zielband. | C |
| `hero_eta` | At this pace, on {date}. | Bei diesem Tempo am {date}. | C |
| `hero_eta_far` | At this pace, it will take more than a year. | Bei diesem Tempo dauert es länger als ein Jahr. | C |
| `unit_per_week` | {unit}/week | {unit}/Woche | C |
| `scale_start` | Start | Start | C |
| `scale_aria` | Scale: start {start}, now {current}, goal {goal}. | Skala: Start {start}, aktuell {current}, Ziel {goal}. | C |
| `scale_aria_no_start` | Scale: now {current}, goal {goal}. | Skala: aktuell {current}, Ziel {goal}. | C |
| `scale_aria_band` | Scale: now {current}, target band {from} to {to}. | Skala: aktuell {current}, Zielband {from} bis {to}. | C |
| `tape_hint` | Drag the tape or tap the number. | Am Band ziehen oder die Zahl antippen. | D |
| `chart_empty_range` | No entries in this range. | Keine Einträge in diesem Zeitraum. | E |
| `goal_end` | End goal | Ziel beenden | G |
| `goal_end_description` | The phase stays in your goal history. You can set a new goal at any time. | Die Phase bleibt im Zielverlauf. Du kannst jederzeit ein neues Ziel setzen. | G |
| `goal_ended` | Goal ended | Ziel beendet | G |
| `email_unavailable` | Email is not set up on this server. Reminders, the weekly summary, and changing your email address are unavailable. | E-Mail ist auf diesem Server nicht eingerichtet. Erinnerungen, Wochenübersicht und das Ändern der E-Mail-Adresse sind nicht verfügbar. | H |

**Geändert**

| Schlüssel | Englisch | Deutsch | Paket |
| --- | --- | --- | --- |
| `one_entry_per_day_hint` | One entry per day. | Ein Eintrag pro Tag. | A |
| `greeting` | Hi {name} | Hallo {name} | C |
| `photo_angle_untagged` | No angle | Ohne Blickwinkel | I |
| `delete_photo_description` | The photo will be permanently deleted. | Das Foto wird dauerhaft gelöscht. | I |

**Entfällt:** nach Welle 1 `update_instead`, `update_instead_description`, `unable_update`, `hide_note`, `add_note` (A), `per_week`, `remaining`, `not_set`, `estimated_goal_date`, `progress_start_label`, `progress_target_label` (C); nach Welle 3 `reminders_email_not_configured`, `weekly_summary_email_not_configured` (H). Vor dem Löschen mit `grep` bestätigen.
**Wiederverwendet:** `note`, `close`, `view_all`, `goal`, `goal_in_band`, `goal_reached`, `goal_band_display`, `by_date`, `days_left`, `auth_error_network`, `auth_error_too_many_requests`, `password_compromised`.

## Prüfung durch den Koordinator
Nach jeder Welle: Biome, Typecheck, alle Unit-Tests, DB-Tests (Welle 1 und 3), Playwright, kurzer Blick in den Browser (390 px, Deutsch, hell und dunkel), dann ein Commit je Paket. Nach Welle 1 `src/routeTree.gen.ts` mit committen. Am Ende Produktions-Build; dort prüfen: CSRF-Antwort 403, Fehlertext beim Kontolöschen, Offline-Seite.

## Wenn es knapp wird
Zuerst streichen, jeweils mit den zugehörigen Texten:

1. B20, dann B24, dann N10 (Paket G und H werden kleiner)
2. Paket I ohne N9 (B23, U7)
3. U6
4. In Paket E: U8, dann B22
5. N9

Nicht streichen: A, B, C, D und F. Halbfertiges zurücknehmen statt einbauen.
