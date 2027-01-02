# Übergabe an den nächsten Sprint

Stand: 2027-01-02, Branch `feat/sprint-2027-01-b`. Er baut auf `feat/product-audit-improvements` auf, das schon auf GitHub liegt, aber noch nicht in `main` ist.

Grundlage: Audit `06-audit-sprint-2.md` (Note 8/10), Plan `07-umsetzungsplan-sprint-2.md`. Projektregeln: `CLAUDE.md` im Hauptordner.

## Was fertig ist

Alle neun geplanten Pakete sind umgesetzt.

| Thema | Was sich für Nutzer ändert | Commit |
| --- | --- | --- |
| Gewicht eintragen | Warnung bei Tippfehlern (28,6 statt 82,6), Skalenband zum Ziehen, Foto und Notiz als Knöpfe, Ersetzen ohne zweite Rückfrage, Hinweis ohne Verbindung | `a5761e7` |
| Übersicht | Eine Karte mit Gewicht, Zielskala und Prognose ersetzt vier Karten. Das Diagramm beginnt bei 390 px Breite bei 525 statt 887 px. | `d7f0a38` |
| Diagramm | Lücken gestrichelt, runde Achsenwerte, Jahreszahlen, Hilfe bei leerem Zeitraum | `4ede2b3` |
| Fehler und Passwort | Verständliche Meldungen in der App-Sprache. Geleakte Passwörter werden auch beim Ändern und Zurücksetzen abgelehnt. | `281c9b6` |
| Ziel | „Ziel beenden“; ein erstes Ziel schlägt das aktuelle Gewicht als Start vor | `84fb234` |
| Einstellungen | 2.368 statt 4.437 px lang (390 px breit, ohne Mailserver). Die eigene Sitzung zu beenden führt sofort zur Anmeldung. | `2d4e247` |
| Sprache | Erster Besuch in der Browsersprache, Offline-Seite zweisprachig | `7f7552d` |
| Bedienung | Bedienelemente am Handy meist 40 px hoch, Auswahl überall gleich | `887e423` |
| Nach dem Review | Ein offline gespeicherter Eintrag, den der Server später ablehnt, geht nicht mehr unbemerkt verloren | `66b3f6f` |

Keine neue Migration in diesem Sprint. Die aus dem vorigen Sprint (`20270105000000`) muss beim Server-Update laufen.

## Prüfstand

- Unit: 1.090 bestanden, 1 übersprungen. Datenbank: 167 bestanden. Linter und Typen sauber.
- E2E: 23 von 23 bestanden. Build erfolgreich.
- CSRF-Schutz: fremde Herkunft bekommt am Dev-Server 403.
- Unabhängiges Code-Review: nichts Schweres, drei Funde, alle behoben und mit Tests abgesichert.

**Nicht geprüft:**
- **Echte Handys.** Wichtigster Punkt: das Skalenband, also Ziehen gegen Wischen in Safari und Chrome.
- Der Produktions-Build wurde gebaut, aber nicht gestartet. Er verweigert mit den lokalen Zugangsdaten zu Recht den Start.
- Die CI auf GitHub, E-Mails, installierte PWA und Service Worker, Screenreader, HEIC und Kamera.
- Die Prüfung auf geleakte Passwörter gegen den echten Dienst (lokal abgeschaltet).

## Nächster Sprint, in dieser Reihenfolge

1. **Abnahme am echten Handy** (S): Skalenband, Gewichtsdialog, Übersicht, hell und dunkel. Zuerst, weil daraus Korrekturen folgen können.
2. **N3 Wiederherstellen aus dem eigenen ZIP-Export** (L): zuerst Gewichte, Ziele und Einstellungen, danach Fotos. Vorher festlegen, was bei vorhandenen Tagen passiert. Gewichte lassen sich schon per CSV zurückspielen.
3. **Ziel ohne Startgewicht** (S): Solche Ziele rechnen ab dem ältesten Eintrag. Abnehmen auf 80 kg, ältester Eintrag 70, aktuell 90 gilt dadurch als „erreicht“. Älteres Verhalten, im Review gefunden.
4. **Kleinigkeiten** (S):
   - Ein zweiter Tipp auf das Diagramm blendet den Hinweis aus.
   - Beim Zeitraum ist die Auswahl eckig, sonst ist alles abgerundet.
   - `change_email_not_configured` ist in der Oberfläche nicht mehr erreichbar.
   - Für „Ziel beenden“ fehlt ein E2E-Test.
5. **N4 Erinnerungen ohne Mailserver** (L): Web-Push, nur wenn jemand in der Familie Erinnerungen vermisst.

## Entscheidungen

| Entscheidung | Von |
| --- | --- |
| Skalen-Karte und Skalenband ja, „Kilo für Kilo“ nein | Inhaber |
| Neutraler Look mit Petrol bleibt, kein Umbau auf den blauen Entwurf | Inhaber |
| Körpermaße nicht weiter ausbauen | Inhaber |
| Tippfehler-Grenze 3 kg, plus 0,3 kg je Tag Abstand, höchstens 10 kg; nur Warnung | Empfehlung des Audits |
| Browsersprache beim ersten Besuch, sonst Englisch | Empfehlung des Audits |
| „+“ öffnet weiter das Menü, nicht direkt das Gewicht | Empfehlung des Audits |
| Beim Passwortwechsel ist „andere Geräte abmelden“ vorausgewählt | Empfehlung des Audits |

**Offen für den Inhaber:** Passt die Tippfehler-Grenze im Alltag? Sollen beide Branches in einem oder in zwei Pull Requests nach `main`?

## Aufräumen

In der lokalen Entwicklungsdatenbank liegen viele Testkonten mit `@example.com` (`mock-`, `devb-`, `devg-`, `audit-`, `look-`, `fix-` und die der E2E-Tests). Sie stören nicht. Vor dem Löschen den Inhaber fragen.

## Arbeitsweise

Mit `/sprint` startet derselbe Ablauf (`~/.claude/skills/sprint/`). Aus diesem Sprint gelernt: Audit und Plan kosteten zusammen fast die Hälfte des 5-Stunden-Limits, die Umsetzung mit genauem Plan nur rund 30 Prozentpunkte.
Genutzt wurden die Anleitungen `frontend-design`, `web-security` und die Barrierefreiheits-Rolle aus audit-suite, direkt aus den Dateien gelesen. Die übrigen Rollen liefen in diesem Sprint nicht.
