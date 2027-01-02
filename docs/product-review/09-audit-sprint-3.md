# Produkt-Audit Sprint 3 – Januar 2027

Stand: 2027-01-02, Branch `feat/sprint-3` (v0.6.0 plus Schrift-Korrektur), lokale Dev-Instanz, Deutsch, 390, 320 und 1280 px, hell und dunkel.

Belege: **reproduziert** (live gesehen), **aus Code** (gelesen, nicht live ausgelöst), **Einschätzung** (Produkturteil).
Grade: **S1** Kernfunktion kaputt, **S2** falsche Daten oder deutliche Behinderung, **S3** kleiner Mangel.

## Kurzfazit: 8,5/10 (zuletzt 8)

- **Besser:** Eintragen, Ziel, Import, Backup und Fehlermeldungen funktionieren. Die Tippfehler-Warnung greift, ohne Verbindung geht nichts verloren. Kein S1-Fehler.
- **Größte Lücke:** Fotos bei schlechtem Netz. Der Foto-Dialog kann hängen und lässt sich dann nicht schließen. Ein Foto aus dem Gewichtsdialog kann unbemerkt verloren gehen.
- **Zweite Lücke:** Gelb ist im Diagramm nicht eindeutig. Fotopunkte haben dieselbe Farbe wie der Durchschnitt, und der Durchschnitt wird teils überdeckt.
- **Sonst:** nur Feinschliff. Ein kleiner bis mittlerer Sprint genügt, ein großer Umbau ist nicht nötig.

## Bekannte Kandidaten

| Punkt | Ergebnis | Urteil |
| --- | --- | --- |
| Abgebrochener Upload, kein Zeitlimit | Schlimmer als notiert, siehe B26 bis B28 (**reproduziert**) | Must |
| Waage in der Willkommenskarte | 10,6 statt 20 px breit (**reproduziert**) | Should, U10 |
| `change_email_not_configured` | Ohne Mailserver zeigen die Einstellungen nur einen Satz. Die Meldung bleibt als Absicherung in `ChangeEmailForm.tsx:39` und `validation.ts:210` (**aus Code**) | Later, nur Aufräumen |
| Eingabeprüfung vor Anmeldung | Unlesbare Anfrage ohne Anmeldung: 500 ohne Nutzerdaten. Gültige Anfrage: „Unauthorized“ (**reproduziert**). Die Reihenfolge selbst ist **aus Code**. | Won't; Größengrenze am Proxy genügt |
| Ziele sperren die Nutzerzeile nicht | Sechs gleichzeitige neue Ziele: zwei gespeichert, vier Fehler, genau ein aktives Ziel (**reproduziert**). Körpermaße nicht ausgelöst. | Later, B29 |
| Web-Push | Ohne Mailserver gibt es keine Erinnerung. Bedarf in der Familie ist nicht belegt. | Later, N4 |
| Prisma 8 | Kein Nutzen für Nutzer, Dockerfile muss umgebaut werden | Later, eigener Branch |

## Bugs

| ID | Problem | Beleg | Grad | Empfehlung | Stelle |
| --- | --- | --- | --- | --- | --- |
| B25 | Wechselt man von „90 T“ zu „1 J“ oder „Alle“ und liegt eine Lücke im Zeitraum, liegt die Tageslinie danach über dem gelben Durchschnitt. Er wirkt dort braun. | **reproduziert**: Reihenfolge im SVG ist Gewicht, Durchschnitt, Gewicht. Durchschnitt aus- und einschalten behebt es. | S3 | Durchschnitt immer zuletzt zeichnen, zum Beispiel beide Gewichtslinien stets einhängen oder den Durchschnitt beim Wechsel neu einhängen. Test auf die Reihenfolge. | `WeightChart.tsx:140`, `:291` |
| B26 | Antwortet der Speicher nicht, steht der Foto-Dialog auf „Wird hochgeladen… 0 %“. „Abbrechen“ ist gesperrt, das X reagiert nicht. Nur Neuladen hilft. | **reproduziert**, nach 60 Sekunden unverändert | S2 | Abbrechen während des Uploads erlauben. Ohne Fortschritt nach etwa 30 Sekunden mit Meldung stoppen. Gilt dann auch für das Wiederherstellen. | `AddPhotoDialog.tsx:65`, `src/lib/upload.ts:9` |
| B27 | Nach fünf fehlgeschlagenen Versuchen ist der Foto-Upload bis zu 15 Minuten gesperrt, auch wenn das Netz wieder da ist. Die Meldung „Warte, bis die anderen fertig sind“ stimmt nicht. | Sperre und Meldung **reproduziert**, Dauer **aus Code** | S2 | Beim Wiederholen denselben reservierten Platz nutzen. Beim Abbrechen freigeben. Upload-Adressen bleiben danach kurz gültig, deshalb Speichergrenze und Aufräumen mitprüfen. | `photos.service.ts:57`, `s3-keys.ts:16` |
| B28 | Foto im Gewichtsdialog: Scheitert der Upload, verschwindet „Erneut versuchen“ nach wenigen Sekunden, und das Foto ist weg. Hängt der Upload, kommt gar kein Hinweis. | **reproduziert**: 6,5 Sekunden nach dem Speichern war die Meldung weg, danach kein Foto in der Galerie | S2 | Meldung stehen lassen, bis man sie schließt oder wiederholt. Während des Uploads „Foto wird hochgeladen“ zeigen. Zeitlimit aus B26. | `QuickAddWeight.tsx:57`, `WeightTable.tsx:477` |
| B29 | Gleichzeitiges Setzen eines Ziels endet für den zweiten Aufruf mit einem Datenbankfehler (P2002). Die Daten bleiben gültig. | **reproduziert** mit parallelen Aufrufen, nicht über die Oberfläche | S3 | Vorhandene Sperre `lockUserForWrite` nutzen, wenn die Datei ohnehin angefasst wird. | `goal.repo.ts:154` |

## UI/UX

**Gut:** Hell und Dunkel gleichwertig, kein seitliches Überlaufen bei 320 px, Speichern-Knopf im Gewichtsdialog auch bei 320 × 568 px sichtbar, geprüfte Knöpfe meist 40 px hoch, klare leere Seiten, ruhige Einstellungen. Befunde **reproduziert**, Vorschläge **Einschätzung**.

| ID | Befund | Vorschlag | Aufwand | Stelle |
| --- | --- | --- | --- | --- |
| U10 | Die Waage in der Willkommenskarte ist auf 10,6 px gestaucht. Das ist der erste Eindruck für neue Familienmitglieder. | `shrink-0` am Symbol | S | `WelcomeCard.tsx:81` |
| U11 | Nach dem ersten Gewicht steht „Ziel setzen“ dreimal auf der Übersicht. Mit längerem Namen belegt der Zielknopf eine eigene Zeile über dem Gewicht, obwohl man ihn selten braucht. | Knopf aus dem Seitenkopf in die Gewichtskarte holen, neben die Zielskala. Ohne Ziel nur ein Knopf. Das Diagramm rückt dann bei längerem Namen um rund 50 px nach oben. **Vorher als Bild zeigen.** | S–M | `Dashboard.tsx:200`, `HeroCard.tsx:223`, `NextStepsCard.tsx:93` |
| U12 | Fotopunkte im Diagramm sind gelb wie der Durchschnitt. Das widerspricht der Regel „Gelb heißt Durchschnitt“. | Neutraler Punkt mit Rand (Textfarbe auf Kartenfarbe). Keine neue Farbe. | S | `ChartPhotoMarker.tsx:34` |
| U13 | Das Diagramm baut sich bei jedem Öffnen 1,5 Sekunden lang auf. Die neuesten Tage kommen zuletzt. | Animation abschalten oder auf höchstens 300 ms kürzen | S | `WeightChart.tsx:299`, `:311` |
| U14 | Meldungen erscheinen in der Systemschrift, Werte im Diagramm-Hinweis in Schreibmaschinenschrift. | Überall Manrope, Ziffern mit `tabular-nums` | S | `ui/sonner.tsx`, `WeightTooltip.tsx:80` |
| U15 | Eine Erfolgsmeldung verdeckt etwa 4 Sekunden lang einen direkt danach geöffneten Dialog, zum Beispiel Datum im Gewichtsdialog oder Löschen in der Fotoansicht. | Erfolgsmeldungen beim Öffnen eines Dialogs schließen. „Rückgängig“ und Fehler bleiben. | S | `__root.tsx:113` |
| U16 | Im Verlauf beginnt der erste Eintrag bei rund 340 px. Darüber stehen zwei Filter und zwei CSV-Knöpfe untereinander. | Monat und Sortierung bei 390 px nebeneinander. CSV-Knöpfe bleiben. | S | `src/routes/_authed/history.tsx` |
| U17 | „Ohne Blickwinkel“ ist so lang, dass im Foto-Dialog „Hinten“ und in der Galerie der Filter selbst umbricht. | Im Auswahlfeld „Ohne“, vollständiger Text für Screenreader | S | `AddPhotoDialog.tsx`, `PhotoGallery.tsx` |
| U18 | Kleine Sackgassen: „Du bist abgemeldet“ im Gewichtsdialog hat keinen Weg zur Anmeldung. Ein falsches Passwort beim Kontolöschen steht nur in einer kurzen Meldung, nicht am Feld. Die 404-Seite sagt „Dashboard“ statt „Übersicht“. | Link „Anmelden“, Fehler am Feld, Text anpassen | S | `messages/de.json:314` |

## Funktionen

| ID | Bedarf | Vorschlag | Nutzen | Aufwand |
| --- | --- | --- | --- | --- |
| N11 | Ältere Fotos nachtragen | Aufnahmedatum aus dem Foto vorschlagen, sichtbar und änderbar. Heute steht immer das heutige Datum da, auch bei einem Testfoto mit Aufnahmedatum im März 2026 (**reproduziert**). Fotos aus Messengern haben oft kein Datum, dann bleibt heute. | hoch für alle, die Fotos nutzen | S–M |
| N12 | Vergleich ohne leere Werte | Fehlt am Fototag ein Gewicht, das nächste innerhalb von 3 Tagen mit Datum zeigen. Im Test stand „–“, obwohl am Tag davor und danach ein Eintrag lag (**reproduziert**). | mittel | S |
| N13 | Ruhige Zielmeldung | „Ziel erreicht“ erscheint schon nach einem einzelnen leichten Tag (**reproduziert**). Der Durchschnitt wäre ehrlicher, kommt aber später. | gering bis mittel, Geschmackssache | M |
| N4 | Erinnerung ohne Mailserver | Web-Push. Braucht Schlüssel, Abos und Zeitplan, am iPhone nur mit installierter App. | offen | L |

Mehr braucht die App für den Alltag derzeit nicht.

## Priorisierung

**Must**
1. **B26 + B27** Upload abbrechen, Zeitlimit, Wiederholen ohne Sperre: eine gemeinsame Ursache.
2. **B28** Foto aus dem Gewichtsdialog nicht still verlieren.
3. **U12 + B25** Gelb im Diagramm wieder eindeutig machen.

**Should**
4. **N11** Aufnahmedatum vorschlagen
5. **U10, U13, U14** kleine, sofort sichtbare Verbesserungen
6. **U11** Zielknopf in die Karte, nach Freigabe des Bildes
7. **N12** Gewicht in der Nähe beim Fotovergleich
8. **U15, U17, U18** Meldungen, Umbruch, Sackgassen

**Later:** U16, N13, N4, B29, Prisma 8, Aufräumen von `change_email_not_configured`.

**Won't:** Anmeldung vor Eingabeprüfung umbauen, Ausbau der Körpermaße, „Kilo für Kilo“, neues Farbschema, Offline-Warteschlange, Unterseiten in den Einstellungen.

Wird es knapp, zuerst Punkt 8, dann 7 und 6 streichen.

## Offene Entscheidungen

| Nr. | Frage | Empfohlener Standard |
| --- | --- | --- |
| E11 | Zielknopf aus dem Seitenkopf in die Gewichtskarte? | Ja, nach einem Bild für 390 px, hell und dunkel. |
| E12 | Aufnahmedatum automatisch eintragen oder nur anbieten? | Automatisch eintragen, mit Hinweis „Datum aus dem Foto“. Bei mehreren Fotos bekommt jedes sein eigenes Datum. |
| E13 | Zählt für „Ziel erreicht“ der Tageswert oder der Durchschnitt? | Tageswert behalten. |
| E14 | Vermisst jemand in der Familie Erinnerungen? | Ohne klares Ja kein Web-Push. |

## Testabdeckung

**Live geprüft:** Registrieren, Anmelden mit falschem Passwort und ohne Server, abgelaufene Sitzung; erstes Gewicht, eintragen, ersetzen, löschen, rückgängig, Tippfehler-Warnung, offline speichern, App über Nacht offen (Browseruhr); Ziel setzen, falsche Richtung, erreichen, beenden, neue Phase; Diagramm-Zeiträume und Hinweis; Monatsfilter; CSV-Import mit 441 Tagen, deutschem Format und fehlerhaften Zeilen; ZIP-Export, falsche Datei, dasselbe Backup erneut; Größe, lb, falsches aktuelles Passwort, Konto löschen; Fotos hochladen, Datum ändern, vergleichen, löschen; 404.

**Sicherheit, nur lokal:** fremde Herkunft 403, Export ohne Anmeldung 401, `.env.local` 403, Sicherheits-Header vorhanden. 14 falsche Anmeldungen wurden lokal nicht gebremst, weil die Begrenzung erst mit `TRUSTED_PROXY_HEADER` aktiv ist (**aus Code**, `auth.ts:206`). Am Server einmal prüfen, dass der Wert gesetzt ist.

**Nicht geprüft:** echte Handys, Safari, Firefox, Bildschirmtastatur, Kamera, HEIC, Screenreader; Produktions-Build, installierte PWA und laufender Service Worker (nur Dateien abgerufen und gelesen); E-Mails; Körpermaße; Backup mit fehlenden Fotos in ein neues Konto; erfolgreicher Passwortwechsel und Beenden von Sitzungen; Zugriff auf Daten eines anderen Kontos; sehr viele Fotos. Unit-, DB- und E2E-Tests liefen in diesem Audit nicht.

**Grenzen:** Hängende und abgebrochene Uploads wurden im Browser nachgestellt, nicht mit echtem Funkloch. Sichtprüfung der Seiten, keine Messung der Kontraste.

**Genutzte Anleitungen:** `audit-as-ux-eng`, `audit-as-design-eng`, `web-security`, alle geladen und als Checkliste verwendet.

**Testkonten**, alle am Ende über die App gelöscht: `audit3-leer-1798920262737`, `audit3-voll-1798920262737`, `audit3-kurz-1798920854790`, `audit3-foto-1798920883356` (jeweils `@example.com`). Bestätigt wurden sie per Datenbank-Eintrag, wie in den E2E-Tests.
Skripte und Bilder liegen temporär in `/tmp/claude-1000/s/161869630321/scratchpad/po3/`.
