# Umsetzungsplan Sprint 3 – Januar 2027
Grundlage: `09-audit-sprint-3.md`, Stand 5c464cb, Branch `feat/sprint-3`. E12 und E13 gelten mit dem empfohlenen Standard. **E11 (Zielknopf in der Karte, oben rechts) hat der Inhaber am 2027-01-02 nach einem Bild freigegeben** (Paket F). Nicht im Umfang: Prisma 8, Web-Push, N13, Anmeldung vor Eingabeprüfung. **Keine Migration, keine neue Abhängigkeit, keine neue Serverfunktion.**

## Ablauf
| Welle | Pakete (parallel) | Größe |
| --- | --- | --- |
| 0 | Koordinator: Texte für Welle 1 | S |
| 1 | **A** Upload-Kern und Server (B26, B27, B29) · **B** Diagramm und Aufnahmedatum-Leser (B25, U12–U14, Basis N11) · **C** Kleine sichtbare Dinge (U10, U14–U18, N12) | M–L · S–M · M |
| 2 | **D** Foto-Dialog (B26, N11, U17, U18) · **E** Foto am Gewicht (B28, U18) · **F** Zielknopf (U11, streichbar) | M · M · S–M |

Welle 2 startet erst, wenn Welle 1 geprüft und committet ist. Innerhalb einer Welle gehört jede Datei genau einem Paket.

## Regeln für alle Pakete
- Nur eigene Dateien ändern. Nicht committen, stashen oder Branches wechseln; das macht der Koordinator.
- `messages/*.json` und `src/paraglide/` nicht anfassen. Fehlt ein Text, melden.
- Test zuerst. JSDoc auf exportierten Funktionen, kein `any`, Datumswerte über `#/lib/dates`. Ersetzten Code löschen, nicht danebenstehen lassen.
- Nur eigene Dateien prüfen: `npx vitest run --project unit <dateien>`, `npx biome check <dateien>`. `messages.test.ts` meldet bis zum Ende der Welle ungenutzte Schlüssel, das ist erwartet.
- DB-Tests führt nur **A** aus. E2E-Tests schreibt das Paket, ausführen tut sie der Koordinator.
- Sichtbare Pakete bei 320, 390 und 1280 px ansehen, hell und dunkel, auf Deutsch. Look bleibt.

## Korrekturen am Audit
| Punkt | Befund im Code | Folge |
| --- | --- | --- |
| B27 | „Beim Abbrechen freigeben“ durch Löschen der Zeile wäre falsch: Die Adresse gilt noch bis zu 60 s. Anfordern, freigeben, hochladen in einer Schleife ergäbe bis zu 250 nicht gezählte Dateien je Stunde, die erst das nächtliche Aufräumen entfernt. | Nicht freigeben, sondern Platz wiederverwenden (Paket A). |
| B27 | Das Aufräumen löscht abgelaufene Zeilen, aber nicht deren Dateien. Die entfernt `photos:cleanup`, wenn sie älter als 24 h und ohne Foto-Zeile sind. | Bleibt so. Jeder Platz hat genau einen Dateinamen, also höchstens eine verwaiste Datei. |
| B26 | Der Foto-Dialog baut den Ablauf aus `upload-photo.ts` ein zweites Mal nach. Auch Anfordern und Bestätigen haben kein Zeitlimit. | Ein gemeinsamer Ablauf mit Zeitlimit für alle drei Schritte. |
| B28 | `WeightTable` hat beim Bearbeiten gar kein „Erneut versuchen“. | Gemeinsame Funktion für beide Stellen (E). |
| B25 | Recharts 3.11 hängt Linien in Ebenen ein; neu erscheinende landen hinten. | `zIndex` am Durchschnitt genügt. |
| U15 | Stelle ist nicht `__root.tsx`, sondern der Inhalt der Dialoge. | Siehe C. |
| U16 | Die Filter stehen in `HistoryToolbar.tsx`, nicht in der Route. | C ändert nur die Toolbar. |
| U17 | Dritte Stelle: `PhotoEditForm.tsx` (Datum ändern in der Fotoansicht). | In C enthalten. |
| U11 | Ohne Einträge gibt es keine Gewichtskarte, das Ziel wäre nicht mehr erreichbar. Drei E2E-Tests nutzen „Set goal“, zwei davon ohne Eintrag. | Knopf bleibt im Kopf, **solange kein Gewicht da ist**. |
| N11 | Im Gewichtsdialog folgt das Foto dem Datum des Eintrags. | Aufnahmedatum nur im Foto-Dialog. |

## Texte
Der Koordinator trägt sie je Welle ein. Danach `npm run i18n:compile`.
| Welle | Schlüssel | Deutsch | Englisch |
| --- | --- | --- | --- |
| 1 neu | `photo_angle_none_short` | Ohne | No angle |
| 1 neu | `compare_weight_on` | {weight} am {date} | {weight} on {date} |
| 1 geändert | `compare_no_weight_hint` | Kein Gewicht an diesem Tag oder bis zu 3 Tage davor oder danach | No weight on this day or within 3 days of it |
| 1 geändert | `go_dashboard` | Zur Übersicht | Go to dashboard (bleibt) |
| 1 geändert | `error_too_many_uploads` | Zu viele offene Uploads. Versuche es in 15 Minuten noch einmal. | Too many unfinished uploads. Try again in 15 minutes. |
| 1 geändert | `restore_photos_retry` | Es fehlen noch: {count}. Spiele dann dasselbe Backup noch einmal ein. | Still missing: {count}. Then restore the same backup again. |
| 2 neu | `upload_cancel` | Upload abbrechen | Cancel upload |
| 2 neu | `upload_cancelled` | Upload abgebrochen. Deine Auswahl ist noch da. | Upload cancelled. Your selection is still here. |
| 2 neu | `photo_date_from_photo` | Datum aus dem Foto | Date from the photo |
| 2 neu | `photo_date_n` | Datum von Foto {index} | Date of photo {index} |
| 2 neu | `photo_uploading` | Foto wird hochgeladen... | Uploading photo... |

**Werden ungenutzt, in Welle 2 löschen:** `entry_photo_failed`, `entry_photo_failed_generic` (Paket E); `next_steps_goal` (nur wenn F gebaut wird).
Ohne neuen Text: Zeitlimit und Netzfehler nutzen `auth_error_network`, der Anmeldelink `sign_in`, das falsche Passwort `invalid_password`.

## Paket A – Upload-Kern und Server (Welle 1)
**Ziel:** Kein Upload hängt endlos, und Fehlversuche sperren den Upload nicht.

**Dateien:** `src/lib/`: `upload`, `safe-errors`, `s3-client` (`.ts`), Tests `upload.test.ts`, `safe-errors.test.ts`, `s3.test.ts`; `src/features/photos/`: `upload-photo.ts`, neu `upload-photo.test.ts`, `schemas.ts`, `schemas.test.ts`; in `server/`: `pending-uploads.repo.ts`, `photos.service.ts`, `photos.service.db.test.ts`, `photos.usage.ts` (löschen, danach ungenutzt); `src/features/export/restore-photos.test.ts`; `src/features/goal/server/goal.repo.ts` und `.db.test.ts`; `README.md` (Upload-Abschnitt). In `AddPhotoDialog.tsx` nur den Aufruf von `uploadFileToS3` anpassen, der Rest folgt in D.
```ts
// src/lib/upload.ts
export const UPLOAD_STALL_MS = 30_000;
export const UPLOAD_RESPONSE_MS = 60_000;
export class UploadError extends Error { constructor(readonly reason: "network" | "timeout" | "rejected", message: string) }
export type UploadOptions = { onProgress?: (percent: number) => void; signal?: AbortSignal };
export function uploadFileToS3(url: string, file: File, options?: UploadOptions): Promise<void>;
// src/features/photos/upload-photo.ts
export type UploadPhase = "uploading" | "saving";
export function preparePhoto(file: File): Promise<File>; // Typ und Größe prüfen, verkleinern
export function storePhoto(file: File, details: PhotoDetails, options?: UploadOptions & { onPhase?: (phase: UploadPhase) => void }): Promise<PhotoDto>;
// server/pending-uploads.repo.ts, ersetzt createPendingUploadWithinQuota
export function reservePendingUpload(userId: string, input: PendingUploadInput & { reuseKey?: string }, limits: UploadQuotaLimits): Promise<string>;
// src/lib/s3-client.ts
export function presignPut(userId: string, input: { contentType: string; sizeBytes: number }, key?: string): Promise<{ key: string; url: string }>;
```
**Zeitlimit (B26)**
1. Der Zähler startet beim Absenden und beginnt neu, sobald `loaded` steigt. 30 s ohne Fortschritt: `request.abort()`, `UploadError("timeout")`. Die Gesamtdauer ist egal.
2. Sind alle Bytes abgeschickt (`load` an `request.upload`), gelten 60 s bis zur Antwort. Der Browser meldet kleine Dateien bei langsamem Netz zu früh als gesendet; 30 s würden dort funktionierende Uploads abbrechen.
3. `signal` bricht ab und wirft `DOMException("…", "AbortError")`, auch wenn es schon vorher ausgelöst war. Zähler und Listener in jedem Ende entfernen.
4. Anfordern und Bestätigen laufen über einen internen Helfer `settleWithin(task, signal?)`, der nach 30 s `UploadError("timeout")` wirft. Kein `AbortSignal.any`, das fehlt in älteren Safari-Versionen.
5. `safeErrorReason`: `UploadError` mit `network` oder `timeout` ergibt `m.auth_error_network()`, `rejected` ergibt `null`.
6. `preparePhoto` wirft `AppError("Unsupported image type", "INVALID")` bzw. `AppError("Photo must be 10 MB or smaller", "INVALID")`, beide sind schon übersetzt. `uploadPhotoFile` bleibt bis E als dünne Hülle.

**Platz wiederverwenden (B27)**
1. **Browser:** `upload-photo.ts` merkt sich je Bildtyp die Schlüssel, deren Upload **vor** dem Bestätigen gescheitert ist oder abgebrochen wurde. Der nächste Upload desselben Typs schickt einen davon als `reuseKey`. Das gilt für Wiederholen, ein anderes Foto nach dem Abbrechen und das Wiederherstellen.
2. Kommt die Antwort auf das Anfordern erst nach Abbruch oder Zeitlimit, wird ihr Schlüssel nachträglich gemerkt. Scheitert das Anfordern, kommt der mitgeschickte Schlüssel zurück in die Liste.
3. **Ab dem Bestätigen nie wiederverwenden:** Der Server könnte noch damit arbeiten.
4. **Server:** `requestUploadSchema` bekommt `reuseKey` (optional, gleiche Musterprüfung wie `key`). `requestUploadForUser` prüft mit `assertUploadablePhoto`, reserviert und signiert **danach**. Die Vorprüfung außerhalb der Transaktion entfällt.
5. `reservePendingUpload` sperrt wie bisher die Nutzerzeile. Gehört `reuseKey` diesem Nutzer, ist nicht abgelaufen und hat denselben Bildtyp: Limit **ohne** diese Zeile prüfen, dann `sizeBytes` und `expiresAt` erneuern und denselben Schlüssel zurückgeben. Sonst still einen neuen Platz anlegen. Fremde, abgelaufene und unbekannte Schlüssel ergeben keine andere Antwort.
6. `presignPut` mit `key`: nur nach `isUserPhotoOriginalKey` und passender Endung, sonst `NOT_FOUND`.
7. **Lücke durch zwei Adressen:** Für denselben Schlüssel können Adressen mit verschiedenen Größen gelten. Wer zwischen Prüfung und Kopie austauscht, könnte ein größeres Foto als gezählt speichern. Deshalb nach `promotePhotoObject` noch einmal `headPhotoObject` auf den neuen Schlüssel: Weicht die Größe ab, neue Datei und wartende Zeile löschen, mit `logError` melden, `INVALID`. Scheitert die Abfrage, neue Datei löschen und Fehler weitergeben.

**Was mit Plätzen passiert:** Jede Zeile zählt bis zum Ablauf oder Bestätigen gegen Anzahl und Speicher. Alte Adressen können nur dieselbe Datei überschreiben. Nach Neuladen kennt der Browser den Schlüssel nicht mehr; der Platz wird dann nach 15 Minuten frei. Höchstens fünf Plätze gleichzeitig, wie heute.

**Kein doppeltes Foto:** Geht nur die Antwort auf das Bestätigen verloren, ist das Foto schon gespeichert. D und E geben deshalb beim ersten Versuch ein `createdAt` mit und behalten es beim Wiederholen. Der Server erkennt das Foto daran und an der Größe (`createPhotoFromPending`, vorhanden). Die vorbereitete Datei dafür behalten, nicht neu verkleinern.

**B29:** `lockUserForWrite` (aus `weights.repo`, wie in `photos.repo`) als erste Zeile der Transaktion in `upsertGoalForUser` und `completeGoalAndStartNew`.

**Tests zuerst**
- `upload.test.ts` (Fake-Timer): 29 s ohne Fortschritt läuft, 30 s bricht ab; Fortschritt alle 20 s über 5 Minuten läuft; gleiches `loaded` zählt nicht; 60 s nach dem letzten Byte; Abbruch vorher und während; kein Zähler nach Erfolg.
- `upload-photo.test.ts`: Scheitern und Abbruch beim PUT geben den Schlüssel weiter; anderer Bildtyp nicht; Fehler beim Bestätigen nicht; späte Antwort wird gemerkt; Zeitlimit beim Anfordern und Bestätigen; Reihenfolge der Phasen.
- DB: sechsmal mit `reuseKey` ergibt eine Zeile; bei fünf offenen Plätzen klappt Wiederverwenden, ein neuer nicht; größere Datei über dem Speicherlimit `CONFLICT`, Zeile unverändert; fremder und abgelaufener Schlüssel ergibt einen neuen; zwei gleichzeitige Anfragen mit demselben Schlüssel ergeben eine Zeile; andere Größe nach der Kopie wird abgelehnt und gelöscht.
- DB-Test Ziel: sechs gleichzeitige neue Ziele gelingen alle, genau ein aktives. Wiederherstellen: `UploadError` stoppt, der Rest wird nicht als beschädigt gezählt.

**Akzeptanz:** Zehn gescheiterte PUTs in Folge, danach klappt der nächste sofort. `restore-photos.ts` selbst bleibt unverändert. **E2E betroffen:** `photos.spec.ts`, `restore.spec.ts` müssen unverändert bestehen. **Nebenwirkung beim Ausrollen:** Alter Browser mit neuem Server und umgekehrt funktionieren; das Feld ist optional und wird sonst ignoriert.

## Paket B – Diagramm und Aufnahmedatum-Leser (Welle 1)
**Ziel:** Gelb heißt nur Durchschnitt. Das Diagramm ist sofort da. Basis für N11.

**Dateien:** in `src/features/chart/components/`: `WeightChart`, `WeightTooltip` (je `.tsx`, `.test.tsx`), `ChartPhotoMarker.tsx`; neu `src/lib/exif-date.ts` und `.test.ts`.

1. **B25:** am Durchschnitt `zIndex={DefaultZIndexes.line + 1}` (Export aus `recharts`, sonst `401` mit Kommentar). Fotopunkte liegen auf Ebene 600 und bleiben antippbar.
2. **U13:** beide Linien `isAnimationActive={false}`. Der Hinweis behält seine Bewegung und `prefersReducedMotion`.
3. **U12:** `fill="var(--card)"`, `stroke="var(--foreground)"`, `strokeWidth={2}`. Der Fokusrahmen in `styles.css` bleibt.
4. **U14:** `font-mono` im Hinweis entfernen, `tabular-nums` bleibt.
5. **Leser:**
```ts
/** Capture date from EXIF DateTimeOriginal, or null when missing or implausible. */
export function parseExifDate(bytes: Uint8Array, today?: string): string | null;
/** Reads the capture date of a JPEG or HEIC file; other types return null. Never throws. */
export function readPhotoDate(file: File): Promise<string | null>;
```
   - Kennung `Exif\0\0` suchen, dahinter TIFF-Kopf (`II*\0` oder `MM\0*`), IFD0, Zeiger `0x8769`, Feld `0x9003` als `YYYY:MM:DD HH:MM:SS`. Jeden Zugriff gegen die Länge prüfen, Anzahl der Einträge begrenzen.
   - JPEG: nur die ersten 256 KB lesen. HEIC: ganze Datei (höchstens 10 MB), dieselbe Suche. Findet sie nichts: `null`. PNG und WebP: immer `null`.
   - Gültig nur von 2000-01-01 bis heute (`isValidIsoDate`, `todayIso`). Kein Ersatz durch Änderungsdatum oder `lastModified`, beide täuschen.

**Tests zuerst:** Durchschnitt ist nach „90 T“ → „1 J“ und „Alle“ mit Lücke die letzte Linienkurve, auch nach Aus- und Einschalten; Linien ohne `stroke-dasharray` auch ohne reduzierte Bewegung (ersetzt den bisherigen Test); Fotopunkt ohne `--chart-2`; Hinweis ohne `font-mono`. Leser: beide Byte-Reihenfolgen, abgeschnittene Datei, Zeiger außerhalb, `0000:00:00`, Zukunft, 1999, ohne EXIF, PNG, nachgebaute HEIC-Bytes.

**Akzeptanz:** Testbild mit Aufnahmedatum März 2026 ergibt dieses Datum. Diagramm in hell und dunkel ansehen. **E2E betroffen:** keine.

## Paket C – Kleine sichtbare Dinge (Welle 1)
**Dateien:** `src/components/ui/`: `sonner`, `dialog`, `drawer`, `alert-dialog` (`.tsx`), neu `dismiss-success-toasts.tsx` und `.test.tsx`; `src/test/setup.ts`; neu `src/components/SignInLink.tsx` und `.test.tsx`; `WelcomeCard.tsx`; `HistoryToolbar.tsx` und Test; `DataAccountSection.tsx` und Test; in `src/features/photos/`: neu `nearest-weight.ts` und `.test.ts`, `components/PhotoCompare` (+ Test), `PhotoGallery.tsx`, `PhotoEditForm.tsx`; `e2e/account.spec.ts`.

1. **U10:** `shrink-0` am Symbol.
2. **U14:** `fontFamily: "var(--font-sans)"` im `style` von `Toaster` (Klasse reicht nicht, Sonner setzt die Schrift selbst). Dazu `toastOptions={{ closeButtonAriaLabel: m.close() }}` für Paket E.
3. **U15, einfach genug, wird gebaut:** `DismissSuccessToasts` rendert nichts und schließt beim Einhängen alle `toast.getToasts()` mit `type === "success"` ohne `action`. Es steht als Kind **im** `Primitive.Content` der drei Dialogarten, denn nur das wird erst beim Öffnen eingehängt. „Rückgängig“, Fehler und Lademeldungen bleiben. 22 Tests ersetzen `sonner` ohne `getToasts`, deshalb in `setup.ts` `vi.mock` für diese eine Datei; ihr eigener Test nutzt `vi.unmock`. Meldungen, die bei offenem Dialog entstehen, bleiben sichtbar.
4. **U16:** Raster `min-[360px]:grid-cols-2`, der Knopfbereich `min-[360px]:col-span-2`. Bei 320 px weiter untereinander.
5. **U17:** in Galerie-Filter und `PhotoEditForm` `m.photo_angle_none_short()` mit `aria-label={m.photo_angle_untagged()}`. Das Etikett auf dem Foto bleibt ausführlich.
6. **U18 Konto löschen:** bei `AppError` mit Code `INVALID` Meldung unter dem Feld (`role="alert"`, `aria-invalid`, `aria-describedby`), Fokus ins Feld, keine Toast-Meldung. Tippen und Schließen löschen sie. Andere Fehler bleiben Toasts.
7. **`SignInLink({ error }: { error: unknown })`:** nur bei Code `UNAUTHORIZED` ein Link „Anmelden“ auf `/login`, mit `reloadDocument`, weil der Dialog sonst über der Anmeldung offen bliebe. Sonst `null`.
8. **N12:** `nearestWeight(entries: readonly WeightPoint[], date: string, maxDays = 3): WeightPoint | null`. Gleicher Tag zuerst, dann der nächste, bei Gleichstand der frühere. `PhotoMeta` bekommt `weight: WeightPoint | null` und zeigt bei anderem Tag `m.compare_weight_on(…)` mit Datum in `medium`. Die Differenz rechnet mit den gezeigten Gewichten.

**Tests zuerst:** Erfolg schließt, Erfolg mit Aktion, Fehler und Laden bleiben; falsches Passwort am Feld und kein `toast.error`; Link nur bei `UNAUTHORIZED`; 0, 3 und 4 Tage Abstand, Gleichstand, leer; Vergleich zeigt Datum und Differenz; Toolbar-Klassen. Der Vergleichstest mit „No weight logged on this day“ bekommt den neuen Text.

**Akzeptanz:** Galerie-Filter bei 390 px in einer Zeile. Erster Verlaufseintrag rückt nach oben. Symbol 20 px breit. **E2E betroffen:** `account.spec.ts` (Meldung im Dialog statt auf der Seite prüfen), `a11y.spec.ts`. `ErrorFallback.test.tsx` bleibt gleich, weil nur der deutsche Text wechselt.

## Paket D – Foto-Dialog (Welle 2)
**Ziel:** Abbrechen geht immer, die Auswahl bleibt, jedes Foto hat sein richtiges Datum.

**Dateien:** `src/features/photos/components/AddPhotoDialog` (+ Test), `src/components/PhotoPicker.tsx`, neu `PhotoPicker.test.tsx`, `src/components/DatePickerField.tsx`, `e2e/photos.spec.ts`.
Neue Props: `PhotoPicker.renderDetails?: (file: File, index: number) => ReactNode`; `DatePickerField.dateStyle?: "long" | "medium"` (Standard `long`).

1. Eigenen Ablauf durch `preparePhoto` und `storePhoto` ersetzen. Je Datei in einer `Map<File, …>` merken: Datum, „aus dem Foto“, vorbereitete Datei, `createdAt`.
2. **Abbrechen:** Beim Vorbereiten und Hochladen heißt der Knopf „Upload abbrechen“, stoppt und lässt den Dialog mit den restlichen Fotos offen (`upload_cancelled`, `role="status"`). X und Escape stoppen und schließen. Tippen daneben tut während des Uploads nichts. Beim Speichern sind Knopf und X gesperrt, weil der Server schon arbeitet; das endet spätestens nach 30 s. Beim Entfernen des Dialogs den Upload abbrechen.
3. Schon gespeicherte Fotos einer Auswahl verschwinden wie bisher aus der Liste, auch nach einem Abbruch. Danach Fotolisten immer neu laden. Ein Abbruch ist kein Fehler.
4. **N11:** Neue Dateien erst mit `readPhotoDate` lesen, dann anzeigen, also **vor** dem Verkleinern (das entfernt EXIF). Datum gefunden: eintragen, darunter „Datum aus dem Foto“, per `aria-describedby` verbunden. Ändert man es, verschwindet der Hinweis. Nicht gefunden: Datum aus dem Feld oben, normalerweise heute, ohne Hinweis. Hat man das Datum **vor** der Auswahl selbst gesetzt, gilt es für alle neuen Fotos.
5. **Ein Foto:** Datumsfeld oben wie heute. **Mehrere:** Feld oben ausblenden, je Foto eine Zeile mit Bild (6 rem) links und Datum (`medium`, Beschriftung `photo_date_n`), Hinweis und „Entfernen“ rechts. So passt es bei 320 px. Blickwinkel und Notiz gelten weiter für alle.
6. **U17** wie in C. **U18:** `SignInLink` neben der Fehlermeldung. Während des Uploads auch „Entfernen“ sperren.

**Tests zuerst:** Abbruch hält Auswahl und Dialog; X beim Hochladen schließt; Sperre beim Speichern (vorhandener Test bleibt); zwei Fotos mit zwei Daten; Hinweis verschwindet nach Änderung; selbst gesetztes Datum gewinnt; Wiederholen nutzt dasselbe `createdAt` und dieselbe Datei; abgelaufene Sitzung zeigt Link.
**E2E neu:** PUT über `page.route` hängen lassen, sechsmal hochladen und „Cancel upload“, Route freigeben, „Upload“ klappt. Knöpfe mit `exact: true` suchen. Bestehender Fotoablauf bleibt. **Akzeptanz:** Der Dialog ist nie länger als 30 s gesperrt. Bei 320 px kein seitliches Überlaufen mit zwei Fotos.

## Paket E – Foto am Gewicht (Welle 2)
**Ziel:** Ein Foto geht nie still verloren.

**Dateien:** neu `src/features/weights/upload-entry-photo.ts` und `.test.ts`; in `components/`: `QuickAddWeight`, `WeightTable`, `WeightForm` (je `.tsx`, `.test.tsx`); `src/features/photos/upload-photo.ts` (nur `uploadPhotoFile` löschen); neu `e2e/weight-photo.spec.ts`.
```ts
/** Uploads a photo for a saved entry and reports progress and failure as toasts. Never rejects. */
export function uploadEntryPhoto(input: { file: File; takenOn: string; weightEntryId: string }, onUploaded: () => Promise<unknown>): Promise<void>;
```
1. Ablauf: `toast.loading(m.photo_uploading())`, dann `preparePhoto` und `storePhoto`. Erfolg: dieselbe Meldung wird zu `m.photo_uploaded()`, danach `onUploaded` (Fotolisten neu laden; scheitert das, zählt der Upload trotzdem).
2. Fehler: `weight_photo_failed` mit Grund oder `weight_photo_failed_generic`, `duration: Infinity`, „Erneut versuchen“ und `closeButton: true`. Die Tippfläche des Schließknopfs über `classNames.closeButton` vergrößern; die Beschriftung setzt C.
3. Jeder Versuch bekommt eine **neue** Meldung: Sonner entfernt die alte nach dem Tippen auf die Aktion und würde eine mit derselben ID mitnehmen. Datei und `createdAt` bleiben gleich.
4. Beide Stellen nutzen die Funktion. `entry_photo_failed*` entfällt.
5. **U18:** `WeightForm` merkt sich den Fehler des Speicherns und zeigt `SignInLink` neben der Meldung.

**Tests zuerst:** Laden, Erfolg, Fehler bleibt (`Infinity`), Wiederholen klappt mit gleichem `createdAt`, Listenfehler ist kein Uploadfehler, Zeitlimit zeigt den Netzhinweis; Bearbeiten bietet „Erneut versuchen“; Link bei abgelaufener Sitzung. In beiden Komponententests den Mock auf `uploadEntryPhoto` umstellen.
**E2E neu:** PUT abbrechen, Gewicht mit Foto speichern, Meldung nach 8 s noch da, Route freigeben, „Retry“, Foto in der Galerie. **Grenze:** Schließt man die App während des Uploads, ist das Foto weg. Eine Warteschlange ist nicht im Umfang.

## Paket F – Zielknopf in die Gewichtskarte (Welle 2, nur nach Freigabe)
**Dateien:** `src/features/progress/components/HeroCard`, `NextStepsCard` (je `.tsx`, `.test.tsx`), `src/features/dashboard/components/Dashboard` (+ Test), `DashboardSkeleton.tsx`, `e2e/goal.spec.ts`. Props von `HeroCard` bleiben, `NextStepsCard` verliert `onOpenGoal`.

1. Mit Gewicht: kein Knopf im Seitenkopf. Mit Ziel steht „Ziel bearbeiten“ (`outline`, `sm`) in der Karte, Platz laut freigegebenem Bild, sonst oben rechts neben „Aktuelles Gewicht“. Auch bei erreichtem Ziel, sonst lässt es sich nicht beenden.
2. Ohne Ziel: nur „Ziel setzen“ in der Karte. Der Zielschritt in „Nächste Schritte“ entfällt; ohne Größe- und Erinnerungsschritt zeigt die Karte nichts.
3. Ohne Gewicht: Knopf im Seitenkopf wie heute. Ziel lädt oder ist fehlerhaft: kein Knopf in der Karte, vorhandener Text bleibt.

**Tests zuerst:** genau ein „Set goal“ ohne Ziel, mit und ohne Gewicht; „Edit goal“ in der Karte, auch bei erreichtem Ziel; kein Knopf beim Laden und bei Fehler; „Nächste Schritte“ leer wird ausgeblendet.
**E2E betroffen:** `goal`, `auth-flow`, `restore` laufen dank Punkt 3 und gleicher Knopfnamen weiter. Neu in `goal.spec.ts`: mit Gewicht Ziel setzen und aus der Karte bearbeiten. **Akzeptanz:** Bei 390 px und längerem Namen beginnt das Diagramm rund 50 px höher.

## Abschluss (Koordinator)
1. Nach jeder Welle `check`, `typecheck`, `test:unit`; nach Welle 1 auch `test:db`; nach Welle 2 alles samt `test:e2e` und `build`. Build und Tests nicht gleichzeitig.
2. Live gegen das echte Garage: PUT auf denselben Schlüssel zweimal, hängender Upload, Foto mit Aufnahmedatum.
3. Übergabe `08` ergänzen. Ein Zurückrollen ist ohne Datenänderung möglich.

**Streichen, wenn die Zeit knapp wird, in dieser Reihenfolge:** F → N12 → U15 → U16 → übriges U17/U18 (`SignInLink`, Kontolöschung) → B29 → HEIC-Suche → N11. Gestrichene Texte nicht eintragen oder wieder entfernen. **Nie streichen:** A, E, der Abbruch in D, B25 und U12.

## Risiken
- **Langsames Netz:** Die Grenzen von 30 und 60 s sind begründet, aber nicht im Mobilfunk gemessen. Ein gesperrtes Handy kann den Upload anhalten; danach greift Wiederholen.
- **Nicht prüfbar ohne echte Geräte:** ob das iPhone HEIC oder JPEG liefert und ob das Aufnahmedatum darin bleibt. Fotos aus Messengern haben meist keines. Dann steht wie heute das heutige Datum da.
- **HEIC ohne Umwandlung** wird wie bisher im Original gespeichert, samt EXIF und möglichem Ort. Nicht neu, im nächsten Audit prüfen.
- **Stark falsch gehende Geräteuhr** (mehr als einen Tag voraus): `createdAt` wird abgelehnt. Heute scheitert dort schon das vorgeschlagene Datum.
