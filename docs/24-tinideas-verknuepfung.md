# Idea Map und TinIdeas: Abgrenzung, Synergien, Verknüpfung

Stand: 2026-12-22. Status: **Konzept, nichts gebaut, keine Entscheidung getroffen.**
Grundlage: beide Repos und beide Live-Seiten, gelesen und gemessen am 2026-12-22.

## In einem Satz

Die Idea Map beantwortet **„Was gibt es, und wo?“**. TinIdeas beantwortet **„Wer macht mit, und wie geht es weiter?“**.
Die Karte ist der Einstieg, TinIdeas der nächste Schritt für Ideen, deren Urheber mehr will als einen Punkt auf der Karte.

## Abgrenzung

| | Idea Map | TinIdeas |
|---|---|---|
| Rohstoff | ein öffentlicher Link | ein Gedanke, ein Link oder ein Repo |
| Wer trägt ein | jeder, auch ohne Konto, auch Fremdes | meist der Urheber, mit Konto |
| Wer schreibt den Text | lokale KI aus der Quelle, Einreicher darf korrigieren | der Urheber, mit KI-Hilfe |
| Tiefe | Titel, Kurztext, Typ, Ort, Tags | Problem, Zielgruppe, Lösung, Nutzen, Pitch, Phase |
| Unfertiges und Privates | nein, nur konkrete öffentliche Projekte | ja, private Entwürfe |
| Suchen und Finden | 5 Bedarfe, 5 Angebote | ein Gesuch mit Aufgabe, Aufwand, Gegenleistung |
| Rollen nur hier | erste Kunden, Integration, alle Angebote | Investor, Sponsor, Mentor, Mitgründer |
| Kontakt | Anfrage, nach Annahme sehen beide die E-Mail | Bewerbung mit Nachrichtenverlauf und Hinweis an den Urheber |
| Geld | kostenlos | Pro-Abo |

Nicht vermischen: Die Karte bekommt keine Entwürfe, keine Nachrichten und keine Investorensuche (`docs/10`).
TinIdeas bekommt keine zweite Weltkarte.

## Synergien

1. **Die Karte füllt den Eingang von TinIdeas.** Ein Link genügt, keine Hürde, kein Konto. Kajuto nennt als
   riskanteste Annahme von TinIdeas, dass auf beiden Seiten genug Menschen teilnehmen.
2. **TinIdeas gibt der Karte Tiefe.** Ein Punkt kann zeigen: „Sucht Tester, Details auf TinIdeas“.
3. **Die Bedarfe passen zueinander:** Tester → Tester, Mitstreiter → Developer/Designer/CoFounder,
   Design-Partner → PilotPartner. Erste Kunden und Integration haben in TinIdeas keine Entsprechung.
4. **Wenig Überschneidung heute:** 16 Ideen auf der Karte, 11 öffentliche in TinIdeas. Dieselbe Quelle haben nur
   TesterPayKit und `kmu.moinsen.dev`; Kajuto steht in TinIdeas noch als „Klabauter“ mit anderer Adresse.
   `kmu.moinsen.dev` ergibt auf der Karte drei Ideen, in TinIdeas eine. Automatisches Zuordnen über die Adresse
   wäre also falsch; der Urheber muss die Verbindung selbst setzen.

## Kontakt zum Menschen hinter der Idee

**Das gibt es schon, live seit 2026-12-20.** Bei 13 von 16 Ideen ist die Anfrage offen. Sie trägt aber noch nicht:

| Lücke | Beleg | Folge |
|---|---|---|
| **Der Einreicher gilt als Urheber.** | `server/connections.ts:73` (`ideaOwner`): ohne bestätigten Nachweis zählt, wer den Link eingetragen hat. Die Seite schreibt „Connect with the maker“. Alle 16 Ideen stehen auf `unclaimed`. | Trägt jemand ein fremdes Projekt ein, landen Anfragen an den Urheber bei ihm. |
| **Niemand erfährt von einer Anfrage.** | Im Server gibt es keinen Mailversand und in der Oberfläche keinen Zähler; sichtbar nur unter „My ideas“. | Anfragen verfallen nach 30 Tagen ungelesen. |
| **Ohne Konto eingetragene Ideen haben keinen Ansprechpartner.** | 3 von 16 (`contact.available: false`), dazu jeder künftige Vorschlag ohne Konto. | Je besser die Karte als Einstieg funktioniert, desto mehr Ideen haben keinen Kontaktweg. |

TinIdeas hat die erste Lücke schon geregelt: Bei „entdeckten“ Produkten lehnt es Bewerbungen ab und verweist auf die Quelle
(`backend/functions/api/src/routes.ts:274`). Diese Regel übernimmt die Karte.

### Zielbild

- **Beim Eintragen eine Frage:** „Ist das deins?“ Ja → Kontakt offen. Nein → als Fundstück gekennzeichnet.
- **Fundstück:** statt „Ask the maker“ zwei Wege: „Zur Quelle“ und „Das ist meine Idee“ (vorhandener Nachweis-Ablauf).
  Kein Suchen fremder Kontaktdaten, keine Mail an Menschen, die nie zugestimmt haben.
- **Benachrichtigung:** eine Mail „Jemand möchte dich zu X sprechen“ ohne Inhalt der Anfrage, abschaltbar,
  dazu ein Zähler am Konto.

## Der gemeinsame Weg

1. **Entdecken** auf der Karte, ohne Konto.
2. **Ansprechen** über die Karte: kurze Anfrage, beide müssen zustimmen.
3. **Weiterentwickeln:** Unter „My ideas“ steht für eigene Ideen „Auf TinIdeas ausbauen“. Der Knopf öffnet
   `https://tinideas.app/app/submit?url=<Quelle>`. Diesen Eingang gibt es schon (`app_router.dart`, `sharedInputFrom`);
   der Urheber entscheidet dort selbst, was er übernimmt.
4. **Zurück zur Karte:** Der Urheber trägt die Adresse seiner TinIdeas-Seite ein. Der Punkt zeigt dann „Mehr auf TinIdeas“.

Bewusst nicht: gemeinsames Konto, Datenabgleich zwischen den Servern, automatisches Anlegen, gemeinsamer Posteingang.
Zwischen den Produkten geht nur ein öffentlicher Link über, und nur, wenn der Urheber klickt.

## Pakete

**Stand 2026-12-22:** Paket A ist lokal gebaut (Branch `claude/contact-repair`, Schema 12), nicht live. B und C sind nicht
begonnen.

| Paket | Inhalt | Zeit | Hängt an |
|---|---|---|---|
| A · Kontakt, der ankommt | „Ist das deins?“, Fundstück-Kennzeichnung, Mail-Hinweis, Zähler | ca. 45 Min | Migration 12, Datenschutztext (`docs/09`), Mail-Absender |
| B · Brücke zu TinIdeas | Knopf unter „My ideas“, Feld für die TinIdeas-Adresse, Link am Punkt | ca. 25 Min | Datenschutztext; Kennzeichnung als Moinsen-Angebot (`docs/10`, House promotion) |
| C · Gegenrichtung | „Auf der Idea Map zeigen“ in TinIdeas | ca. 20 Min | TinIdeas-Release |

**Reihenfolge A, dann B, dann C.** Ohne A schickt die Karte Menschen in Anfragen, die niemand liest oder die beim Falschen landen.

**Vor dem Livegang von B:** Laut `STATE.md` von TinIdeas sind dort alle KI-Funktionen live gestört, bis der Umstieg auf OpenAI
veröffentlicht ist. Das Auslesen des übergebenen Links gehört dazu. Vorher würde der Knopf in einen kaputten Ablauf führen.

## Offene Entscheidungen

1. Wo beginnt der Kontakt? **Empfehlung: auf der Karte**, TinIdeas erst für die Zusammenarbeit danach.
   Alternative: Kontakt nur in TinIdeas. Dann braucht jeder ein zweites Konto, bevor er „Hallo“ sagen kann.
2. Was passiert mit den 13 Ideen, die heute offen sind? Vorschlag: Alle sind über das eigene moinsen-Konto eingetragen
   und können bei der Umstellung als „eigene“ bestätigt werden.
