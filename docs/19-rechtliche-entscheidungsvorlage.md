# Idea Map – Rechtliche Entscheidungsvorlage für den Schema-3-Livegang

Stand: 2026-12-19 · Gilt für: Tag `schema3-v1-final` · Ersetzt nicht `docs/14`, sondern bereitet dessen Sign-off vor.

**Keine Rechtsberatung.** Diese Vorlage ordnet ein, was die App tatsächlich tut, und schlägt je Punkt eine Entscheidung vor. Uli entscheidet als verantwortlicher Betreiber selbst (Variante A vom 2026-12-19). Ist ein Punkt unsicher oder steigt das Risiko (fremde Personen, Beschwerden, Reichweite), ist eine Fachanwältin oder ein Fachanwalt der richtige nächste Schritt.

## Ausgangslage, die alle Punkte prägt

- Kostenloses Angebot, kein Verkauf, keine Werbung, keine Analyse-Dienste, kein externes KI-Modell.
- Betreiber: Ulrich Diedrichsen als natürliche Person (Einzelunternehmen), Kippingstraße 27, 20144 Hamburg, USt-IdNr. DE299425124, `business@moinsen.dev`.
- Hosting ab diesem Livegang: Hetzner-Dedicated-Server AX41 (statt der bisherigen Hetzner-Cloud-VM). Cloudflare für Edge, Tunnel, Turnstile und Access.
- Inhalte: Jemand reicht eine öffentliche URL ein, das lokale Modell erzeugt daraus eine kurze Projektbeschreibung, die veröffentlicht wird. Jede Karte ist sichtbar als „AI interpretation“ markiert und verlinkt die Quelle. Meldeweg für Korrektur, Entfernung und rechtswidrige Inhalte ist eingebaut.
- Erste Phase: vor allem Ulis eigene Projekte; Einreichungen durch Dritte sind technisch möglich.

## Entscheidungen

Jede Zeile: Ja oder Nein ankreuzen. „Vorschlag“ ist die Empfehlung.

### 1. Anbieterangaben (Impressum, § 5 DDG)

| # | Frage | Vorschlag | Folge in der App |
|---|---|---|---|
| 1a | Ist „Ulrich Diedrichsen, Einzelunternehmer, nicht im Handelsregister eingetragen“ richtig? | Ja, falls zutreffend | Zusatz „Einzelunternehmer“ im Impressum |
| 1b | Zweiter schneller Kontaktweg neben E-Mail: Telefonnummer +49 1516 1420930 ins Impressum? | Ja (ersatzweise ein Kontaktformular) | Telefonnummer ergänzen |
| 1c | Gelten Aufsichtsbehörde, Kammer oder Berufsrecht? | Nein, für dieses Angebot nicht ersichtlich | nichts |
| 1d | Postfach `business@moinsen.dev` wird gelesen und beantwortet? Testmail mit Antwort vor dem Livegang. | Ja, Test durch Uli | Häkchen im Sign-off |

Hintergrund: Der EuGH verlangt neben der E-Mail einen weiteren schnellen, unmittelbaren Kommunikationsweg (C-298/07); eine Telefonnummer ist nicht zwingend, ein Formular reicht. Telefonnummer ist der kleinste Eingriff, wenn sie ohnehin geschäftlich genutzt wird.

### 2. Datenschutz-Informationspflichten (Art. 13 und 14 DSGVO)

| # | Frage | Vorschlag | Folge |
|---|---|---|---|
| 2a | Rechtsgrundlage für Verarbeitung von Einreichungen, Meldungen und Missbrauchsschutz: berechtigtes Interesse (Art. 6 Abs. 1 lit. f), wie in der Datenschutzerklärung? | Ja | nichts |
| 2b | Personen, die in einer eingereichten Quelle vorkommen (z. B. Name einer Entwicklerin): keine Einzelbenachrichtigung wegen unverhältnismäßigen Aufwands (Art. 14 Abs. 5 lit. b), dafür öffentliche Information in der Datenschutzerklärung, Quelle verlinkt, Entfernung auf Zuruf. | Ja | Abschnitt in der Datenschutzerklärung prüfen; dokumentierter Ablauf „Person meldet sich → Karte sofort archivieren, dann prüfen“ (steht schon in AGENTS.md) |
| 2c | Die Beschreibung soll möglichst keine Namen natürlicher Personen enthalten. | Ja, als Regel für die KI-Ausgabe beibehalten | prüfen, ob der Prompt das schon verlangt |
| 2d | Hosting-Wechsel auf AX41 ändert die Empfänger nicht (weiter Hetzner Online GmbH). | Ja, bestätigen | Datenschutzerklärung bleibt |

### 3. Digital Services Act (DSA)

| # | Frage | Vorschlag | Folge |
|---|---|---|---|
| 3a | Einstufung: Idea Map speichert im Auftrag der Einreichenden Informationen und macht sie öffentlich → Hosting-Dienst, wahrscheinlich Online-Plattform. | Ja, vorsichtshalber so behandeln | keine |
| 3b | Kleinst-/Kleinunternehmen: Die meisten zusätzlichen Plattformpflichten (Art. 20–28) entfallen (Art. 19), Melde- und Abhilfeverfahren (Art. 16) und Begründung von Entscheidungen (Art. 17) gelten trotzdem. | Ja | keine |
| 3c | Meldeweg für rechtswidrige Inhalte (Art. 16) ist eingebaut. Begründung bei Entfernung (Art. 17): Uli antwortet per Mail mit Textbaustein (Was, Warum, Rechtsbehelf). | Ja, Baustein festlegen | Textbaustein in `docs/` ablegen |
| 3d | Kontaktstelle für Behörden und Nutzer (Art. 11, 12): `business@moinsen.dev`, Sprachen Deutsch und Englisch. | Ja | Satz in Impressum oder Nutzungsbedingungen |

### 4. KI-Verordnung (Transparenz, Art. 50)

| # | Frage | Vorschlag | Folge |
|---|---|---|---|
| 4a | Rolle: Uli ist Betreiber (Deployer) eines Open-Weight-Modells, nicht Anbieter des Modells. | Ja | keine |
| 4b | Kennzeichnung: jede Karte als „AI interpretation“, maschinenlesbar `interpretation: "ai_generated"`. Reicht als Transparenz für KI-erzeugten Text. | Ja | keine |
| 4c | Die Projektbeschreibungen sind keine Texte „zur Information der Öffentlichkeit über Angelegenheiten von öffentlichem Interesse“ im Sinne von Art. 50 Abs. 4. | Ja (Einschätzung) | keine; Kennzeichnung bleibt trotzdem |

### 5. Auftragsverarbeitung und Übermittlungen

| # | Frage | Vorschlag | Folge |
|---|---|---|---|
| 5a | AV-Vertrag mit Hetzner gilt auch für den AX41 (im Hetzner-Konto abschließen oder prüfen). | Ja, Uli prüft im Konto | Häkchen |
| 5b | Cloudflare-DPA ist Teil der Cloudflare-Bedingungen; Übermittlung in die USA über EU-US Data Privacy Framework und Standardvertragsklauseln. | Ja, im Cloudflare-Dashboard bestätigen | Häkchen |
| 5c | Nur Tunnel, Turnstile und Access sind für die Zone aktiv; keine Analytics/Web-Analytics. | Ja, prüfen | ggf. Web Analytics abschalten |

### 6. Medienstaatsvertrag und Sonstiges

| # | Frage | Vorschlag | Folge |
|---|---|---|---|
| 6a | Sind KI-Kurzbeschreibungen eingereichter Projekte „journalistisch-redaktionell gestaltet“ (§ 18 Abs. 2 MStV)? | Nein → Satz „Verantwortlich für journalistisch-redaktionell gestaltete Inhalte“ aus dem Impressum entfernen; Überschrift ohne „§ 18 Abs. 1 MStV“ | Impressum anpassen |
| 6b | Verbraucherstreitbeilegung: Angebot ist kostenlos, keine Verträge mit Verbrauchern über Waren/Dienstleistungen gegen Entgelt. | Kein Hinweis nötig | keine |
| 6c | Barrierefreiheitsstärkungsgesetz: kostenloses Angebot ohne Verbrauchervertrag. | Nicht anwendbar (Einschätzung); Barrierefreiheit trotzdem per axe-Test gesichert | keine |

## Was danach passiert

1. Uli kreuzt die Zeilen an (Antwort im Chat reicht, z. B. „alle Vorschläge ja, 1b Formular statt Telefon“).
2. Agent legt einen Zweig ab Tag `schema3-v1-final` an und setzt die Textänderungen (1a, 1b, 3d, 6a, ggf. 2b/2c) auf Tag `schema3-v1-final` um, führt `npm run check` und `npm run test:e2e` aus und prüft die Rechtsseiten im Browser.
3. Uli erledigt die Konto-Prüfungen (1d, 5a–5c) und trägt das Datum seiner Freigabe außerhalb des öffentlichen Repos ein; in `docs/14` werden nur die Häkchen gesetzt.
4. Erst danach öffnet der Cloudflare-Tunnel den öffentlichen Verkehr.

Primärquellen: DDG § 5 <https://www.gesetze-im-internet.de/ddg/__5.html> · DSGVO <https://eur-lex.europa.eu/eli/reg/2016/679/oj> · DSA <https://eur-lex.europa.eu/eli/reg/2022/2065> · KI-Verordnung <https://eur-lex.europa.eu/eli/reg/2024/1689/oj> · MStV § 18 (Landesrecht, z. B. <https://www.die-medienanstalten.de>) · EuGH C-298/07.
