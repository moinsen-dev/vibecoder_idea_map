# Idea Map: nächstes Level

Stand: 2026-12-22. Status: **lokaler Prototyp auf `prototype/does-it-exist`, nicht live, Richtung nicht entschieden.**

## Befund

- Live stehen 16 Ideen, soweit erkennbar alle aus eigenen Projekten, alle verorteten in Deutschland (10 in Hamburg),
  5 ohne Ort. Ein Globus mit einem einzigen Cluster lädt nicht zum Stöbern ein.
- Wer einreicht, bekommt nichts zurück: keine Besucher, keine Erkenntnis, der Link zur Quelle ist `nofollow`,
  geteilte Ideen-Seiten haben kein Vorschaubild.
- „Looking for / offers“, Vorschläge und Kontaktanfragen (Paket 4) sind fast derselbe Kern wie bei TinIdeas
  („Share an idea and find collaborators“). Die Kannibalisierung ist also schon da.
- Verzeichnisse allein bringen kaum Besucher:
  [ein Startup](https://greateststartups.com/blog/startup-directories-real-traffic) zählte rund 10 von 3.601 Besuchern
  aus allen Verzeichnissen zusammen; Suche, KI-Assistenten und X brachten mehr als 20-mal so viel.
  [Astro Discover](https://dev.to/astro_discover_7/76k-views-221-comments-54-clicks-the-uncomfortable-truth-i-learned-scaling-my-0-directory-past-512j)
  berichtet, dass Einreicher ihr Projekt eintragen und den Tab schließen.
- Gegenbeispiel: [OpenAlternative](https://dirstarter.com/blog/openalternative-case-study) startete mit rund 70 von Hand
  gesammelten Projekten und beantwortet eine Frage von Suchenden; laut Betreiber etwa 200.000 Besucher im Monat.

## Richtung: „Gibt es das schon?“

Die Karte dient zuerst dem Suchenden. Man beschreibt, was man bauen oder haben möchte, und sieht, wer schon daran
arbeitet, wie nah es ist und wo nichts ist.

1. **Finden:** ein Feld auf der Startseite, ohne Konto. Ergebnis sind die nächsten Projekte oder eine ehrliche Lücke.
2. **Stöbern:** eine Landkarte nach Themen statt nach Orten. Nachbarn lösen ähnliche Probleme, leere Flächen sind
   Lücken. Der Globus bleibt als zweite Ansicht.
3. **Füllen:** die Karte liest täglich neue öffentliche Projekte selbst. Jeder Eintrag nennt die Quelle, ist als
   „nicht vom Macher eingetragen“ gekennzeichnet und lässt sich übernehmen oder entfernen.
4. **Grund zum Einreichen:** sofort die fünf nächsten Nachbarn und was das eigene Projekt unterscheidet; danach
   wöchentlich, wie oft in der Nähe gesucht und geklickt wurde. Das ist ein Nachfrage-Signal statt eines Eintrags.

## Grenze zu TinIdeas

| | Idea Map | TinIdeas |
|---|---|---|
| Gegenstand | Was es schon gibt (öffentlicher Link) | Was noch werden soll (auch ohne Link) |
| Frage | Gibt es das schon? Wer baut es? | Wer macht mit? |
| Beteiligung | keine Stimmen, keine Kontakte | Stimmen, Rollen, Mitstreiter |

Übergaben: Lücke gefunden → „Als Idee auf TinIdeas aufschreiben“. Eigenes Projekt gefunden → „Mitstreiter auf
TinIdeas suchen“. Dafür verschwinden Suchen/Bieten und Kontaktanfragen von der Oberfläche und aus dem MCP-Server.

## Probe vom 2026-12-22

628 Projekte (16 von der Karte, 612 „Show HN“ aus vier Wochen mit mindestens 5 Punkten), lokal mit
`embeddinggemma:300m` in 9 Sekunden eingebettet, zehn Suchfragen, Treffer von mir gesichtet:

- Bonblick 0,51 (deutsch 0,60), Secretariat 0,56, Kinpal 0,47: jeweils Platz 1. „AI models locally“: vier passende, ab 0,44.
- Lücken: Babysitter 0,18, Werkzeug leihen 0,30, Schlaf ohne Wearable 0,33.
- Schwäche: „Spreadsheet into web app“ liefert Unpassendes mit bis zu 0,43. Eine feste Schwelle reicht nicht; das lokale
  Modell muss die ersten Treffer gegenprüfen. „Lücke“ heißt immer nur „auf dieser Karte nicht gefunden“.

Bei „Show HN“ erschienen in sieben Tagen 1.306 Beiträge. Die KI auf dem AX41 brauchte im Test 10 bis 31 Sekunden je Seite,
150 neue Projekte pro Woche sind also machbar.

## Prototyp vom 2026-12-22

Uli hat den Prototyp beauftragt. Er läuft nur lokal, mit 146 echten Projekten (16 öffentliche Ideen der Live-Karte plus 130 aus
„Show HN“ ab 5 Punkten), gelesen von `qwen3.5:4b-mlx`. 59 Seiten wurden abgewiesen oder waren nicht lesbar.

- **Finden** unter `/`: Beschreibung oder Projekt-Link in ein Feld; die Nachbarn erscheinen sofort, das Urteil nach der
  KI-Prüfung. Ein Link, der noch nicht auf der Karte ist, geht über den vorhandenen Vorschlagsweg. Der Globus liegt
  unter `/live`.
- **Themenkarte** (`GET /api/landscape`): UMAP mit festem Startwert, Gebiete nach gemeinsamen Schlagworten benannt.
- **Übergabe:** Lücke → „Start the idea on TinIdeas“, eigenes Projekt → „Find collaborators on TinIdeas“. Der Suchtext
  geht nicht mit.
- **Datenschutz:** Beschreibungen stehen nur im Anfragekörper, werden nicht gespeichert (Test prüft die Datenbank)
  und verlassen den Server nicht.

**Antwortqualität** (`server/finder-eval.ts`, echtes Modell, 28 feste Fragen): 13 von 14 beim Abstimmen, 14 von 14 in der
zurückgehaltenen Hälfte. Das passende Projekt stand immer auf Platz 1. Die erste Fassung mit nur einem Durchgang sagte in
drei von sechs Fragen zu Unrecht „Ja“; deshalb prüft die KI jedes „Ja“ noch einmal einzeln. Bekannter Fehler: „Plan meals for
a family with allergies“ trifft Cenavo. Einschränkung: Die Fragen stammen von mir, nach Blick auf die Projektliste, sind
also leichter als echte. Eine Prüfung dauert auf dem Mac 5 bis 8 Sekunden; auf dem AX41 mit Gemma ist nichts gemessen.

Von der KI formulierte Erklärungen („macht X statt Y“) sind wieder draußen: Sie enthielten Erfundenes über fremde
Projekte. Gezeigt wird die gespeicherte Zusammenfassung.

**Nicht gebaut:** tägliches Einlesen im Betrieb, Kennzeichnung „nicht vom Macher eingetragen“, Übernehmen/Entfernen
durch den Macher, Nachfrage-Signal, Entfernen von Suchen/Bieten und Kontaktanfragen, Rechts- und Datenschutztexte.

**Tests:** 180 Unit-Tests grün. Browsertests (Desktop und Handy): 58 grün, 3 rot, 3 übersprungen, alle roten auf der
Globus-Seite bei stark ausgelastetem Mac (Last über 130). „Suggest a link“ scheitert auch auf dem unveränderten Stand in 2 von 3
Läufen; „pointer flick“ auf
beiden Ständen in 2 von 2. „shooting star“ war einzeln wiederholt grün. Alle drei auf ruhigem Mac noch einmal laufen lassen. Die neuen Tests der Finden-Seite sind grün.

**Große Karte (22.12.):** 746 Projekte, davon 600 neu aus 26 Wochen „Show HN“. 139 Seiten fehlen, weil die KI auf dem
überlasteten Mac nicht antwortete. Gemessen auf dem Nobara-Rechner mit `qwen3.5:4b`, 40 Fragen:

| Fragen | richtig | unpassendes „kommt nahe“ bei Lücken |
|---|---|---|
| 14 zum Abstimmen | 13 | 1 (Cenavo bei Essensplanung) |
| 14 früher zurückgehalten | 11 | 0 |
| 12 neue, erst nach der letzten Änderung benutzt | 11 | 0 |

Vorher sagte die Seite bei den meisten Lücken „kommt nahe“ und zeigte Unsinn (billiges Essen bei „Parkplatz finden“). Seitdem
prüft die KI auch diese Treffer einzeln. Falsch: Mitspieler für Brettspiele (falsches Ja), RCHIVE (übersehen), MailAccess
(nur „kommt nahe“). Vertretbar, aber als falsch gezählt, weil die Erwartung von der kleinen Karte stammt: Erinnerungs-App bei
Medikamenten, RainbowSay bei Spanisch. Ein Urteil dauert dort 3 bis 10 Sekunden. Nach jedem Start und jeder Änderung der
Karte berechnet der Server die Themenkarte neu und antwortet so lange nicht (rund 10 Sekunden); vor dem Live-Gang auslagern.
Die Sammlung ist stark auf Entwicklerwerkzeuge ausgerichtet; wer nicht programmiert, sieht öfter Lücken.

Vorbereitung des Tests mit fünf Fremden: `docs/23`. Einträge, die das Skript gefunden hat, tragen „found publicly, not added by its
maker“ (Tabelle `prototype_found`, nur im Prototyp; live braucht es eine Migration).

Starten: `npx tsx server/prototype-seed.ts 130` (braucht `DATABASE_PATH` mit „prototype“ im Namen), dann die
Vorschau `idea-map-prototype`.

## Vor dem Live-Gang zu klären

- Fremde Projekte ohne Einreichung aufzunehmen widerspricht `docs/10` (Veröffentlichung nur durch Mitglied oder
  Vorschlag). Es braucht eine Entscheidung, `docs/09`, den Datenschutztext und eine rechtliche Prüfung
  (Nutzungsvorbehalte der Seiten, `robots.txt`, Informationspflicht, keine Personennamen).
- Suchanfragen auszuwerten ist ein neues Signal: nur zusammengefasst, erst ab einer Mindestzahl, kein Text an Einreicher.
- Themenkarte statt Globus ändert die abgenommene Gestaltung.

## Woran wir es messen

Vor einer Veröffentlichung beantworten 5 fremde Menschen je 3 eigene Fragen mit der Karte. Weiter, wenn mindestens
3 von 5 etwas finden, das sie nicht kannten. Sonst stoppen, bevor Reichweite aufgebaut wird.
