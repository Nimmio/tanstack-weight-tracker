# Übergabe nach Sprint 3

Stand: 2027-01-02, Branch `feat/sprint-3`. Live läuft `v0.6.0`. Grundlage: Audit `09-audit-sprint-3.md` (Note 8,5/10), Plan `10-umsetzungsplan-sprint-3.md`. Ältere Sprints: `08-uebergabe-naechster-sprint.md`. Projektregeln: `CLAUDE.md`.

## Was fertig ist

| Thema | Was sich für Nutzer ändert | Commit |
| --- | --- | --- |
| Foto-Upload | Bricht nach 30 Sekunden ohne Fortschritt mit klarer Meldung ab. Fehlversuche sperren nicht mehr für 15 Minuten. | `8c93026` |
| Foto-Dialog | „Upload abbrechen“, die Auswahl bleibt. Jedes Foto bekommt sein eigenes Datum, wenn möglich aus dem Foto. | `366f81e` |
| Foto am Gewicht | Ein Fehler bleibt sichtbar, bis man es erneut versucht oder ihn schließt. Auch beim Bearbeiten. | `6ac4ef7` |
| Diagramm | Gelb ist nur noch der 7-Tage-Durchschnitt, Fotopunkte sind neutral. Die Linien erscheinen sofort. | `108866e` |
| Zielknopf | In der Gewichtskarte statt in einer eigenen Zeile, ohne Ziel nur noch ein Knopf. | `bfe2d4e` |
| Kleinigkeiten | Vergleich zeigt das nächste Gewicht innerhalb von 3 Tagen, falsches Passwort am Feld beim Kontolöschen, Filter nebeneinander, Meldungen verdecken keine Dialoge. | `a8a3a75` |
| Demo | Die App als reine Dateien, ohne Server und Datenbank, mit Beispieldaten. | `fceb4d8` |

Keine Migration, keine neue Abhängigkeit.

## Demo

- `npm run dev:demo` (Port 3100), `npm run build:demo` (Ordner `dist-demo/`), `npm run test:demo`.
- Eine Datei in `src/demo/overrides/` ersetzt im Demo-Build die Datei mit demselben Pfad in `src/`. Ein Test schlägt fehl, wenn eine Serverfunktion kein Gegenstück hat. Lädt die Demo Servercode, bricht der Build ab.
- **Veröffentlichung:** GitHub Pages mit Quelle „GitHub Actions“ und die Repository-Variable `DEMO_PAGES` = `true`. `demo.yml` veröffentlicht bei jedem Push auf `main`, zum ersten Mal mit dem Merge dieses Sprints. Adresse: https://nimmio.github.io/tanstack-weight-tracker/
- Eigene Fotos verschwinden beim Neuladen. Das Bild für README und Link-Vorschau ist `src/demo/preview.png` (1200 × 630, von Hand aus der Demo erstellt).

## Prüfstand

Unit: 1.266 bestanden, 1 übersprungen. Datenbank: 189. E2E: 28 von 28. Demo: 4 von 4, als fertige Dateien in einem Unterordner. Linter, Typen und beide Builds sauber. Wiederverwendete Upload-Plätze sind gegen das lokale Garage geprüft.

**Nicht geprüft:** echte Handys und Safari, echtes Funkloch (nur nachgestellt), HEIC vom iPhone, Screenreader, E-Mails, Demo auf GitHub Pages.

## Review

Unabhängiges Review mit `web-security`: nichts Schweres, drei Funde, alle behoben und mit Tests abgesichert (`0be2b14`): geänderte Angaben beim Wiederholen, Foto zu einem gelöschten Eintrag, kleine Lücke in der Speichergrenze.

## Offen, in dieser Reihenfolge

1. **Demo nach dem Merge prüfen** (S): Lief `demo.yml` durch, und lädt die Seite? Danach den Link ins README und ins Portfolio.
2. **Anmeldebremse im Cluster** (S): `TRUSTED_PROXY_HEADER` fehlt dort, deshalb ist die Begrenzung falscher Anmeldungen aus. Der Inhaber hat zugestimmt, das beim nächsten Ausrollen zu ergänzen. Danach prüfen, dass sie greift.
3. **Abnahme am echten Handy** (S): Skalenband, Foto hochladen, Aufnahmedatum, Bildschirmsperre beim Hochladen.
4. **Prisma 8** (M): eigener Branch, das Dockerfile muss umgebaut werden.
5. **Aufräumen** (S): `change_email_not_configured` ist in der Oberfläche nicht mehr erreichbar.
6. **N4 Web-Push** (L): nur wenn jemand in der Familie Erinnerungen vermisst.

## Entscheidungen

| Entscheidung | Von |
| --- | --- |
| Zielknopf oben rechts in der Gewichtskarte (E11) | Inhaber, nach Bild |
| Demo ohne Server und Datenbank für das Portfolio | Inhaber |
| Aufnahmedatum automatisch eintragen, mit Hinweis (E12) | Empfehlung des Audits |
| „Ziel erreicht“ zählt weiter nach dem Tageswert (E13) | Empfehlung des Audits |
| GitHub Pages als Ort für die Demo | Inhaber |

## Arbeitsweise

Audit und Plan kosteten zusammen rund ein Drittel des 5-Stunden-Limits, die Umsetzung mit sieben Paketen rund 45 Punkte. Upload-Kern und Demo liefen auf dem stärkeren Modell, die übrigen fünf Pakete auf einem günstigeren, ohne Nacharbeit.
Genutzte Anleitungen: `audit-as-ux-eng`, `audit-as-design-eng`, `web-security` (Audit), `audit-as-repo-maintainer`, `audit-as-prod-readiness` (Plan). Die übrigen Rollen liefen nicht.
