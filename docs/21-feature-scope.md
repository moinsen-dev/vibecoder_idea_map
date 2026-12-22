# Idea Map — Feature-Umfang „nutzbar und anziehend“

Stand: 2026-12-21. Status: **Paket 1–4 live** (Paket 1–3 seit 2026-12-20 mit Schema 9, Paket 4 seit 2026-12-20 mit Schema 10: lokale Embeddings, Suchen/Bieten, Kontaktanfragen, MCP-Server mit Geräte-Anmeldung). Danach live: Ideen nur auf Englisch, Sternschnuppe, Vorschläge ohne Konto (Schema 11, seit 2026-12-21 von der lokalen KI statt vom Betreiber geprüft). Lokal gebaut, nicht live: Kontakt nur noch zu Menschen, die ein Projekt als eigenes angeben, mit Mail-Hinweis und Zähler (Schema 12, siehe `docs/24-tinideas-verknuepfung.md`, Paket A).
Grundlage: Live-Seite https://ideamap.moinsen.dev (Schema 8), `docs/01`, `docs/10`.

## Was heute nicht trägt (gemessen am 2026-12-20)

1. **Agenten sehen nichts.** Jede Anfrage ohne Browser (curl, ClaudeBot, GPTBot) bekommt
   von Cloudflare „Just a moment…“ mit Status 403, auch `/api/ideas` und `/api/health`.
   `robots.txt` und `llms.txt` liefern die App-HTML statt Text.
2. **Ideen haben keine eigene Adresse.** Eine Idee lässt sich nicht verlinken, teilen oder
   von einer Suchmaschine/einem Agenten lesen (die Seite ist reines JavaScript).
3. **Eigene Einreichungen sind unsichtbar.** Es gibt keine Liste „Meine Ideen“, kein
   Bearbeiten, kein Neu-Einlesen und kein Entfernen. Nur das ganze Konto lässt sich löschen.
4. **Der Globus erklärt sich nicht.** Keine Legende; Farben und Punkte sind nicht anklickbar.
5. **Stats sind dünn.** Gezählt wird nur, was gerade im Feed geladen ist; keine Zeitreihe,
   keine Typen, keine Tags, kein Klick in eine Liste.
6. **Doppelte Hürde beim Einreichen.** Anmeldung (Cloudflare Access) **und** Turnstile
   „Bestätigen Sie, dass Sie ein Mensch sind“.

## Leitlinie

Klein genug, dass alles wirklich funktioniert; groß genug, dass ein Besucher in zehn Sekunden
versteht, was er sieht, etwas Interessantes findet und einen Grund hat, wiederzukommen oder
selbst etwas einzutragen. Jede Funktion muss für Menschen **und** lesende Agenten gleich
gut erreichbar sein.

## Paket 1 — Funktioniert für alle (zuerst)

| # | Feature | Was der Nutzer davon hat | Aufwand |
|---|---|---|---|
| 1.1 | **Lesen ohne Hürde:** Bot-Challenge nur noch auf Schreibpfaden, Lesepfade (`/`, `/i/*`, `/api/ideas`, `/api/stats`, `/llms.txt`, `/sitemap.xml`) für alle frei, mit Rate-Limit am Origin | Agenten, Suchmaschinen und Link-Vorschauen sehen den Inhalt | 15 Min Code + Cloudflare-Änderung (live, braucht dein Ja) |
| 1.2 | **Turnstile raus.** Einreichen nur angemeldet; Schutz über Konto, Tageslimit pro Konto und das bestehende Abuse-Scoring | ein Schritt weniger, keine Bot-Frage | 30 Min |
| 1.3 | **Anmelden per E-Mail-Code** mit Wegwerf-Adressen-Sperre (Offline-Liste `disposable-email-domains`, MX-Prüfung, Plus-Alias normalisiert, Limit pro Adresse) | Konto in einer Minute, Spam-Konten kommen nicht durch | siehe Entscheidung 2 |
| 1.4 | **Eigene Seite pro Idee** `/i/<id>`: serverseitig gerendert, mit Titel, Zusammenfassung, Typ, Stadt, Quelle, Open-Graph-Bild | teilbar, verlinkbar, für Agenten und Suche lesbar | 60 Min |
| 1.5 | **Maschinenlesbar:** `llms.txt`, `robots.txt`, `sitemap.xml`, `/api/ideas` mit Filtern (`type`, `category`, `country`, `q`, `since`), JSON-Feed/RSS, kurze OpenAPI-Beschreibung | Agenten können suchen und zitieren | 45 Min |

## Paket 2 — Versteht man sofort (Lockmittel zum Schauen)

| # | Feature | Was der Nutzer davon hat | Aufwand |
|---|---|---|---|
| 2.1 | **Klickbare Legende** am Globus: Typen (App, Tool, Automation, Experiment) mit Farbe und Anzahl; Klick filtert Globus und Feed | sofort klar, was die Punkte sind | 40 Min |
| 2.2 | **Klick auf Stadt/Land** öffnet die Liste der Ideen dort | „was wird in Hamburg gebaut?“ | 30 Min |
| 2.3 | **Stats aus der Datenbank statt aus dem Feed:** Ideen pro Woche (Zeitreihe), Verteilung nach Typ und Kategorie, Top-Tags, Länder/Städte-Rangliste, neueste Länder; jede Zahl klickbar in eine gefilterte Liste | die Karte wirkt lebendig und durchsuchbar | 60 Min |
| 2.4 | **Suche und Filter** in Explore (Text, Typ, Kategorie, Land) mit teilbarer URL | gezielt stöbern | 40 Min |
| 2.5 | **Einstiegssatz und leere Zustände:** ein Satz oben („Was Menschen gerade mit KI bauen — weltweit“), Hinweis „Eigene Idee eintragen“ nach dem ersten Stöbern | niemand fragt sich „und jetzt?“ | 20 Min |

## Paket 3 — Meine Ideen (Grund, ein Konto zu haben)

| # | Feature | Was der Nutzer davon hat | Aufwand |
|---|---|---|---|
| 3.1 | **Meine Einreichungen:** Liste mit Status (wartet, veröffentlicht, abgelehnt mit Grund, technisch gescheitert → „erneut versuchen“) | sieht, was mit dem Link passiert ist | 45 Min |
| 3.2 | **Neu einlesen:** die Quelle erneut analysieren lassen; ergibt eine neue Revision, alte bleibt in der Historie | „aktualisiere meine Idee“ | 30 Min |
| 3.3 | **Bearbeiten:** Titel, Zusammenfassung, Stadt, Tags; sichtbar als „vom Einreicher bearbeitet“ | Korrekturen ohne Meldeformular | 45 Min |
| 3.4 | **Zurückziehen:** Idee öffentlich ausblenden (archivieren), Revisionen bleiben privat erhalten | Kontrolle über das Eigene | 20 Min |

## Paket 4 — Zusammenbringen (erst nach Paket 1–3)

| # | Feature | Was der Nutzer davon hat | Aufwand |
|---|---|---|---|
| 4.1 | **Ähnliche Ideen** auf jeder Ideen-Seite (gleiche Kategorie, Tags, Typ; Grund wird genannt) | entdeckt Verwandtes, auch ohne Konto | 40 Min |
| 4.2 | **„Ich suche …“-Marke** an eigenen Ideen: Tester, Mitstreiter, Feedback, Integration; öffentlich sichtbar und filterbar | Signal: hier darf man anklopfen | 40 Min |
| 4.3 | **Kontaktanfrage mit Doppel-Opt-in:** kurze strukturierte Anfrage, Mail-Adresse erst nach Annahme | Menschen mit ähnlichen Ideen finden sich, ohne offenes Postfach | 90 Min |

**Gebaut (2026-12-20, lokal):**

- 4.1 Ähnlichkeit: `embeddinggemma:300m` über das lokale Ollama berechnet je Idee einen Vektor aus den öffentlichen
  Feldern. Schwellen nach Messung: ab 0,78 „described alike“, ab 0,65 „works on a related problem“ (gleiche Idee
  0,83–0,87, auch Deutsch↔Englisch; verwandtes Problem 0,67–0,69; fremd 0,45–0,56). Dazu gemeinsame Tags, Kategorie,
  Typ. Immer mit Grund, nie mit Punktzahl. Abschaltbar je Idee und je Konto.
- 4.2 Suchen und Bieten: fünf „looking for“- und fünf „offers“-Marken, öffentlich, filterbar (`?need=`), 90 Tage gültig.
  Passende Paare (Tester ↔ bietet Testen usw.) werden unter „My ideas“ vorgeschlagen.
- 4.3 Kontaktanfrage: Anliegen, eigene Idee, Notiz ≤ 500 Zeichen; annehmen, ablehnen, blockieren, melden, zurückziehen,
  beenden. E-Mail erst nach Annahme, 5 pro Tag, 20 offen, 30 Tage gültig. Gegenseitige Anfragen werden nicht doppelt
  angeboten.
- Agenten: MCP-Server in `mcp/` mit Geräte-Anmeldung (`/connect?code=`, Freigabe nach dem Access-Mailcode), Token 90 Tage.
  Agenten verwalten eigene Ideen und lesen Vorschläge und Anfragen; anfragen können nur Menschen im Browser.

## Bewusst nicht dabei

Kommentare, Likes, Follower, offene Nachrichten, öffentliche Profilseiten, Ranglisten von
Personen, Werbung, Tracking, Bezahlung. Bleibt wie in `docs/10`.

## Was sich gegenüber den Verträgen ändert

- `docs/10` verlangt Turnstile vor jeder Einreichung und Bearbeitungsrechte nur nach
  verifiziertem Claim. Paket 1.2 und 3.3/3.4 ändern beides: Der Einreicher darf seine Idee
  bearbeiten und zurückziehen, **solange kein anderer einen verifizierten Claim hat**; der
  Claim bleibt der Weg für das Abzeichen „Creator“.
- Paket 1.3 (eigener Mail-Versand) wäre ein neuer externer Dienst und braucht im selben
  Release eine Änderung an `docs/09` und am öffentlichen Datenschutztext.
- Öffnen der Lesepfade (1.1) ändert die Cloudflare-Zone; das ist eine Live-Änderung.

## Reihenfolge und Prüfung

Paket 1 → 2 → 3 → 4, jedes Paket mit `npm run check`, `npm run test:e2e`, Desktop- und
Mobil-Screenshots und einem Agenten-Test (curl ohne Browser liest Idee, Liste, Stats).
Summe Paket 1–3 etwa 9 Stunden Agentenzeit; Paket 4 etwa 3 Stunden.
