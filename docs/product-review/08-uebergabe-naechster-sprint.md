# Übergabe an den nächsten Sprint

**Abgelöst durch `11-uebergabe-sprint-3.md`.** Die offene Liste hier ist nicht mehr aktuell.

Stand: 2027-01-02. Sprint 2 ist in `main` und als `v0.5.0` veröffentlicht. Der kleine Sprint „Ziel und Diagramm“ ist als `v0.5.1` veröffentlicht. „Backup wiederherstellen“, „Updates“ und „Fotos wiederherstellen“ sind als `v0.6.0` veröffentlicht und laufen im Cluster. Danach auf `fix/font-csp`: Kleine Schriftdateien werden nicht mehr ins CSS eingebettet, weil die Sicherheitsrichtlinie das blockiert.

Grundlage: Audit `06-audit-sprint-2.md` (Note 8/10), Plan `07-umsetzungsplan-sprint-2.md`. Projektregeln: `CLAUDE.md` im Hauptordner.

## Kleiner Sprint „Fotos wiederherstellen“

Ein Backup bringt jetzt auch die Fotos zurück, mit Datum, Ansicht, Notiz und Verknüpfung zum Gewicht. Commit `72c443f`.

- **Ablauf:** Der Server meldet, welche Fotos fehlen. Der Browser holt sie einzeln aus dem ZIP und lädt sie unverändert über den normalen Foto-Upload hoch.
- **Wiedererkennen:** im selben Konto an der ID, sonst an Erstellungszeitpunkt und Dateigröße. Deshalb gibt der Upload beim Wiederherstellen `createdAt` mit.
- **Unterbrechung:** Beschädigte Fotos werden übersprungen. Bei Verbindungsfehler oder vollem Speicher stoppt das Hochladen. Dasselbe Backup noch einmal einspielen ergänzt den Rest.
- Das Upload-Limit stieg von 60 auf 250 Fotos je Stunde und Konto, damit ein volles Konto (200 Fotos) in einem Durchgang passt.
- Keine Migration. Unit: 1.117 bestanden, 1 übersprungen. Datenbank: 176. E2E: 25 von 25, darunter ein Umzug mit Foto. Build sauber.
- Unabhängiges Review mit `web-security`: sieben Funde, sechs behoben, darunter doppelte Fotos bei zwei gleichzeitigen Wiederherstellungen.
  Offen: Ein abgebrochener Upload belegt seinen Platz bis zu 15 Minuten. Der Dialog weist darauf hin.
- Nicht geprüft: echtes Handy (Bildschirmsperre während des Hochladens), ein Backup mit sehr vielen großen Fotos, HEIC.

## Kleiner Sprint „Updates“

Alle verträglichen Updates sind drin, dazu die GitHub Actions aus Pull Request 12. In der Bedienung ändert sich nichts. Commits: `bbd503b`, `d43bd42`, `f16bf97`.

- **Zurückgestellt**, jeweils eigener Umbau: Prisma 8 (das Dockerfile ruft ein Skript auf, das es dort nicht mehr gibt), TypeScript 7,
  Node 26, nodemailer 11, lucide 1, fontsource 6, Paraglide 3, `@rolldown/plugin-babel` 0.3.
- **jsdom bleibt fest auf 31.0.1.** Mit 31.3 kann Vitest keine Dateien aus Tests lesen. Erst nach einem Vitest-Update erneut versuchen.
- **Dependabot** bündelt nur noch kleine Updates. Große Sprünge kommen einzeln und halten die übrigen nicht mehr auf. TanStack und Prisma bleiben je zusammen.
- **Biome 2.6:** Die Regel `useMathMinMax` ist aus, weil sie Datumstexte mit `Math.min` vergleichen wollte. Das ergäbe `NaN`.
- Unit: 1.109 bestanden, 1 übersprungen. Datenbank: 175. E2E: 25 von 25, lokal mit dem bisherigen Chromium. Der Produktions-Build lief in
  Node 24 mit leerer Datenbank: Migrationen, Anmeldung, Export und CSRF-Schutz in Ordnung.
- Nicht geprüft: `image.yml` mit den neuen Actions (läuft erst beim nächsten Release), echter Mailversand.
- Lokal einmal nötig: `npx playwright install chromium`.
- Unabhängiges Review: kein Blocker, sechs kleine Funde, fünf behoben. Der sechste: Dependabot darf höchstens zehn npm-Pull-Requests offen halten, mit allen großen Sprüngen wird es knapp.
- Dependabot überspringt Prisma 8 und neuere jsdom-Versionen ganz. Nach dem jeweiligen Umbau den Eintrag in `.github/dependabot.yml` löschen.

## Kleiner Sprint „Backup wiederherstellen“

Einstellungen → Daten → „Backup auswählen“ holt Gewichte, Ziele, Körpermaße und Einstellungen aus dem eigenen ZIP zurück.
Vor dem Speichern zeigt der Dialog, was im Backup steckt.

- **Regel:** Es wird nur ergänzt. Vorhandene Tage und das aktuelle Ziel bleiben. Dasselbe Backup zweimal einzuspielen ändert nichts.
  Ein Ziel wird an seinem Erstellungszeitpunkt wiedererkannt. Alles wird gespeichert oder nichts.
- **Nicht dabei:** Erinnerungen, Wochen-E-Mail und Sprache (Fotos: siehe oben). Der Dialog sagt das, außer bei der Sprache.
- Das ZIP wird im Browser gelesen, nur der geprüfte Inhalt geht an den Server. Neue Felder im Export müssen auch in
  `src/features/export/backup-schema.ts`, sonst gehen sie beim Wiederherstellen still verloren.
- Gelöschte und wiederhergestellte Tage bekommen ihre Fotos zurück, wenn diese noch im Konto liegen.
- Beschädigte ZIPs werden über die Prüfsumme erkannt und abgelehnt.
- Keine Migration. Commit `9dcc39f`. Unit: 1.109 bestanden, 1 übersprungen. Datenbank: 175. E2E: 25 von 25. Linter, Typen und Build sauber.
- Unabhängiges Review mit `web-security`: nichts Schweres, acht Funde, sechs behoben. Offen und gering:
  Ziele und Körpermaße sperren beim Speichern die Nutzerzeile nicht (gleichzeitig am zweiten Gerät ist höchstens eine Fehlermeldung möglich),
  und Serverfunktionen prüfen die Eingabe vor der Anmeldung. Eine Größengrenze für Anfragen am Proxy würde Letzteres abfangen.
- Nicht geprüft: Dateiauswahl am echten Handy, ein sehr großes Backup, Screenreader.

## Kleiner Sprint „Ziel und Diagramm“

| Was sich für Nutzer ändert | Commit |
| --- | --- |
| Ein Ziel ohne Startgewicht rechnet ab dem Gewicht am Tag, an dem es gesetzt wurde, nicht mehr ab dem ältesten Eintrag. Gilt für Übersicht, Dialog und Wochen-E-Mail. | `5afc44c`, `c2b4d7f` |
| Der Hinweis im Diagramm bleibt nach jedem Tipp stehen, bis man daneben tippt. Die gewählte Option ist überall abgerundet. | `bb8c7a1`, `c8822e0` |
| E2E-Test für „Ziel beenden“ | `d307087` |

- Keine Migration. Unit: 1.097 bestanden, 1 übersprungen. Datenbank: 169. E2E: 24 von 24. Linter, Typen und Build sauber.
- Unabhängiges Review: nichts Schweres, drei kleine Funde, alle behoben. Keine Rollen aus audit-suite genutzt.
- Der Diagramm-Hinweis ist nur in der Handy-Ansicht von Chromium geprüft, nicht auf einem echten Gerät.
- Stolperfalle: Eine frühere Migration hat alle alten Ziele als „Abnehmen“ gespeichert. Deshalb entscheidet das Startgewicht
  über die Richtung, nicht der Zieltyp. Nicht umdrehen.

## Was in Sprint 2 fertig wurde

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

## Prüfstand von Sprint 2

- Unit: 1.090 bestanden, 1 übersprungen. Datenbank: 167 bestanden. Linter und Typen sauber.
- E2E: 23 von 23 bestanden. Build erfolgreich.
- CSRF-Schutz: fremde Herkunft bekommt am Dev-Server 403.
- Unabhängiges Code-Review: nichts Schweres, drei Funde, alle behoben und mit Tests abgesichert.

**Nicht geprüft:**
- **Echte Handys.** Wichtigster Punkt: das Skalenband, also Ziehen gegen Wischen in Safari und Chrome.
- Der Produktions-Build wurde gebaut, aber nicht gestartet. Er verweigert mit den lokalen Zugangsdaten zu Recht den Start.
- E-Mails, installierte PWA und Service Worker, Screenreader, HEIC und Kamera.
- Die Prüfung auf geleakte Passwörter gegen den echten Dienst (lokal abgeschaltet).

## Nächster Sprint, in dieser Reihenfolge

1. **Abnahme am echten Handy** (S): Skalenband, Gewichtsdialog, Übersicht, hell und dunkel. Zuerst, weil daraus Korrekturen folgen können.
2. **Große Versionssprünge** (M): Nur Prisma 8 steht noch aus. TypeScript 7, Node 26, nodemailer 11, lucide 1, fontsource 6, Paraglide 3 und `@rolldown/plugin-babel` 0.3 sind seit `v0.6.0` drin.
3. **Kleinigkeit** (S): `change_email_not_configured` ist in der Oberfläche nicht mehr erreichbar.
4. **N4 Erinnerungen ohne Mailserver** (L): Web-Push, nur wenn jemand in der Familie Erinnerungen vermisst.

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

**Offen für den Inhaber:** Passt die Tippfehler-Grenze im Alltag?

## Aufräumen

In der lokalen Entwicklungsdatenbank liegen viele Testkonten mit `@example.com` (`mock-`, `devb-`, `devg-`, `audit-`, `look-`, `fix-`, `sprint3-` und die der E2E-Tests). Sie stören nicht. Vor dem Löschen den Inhaber fragen.

## Arbeitsweise

`/sprint` prüft das Limit und schlägt kleine Aufgaben vor, `/sprint gross` startet den großen Ablauf (`~/.claude/skills/sprint/`). Der kleine Sprint „Ziel und Diagramm“ kostete rund 8 Prozentpunkte. Aus diesem Sprint gelernt: Audit und Plan kosteten zusammen fast die Hälfte des 5-Stunden-Limits, die Umsetzung mit genauem Plan nur rund 30 Prozentpunkte.
Genutzt wurden die Anleitungen `frontend-design`, `web-security` und die Barrierefreiheits-Rolle aus audit-suite, direkt aus den Dateien gelesen. Die übrigen Rollen liefen in diesem Sprint nicht.
