# Test mit fünf Fremden: „Gibt es das schon?“

Stand: 2026-12-22. Status: **vorbereitet, nicht durchgeführt.** Gehört zu `docs/22`.

## Was wir wissen wollen

Finden fremde Menschen mit ihren eigenen Fragen etwas, das sie noch nicht kannten und das ihnen nützt?

**Entscheidung, vorher festgelegt:**

| Ergebnis | Folge |
|---|---|
| Mindestens 3 von 5 finden etwas Unbekanntes, das zu ihrer Frage passt | Live-Fassung planen |
| 2 von 5 | Fragen ansehen: Fehlte das Projekt auf der Karte oder fand die Suche es nicht? Einmal nachbessern, 5 neue Leute |
| 0 oder 1 von 5 | Richtung stoppen |

Ein höfliches „interessant“ zählt nicht. Es zählt nur, wenn die Person das gefundene Projekt öffnet und sagen kann, wofür
sie es brauchen würde.

## Wen

Fünf Menschen, die in den letzten drei Monaten selbst etwas gebaut oder ernsthaft nach einem Werkzeug gesucht haben und
Englisch lesen können. Keine Freunde, die Idea Map oder TinIdeas kennen. Mindestens zwei, die nicht programmieren.

## Ablauf, etwa 15 Minuten je Person

Zu zweit an Ulis Mac, oder per Videoanruf mit Fernsteuerung des Browserfensters. Der Prototyp ist nicht öffentlich erreichbar.

1. **Vor dem Zeigen fragen (3 Min.):** „Was wolltest du zuletzt bauen oder hast du vergeblich gesucht?“ Drei Antworten
   wörtlich notieren. Erst danach die Seite öffnen, sonst passen sich die Fragen der Seite an.
2. **Machen lassen (8 Min.):** „Such danach. Sprich laut mit.“ Nicht helfen, nicht erklären, nicht verteidigen.
3. **Nach jeder Antwort:** „Kanntest du das schon?“ und „Passt das zu dem, was du wolltest?“
4. **Zum Schluss (4 Min.):**
   - „Was macht diese Seite, in einem Satz?“
   - „Hast du etwas gebaut? Würdest du deinen Link hier eintragen? Warum, warum nicht?“
   - „Wann würdest du wiederkommen?“

Bei „Nothing like it on this map yet“ still beobachten: Glaubt die Person, dass es das wirklich nicht gibt? Klickt sie zu
TinIdeas? Beides notieren.

## Bogen

Keine Namen, keine Kontaktdaten. Nur `P1` bis `P5`.

| Person | Frage wörtlich | Urteil der Seite | Gab es etwas Passendes? | War es neu? | Geöffnet und Zweck genannt? | Falsches Ja oder falsche Lücke? |
|---|---|---|---|---|---|---|
| P1 | | | | | | |
| P1 | | | | | | |
| P1 | | | | | | |
| P2 | | | | | | |
| P2 | | | | | | |
| P2 | | | | | | |
| P3 | | | | | | |
| P3 | | | | | | |
| P3 | | | | | | |
| P4 | | | | | | |
| P4 | | | | | | |
| P4 | | | | | | |
| P5 | | | | | | |
| P5 | | | | | | |
| P5 | | | | | | |

| Person | Die Seite in einem Satz | Link eintragen? Warum? | Wiederkommen wann? |
|---|---|---|---|
| P1 | | | |
| P2 | | | |
| P3 | | | |
| P4 | | | |
| P5 | | | |

## Was der Test nicht zeigt

- **Kartengröße:** Eine Lücke heißt „nicht auf dieser Karte“. Bei falschen Lücken kurz im Netz nachsehen, ob es das
  Projekt gibt, und getrennt zählen.
- **Schieflage:** Fast alles stammt von „Show HN“, also viel für Entwickler, wenig für den Alltag. Ergebnisse der Personen, die
  nicht programmieren, deshalb getrennt lesen.
- **Tempo:** Die Prüfung läuft auf Nobara mit Grafikkarte. Der AX41 ist nicht gemessen.
- **Reichweite:** Ob Menschen von selbst herkommen, bleibt offen.
- KI-Tester ersetzen diese Runde nicht.

## Vorbereitung

Die KI läuft auf dem Nobara-Rechner (`~/opt/idea-map-ollama`, kein Autostart, nur lokal gebunden).

1. Nach einem Neustart von Nobara dort Ollama starten:
   `systemd-run --user --unit=idea-map-ollama --setenv=OLLAMA_HOST=127.0.0.1:11434 --setenv=OLLAMA_MODELS=$HOME/opt/idea-map-ollama/models --setenv=OLLAMA_KEEP_ALIVE=30m $HOME/opt/idea-map-ollama/bin/ollama serve`
2. Auf dem Mac den Tunnel öffnen: `ssh -N -L 127.0.0.1:11435:127.0.0.1:11434 nobara-user@nobara`
3. Vorschau `idea-map-prototype` starten, `http://localhost:5180` öffnen, eine Beispielfrage stellen (lädt das Modell).

Aufräumen: `systemctl --user stop idea-map-ollama`, dann den Ordner löschen.
