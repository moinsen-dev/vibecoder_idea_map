# AX41: Welches lokale Modell für Idea Map und Ulis weitere Projekte?

Stand: 2026-12-19. Alle Messwerte stammen von der echten Maschine (Hetzner AX41, AMD Ryzen 5 3600, 6 Kerne/12 Threads, AVX2 ohne AVX-512, 62 GB DDR4, keine GPU, Ubuntu, geteilt mit rund 60 anderen Containern). Gemessen wurde nur als Benutzer `udi` im eigenen Ordner `~/ax41-llm-bench` und in einem eigenen Container (`ax41bench-ollama`, inzwischen entfernt). Bestehende Container, Tunnel und `honcho-ollama-1` wurden nicht angefasst. Im Idea-Map-Code wurde nichts geändert, nichts committet, nichts deployt.

## Antwort in drei Sätzen

1. **Empfehlung: Gemma 4 E2B (Q4_K_M) über Ollama 0.40.22**, mit `num_thread 6`, `num_ctx 8192`, Texteingabe auf höchstens 12 000 Zeichen. Es besteht den Idea-Map-Korpus 20/20 und liest echte Seiten rund 5× schneller ein als der bisherige Kandidat Qwen3.5-4B (232–300 gegen 53 Token/s).
2. **Der bisherige Kandidat `qwen3.5:4b` reicht auf dieser Maschine nicht**: Einlesen nur etwa 53 Token/s, Generieren etwa 9 Token/s. Auf den elf echten Landingpages überschreitet er die 90 Sekunden bei 40 000 Zeichen sechsmal und bei 12 000 Zeichen einmal, in Ollama sogar öfter. Der Korpus selbst (20 Kurztexte, je 50 Token) belegt das nicht, deshalb war er grün.
3. **Ohne Codeänderung scheitern 2 von 11 echten Seiten** (JSON bei 420 Token abgeschnitten, wenn das Modell mehr als drei Ideen schreibt). Mit höchstens drei Ideen je Seite und `num_predict` 800 laufen alle 11 Seiten in 10 bis 31 Sekunden. Beides sind kleine Änderungen in `server/ai-schema.ts` und `server/ai.ts` und liegen beim Idea-Map-Team, nicht bei mir.

## Empfehlung im Detail

| Punkt | Wert |
| --- | --- |
| Modell | Gemma 4 E2B-it (Google, Apache 2.0, 2,3B effektive / 4,65B Parameter mit Embeddings, 128K Kontext) |
| Datei/Quantisierung | `hf.co/unsloth/gemma-4-E2B-it-GGUF:Q4_K_M` (3,1 GB, im Betrieb etwa 3,7–4,7 GB RAM) |
| Laufzeit | Ollama 0.40.22 (läuft schon als `honcho-ollama-1` auf der Maschine; getestet). Die in `docs/18` gepinnte 0.32.5 und die auf dem Server laufende 0.15.4 wurden mit Gemma 4 **nicht** getestet. |
| Abgeleitetes Modell | `PARAMETER num_thread 6`, `PARAMETER num_ctx 8192`, `PARAMETER temperature 0` |
| Container | `--cpus 6`, `OLLAMA_NUM_PARALLEL=1`, `OLLAMA_NO_CLOUD=1` |
| Eingabe | höchstens 12 000 Zeichen (etwa 3 300 Token). Bei 40 000 Zeichen (etwa 8 700 Token) braucht es `num_ctx` ≥ 12 288 und die Seite ist nur noch knapp unter 90 s (74 s). |
| Ausgabe | `ideas.maxItems` 3 und `num_predict` 800 (oder nur `num_predict` 800 bei maxItems 8) |
| Threads | 6, nicht 12: mit 12 Threads fällt die Generierung auf der geteilten Maschine auf 2,9 Token/s (gemessen, Qwen3.5-4B). |

Warum diese Wahl: Auf dieser CPU zählt die Prompt-Verarbeitung mehr als die Generierung. Gemma 4 E2B liest mit 232 Token/s (llama.cpp) bis 300 Token/s (Ollama) ein, weil nur rund 2,3B Parameter pro Token gerechnet werden (der Rest sind Embeddings). Qwen3.5-4B ist dicht und kommt auf 53 Token/s.

### Wofür es taugt (Ulis Portfolio)

- **Gemessen:** JSON-Schema-Ausgabe, Klassifikation publish/reject/insufficient_content, englische und deutsche Kurzzusammenfassung (Bonblick, Feedback-Café, Adventurist als deutsche Seiten).
- **Laut Modellkarte, nicht gemessen:** Tool-Calls (nativ), 35+ Sprachen, Denk-Modus abschaltbar, Bild- und Audioeingang. Für Tool-Calls und längere Texte vor dem Einsatz in einem anderen Projekt einmal gegen den eigenen Fall messen.
- **Nicht geeignet** für lange Eingaben über 10 000 Token in einem 90-Sekunden-Fenster und für Aufgaben, die starkes Schlussfolgern brauchen. Dafür sind die großen MoE-Modelle (siehe unten) nur im Nachtlauf sinnvoll.

## Messmethode und Fallstricke

- **Maschine ist nicht leer.** Die Last schwankte zwischen 1,5 und 20 (Idea-Map-Probelauf der Parent-Session, eigene Läufe). Jeder Lauf startete deshalb erst bei CPU-Leerlauf ≥ 80 % (`vmstat`), und die Zeiten wurden aus den llama-server-Zeitangaben und der Gesamtzeit gelesen. Ein früher Lauf (`*-contended.*`) lief gleichzeitig mit fremder Last und gilt nicht.
- **Prompt-Cache verfälscht.** Mein erster 12 000-Zeichen-Lauf lief auf demselben Server wie der 40 000-Zeichen-Lauf, dieselben Seiten waren schon im Cache. Diese Zahlen (z. B. „Qwen3.5-4B 11/11, Median 23 s") sind falsch optimistisch und stehen nur als `qwen3.5-4b.real12000.*` in den Rohdaten. Alle Tabellen unten nutzen **kalte** Läufe (`cold-*`, frischer Server, eine Zeichengrenze je Lauf).
- **Echte Seiten statt nur Korpus.** Der Idea-Map-Korpus (20 Fälle, je ca. 50 Token) sagt nichts über die Produktion, weil `server/extract.ts` bis 40 000 Zeichen schickt. Die elf Seiten (liva.team, kajuto.com, tinideas.app, testerpaykit.com, secretariat.moinsen.dev, feedbackcafe.app, umkreis.moinsen.dev, adventurist, bonblick.app, kinpal.app, cenavo.app) wurden mit dem Produktions-Extraktor (Readability, `server/extract.ts`) geholt: 710 bis 8 722 Token je Seite. Prompt, Schema und Parser sind exakt die aus `server/ai.ts` (Bench nutzt `OllamaProvider`).
- **llama.cpp-Modelle** liefen in `llama-server` b13501 (CPU-Variante `haswell`, AVX2) hinter einem kleinen Übersetzer (`shim.mjs`), der die Ollama-API auf OpenAI-Schema mit `json_schema` abbildet. Der Zugriff ging über die Tailnet-IP mit zufälligem API-Key, weil SSH-Portweiterleitung auf dem Server gesperrt ist; der Server lief nur während des Laufs.
- **Ollama-Läufe** nutzten `ollama/ollama:0.40.22` im eigenen Container, Port 11500 auf der Tailnet-IP, und die App-Parameter unverändert (`format` = Idea-Map-Schema, `think:false`, `num_predict 420`, Temperatur 0).

## Messtabellen

### 1. Rohgeschwindigkeit (`llama-bench`, 6 Threads, Q4_K_M, ruhige Maschine)

| Modell | Aktiv/Gesamt | Datei | pp2048 | pp6144 | tg128 | Speicherspitze im Server |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Gemma 4 E2B | 2,3B / 4,65B | 2,88 GiB | **251** | **232** | 17,9 | 4,3 GB |
| LFM3-1.7B | 1,7B / 1,7B | 1,02 GiB | 146 | 135 | **26,0** | 2,0 GB |
| Qwen3.5-2B | 1,9B | 1,18 GiB | 128 | 120 | 20,3 | 2,1 GB |
| LFM2.5-8B-A1B | 1,5B / 8,5B (MoE) | 4,79 GiB | 113 | 106 | **27,2** | 9,0 GB |
| Qwen3.5-4B (bisher) | 4,2B | 2,54 GiB | 56 | 53 | 9,7 | 3,7 GB |
| Granite 4.2 3B | 3,7B | 2,09 GiB | 52 | 41 | 13,3 | – |
| Gemma 4 E4B | 4B eff. / 7,5B | 4,62 GiB | 85 | – | 9,4 | – |
| Gemma 4 26B-A4B (MoE) | 3,8B / 25,2B | 15,8 GiB | 39 | 37 | 8,3 | – |

Einheit Token/s. Granite und das 26B-Modell scheiden schon hier aus (zu langsames Einlesen). Rohdaten: `ax41-bench/results/llama-bench-t6.md`.

Nebenbefunde (Qwen3.5-4B, siehe `llama-bench-tuning-contended.md`, unter Fremdlast): 6 Threads sind am besten für die Generierung, 12 Threads fallen auf 2,9 Token/s; Flash-Attention (`-fa 1`) war auf dieser CPU langsamer; `-ub 1024` brachte nichts; Q4_0 statt Q4_K_M brachte nichts (49 gegen 56 Token/s Einlesen).

### 2. Idea-Map-Korpus (`npm run ai:eval`, 20 Fälle, 90 s)

| Modell / Laufzeit | Ergebnis | Zeit je Fall (Median) | Anmerkung |
| --- | ---: | ---: | --- |
| Gemma 4 E2B, llama.cpp | **20/20** | 9,4 s | |
| Gemma 4 E2B, Ollama 0.40.22 | **20/20** | – (kurze Fälle, je 10–15 s) | Rohdatei `ollama-gemma4-e2b-ideas3.corpus.json` |
| Qwen3.5-4B, llama.cpp | 20/20 | 10,9 s | |
| Qwen3.5-4B, Ollama 0.40.22 | 18/20 | – | `learning-notes` und `vague-plan` als `insufficient_content`. Ollamas Modellvorgabe für Qwen3.5 setzt `temperature 1` und `presence_penalty 1.5`; die App überschreibt nur die Temperatur. |
| LFM3-1.7B | 16/20 | 1,5 s | vier gültige Ideen als `insufficient_content` abgelehnt |
| Qwen3.5-2B | 14/20 | 2,2 s | sechs Fälle falsch abgelehnt |
| LFM2.5-8B-A1B | **0/20** | 18,8 s | denkt immer laut, die Ausgabe läuft bis zur 420-Token-Grenze und das JSON bricht ab |

### 3. Elf echte Landingpages, kalt, Ende-zu-Ende je Seite (Limit 90 s)

Zeit ist die Wandzeit je Seite einschließlich Einlesen, Generieren und Parser; „Treffer" heißt: Entscheidung `publish`, Schema gültig, unter 90 s.

| Variante | Zeichengrenze | Treffer | Median | Längste Seite | Fehler |
| --- | ---: | ---: | ---: | ---: | --- |
| **Gemma 4 E2B, Ollama, maxItems 3, num_predict 800** | 12 000 | **11/11** | 17 s | 31 s | – |
| Gemma 4 E2B, Ollama, App unverändert | 12 000 | 9/11 | 17 s | 40 s | 2× JSON bei 420 Token abgeschnitten (tinideas, secretariat) |
| Gemma 4 E2B, Ollama, App unverändert | 40 000 | 9/11 | 16 s | 36 s | dazu secretariat: bei `num_ctx 8192` lehnt Ollama den 8 700-Token-Prompt sofort ab |
| Gemma 4 E2B, llama-server, maxItems 3, num_predict 800 | 12 000 | 11/11 | 34 s | 41 s | (kompakter in Ollama als im llama-server) |
| Gemma 4 E2B, llama-server, maxItems 3, num_predict 800 | 40 000 | 11/11 | 36 s | 74 s | secretariat (8 722 Token) |
| Gemma 4 E2B, llama-server, maxItems 1, num_predict 500 | 12 000 | 11/11 | 19 s | 24 s | |
| Gemma 4 E2B, llama-server, App unverändert | 40 000 | 0/11 | 32 s | 64 s | alle 11 Seiten bei 420 Token abgeschnitten |
| Qwen3.5-4B, llama-server, App unverändert | 12 000 | 10/11 | 63 s | 90 s | 1 Timeout (umkreis) |
| Qwen3.5-4B, llama-server, App unverändert | 40 000 | 5/11 | 90 s | 90 s | 6 Timeouts; Einlesen allein 24–66 s, secretariat 187 s |
| Qwen3.5-4B, Ollama, App unverändert | 12 000 | 7/11 | 79 s | 90 s | 3 Timeouts, 1× abgeschnitten |
| Qwen3.5-4B, Ollama, `num_thread 6`, `num_ctx 8192` | 12 000 | 6/11 | 84 s | 90 s | 5 Timeouts |
| Qwen3.5-4B, llama-server, n-gram-Spekulation | 12 000 | 11/11 | 63 s | 77 s | kein Gewinn gegenüber ohne (warm gemessen) |
| Qwen3.5-4B, llama-server, Hilfsmodell Qwen3.5-0.8B | 12 000 | 10/11 | 76 s | 90 s | langsamer als ohne |
| Gemma 4 E4B, llama-server | 12 000 | 3/11 | 72 s | 90 s | 8× bei 420 Token abgeschnitten, langsam |
| Qwen3.5-2B, llama-server | 12 000 | 8/11 | 14 s* | 28 s* | 3× abgeschnitten (*warm) |
| LFM3-1.7B, llama-server | 12 000 | 4/11 | 18 s* | 29 s* | 7× abgeschnitten (*warm) |
| LFM2.5-8B-A1B, llama-server | 12 000 | 0/11 | 18 s* | 45 s* | immer bis zur Grenze (*warm) |

`*` Läufe vor der Cache-Korrektur: die Zeiten sind zu optimistisch, die Trefferzahl gilt.

Qualitätsstichprobe (Ollama, Gemma 4 E2B): eine Idee je Produktseite, Titel und Zusammenfassung stimmen mit der Seite überein, deutsche Seiten liefern teils deutsche, teils englische Zusammenfassungen. **Offener Mangel:** auch Gemma setzt bei englischen Seiten ohne Ortsangabe gelegentlich ein Land (z. B. Kajuto = `US`), obwohl der Prompt das verbietet. Der Korpus prüft das nicht. Qwen3.5-4B tat dasselbe (Kajuto und Secretariat = `US`).

## Verlierer und Gründe

| Kandidat | Grund |
| --- | --- |
| Qwen3.5-4B (bisher) | Einlesen 53 Token/s, Generieren 9,7 Token/s: kalte echte Seiten brauchen 25–190 s. In Ollama noch schlechter. Nicht über das 90-s-Gate zu bringen, auch nicht mit 12 000 Zeichen. |
| Qwen3.5-2B | 14/20 im Korpus, lehnt gültige Ideen ab. |
| LFM3-1.7B | Am schnellsten beim Generieren (26 Token/s), aber 16/20 im Korpus und 4/11 auf echten Seiten; die Modelllizenz („LFM Open License") ist nicht geprüft. Gut für sehr einfache Klassifikation, nicht für diese Aufgabe. |
| LFM2.5-8B-A1B | Denk-Modell ohne Abschalter, 0/20 (JSON bei 420 Token abgeschnitten), 9 GB RAM. |
| Gemma 4 E4B | Einlesen 85, Generieren 9,4 Token/s, redet zu viel (3/11). |
| Granite 4.2 3B | Einlesen 41 Token/s auf 6 144 Token, wie Qwen3.5-4B zu langsam. |
| Gemma 4 26B-A4B (MoE) | Einlesen 37 Token/s, 16 GB RAM: Qualitätsobergrenze, aber nur für Nachtläufe. |
| Qwen3.6-35B-A3B, Qwen4-35B-A3B, Nemotron-3.5-Lightning-30B-A3B | **Nicht gemessen.** Aktive Parameter ≈ 3B, aber 17–32 GB Gewichte. Eine fremde Messung (Ryzen 9 7940HS, DDR5, AVX-512) liegt bei 112 Token/s Einlesen; auf dem Ryzen 5 3600 ist das voraussichtlich weniger als die Hälfte (Vermutung). Der gemessene 26B-A4B auf derselben Maschine bestätigt die Richtung (37 Token/s). |
| Spekulative Dekodierung (n-gram, Hilfsmodell) | Auf dieser CPU nicht schneller, sondern langsamer (Median 63–76 s gegen 23 s warm). |
| Decision-Modelle (`pplx-decider-flash`, `d3.1-nano`, `nemotron-3.5-decision`) | **Nicht gemessen.** Sie liefern nur Wahl/Wahrscheinlichkeit ohne Text, brauchen den Endpunkt `/v1/systemone` und eine neuere Ollama-Version. Als Ergänzung für reine Ja/Nein-Entscheidungen interessant, ersetzen aber nicht die Zusammenfassung. |

## Installationsrezept (kein Root nötig)

Auf dem AX41 als `udi`, im Idea-Map-Stack (`~/idea-map`). Voraussetzung: der Ollama-Container nutzt die Version `ollama/ollama:0.40.22`. Das ist die Version, die auch `honcho-ollama-1` fährt und mit der alle Ollama-Messungen oben liefen.

```bash
# 1. Modell holen und abgeleitetes Modell erzeugen (im Idea-Map-Ollama-Container)
docker exec idea-map-ollama-1 ollama pull hf.co/unsloth/gemma-4-E2B-it-GGUF:Q4_K_M
docker exec idea-map-ollama-1 sh -c 'printf "FROM hf.co/unsloth/gemma-4-E2B-it-GGUF:Q4_K_M\nPARAMETER num_thread 6\nPARAMETER num_ctx 8192\nPARAMETER temperature 0\n" > /tmp/Modelfile && ollama create gemma4-e2b-ax41 -f /tmp/Modelfile'
```

```bash
# 2. Idea Map auf das Modell zeigen lassen (Umgebung der App), danach das Gate wiederholen
OLLAMA_MODEL=gemma4-e2b-ax41 AI_TIMEOUT_MS=90000 npm run ai:eval
```

Compose für den Ollama-Dienst (nur die Unterschiede zu `compose.yaml`): Image `ollama/ollama:0.40.22`, `cpus: "6"`, `OLLAMA_NUM_PARALLEL=1`, `OLLAMA_NO_CLOUD=1`, `OLLAMA_KEEP_ALIVE=10m` oder länger, damit das Modell zwischen Anfragen im RAM bleibt.

Änderungen in der App (liegen beim Idea-Map-Team, in diesem Auftrag **nicht** gemacht):

1. `server/extract.ts`: Textgrenze von 40 000 auf 12 000 Zeichen senken (oder die Seite vorher auf die ersten 12 000 Zeichen kürzen). Mit 40 000 Zeichen braucht `num_ctx` mindestens 12 288, und die längste Seite liegt bei 74 s.
2. `server/ai-schema.ts`: `ideas.maxItems` von 8 auf 3 (Schema und Zod) und in `server/ai.ts` `num_predict` von 420 auf 800.
3. Optional: Systemprompt um „Setze `country` nur bei ausdrücklicher Ortsangabe im Text" und einen Korpusfall dafür ergänzen (siehe Qualitätsmangel).

Ein root-Schritt wurde **nicht** gebraucht. Optional und ungemessen: Der CPU-Governor steht auf `powersave`; `sudo cpupower frequency-set -g performance` könnte das Einlesen beschleunigen. Das hat Uli zu entscheiden, es betrifft alle Dienste auf der Maschine.

Rückbau meiner Messumgebung: Container `ax41bench-ollama` ist entfernt, die nicht mehr gebrauchten Modelldateien sind gelöscht. Es bleiben `~/ax41-llm-bench` (llama.cpp b13501, vier GGUF, 15 GB inklusive Ollama-Modellordner `ollama/`, vom Container als root angelegt) und `~/ax41-llm-bench/logs`. Entfernen mit `rm -rf ~/ax41-llm-bench` (der Unterordner `ollama/` gehört root und braucht `docker run --rm -v ~/ax41-llm-bench:/d --entrypoint rm ollama/ollama:0.40.22 -rf /d/ollama`).

## Offene Punkte und Annahmen

- **Annahme:** Die elf echten Seiten stehen stellvertretend für den Betrieb. Listenseiten mit vielen Projekten (z. B. Show-HN-Threads) erzeugen mehr Ideen und brauchen mehr Ausgabe; dort greift `maxItems 3` bewusst ab.
- **Nicht getestet:** Gemma 4 E2B in den gepinnten Ollama-Versionen 0.32.5 und 0.15.4; der offizielle Ollama-Tag `gemma4:e2b` (Größe 4,6–7,5 GB je Variante, Quantisierung unbekannt); Tool-Calls; Deutsch in der Breite (nur drei deutsche Seiten und zwei kurze Fälle); Dauerlast mit zwei parallelen Anfragen; Lizenztexte außer der Modellkarte (Apache 2.0 laut Karte).
- **Last auf der Maschine:** Alle Werte gelten bei einem Server mit rund 85 % Leerlauf ohne fremde Rechenläufe. Läuft gleichzeitig ein zweiter Modelllauf (wie der Idea-Map-Probelauf), steigen die Zeiten um 2× oder mehr. Für den Betrieb empfiehlt sich `OLLAMA_NUM_PARALLEL=1` und ein einziger Modell-Container für Idea Map.
- **Fremde Quellen:** Die Modellkarten wurden von einem Hilfsagenten über ein Abrufwerkzeug gelesen, das den Text mit einem kleinen Modell zusammenfasst. Zahlen mit Entscheidungswirkung (Lizenz, Größen) vor dem Einsatz auf der Karte gegenprüfen. Die eigenen Messwerte oben sind davon unabhängig.
- **Nicht ausgewertet:** `llama-bench` für die Modelle der Tuning-Matrix lief unter Fremdlast und zählt nur als Richtungshinweis.

## Belege

Primärquellen der Recherche (abgerufen 2026-12-19; vollständige Liste mit Zahlen in den Rohnotizen des Hilfsagenten):

- Gemma 4 E2B Modellkarte: https://huggingface.co/google/gemma-4-E2B-it (Apache 2.0, 2,3B effektiv, 128K, Denken über `<|think|>`).
- unsloth GGUF-Dateien Gemma 4 E2B: https://huggingface.co/unsloth/gemma-4-E2B-it-GGUF
- Qwen3.5-4B: https://huggingface.co/Qwen/Qwen3.5-4B ; GGUF: https://huggingface.co/unsloth/Qwen3.5-4B-GGUF
- LFM3-1.7B: https://huggingface.co/LiquidAI/LFM3-1.7B ; LFM2.5-8B-A1B: https://huggingface.co/LiquidAI/LFM2.5-8B-A1B
- Granite 4.2 3B: https://huggingface.co/ibm-granite/granite-4.2-3b
- Gemma 4 26B-A4B: https://huggingface.co/google/gemma-4-26B-A4B-it ; fremde CPU-Messung: https://dev.to/ikkun1222/cpu-only-llm-inference-16-threads-46gb-1j7a
- Qwen4-35B-A3B: https://huggingface.co/Qwen/Qwen4-35B-A3B ; unsloth-Anleitung: https://unsloth.ai/docs/models/qwen4
- Decision-Modelle: https://ollama.com/library/pplx-decider-flash , https://ollama.com/library/d3.1-nano , https://ollama.com/library/nemotron-3.5-decision
- llama.cpp Server (JSON-Schema, Spekulation): https://github.com/ggml-org/llama.cpp/blob/master/tools/server/README.md , https://github.com/ggml-org/llama.cpp/blob/master/docs/speculative.md ; Release b13501: https://github.com/ggml-org/llama.cpp/releases/tag/b13501
- Rohnotizen der Recherche: `~/Library/Application Support/Claude/side-session-notes/local_00bd522e-2141-4de9-9d1e-2af70bf1e352/modell-landschaft.md`
- Eigene Rohdaten und Skripte: `docs/research/ax41-bench/` (`results/*.jsonl|json|md`, `fixtures/real-pages.json`, `shim.mjs`, `bench-long.ts`, `run-*.sh`).
