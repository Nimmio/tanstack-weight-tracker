# Produkt-Audit Sprint 2 – Januar 2027

Stand: 2027-01-02, Branch `feat/product-audit-improvements` (868174f), lokale Dev-Instanz, Deutsch, 390 px und 1280 px.

Belege: **reproduziert** (live gesehen), **aus Code** (gelesen, nicht live ausgelöst), **Einschätzung** (Produkturteil).
Grade: **S1** Kernfunktion kaputt, **S2** falsche Daten oder deutliche Behinderung, **S3** kleiner Mangel.

## Kurzfazit: 8/10 (zuletzt 7,5)

- **Besser:** Zahleneingabe, Sprache, Zielphasen, Zeitachse und CSV-Import funktionieren. Kein S1-Fehler, kein Rückschritt durch die neuen Schalter oder das neue Design gefunden.
- **Größte Lücke:** Ein Tippfehler wird ohne Rückfrage gespeichert. 28,6 statt 82,6 kg ergibt „Ziel erreicht 🎉“, −54 kg und BMI 9,0.
- **Zweite Lücke:** Fehler werden schlecht erklärt. Ohne Verbindung dreht sich „Speichern…“ endlos, und ein falsches Passwort beim Kontolöschen wird nicht benannt.
- **UI:** Ruhig und aufgeräumt, aber auf dem Handy flach gegliedert. Das Diagramm beginnt mit allen Karten erst bei rund 1.160 px.

## Bekannte Kandidaten

| Punkt | Stand heute | Urteil |
| --- | --- | --- |
| B11 Zeitachse | Behoben, mit dreiwöchiger Lücke **reproduziert**. Reste: B21, B22 | erledigt |
| B13 Trend nach Pause | Behoben: nach 40 Tagen „Nicht genug Daten“, keine Prognose (**reproduziert**, Browseruhr vorgestellt). Rest: B18 | erledigt |
| N5 Import ersetzt Tage | Vorhanden: 1.139 Tage ersetzt, kg → lb → kg danach identisch (**reproduziert**) | erledigt |
| N3, N4, N6, N8, N9 | Siehe Funktionen | offen |
| Doppelte Bestätigung | Hinweis im Formular **und** zweiter Dialog (**reproduziert**) | beheben, U3 |
| Lange Einstellungen | 4.437 px bei 390 px Breite (**reproduziert**, Dev-Instanz ohne Mailserver) | beheben, U6 |

## Bugs

| ID | Problem | Beleg | Grad | Empfehlung | Stelle |
| --- | --- | --- | --- | --- | --- |
| B15 | Fachliche Fehler kommen im Browser nur als allgemeiner Text an. Falsches Passwort beim Kontolöschen: „Konto konnte nicht gelöscht werden“. | **reproduziert** für Kontolöschen. Ursache **aus Code**: TanStack überträgt nur `message`, `isAppError` erwartet aber `name` und `code`. Betrifft auch Foto hochladen, Datum ändern, Foto löschen, CSV-Import und Willkommenskarte. | S2 | Fehlercode über die Servergrenze erhalten oder bekannte Meldungen über eine feste Liste übersetzen. Mit echtem Serveraufruf testen; die Unit-Tests bauen den Fehler selbst und sehen das Problem nicht. | `src/lib/errors.ts` (`isAppError`), `src/lib/safe-errors.ts:36` |
| B16 | Die Prüfung auf geleakte Passwörter greift nur bei der Registrierung. Ändern und Zurücksetzen senden `newPassword`, geprüft wird `password`. | **aus Code**, Feldnamen in `better-auth` bestätigt. Live nicht prüfbar, weil lokal `DISABLE_PWNED_CHECK` gesetzt ist. | S2 | `newPassword` ebenfalls lesen, Test für alle drei Pfade. | `src/lib/auth.ts:121` |
| B17 | Speichern ohne Verbindung: Knopf bleibt auf „Speichern…“, keine Meldung. Nach dem Verbinden wird gespeichert. | **reproduziert**. Dass die Eingabe beim Schließen der App verloren geht, ist **Einschätzung**. | S2 | Hinweis „Keine Verbindung. Wird gespeichert, sobald du wieder online bist.“ im Dialog. Keine Offline-Warteschlange. | `src/features/weights/components/QuickAddWeight.tsx` |
| B18 | Nach über 90 Tagen Pause ist das Diagramm leer (Standard 90 T). „Aktuelles Gewicht“ nennt kein Datum. | **reproduziert** mit Browseruhr +120 Tage | S3 | Leerer Zeitraum: Text plus Knopf „Alle anzeigen“. Ist der letzte Eintrag älter als 7 Tage, „Stand: 1. Jan.“ zeigen. | `WeightChart.tsx`, `StatsCards.tsx` |
| B19 | Bei Netzwerkfehlern erscheint der englische Rohtext „Failed to fetch“. | **reproduziert** beim Ersetzen; zwei weitere Stellen **aus Code** | S3 | Zusammen mit B15 lösen. | `QuickAddWeight.tsx:180`, `WeightTable.tsx:133`, `:142` |
| B20 | Eigene Sitzung unter „Aktive Sitzungen“ beenden: 7 Sekunden keine Reaktion, dann Anmeldeseite. | **reproduziert** (7.083 ms). Ursache wahrscheinlich: Die Liste wird mit ungültiger Sitzung neu geladen und wiederholt. | S3 | Bei der eigenen Sitzung nicht neu laden, direkt zur Anmeldung. | `src/features/auth/queries.ts:41` |
| B21 | Zeitraum „1 J“ zeigt „3. Jan. … 2. Jan.“ ohne Jahr. | **reproduziert**. 364 Tage liegen unter der Grenze von 365. | S3 | Jahr zeigen, sobald der Zeitraum zwei Kalenderjahre berührt und länger als etwa 180 Tage ist. | `src/features/chart/timeScale.ts:5` |
| B22 | Eine Lücke wird als geschwungene, durchgezogene Linie gezeichnet. Das täuscht einen Verlauf vor. | **reproduziert** mit 3 Wochen Lücke | S3 | Ab 7 Tagen ohne Eintrag gerade und gestrichelt verbinden. | `WeightChart.tsx` (`type="monotone"`) |
| B23 | Die Offline-Seite ist nur englisch. | **aus Code**; der Service Worker läuft nur im Produktions-Build | S3 | Kurzer Text in beiden Sprachen auf derselben Seite. | `public/offline.html` |
| B24 | Das erste Ziel schlägt den ältesten Eintrag als Startgewicht vor. Nach Jahren an Daten verzerrt das den Fortschritt. | Vorbelegung **reproduziert**, Auswirkung **Einschätzung** | S3 | Aktuelles Gewicht vorschlagen, wie bei einer neuen Phase. | `GoalDialog.tsx` (`defaultStartWeightKg`) |

**Für Entwickler:** Die letzte Migration heißt `20270105000000_…` und liegt damit in der Zukunft. Neue Migrationen brauchen einen späteren Zeitstempel, sonst stimmt die Reihenfolge nicht.

## UI/UX

Maßstab: `frontend-design`-Leitfaden. Der freigegebene Look (neutraler Hintergrund, Petrol) bleibt. Alle Punkte stammen aus Screenshots oder Messungen; die Vorschläge sind **Einschätzung**.

**Gut:** ein Akzent, klare Überschriften, gleichmäßige Abstände, Hell und Dunkel gleichwertig, gute leere Foto-Seite, sichtbarer Tastaturfokus, kein seitliches Überlaufen bei 390 px. Die Desktop-Übersicht ist gut gegliedert.

| ID | Befund | Vorschlag | Aufwand | Screenshot |
| --- | --- | --- | --- | --- |
| U1 | **Hierarchie:** Mobil stehen bis zu sieben fast gleiche Karten vor dem Diagramm (Beginn 1.158 px, ohne optionale Bereiche 898 px). | Reihenfolge: Gewicht, Ziel mit Fortschritt in einer Karte, Diagramm, danach Trend, Serie und BMI als kompakte Zeilen. Das Gewicht bleibt das einzige große Element. | M | `02-dash`, `12-m-light-dash` |
| U2 | **Tippflächen:** Dialog-Schließen 16 × 16 px; Zeitraum, Zieltyp, Foto-Filter und kleine Knöpfe 32 px hoch. | Mobil mindestens 40 px, Schließen 40 × 40 px. Zentral in `dialog.tsx:70`, `button.tsx`, `toggle.tsx` ändern. | S | `12-m-light-goal`, `09-light` |
| U3 | **Ablauf:** Ersetzen wird zweimal bestätigt. Die Überschrift „Stattdessen aktualisieren?“ ist unklar. | Zweiten Dialog streichen. Hinweis bleibt, der Knopf heißt dann „Eintrag ersetzen“. | S | `08-over1`, `08-over2` |
| U4 | **Konsistenz:** Die Auswahl ist in den Einstellungen petrol, bei Zeitraum, Zieltyp und Foto-Filter hellgrau und kaum sichtbar (etwa 1,1:1 auf Weiß). | Eine gemeinsame Auswahl-Darstellung in `toggle.tsx:9`: heller Petrolton mit petrolfarbener Schrift. | S | `12-m-light-photos`, `12-m-light-goal` |
| U5 | **Eingabe:** Im Gewichtsdialog belegt das optionale Foto am meisten Platz, „Notiz hinzufügen“ liegt unter dem sichtbaren Bereich. | Foto und Notiz als zwei kleine Knöpfe nebeneinander, erst bei Bedarf aufklappen. | S | `12-m-light-add` |
| U6 | **Einstellungen:** 4.437 px lang. Ohne Mailserver stehen drei gesperrte Blöcke da, Einheit und Design jeweils in eigener Karte. | Einheit, Größe, Sprache und Design als Zeilen in einer Karte. Ohne Mailserver nur ein Satz. Passwort und Sitzungen einklappen. Keine Unterseiten. | M | `04-settings` |
| U7 | **Texte:** „Ohne Tag“ liest sich als fehlendes Datum; „Objektspeicher“ ist Technik; „Optionen“ und „Einstellungen“ meinen dasselbe; „Ein Wiegen pro Tag“ klingt übersetzt. | „Ohne Blickwinkel“, „Das Foto wird dauerhaft gelöscht.“, überall „Einstellungen“ (in der Tab-Leiste auf Platz prüfen), „Ein Eintrag pro Tag.“ | S | `08-gallery`, `09-delphoto` |
| U8 | **Diagramm:** Y-Werte wie 81,3 / 83,3 / 85,3 / 87,2. Nach dem Antippen bleibt ein dunkler Rahmen. Bei „Alle“ überdeckt die Tageslinie den Durchschnitt. | Runde Achsenwerte, Rahmen nur bei Tastaturfokus, Tageslinie ab 1 J blasser. | S | `02-all`, `04-tip-gap`, `13-all` |
| U9 | **Ruhe:** Rote Papierkörbe in jeder Zeile sind der stärkste Farbreiz im Verlauf. Die zweizeilige Begrüßung schiebt den Inhalt nach unten. | Papierkorb neutral, Rot erst beim Bestätigen. Begrüßung auf „Hallo {Name}“ kürzen. | S | `12-m-light-hist` |

Screenshots: `/tmp/claude-1000/s/161869630321/scratchpad/po2/<Name>.png` (temporär, nicht im Repository).

## Funktionen

| ID | Bedarf | Vorschlag | Nutzen | Aufwand |
| --- | --- | --- | --- | --- |
| N8 | Tippfehler abfangen | Ungewöhnliche Abweichung zum zeitlich nächsten Eintrag im Formular melden, Knopf wird „Trotzdem speichern“. Gilt auch beim Bearbeiten; der Import zählt Auffälliges in der Vorschau. | hoch | S–M |
| N9 | Deutsch beim ersten Besuch | Ohne gespeicherte Wahl die Browsersprache nutzen. Heute landet ein deutscher Browser auf `/login` in Englisch (**reproduziert**). Kein Cookie setzen. | hoch für Familie | S |
| N6 | Schwankungen einordnen | Kleine Lösung: „7-Tage-Schnitt 82,5 kg“ unter dem aktuellen Gewicht. Anlass: Der Zielfortschritt zeigte 55 % für letzte Woche und 49 % heute, nur durch Tagesschwankung. | mittel | S (Zielberechnung umstellen: M) |
| N10 | Ziel entfernen | „Ziel beenden“ im Zieldialog; die Phase bleibt im Verlauf. Heute nur änderbar (**aus Code**: keine Serverfunktion zum Beenden ohne Nachfolger). | mittel | S |
| N3 | Umzug und Wiederherstellung | ZIP-Import. Zuerst Gewichte, Ziele und Einstellungen, Fotos danach. Gewichte lassen sich schon per CSV zurückspielen. | hoch, aber selten | L |
| N4 | Erinnerung ohne Mailserver | Web-Push | mittel | L |

## Priorisierung

**Must**
1. **N8** Tippfehler-Warnung: verhindert falsche Daten bei der wichtigsten Aktion.
2. **U3 + U5** Gewichtsdialog vereinfachen: gleiche Dateien wie N8, zusammen umsetzen.
3. **B17** Hinweis ohne Verbindung: kommt am Handy im Alltag vor.
4. **B15 + B19** Verständliche Fehlermeldungen: eine Ursache, sechs oder mehr Stellen.
5. **B16** Passwortprüfung: kleine Änderung, Sicherheitswirkung.
6. **U1** Diagramm nach oben: größter sichtbarer Gewinn auf dem Handy.
7. **U2 + U4** Tippflächen und Auswahl: zentral in wenigen Bausteinen.

**Should**
8. **N9 + B23** Deutsch ab dem ersten Besuch und offline
9. **B18, B21, B22, U8** Diagramm-Paket
10. **U6** Einstellungen straffen
11. **U7 + U9** Texte und Ruhe
12. **N6** kleine Lösung, **N10**, **B24**, **B20**

**Later:** **N3** als erster Kandidat für den nächsten Sprint, weil es Konfliktregeln und Foto-Upload braucht. **N4** erst, wenn jemand in der Familie Erinnerungen vermisst.

**Won't:** Ausbau der Körpermaße (ausdrücklich nicht gewünscht), Offline-Warteschlange (B17 genügt), neues Farbschema, Unterseiten in den Einstellungen.

Wird es knapp, zuerst Punkt 12, dann 11 und 10 streichen.

## Offene Entscheidungen

| Nr. | Frage | Empfohlener Standard |
| --- | --- | --- |
| E6 | Ab wann warnt N8? | Abweichung zum nächsten Eintrag über 3 kg, bei Lücken plus 0,3 kg je Tag, höchstens 10 kg. Nur warnen. |
| E7 | Ersetzen ohne zweiten Dialog? | Ja, mit sichtbarem Hinweis und Knopf „Eintrag ersetzen“. |
| E8 | Sprache beim ersten Besuch? | Browsersprache, sonst Englisch. Ersetzt E1 aus dem letzten Audit. |
| E9 | Öffnet „+“ direkt das Gewicht? | Vorerst nein. Das Menü kostet einen Tipp, hält Fotos aber erreichbar. |
| E10 | Passwort ändern: andere Geräte abmelden? | Schalter behalten, aber vorab einschalten. |

## Testabdeckung

**Live geprüft (ohne Fehler, sofern oben nicht genannt):** Registrieren, Ab- und Anmelden, falsches Passwort, Passwort ändern (altes danach ungültig), andere und eigene Sitzung beenden, Konto löschen; Monatsfilter, Sortierung, Nachladen bis 250 Einträge; CSV-Export gefiltert und vollständig, Rückimport mit Notiz, die mit „=“ beginnt; Diagramm-Zeiträume, Tooltip, Lücke, Phasenlinie; Foto hochladen, Großansicht, löschen, Vergleichs-Regler per Tastatur; Größe und BMI; Ziel und neue Phase; Eintrag löschen und rückgängig; Schalter für BMI, Serie, letzte Woche; ZIP-Export (Inhalt gelistet); Tastaturweg durch Übersicht und Gewichtsdialog; 00:30 Uhr in Berlin; 1.139 Einträge (Import 0,5 s, Übersicht 0,9 s in der Dev-Instanz).

**Nicht geprüft:** E-Mails (kein Mailserver), Produktions-Build mit Service Worker, installierte PWA, echte Geräte, Safari und Firefox, Screenreader, HEIC und Kamera, Körpermaße, andere Zeitzonen und Zeitumstellung, gleichzeitige Nutzung auf zwei Geräten, mehrere Phasen über längere Zeit.

**Grenzen:** Pausen wurden nur über die Browseruhr nachgestellt. Die angekündigten Beispielskripte fehlten, die Skripte sind neu geschrieben.

**Testkonto:** `audit-po2-1798865918816@example.com`, am Ende über die App gelöscht. Anmelden ist danach nicht mehr möglich.
