# Idea Map Project State

Last updated: 2026-12-22, Europe/Berlin.

## Übergabe

2026-12-22, 20:10: **Kontakt-Reparatur ist live** (`aed5a6e`, Image `idea-map-app:develop-aed5a6e`, Schema 12) auf Ulis Ja.
Darin auch der Fix für den verlorenen Klick auf „Delete account data“. Sicherung vorher `idea-map-20261222T185744Z` (Schema 11,
SHA-256 `ef09dceb…`, auf dem Mac nachgerechnet, Integrität ok, 18 Ideen). `.env.production`:
`V2_PRIVACY_VERSION=privacy-2026-12-22-contact`, `V2_TERMS_VERSION=terms-2026-12-22-contact`, `CONTACT_MAIL_FROM` und ein
Resend-Schlüssel nur zum Senden (Secretariat `moinsen/resend/idea-map`); Kopie vorher `.env.production.pre-contact`. Danach:
Container gesund, `user_version=12`, Integrität ok, 12 Einreichungen / 18 Ideen / 32 Revisionen wie vorher; 14 öffentliche
Adressen 200, Konto und Programme ohne Anmeldung 302/401; Suche antwortet mit KI-Urteil; „Who made this?“ im Browser geprüft.
Mailversand live nicht ausgelöst: Schlüssel vom Server aus geprüft, echte Testmail kam aus der Probe. Tests auf `aed5a6e`:
E2E 65 grün / 3 übersprungen; 192 Unit-Tests auf dem Stand davor. **Offen:** Uli bestätigt AGB und Datenschutz und markiert seine
Projekte unter „My ideas“ (bis dahin alle 16 Ideen für Kontakt zu); Push. Die alte Version startet nicht mit Schema 12: zurück nur
mit Sicherung. Ablauf und Rückweg: `docs/25-contact-release-runbook.md`.

2026-12-22: **Kontakt führt zum Menschen hinter der Idee** (Schema 12, live seit 22.12. abends). Kontakt öffnet nur noch bei verifiziertem persönlichem Claim oder wenn die
einreichende Person „My own project“ angibt (Pflichtfrage beim Einreichen, änderbar unter „My ideas“, per MCP
`set_relation`). Fundstücke zeigen „Who made this?“ mit Link zur Quelle und „I made this“. Neue Anfragen: Zähler an
„My ideas“, Hinweiszeile und Mail über Resend (ohne Absender und Notiz, abschaltbar, höchstens 3 je Tag; aus, solange
`RESEND_API_KEY` und `CONTACT_MAIL_FROM` leer sind). Datenschutztext, AGB, `docs/09`, `docs/10`, `docs/24`, `AGENTS.md`
angepasst. Belege: `npm run check` grün (176 Unit-Tests, Build), E2E 58 grün / 2 übersprungen (Desktop und Handy),
Bilder `output/contact-*`, `compose.production.yaml` syntaktisch geprüft. Der E2E-Lauf brauchte eine Hilfskonfiguration
mit Chromium-Argumenten `--use-angle=metal --enable-gpu --ignore-gpu-blocklist`: bei Last um 900 blieb die Karte im
normalen Software-Rendering stehen, auch im unveränderten Karten-Test; `npm run test:e2e` ohne diese Argumente ist
deshalb nicht grün belegt. Livegang: siehe oben.

2026-12-22, abends: **Browsertests zuverlässig** (`4259928`, nur Tests). Desktop-Tests zeichnen auf dem Mac mit der
Grafikkarte, der Suchtest verbraucht kein Tageslimit mehr, „Idee ohne Ort“ wartet auf die vollständige Liste, „Konto löschen“
auf die Anmeldung. Die beim Live-Gang offenen fünf Tests sind damit grün. **Behoben, live seit 20:10:** Ein Klick
auf „Delete account data“ genau beim Eintreffen der Anmeldung ging verloren (gelöscht wurde nie etwas); `AccountPanel.tsx`
setzt jetzt per `useLayoutEffect` zurück, eigener Browsertest vorher rot, nachher grün.

2026-12-22, mittags: **„Gibt es das schon?“ ist live** (`23d6bab`, Image `idea-map-app:develop-23d6bab`, keine Migration), auf
Ulis Ja vor dem Test mit fünf Fremden. `/` ist die Suche, der Globus liegt unter `/live`. Nur die 16 vorhandenen Projekte;
die 727 fremden Funde des Prototyps sind **nicht** live (Entscheidung, Rechtsprüfung und Migration offen, `docs/22`).
Sicherung vorher `idea-map-20261222T105042Z` (Schema 11, SHA-256 `a554db24…`, auf dem Mac nachgerechnet, Integrität ok,
18 Ideen). `.env.production`: `V2_PRIVACY_VERSION=privacy-2026-12-22-search` (Kopie vorher `.env.production.pre-find`);
Uli muss die Datenschutz-Version einmal bestätigen. Rückweg: Image `develop-54d2da9` plus diese Kopie.
AX41 mit `gemma4-e2b-ax41` auf der 746er-Karte: 35 von 40 richtig, kein falsches Ja bei Lücken, im Mittel 31 Sekunden je
Urteil; höchstens zwei Fragen gleichzeitig. Live geprüft: elf Adressen 200, Suche und Hinweis im Browser, Globus und
Startseite in Handybreite. Tests: 182 Unit grün; E2E 56 grün, 3 übersprungen, 5 rot auf überlastetem Mac: „Suggest a link“ Desktop
einzeln grün, Handy am Tageslimit von drei Vorschlägen gescheitert, das der neue Find-Test mitverbraucht (Wiederholung
ohne Ergebnis abgebrochen); drei Globus-Tests rot, zwei davon auch einzeln, der dritte nicht wiederholt; Globus-Code
unverändert. **Offen:** diese Tests auf ruhigem Mac wiederholen, Branch `prototype/does-it-exist` nach `develop` holen
(sonst nimmt das nächste Deployment von `develop` die Suche wieder weg), Push. Ollama auf Nobara ist gestoppt.

2026-12-22: **Prototyp „Gibt es das schon?“** (Branch `prototype/does-it-exist`, Worktree `.worktrees/does-it-exist`; nur
lokal, nicht gemergt, nicht gepusht, nicht live, keine Migration). Neue Startseite `/` mit Suchfeld, KI-Urteil und
Themenkarte, Globus unter `/live`; `POST /api/find`, `POST /api/find/check`, `GET /api/landscape`. Lokale Datenbank
`data/prototype.sqlite` mit 746 echten Projekten; Testleitfaden für fünf Fremde in `docs/23`.
KI für den Prototyp auf Nobara (Start und Tunnel: `docs/23`), gemessen 35 von 40 Fragen richtig. Ergebnis, Grenzen und offene Entscheidungen: `docs/22`. Fremde Projekte
dürfen erst nach Ulis Entscheidung, Rechtsprüfung und `docs/09` live gehen.

2026-12-21, abends: **„Submit to ideamap“ als Skill, MCP als npm-Paket vorbereitet** (lokal, nicht auf npm, nicht
deployt). `mcp/` heißt jetzt `ideamap-mcp` (frei auf npm, kein `@moinsen`-Scope vorhanden), startet mit
`npx -y ideamap-mcp`; aus dem Tarball per `npx --package` geprüft: 17 Werkzeuge, Live-Suche ok, ohne Anmeldung sauber
abgelehnt. Skill `skills/submit-to-ideamap/SKILL.md` (Link finden, bestätigen lassen, MCP einrichten, anmelden,
einreichen; ohne Konto Vorschlag per curl); `npx skills add <repo> --list` findet ihn. Der Server liefert ihn unter
`/skill.md` aus, `llms.txt` verweist darauf. **Live** seit 21.12. (Image `idea-map-app:develop-54d2da9`, keine Migration):
`/skill.md` und `/skills/submit-to-ideamap/SKILL.md` 200 `text/markdown`. **Offen:** `npm publish` in `mcp/` braucht
Ulis 2FA (kein Token in Secretariat); das npm-Konto ist laut Uli seit 21.12. für 72 Stunden gesperrt, frühestens
am 24.12. nachholen (`cd mcp && npm publish --access public`), danach `npx -y ideamap-mcp` prüfen und den eigenen
MCP-Eintrag von `node …/mcp/dist/index.js` auf `npx -y ideamap-mcp` umstellen.

2026-12-21, 15:15: **Vorschläge ohne Konto prüft jetzt die lokale KI statt des Betreibers** (`83c6b55`, Image
`idea-map-app:develop-83c6b55`, keine Migration). Ein Vorschlag wird beim Eingang freigegeben und läuft durch dieselbe
KI-Prüfung wie Mitglieds-Einreichungen; 3 je Netz und Tag, Warteschlangen-Grenze und Modell-Budget bleiben,
`list-suggestions`/`reject-suggestion`/`archive-idea` bleiben für den Betreiber. Sicherung vorher
`idea-map-20261221T141059Z` (Schema 11, SHA-256 `ad08357c…`, auf dem Mac nachgerechnet, Integrität ok, 18 Ideen).
`.env.production`: `V2_PRIVACY_VERSION=privacy-2026-12-21-ai-suggestions` (Kopie vorher `.env.production.pre-ai-suggestions`);
Uli muss die Datenschutz-Version einmal bestätigen. Danach: Container gesund, Schema 11, Integrität ok, 18 Ideen;
`/`, `/api/ideas`, `/api/stats`, `/llms.txt`, `/openapi.json` 200; `llms.txt` und Bundle tragen die neuen Texte.
Kein Live-POST auf `/api/suggestions` (hätte eine echte Einreichung ausgelöst).

2026-12-21, 11:55: **Vorschläge ohne Konto live** (`47346dd`, Image `idea-map-app:develop-47346dd`, Schema 11).
Sicherung vorher `idea-map-20261221T104958Z` (Schema 10, SHA-256 `b24a2cba…`, auf dem Mac nachgerechnet, Integrität ok,
18 Ideen). `.env.production` mit `V2_PRIVACY_VERSION=privacy-2026-12-21-schema11` (Kopie vorher:
`.env.production.pre-schema11`); Uli muss die Datenschutz-Version einmal bestätigen. Danach: Container gesund,
`user_version=11`, Integrität ok, 18 Ideen; `/`, `/api/ideas`, `/api/stats`, `/llms.txt`, `/openapi.json` 200, beide
enthalten `/api/suggestions`; Bundle enthält das Besucher-Formular. Live-Probe: `POST /api/suggestions` per curl 202
(die Bot-Challenge blockt Programme hier nicht), `list-suggestions` zeigt ihn, `reject-suggestion` → `rejected`.
Die sechs eigenen Projekte (umkreis, KMU, Kinpal, Secretariat, TesterPayKit, Kajuto) sind neu eingelesen bzw. von
Hand auf Englisch und Land DE/leer korrigiert. Nicht gepusht.

2026-12-21, nachmittags: **Vorschläge ohne Konto, mit Prüfung** (Branch `claude/anonymous-suggestions`, nur lokal,
nicht gemergt, nicht live; Schema 11). Uli hat Variante A gewählt. `POST /api/suggestions` speichert nur URL, Domain,
Zeit und HMAC-Netzschlüssel (3 je Netz und Tag, höchstens 200 offen, Duplikate 409); nichts wird abgerufen oder von der
KI gelesen, bevor der Betreiber `npm run privacy -- approve-suggestion ID` ausführt (`list-suggestions`,
`reject-suggestion`). Freigabe legt eine normale Einreichung an, die laufende App holt sie binnen einer Minute ab;
Vertrauensmarke `reviewed_anonymous_suggestion`. Formular für Besucher („Suggest“), MCP-Werkzeug `suggest_link`,
`llms.txt` und OpenAPI. Datenschutztext, AGB, `docs/09`, Vertrags-Nachtrag in `docs/10`, `AGENTS.md` angepasst.
Belege: `npm run check` grün (166 Unit-Tests), E2E 55 grün / 2 übersprungen / 1 rot (Screenshot-Protokollfehler,
einzeln 2/2 grün), Desktop- und Handy-Screenshot geprüft. **Vor Deploy:** Sicherung, `V2_PRIVACY_VERSION` anheben,
prüfen, ob die Cloudflare-Bot-Challenge `POST /api/suggestions` für Programme blockt (Browser geht).

2026-12-21, mittags: **Englisch-Regel und Sternschnuppe live** (`176ac06`, Image `idea-map-app:develop-176ac06`, keine
Migration). Sicherung vorher `idea-map-20261221T095931Z` (Schema 10, SHA-256 `7f96b2bf…`, auf dem Mac nachgerechnet,
Integrität ok, 18 Ideen). Korpus-Gate: `gemma4-e2b-ax41` im Produktions-Netz zuerst 22/23 (Titel von `de-rechnungen`
blieb deutsch), nach geschärfter Titelregel 23/23; `qwen3.5:4b-mlx` auf dem Mac ebenfalls 23/23. Danach: Container
gesund, Schema 10, Integrität ok, 18 Ideen, `/`, `/api/ideas`, `/api/stats`, `/llms.txt` 200, Bundle enthält die
Sternschnuppe. Lese-Grenze jetzt per `READ_LIMIT_PER_MINUTE` (Standard 240). **Offen:** umkreis, KMU, Kinpal (deutsch)
und Secretariat, TesterPayKit, Kajuto (Land US) per `refresh_idea` neu einlesen. Git: `develop` per Force-Push ab
`e926b6d` umgeschrieben, damit die Konto-Adresse aus `STATE.md` und `server/api.test.ts` verschwindet; sie bleibt
als Autor-Adresse in allen Commits sichtbar (Git-Konfiguration).

2026-12-21, vormittags: **Sternschnuppe für neue Ideen** (Branch `claude/modest-cori-424de1`, in `develop` gemergt, seit 21.12. mittags live). Eine live eintreffende Idee (Event-Stream, Einreichung, Abfrage) fällt als Sternschnuppe auf ihre Stadt-
bzw. Landeskoordinate; Punkt und Puls erscheinen erst beim Aufschlag. Ideen auf der Rückseite tauchen am Globusrand ab,
der Globus wird nie neu ausgerichtet, die Ebene ist `aria-hidden`, bei reduzierter Bewegung gibt es keinen Stern. Rückspiel
des Streams und schon bekannte Ideen fallen nicht. Die erste Ideenliste wird jetzt gemischt statt ersetzt. E2E-Ports per
`E2E_WEB_PORT`/`E2E_API_PORT` wählbar. Belege: `npm run check` grün (161 Unit-Tests), `npm run test:e2e` 55 grün /
2 übersprungen / 1 rot; das rote (`matches complementary needs` mobil, doppelte „Family Pantry List“) scheitert genauso auf
`e926b6d` (dort zusätzlich `machine-readable views` mobil am Lese-Limit 240/Min). Browser Desktop und Handy als Video geprüft.

2026-12-21: **Nur noch Englisch** (Branch `claude/affectionate-vaughan-aff943`, `58c4401`, in `develop` gemergt, live
seit 21.12. mittags): Titel und Texte jeder Idee kommen englisch heraus, egal in welcher Sprache die Quelle ist; Mac-Modell 23/23.
**Vor einem Deploy:** Korpus mit `gemma4-e2b-ax41` in der Docker-Topologie; danach umkreis, KMU, Kinpal, Secretariat,
TesterPayKit und Kajuto neu einlesen lassen (Sprache bzw. Land).

2026-12-21: **9 eigene Projekte per MCP eingereicht** (eigenes Konto auf moinsen.dev), alle veröffentlicht, 16 Ideen: Liva,
Secretariat (3), TesterPayKit, Kajuto, Adventurist, TinIdeas (3, davon 2 Beispielideen der Landingpage: „Neighbourhood
tool library“, „ShelfMind“, beide danach zurückgezogen), umkreis, KMU (3), Kinpal. Offen: umkreis, KMU, Kinpal auf Deutsch; Secretariat, TesterPayKit
und Kajuto mit Land US; keine Bedarfe gesetzt.

2026-12-21: **Kein Einreichungslimit mehr für @moinsen.dev live** (`5781e28`, Image `idea-map-app:develop-5781e28`,
nur App neu gebaut, keine Migration). `.env.production` hat `UNLIMITED_SUBMITTER_DOMAINS=moinsen.dev` (Kopie vorher:
`.env.production.pre-unlimited`). Bestätigte Konten dieser Domain überspringen Mitglieder- und Netzwerklimit;
Warteschlange, Modell-Tagesbudget (100) und Duplikatprüfung gelten weiter. Geprüft: Container gesund, Variable im
Container gesetzt, `/`, `/api/ideas`, `/api/stats` 200.

2026-12-21: **Fix „Complete setup“ live** (`c3fc81f`, Image `idea-map-app:develop-c3fc81f`, nur App neu gebaut, keine
Migration). Aktive Konten mit veralteter Regel-Bestätigung sehen im Profil jetzt das Formular „Confirm and continue“
(vorher nur bei Status `pending`, das Profil blieb leer). Geprüft: Container gesund, ausgeliefertes Bundle enthält den Fix,
`/`, `/api/ideas`, `/api/stats` 200. Ulis eigene Bestätigung steht noch aus.

2026-12-20, 15:35: **Schema 10 (Paket 4) ist live.** Sicherung vorher `idea-map-20261220T143455Z` (Schema 9, SHA-256
`90aaf2b4…`, auf dem Mac nachgerechnet, Integrität ok, 3 Ideen). Code per `git archive` (`666f2ca`) nach `~/idea-map`,
Image `idea-map-app:develop-666f2ca`; `.env.production` mit `V2_PRIVACY_VERSION=privacy-2026-12-20-schema10`
(Kopie vorher: `.env.production.pre-schema10`); `embeddinggemma:300m` im Ollama-Container gezogen. Danach:
`user_version=10`, Integrität ok, keine Fremdschlüsselfehler, 3 Ideen / 3 Revisionen, alle 3 Ideen mit Vektor indexiert.
Von außen: `/`, `/llms.txt` (mit „Act for a member“), `/api/ideas` (auch `?need=`), `/api/stats`, `/openapi.json`,
`/sitemap.xml`, `/feed.xml`, `/connect` 200; `/api/ideas/<id>` liefert `similar` und `contact`; `/api/device/start` gibt
Codes aus; `/api/agent/me` ohne Token 401; `/api/account/session` 302 zur Access-Anmeldung; `/.env` 403.
Uli muss die Datenschutz-Version einmal bestätigen. **Offen:** MCP mit `IDEA_MAP_URL=https://ideamap.moinsen.dev`
anmelden und eigene Projekte eintragen.

2026-12-20, nachmittags: **Paket 4 lokal gebaut** (Schema 10; seit 15:35 live, siehe oben).
Ähnliche Ideen über lokale Embeddings (`embeddinggemma:300m`, Ollama; Schwellen 0,78 / 0,65 gemessen, siehe `docs/21`),
Suchen-und-Bieten-Marken (öffentlich, `?need=`), Vorschläge unter „My ideas“, Kontaktanfragen mit Doppel-Opt-in
(E-Mail erst nach Annahme; blockieren, melden, beenden), Geräte-Anmeldung für Programme (`/connect?code=`, Token 90 Tage)
und der MCP-Server in `mcp/` (16 Werkzeuge; Ende-zu-Ende gegen den lokalen Fixture-Server geprüft: Anmelden, Einreichen,
Bearbeiten, Marken, Vorschläge, Abmelden mit Token-Widerruf). Datenschutztext Abschnitte 10/11/14 und `docs/09` ergänzt.
**Vor einem Deploy (braucht Ulis Ja):** sichern, Migration 10, `V2_PRIVACY_VERSION` erhöhen (Text geändert),
im Ollama-Container `ollama pull embeddinggemma:300m`. Danach `mcp/` mit `IDEA_MAP_URL` gegen die echte Adresse
anmelden (Access-Mailcode, dann „Allow“). Eigene Projekte eintragen: je Konto 3 pro Stunde, 10 pro Tag;
für viele Links auf einmal ist `npm run operator` der schnellere Weg.

2026-12-20, mittags: **Schema 9 ist live und die Karte ist für Agenten lesbar.** Sicherung vorher
`idea-map-20261220T114514Z` (Schema 8, SHA-256 `99747990…`, auf dem Mac nachgerechnet, Integrität ok, 3 Ideen).
Code per `git archive` (`9375fd0`, danach `0fed0d6`) nach `~/idea-map`, Image `idea-map-app:develop-0fed0d6`.
`.env.production`: `TURNSTILE_*` entfernt, `V2_PRIVACY_VERSION=privacy-2026-12-20-schema9` (Kopie vorher:
`.env.production.pre-schema9`). Danach: `user_version=9`, 9 Migrationen, Integrität und Fremdschlüssel ok, 3 Ideen /
3 Revisionen. Cloudflare: `ideamap.moinsen.dev` in die WAF-Regel „App-APIs ohne Bot-Prüfung“
(`83f0c1d34b864928881a834da5a66523`, Ruleset-Version 67, Token `website-dns-waf`) aufgenommen. Gemessen von außen mit
leerem, `Claude-User`- und `Dart`-User-Agent: `/`, `/llms.txt`, `/api/ideas`, `/api/stats`, `/sitemap.xml`, `/feed.xml`,
`/openapi.json` 200 ohne `cf-mitigated`; ClaudeBot, GPTBot, OAI-SearchBot, PerplexityBot 200; `/.env` 403;
`/api/account/session` 302 zur Access-Anmeldung; `/i/<id>` mit Artikel, JSON-LD und OG. Uli muss die neuen Bedingungen
einmal bestätigen („Complete setup“), weil die Datenschutz-Version erhöht wurde. Die CSP blockiert Cloudflares
eingefügtes Inline-Skript (`challenge-platform`), wie schon vorher.

2026-12-20, **Paket 1–3 aus `docs/21` lokal gebaut, nicht deployt** (Schema 9, nur auf `develop`):
Turnstile ganz entfernt (Server, Client, Compose, Dockerfile, CSP ohne Cloudflare-Skript); Einreichen nur mit aktivem
Konto, Wegwerf-Mail-Adressen werden bei Aktivierung und Einreichung abgelehnt (`disposable-email-domains-js`, lokal).
Lesen für Agenten: `/llms.txt`, `/robots.txt`, `/sitemap.xml`, `/feed.xml`, `/openapi.json`, gefilterte `/api/ideas`,
`/api/ideas/:id` mit ähnlichen Ideen, `/i/<id>` vorgerendert (OG, JSON-LD); CORS `*` und 240/Min nur auf diesen Pfaden.
Oberfläche: Legende nach Typ zum Ein-/Ausblenden, Punkte anklickbar, Stats mit Wochen, Städten, Tags (jede Zeile filtert
Explore), Explore mit Filter-Adresse, eigene Adresse je Idee, „My ideas“ (Status, bearbeiten = neue Revision, Quelle neu lesen,
zurückziehen, wiederherstellen). Belege: `npm run check` grün (149 Unit-Tests), `npm run test:e2e` 50 grün / 2 übersprungen,
Browser-Sicht Desktop und Handy geprüft.
**Vor einem Deploy:** Migration 9 (vorher sichern), `V2_PRIVACY_VERSION` erhöhen (Datenschutztext geändert),
`TURNSTILE_*` aus der Server-`.env` entfernen. **Für Agenten live:** Cloudflare-Bot-Challenge muss die Lesepfade
auslassen (Zonen-Änderung, braucht Ulis Ja).

2026-12-20, **Server ist auf `develop` (Schema 8) umgezogen** (Commit `6e03600`, Image `idea-map-app:develop-6e03600`).
Vorher Sicherung `idea-map-20261220T101752Z.sqlite` (Schema 3, SHA-256 `eaa779b5…`, Integrität ok, Kopie auf dem Mac geprüft).
Danach: `user_version=8`, 8 Migrationen, Integrität und Fremdschlüssel ok, 3 Ideen / 3 Revisionen / 1 Akteur erhalten,
keine Demo-Daten, Gesundheit ok. Alle drei Ideen per `set-idea-city … DE Hamburg` auf Hamburg gesetzt (öffentlich geprüft).
Neue Variablen `V2_TERMS_VERSION=terms-2026-12-20`, `V2_PRIVACY_VERSION=privacy-2026-12-20`, `V2_ADULT_VERSION=adult-v1`.
Server-Ordner: `~/idea-map` ist jetzt der `develop`-Stand; der alte Schema-3-Stand liegt in `~/idea-map-schema3-source`
(Rückweg: Tag `schema3-v1-live-20261220b` bauen und die Sicherung einspielen, siehe `docs/20`).
Beim Live-Check gefunden und behoben: hinter Access wurde die Konto-Probe auf eine fremde Domain umgeleitet und von der CSP
blockiert, Besucher sahen „Account actions are temporarily unavailable“ ohne Anmelde-Link; jetzt `redirect: 'manual'`
(Test ergänzt). Der Anmelde-Link führt zur Cloudflare-Access-Anmeldung. Danach geprüft: Anmeldung im eingebauten
Browser klappt (Access-Sitzung, Profil „Email confirmed“, Veröffentlichen aktiv); `ai:publication` im Live-Image gegen
`gemma4-e2b-ax41` grün (Schema 8, Integrität ok, 1 Idee/1 Revision, kein Rohtext, keine private Identität öffentlich);
Sicherung `idea-map-20261220T103905Z` (Schema 8, SHA-256 neu berechnet gleich, isoliert geöffnet: Integrität ok, 3 Ideen,
Hamburg). Beim ersten Versuch von Uli (testerpaykit.com) kam „already been submitted“: acht Links standen seit
2026-12-19 als `ai_unavailable` (Modell-Timeout bei den Messungen) in der Datenbank und blockierten über die eindeutige URL jeden
neuen Versuch. Fix `e611707` (technisch gescheiterte Einreichungen werden für den neuen Absender neu eingereiht, beurteilte
blockieren weiter) ist live (Image `develop-e611707`), Gesundheit ok, Schema 8, Integrität ok, 3 Ideen.
**Offen:** eine kontrollierte echte Veröffentlichung über die Seite (live verlangt noch Turnstile einen Menschen; auf `develop` entfernt).

2026-12-20, Umzug auf `develop` (Schema 8) vorbereitet, **nicht ausgeführt**: Runbook `docs/20-develop-migration-runbook.md`.
Neu auf `develop`: Schema 8 (Stadt und Anzeige-Koordinaten je Idee; das Modell nennt nur die Stadt, die
Koordinaten kommen aus der lokalen GeoNames-Tabelle `server/data/`, CC BY 4.0), Betreiberbefehle `set-idea-city`,
`set-idea-location`, `clear-idea-location`. Probelauf auf dem AX41 an einer Kopie der echten Datenbank:
Schema 3 → 8, Integrität ok, 3 Ideen erhalten; Korpus mit neuem Prompt 20/20. Im Dockerfile wird
`better-sqlite3` 13 jetzt im Build-Schritt kompiliert (kein Linux-Prebuild). Live-Seite: Cenavo ist dort per
Datenkorrektur auf `DE` gesetzt (Sicherung `/data/pre-cenavo-de-20261220.sqlite` im Volumen); Hamburg kommt erst mit dem Umzug.

2026-12-20, später: **Idea Map ist öffentlich** unter https://ideamap.moinsen.dev (Schema-3-Stand, Tag
`schema3-v1-live-20261220`; Tag `schema3-v1-final` plus Rechtstexte aus `docs/19`, Modell `gemma4-e2b-ax41`).
Rechts-Checkliste `docs/14` abgehakt bis auf die Freigabe außerhalb von Git (Uli). DNS: CNAME `ideamap` →
Tunnel `idea-map-ax41` (proxied). Cloudflare Web Analytics für `moinsen.dev` hat jetzt die Regel „Don't Measure“
für `ideamap.moinsen.dev`. 2026-12-20, abends: Der laufende Stand ist jetzt Tag `schema3-v1-live-20261220b` (Live-Linie plus Globus-Dynamik,
Layout-Korrekturen, englischer Hinweis auf den deutschen Rechtsseiten); nur der App-Container wurde neu gebaut.
`develop` hat zusätzlich das englische Konto-Panel und die Portfolio-/Trust-Oberfläche (gibt es in der Live-Linie nicht).
Die Rechtstext-Änderungen (Impressum, Datenschutz Art. 14, Prompt-Regel ohne
Personennamen) sind auch auf `develop` übernommen; der Umzug des Servers auf `develop` (Migration
Schema 3 → 8) bleibt hinter den Gates in `docs/11`.

2026-12-20, Aufräumen der Linien: `develop` ist ab jetzt der einzige Zweig. Die abgespeckte
Schema-3-Release-Linie (15 Commits ab `19092e0`) ist als unveränderliches Tag `schema3-v1-final`
archiviert (Stand `e4ea878`); der Zweig `release/schema3-v1` und sein Worktree sind gelöscht. Das Tag ist
exakt der Code, der auf dem AX41 läuft (Schema 3, nicht öffentlich, kein Tunnel). Von dort wurden vier
Betriebs-Commits nach `develop` übernommen: Tunnel-Route zum App-Container, Operator-Ingest, Off-host-
Backup-Pull vom AX41, deutsche Rechtsvorlage (`docs/19`). Alles übrige der Linie (Sicherheitsfix, Backup-
Automatik, Rechts-Gates, Gemma-Wechsel) existiert auf `develop` bereits. Ein Livegang von Schema 3 geht
über einen Zweig ab dem Tag; ein Umzug des Servers auf `develop` ist eine Migration Schema 3 → 8 und
bleibt hinter den Gates in `docs/11`.

2026-12-19 (same branch, uncommitted): the Docker/Linux model target moved from
`qwen3.5:4b` to `gemma4-e2b-ax41` after measurements on the Hetzner AX41
(`docs/research/2026-12-19-ax41-lokales-modell.md`). Ollama image pinned to
0.40.22, `OLLAMA_NUM_PARALLEL=1`; `ideas.maxItems` 3, `num_predict` 800, source
text limit 12 000 characters. `npm run check` is green (138 tests). Final stack
(Ollama 0.40.22 on the AX41, Modelfile from the repo, app code as checked in):
`npm run ai:eval` 20/20, 11 real landing pages 11/11 in 10 to 31 s (run from the
Mac against the AX41 over the Tailnet). Not yet run: `npm run ai:publication`
(config rejects a non-local Ollama host by design, so it has to run inside the
AX41 container topology) and the Idea Map restart there (the peer session owns
it). Raw results: `docs/research/ax41-bench/results/final-*`.

2026-12-19 (branch `agent/security-deps-2026-12`, local only, not pushed or
deployed): every dependency raised to its latest release except
`@types/node`, which deliberately stays on 24 while the runtime is Node 22.
Major moves: vite 8 + `@vitejs/plugin-react` 6, vitest 5, TypeScript 7,
concurrently 10, maplibre-gl 6, lucide-react 1, jsdom 31, helmet 9,
better-sqlite3 13, jest-dom 8. `npm audit` reports zero vulnerabilities.

Fixed while making the app run again:

- maplibre-gl 6 has no default export and loads its worker from a runtime URL
  bundlers cannot follow; `IdeaGlobe.tsx` now sets it via `setWorkerUrl` and a
  `?url` import. Without it the globe renders without land while still
  reporting `data-ready`; the map e2e test now fails on worker console errors.
- Demo seeding crashed on restart (`UNIQUE submissions.canonical_url`) once
  retention had replaced the `__seed__` client key with `expired:<id>`; the
  check now matches the fixed seed IDs (regression test in
  `retention.test.ts`).
- axe 4.14 flags `label-content-name-mismatch` (WCAG 2.5.3) on idea rows; the
  visible title is now part of the accessible name.

Verified locally: `npm run check` (138/138, build), `npm run test:e2e`
(41 passed, 2 skipped, 1 load-related timeout in the focus test that passes
6/6 alone), `npm run ai:eval` with `qwen3.5:4b-mlx` 20/20 in about 60 s,
`npm run ai:publication` with the real model, production build served with
CSP and the globe visible, desktop and mobile browser checks.

Local dev notes: Vite 8 allows only one dev server per project, so stop
`npm run dev` before `npm run test:e2e`. On this Mac port 3000 belongs to
another service; `.claude/launch.json` runs the API on 3100. npm 10.9.8
crashes on this tree (`reading 'edgesOut'`); use `npx npm@11` for lockfile
changes, then `npm ci`.

Nothing here changes the release boundary below: no push, no deploy, and the
legal, deployment, and claim gates remain open.

## Executive state

The `develop` runtime targets local schema 8 and now contains the non-live V2.1
T1/T2 foundation, the automated T3 creator/organization claim slice, and the
technical T4 privacy, moderation, retention, and recovery slice. T2 browser
acceptance remains complete. T3 adds bounded source-control proof, conflicts,
revocation, double-opt-in claim transfer, organization control, operator
commands, and private claim management. Commit `3c55ee8` adds account appeals,
hold-safe deletion, complete trust-record retention, public/private legal-text
alignment, and SHA-bound atomic post-snapshot rights replay. Controlled proof
on a real test domain, qualified legal review, deployment authorization,
deployment, and public verification remain open. None of schema 3–7, the
legal/report UI, or any V2.1 behavior has been deployed.

Commit `8d6106e` prepares the separate Project Signal Loop comprehension gate:
Orbit is locked as the consistent first treatment, session mode stores no
responses, the five-session protocol and privacy-minimal scorecard are ready,
and desktop/mobile captures were visually inspected. Human evidence remains
`0/5`. On 2026-08-10 the product owner explicitly retired those independent
sessions as a prerequisite for a functional alpha and selected the
founder-first ladder in `docs/17-founder-first-acceptance.md`: first make the
owned-project and approximately 400-record corpus loop useful to him. The
unchanged `0/5` protocol remains optional later research and is not represented
as user validation.

The current 2026-08-10 local implementation prepares the first founder gate on
both `develop` and the archived tag `schema3-v1-final`. Public/legal and
production-example contact is standardized on `business@moinsen.dev`.
The exact Idea Map well-known path now fails closed as a non-cacheable
`text/plain` 404 unless an operator installs one valid project/organization
token into a mode-`0600`, maximum-24-hour container file. The route is bound to
the configured public host, has no HTTP write path or SQLite state, and the
terminal lifecycle never prints the token. Both branches now also implement a
conservative structured unlawful-content notice with an immediate reference;
public ideas carry machine-readable AI provenance. `develop` additionally has
the non-publishing F3 corpus review. Its command-line audit stops at
repository/project boundaries, reads bounded root README plus explicit
`idea-map.json` metadata, follows no symlinks, detects canonical duplicates,
and performs no network, AI, write, account, or publication action. An active
local account now exposes a browser-only `Folder → public proposal` review
that keeps the private folder name separate from editable public fields,
selects nothing by default, requires explicit per-project approval, and exports
only a local non-publishing manifest. A real read-only run against
`/Users/udi/work/moinsen/ideas` found 257 workspaces and 195 non-empty public
title/summary suggestions without truncation; all 257 still need explicit
source metadata, zero were approved, and zero were published. Nothing has been
deployed or publicly exercised. The matching schema-3 worktree was
rebuilt as local image `idea-map-schema3:20260810-founder-rc03` at digest
`sha256:465afbd9ebd86516becfde20375082e5293a78d4677d0b714de2c4b29bab691f`
and passed a fresh disposable schema-2 backup, 2→3 migration, restart,
claim-response, and schema-2 rollback rehearsal.

The selected 2026-08-10 founder UI direction is now implemented locally as the
full-screen `Portfolio Command Center`. The header exposes an explicit
`Profil` control with the current member name, the profile dialog contains only
identity and account state, and folder review plus project/organization trust
live in separate full-screen workspaces. Portfolio review now supports a dense
three-pane desktop layout, browser-local scan, search, status views, sorting,
25-item pagination, per-project editing, private evidence inspection, and
local-only approval/export. Bulk publication remains impossible. Desktop and
mobile browser evidence, the source/implementation comparison, and the QA log
are recorded in `design-qa.md`; its final result is `passed`. The browser
fixture contains only two projects, so visual acceptance with a real 200+
project page remains a human founder gate. This change is not deployed or
publicly verified.

The public globe now has a local client-only `inertia-v1` interaction model.
Drag distance is converted relative to the apparent sphere diameter, a flick
continues with bounded angular velocity and exponential damping, latitude is
limited with a soft polar reflection, and the quiet idle rotation resumes after
the existing 4.5-second interaction pause. Reduced-motion mode keeps direct
dragging available but disables inertia and automatic rotation. No server,
database, analytics, identity, or privacy field changed. This behavior is not
deployed or publicly verified.

On 2026-08-11 the user authorized a public source repository at
`https://github.com/moinsen-dev/vibecoder_idea_map`. `develop` was pushed at
`76187f8`; this source publication did not deploy the application, migrate the
database, publish a container, or change Cloudflare. The current follow-up adds
an MIT license for project-authored source/documentation and explicitly keeps
third-party packages, data, fonts, and separately downloaded model weights
under their own licenses.

The same-day model refresh now configures `qwen3.5:4b-mlx` for native macOS and
`qwen3.5:4b` for Docker/Linux. A mandatory-`is_spam` prompt clarification kept
the schema strict and moved the native MLX result from a reproducible 19/20 to
20/20; two full post-fix runs passed, and the authenticated publication smoke
created one schema-7 idea/revision with integrity `ok` and no raw-source or
private-identity leak. The corpus gate now requires an exact 20/20. Docker
Ollama was upgraded from incompatible 0.15.4 to pinned 0.32.5, and
Docker cloud features are explicitly disabled with `OLLAMA_NO_CLOUD=1`.
`qwen3.5:4b` is present in the persistent model volume. However, the clean
CPU-only Linux/ARM container check timed out on its first case at 90 seconds
while using all 14 VM CPUs. The Docker target is therefore configured but not
release-approved; it must pass on the exact accelerated deployment host.
`qwen2.5:3b` remains installed as rollback. No model change was deployed or
publicly exercised. Full measurements and the remaining gate are in
`docs/18-local-model-refresh.md`.
The local app container was rebuilt through `compose.mac.yaml` with explicit
`NODE_ENV=development`; `/api/health` is `ok` with database ready and native
`qwen3.5:4b-mlx` ready. The normal local Compose file received the same
development-mode correction, while production remains explicitly
`NODE_ENV=production` and fail-closed.
The native Ollama log currently reports `Ollama cloud disabled: false`.
Idea Map still uses only the loopback/local bridge and the installed
`qwen3.5:4b-mlx` artifact, but globally disabling Ollama cloud features remains
an operator hardening choice because it affects other local Ollama consumers.

Commit `b0dc5fa` closes the independently runnable local T5 technical checks.
The real `qwen2.5:3b` corpus matched `20/20`, a full authenticated local-model
publication produced one schema-7 idea/revision without private/raw-source
leakage, and a production-shaped schema-3→7 backup/restore/rights rehearsal
passed on the host and inside local image
`idea-map-v21:20260809-local-rc02` at digest
`sha256:25fd39d8f024857e2a38a3843307a13030210d4ce02a62fded8a8ac4745cd43f`.
The image is local only. Controlled real-domain proof, qualified legal review,
deployment authorization, deployment, and public verification remain open.

The archived tag `schema3-v1-final` (formerly the branch `release/schema3-v1`) isolates the V1/schema-3 release from
the V2.1 runtime. Its app candidate is `703ba8d`, its tagged evidence update is
`87b9d4a`, its off-host backup update is `862dc4e`, and its current legal-gate
head is `72bbf74`. The annotated tag remains
`schema3-release-candidate-20260808`. The locally pinned app image is
`idea-map-schema3:20260808-rc03` with digest
`sha256:fc084d0a50a97caf6af2176ea8c17933e2e955c511e555950af433fa9be6398e`.
That image has passed a disposable schema-2 backup, schema-2-to-3 migration,
content-preservation, restart/HTTP, and schema-2 rollback drill.

Production remains unchanged. A fresh read-only public check on 2026-08-08
found healthy database and local Ollama status, one published idea, and the
expected `302` Cloudflare Access challenge on `/api/account/me`. The legal URLs
return the generic HTTP 200 SPA shell, but the served `index-DqNq8vlo.js`
bundle lacks the `Impressum`, `Datenschutzerklärung`,
`Nutzungsbedingungen`, and `Report or correct` markers. The last verified
database version remains schema 2.

On 2026-08-09 the operator completed the Tailscale SSH additional check. A
fresh read-only origin inspection confirmed the expected production host and
`/opt/idea-map`, three running services, healthy app and Ollama containers,
loopback-only app publication, schema 2 with `integrity_check=ok`, one
submission/idea/revision, initially zero actors, and no `idea_reports` table.
The daily backup timer is enabled and active. On 2026-08-09 a fresh fifth
on-host schema-2 snapshot, `idea-map-20260809T093242Z.sqlite`, was created
without changing application code, schema, or public content. Its manifest has
integrity `ok`, SHA-256
`b9273da68c8b47abb224ef45a9095df5de810ab52ce58116ad886e9e67545f9d`,
matching counts, and mode `0600` for snapshot and manifest.

The FileVault-protected operator Mac is now the selected zero-new-spend
off-host destination. The fresh snapshot was pulled over Tailscale SSH, opened
read/write in isolation, and independently verified for SHA-256, manifest
counts, schema 2, `integrity_check=ok`, one idea, and one immutable revision.
LaunchAgent `dev.moinsen.idea-map-offhost-backup` runs hourly catch-up pulls,
last exited `0`, retains only strictly named Idea Map snapshots for 35 days,
and leaves unrelated files outside its pruning set. This is unattended while
the Mac is online, not a 24/7 copy while it is powered off.

The Cloudflare API confirms one self-hosted Access application scoped exactly
to `ideamap.moinsen.dev/api/account/*`, a 24-hour session, one allowed
`onetimepin` identity provider, and one precedence-1 allow policy for verified
users. On a third, operator-timed attempt with the required browser window
active, the real Email OTP flow and protected `GET /api/account/me` request
reached the origin. The expected minimal private actor and authentication
identity were created. A read-only post-login probe confirmed schema 2,
`integrity_check=ok`, one unchanged idea/revision, one actor, and one identity.
The sanitized Access authentication API had not yet ingested the event when it
was queried immediately afterward; the origin write is the successful
end-to-end proof.

## Git and release boundary

- `develop`: founder-first baseline `2e8fb39`, followed by the current F3
  private-folder/public-proposal review slice at branch head; schema-7 T1
  through technical T4 runtime code ends at `3c55ee8`, followed by the isolated
  moderated-test harness and local T5 release-rehearsal tooling.
- T2 account return/browser acceptance: `a9569ca` and `78892e6`.
- T3 claim lifecycle/UI commits: `b9561c5` through `dcea776`.
- Tag `schema3-v1-final`: schema-3 V1 release line and recovery evidence through
  `72bbf74`, plus the locally code-frozen RC03 contact, responder, AI-marker,
  and notice candidate in its separate worktree; this remains the only line
  eligible for the first production release. Its current local rehearsal is
  green, but `LEGAL_REVIEW_OPEN` remains a separate release gate and any
  review-driven executable changes must be re-tested before deployment.
- Local baseline: `19092e0`, tagged `baseline-schema7-t2-20260808`.
- Public Git remote `origin` is
  `https://github.com/moinsen-dev/vibecoder_idea_map.git`; local `develop`
  tracks public `origin/develop` at `76187f8`. The isolated release branch and
  tags were not pushed, and no container image was published to a registry.
- No production code, schema, Cloudflare configuration, or public content was
  changed by the 2026-08-10 preparation. The earlier successful OTP proof
  created the expected minimal private actor and authentication identity in
  production.

## Fresh local verification

### `develop` / schema 7

- `npm run check`: both TypeScript projects, 24 Vitest files, 134/134 tests, and
  both builds passed. The existing Vite map-bundle size warning remains
  non-blocking.
- `npm run test:e2e`: 42 passed across desktop/mobile with two intentional
  viewport-specific skips.
- The globe physics has five focused deterministic unit cases for drag scale,
  bounded velocity, damping, polar reflection, and long-frame clamping. Its
  real-pointer flick case passed 6/6 repeated focused runs and the full desktop/
  mobile suite. Headed Playwright at `1586×992` and `390×844` confirmed direct
  drag, capped release momentum (`95 deg/s`), continued movement after release,
  damping to about `56.5 deg/s` after 220 ms, intact layouts, zero horizontal
  mobile overflow, and zero application console errors. Reduced-motion tests
  confirm direct manipulation without inertial or idle after-motion. MapLibre's
  existing WebGL readback performance warning remains non-blocking. The Browser
  plugin had no connected browser instance, so the repository-authorized
  Playwright fallback supplied this browser evidence.
- The final Portfolio Command Center browser pass used the exact selected
  `1487×1058` visual target and a fresh `1487×1058` implementation capture.
  Focused header and workspace comparisons found no remaining actionable
  P0/P1/P2 mismatch. At `390×844`, measured document and workspace widths are
  all 390 px with no horizontal overflow. Fresh Portfolio navigation, account
  activation, folder scan, proposal selection, public/private field inspection,
  and responsive resizing were exercised in the headed browser. The fresh
  console had zero application errors; MapLibre emitted only its existing WebGL
  readback performance warnings while the public globe was mounted.
- `design-qa.md` records the closed comparison iterations: the initial 781 px
  mobile overflow, ambiguous project-row semantics, and the legacy CSS-drawn
  mobile brand mark. The final UI uses the installed Lucide icon family and a
  matching favicon. The only remaining fidelity gaps are the intentional
  two-project fixture density and the lack of an avatar field pending an
  explicit privacy decision.
- The F3 corpus review passed eight focused unit cases covering complete public
  metadata, incomplete/private drafts, project-boundary discovery, ignored
  nested support READMEs, grouping folders, canonical duplicate grouping,
  query/fragment removal from proposed links, explicit local approval, and
  secret-free summaries. The selected real root contains 257 detected
  workspaces, not 400 verified records: 195 have non-empty title/summary
  suggestions, 257 need source metadata, zero are selected, and the scan did
  not hit its 1,000-workspace limit.
- The authenticated folder-review E2E passed 2/2 at desktop/mobile widths. It
  proves private folder/public title separation, nested documentation refusal,
  local approval, private-draft blocking, and manifest export without a
  publication request. The Browser plugin again exposed no connected instance;
  after its required connection troubleshooting reported an empty browser list,
  the repository-authorized Playwright fallback visually inspected
  `output/f3-corpus-review-{desktop,mobile}.png`. Both layouts had no horizontal
  overflow or console errors, and no fixture token appeared in the proposal.
- The unlawful-content notice path passed backend validation/storage and
  desktop/mobile browser submission cases. Manual Playwright inspection at
  1586×992 and 390×844 found one mobile heading hidden after auto-scroll; the
  final CSS and screenshot pass verify that it remains visible.
- A new formal agentic-testing capture did not start because that skill's
  project guard rejects the repository's npm symlinks under `node_modules`.
  No report was fabricated. A read-only Playwright fallback visually checked
  `/impressum` at 1586×992 and 390×844 and confirmed the exact no-token
  well-known response as `404 text/plain` with `no-store`; the only console
  error was that intentional negative-request 404.
- The protected session redirect now returns to the app and opens the private
  `Your Idea Map account` dialog. It removes the transient query marker instead
  of rendering a raw API response. Its focused desktop/mobile Playwright test
  passed 2/2.
- The Browser plugin exposed no connected browser instance, so the
  repository-authorized Playwright fallback captured and visually verified the
  pending account panel at 1586×992 and 390×844. Desktop emitted only headless
  WebGL `ReadPixels` performance warnings; no application console error was
  observed.
- Agentic audit `docs/agentic-testing/20260808T143411Z-rc01` confirmed one
  major accessibility defect: modal keyboard focus could escape to background
  controls.
- The shared focus trap, Escape handling, and trigger-focus restoration were
  implemented and regression-tested for both account and idea dialogs.
- Focused retest `docs/agentic-testing/20260808T145636Z-rc02` reported no
  findings. Both audit runs passed their project guards.
- The desktop and mobile account activation captures are stored under
  `output/t2-account-activation-desktop.png` and
  `output/t2-account-activation-mobile.png`; fixture identity is now removed
  before capture.
- T3 creator-claim management, one-time proof handling, and public/private
  trust separation passed API and desktop/mobile browser cases. Sanitized
  captures are `output/t3-claim-controls-desktop.png` and
  `output/t3-claim-controls-mobile.png`. The new response-side well-known route
  passed exact-host, MIME, no-cache, invalid-token, permission, expiry, and
  install/remove tests. Controlled proof against the real public domain still
  requires the responder code to be deployed and one real challenge to be
  issued and consumed.
- T4 account restriction/appeal and updated privacy pages passed desktop/mobile
  browser cases. The four sanitized captures under `output/t4-*` were visually
  inspected; no email or raw proof token is present.
- The locked Orbit session harness passed 2/2 focused and full-suite
  desktop/mobile browser cases. Number/arrow switching is disabled, replay
  preserves the treatment URL, no responses are stored, and the stable captures
  `output/project-signal-loop-session-{desktop,mobile}.png` were visually
  inspected. The moderated result is still `0/5`, not a product-validation
  pass.
- Schema-7 backup/restore tests populate all trust tables, verify the manifest
  SHA-256 and snapshot-start boundary, replay 11 newer rights actions in one
  transaction, preserve public revisions, pass `integrity_check`, and produce
  zero mutations on the second replay. A mismatched snapshot and a partially
  invalid journal fail closed and roll back atomically.
- Retention preview rolls back without mutation. Applied retention expires
  transfers/evidence, removes every terminal trust class, purges a held actor
  tombstone after hold release/expiry, and removes unreferenced organizations
  without deleting published ideas or revisions.
- Normal, macOS, and production Compose expansion passed with process-local
  syntax-only values. No env file or production secret was changed.
- Real local Ollama `qwen2.5:3b` passed the complete corpus with `20/20`
  expected decisions and no timeout, malformed output, or schema error.
- Native Ollama `qwen3.5:4b-mlx` passed two complete post-fix corpus runs with
  exact `20/20` requirements. The final measured run took 30.27 seconds, and
  the authenticated publication smoke passed in 3.19 seconds with schema 7,
  integrity `ok`, model/prompt/extractor/fingerprint provenance, and no raw
  source or private identity in public output.
- Pinned Docker Ollama 0.32.5 loaded the 3.4 GB `qwen3.5:4b` artifact from the
  persistent volume, but a clean one-case Linux/ARM CPU run timed out at the
  authoritative 90-second boundary. No Docker decision was accepted or
  published; production-shaped accelerated-host acceptance remains open.
- The rebuilt local Mac-adapter app is healthy on port 3000 with schema-ready
  SQLite and model-ready `qwen3.5:4b-mlx`. Docker Ollama logs confirm
  `Ollama cloud disabled: true`; the standard model and Qwen 2.5 rollback remain
  in the persistent model volume.
- The authenticated real-model publication smoke passed from the host and the
  compiled candidate image: one live idea/revision, schema 7, model/prompt/
  extractor/fingerprint provenance, zero demo records, no raw source body in
  SQLite, and no private identity in the public payload.
- The production-shaped rehearsal migrated a schema-3 copy with an idea,
  revision, report, identity, tester intent, and legacy verified claim through
  schema 7. All checksums, foreign keys, content, report history, and integrity
  passed; no verification was invented. Its mode-`0600` backup matched the
  manifest SHA-256, and restored rights replay applied `3/3` then `0/3` while
  retaining the archived idea/revision and deleting the private identity.
- Local image `idea-map-v21:20260809-local-rc02` passed the compiled AI corpus,
  publication, and recovery commands plus a production-configured tmpfs smoke:
  health 200 with real Ollama, schema 7, seven checksum rows, no ideas/demo
  data, public ideas 200, and unauthenticated account session 401. It was not
  pushed or deployed. Full evidence is in
  `docs/16-v21-local-release-candidate.md`.
- The Mac off-host puller passed two focused regression cases: it verifies a
  fresh manifest/hash/database including idea revisions, recovers an abandoned
  lock, prunes only an expired strictly named snapshot, preserves an unrelated
  file, and fails closed before installation on a bad hash.

### Tag `schema3-v1-final` / schema 3

- The 2026-08-10 RC03 candidate passed `npm run check`: 13 Vitest files,
  79/79 tests, TypeScript, client build, and
  server build passed.
- `npm run test:e2e`: 26 passed across desktop/mobile with two intentional
  viewport-specific skips, including dialog focus containment/restoration and
  the rendered `business@moinsen.dev` legal contact.
- All normal, macOS, and production Compose files expanded with process-local
  syntax-only values including the exact HTTPS `PUBLIC_ORIGIN`.
- Local-only image `idea-map-schema3:20260810-founder-rc03` at digest
  `sha256:465afbd9ebd86516becfde20375082e5293a78d4677d0b714de2c4b29bab691f`
  passed the responder cycle inside the container: absent 404, exact 65-byte
  token 200 with `text/plain` and `no-store`, wrong-host 404, removal, and
  restart. No raw token was printed or retained.
- Normal, macOS, and production Compose expansion passed with process-local
  syntax-only values.
- The current image backed up a schema-2 fixture with one published
  idea/revision, produced mode-`0600` snapshot and manifest with matching
  SHA-256, passed `integrity_check`, and correctly recorded `reports=null`.
- The same image migrated the fixture to schema 3 without losing its
  idea/revision, created the report table, served the preserved public record,
  and kept it after container restart. The isolated health endpoint was
  database-ready but `503 degraded` because private Ollama was unavailable to
  that container; this is not counted as production/model-health evidence.
- Restoring the checked snapshot returned to schema 2 with the idea/revision
  intact, no report table, `integrity_check=ok`, and a hash matching the
  manifest.
- Desktop/mobile RC03 captures are committed on the release branch. Detailed
  evidence is in that branch's `docs/13-schema3-release-candidate.md`.

## Local versus live

| Area | Current local state | Last verified public state |
| --- | --- | --- |
| Database | schema 8 on `develop`; isolated schema-3 release branch | schema 2 |
| Core map/feed, Explore, Stats | tested on both branches | deployed and healthy |
| Legal pages/footer | implemented and browser-tested with canonical `business@moinsen.dev` | old bundle; not deployed |
| Correction/removal reporting | general reporting plus a conservative structured unlawful-content notice and receipt reference implemented and browser-tested | not deployed |
| Retention/privacy CLI | schema-7 preview/apply retention, holds, moderation, and rights replay implemented and tested | not deployed |
| Backup/recovery | schema-2/3 container drill green; schema-7 manifest/replay drill green; Mac puller regression-tested | timer active; five on-host snapshots; fresh schema-2 copy independently verified on the FileVault Mac; hourly catch-up LaunchAgent exit 0 |
| Access | origin JWT tests green; exact app/policy/OTP IdP verified | Tailscale and real Email OTP/protected-origin request green |
| V2 verified publishing | T2 locally complete through browser acceptance, including post-login account return | absent |
| V2 proof claims | automated T3 lifecycle/UI plus response-side well-known route implemented/tested; controlled real-domain proof remains open | absent; current path still serves the old HTML SPA shell |
| V2.1 technical candidate | pinned local rc02 passed real AI publication, schema-3→7 migration, backup/restore/replay, and production-configured container smoke | absent |
| V2 matching/distribution/promotion | isolated shaping/prototypes only; runtime absent | absent |
| Orbit/Signal Desk/Guided Match | isolated clickable prototypes only | absent |
| Project Signal Loop validation | optional Orbit research harness remains `0/5`; founder-first acceptance now governs alpha sequencing | absent |
| Founder corpus review | command-line audit plus active-account browser review, editable public proposals, explicit local approval, and non-publishing export implemented; real root scanned as 257 workspaces / 195 suggestions / 0 approvals / 0 publications | absent |

## Approved product direction

`docs/10-v2-product-contract.md` remains the approved next generation:
account-free browse/reporting, verified-member publication, project-control
proof separate from email verification, explicit needs/offers, structured
double opt-in, private contact until mutual acceptance, and clearly labelled
contextual Moinsen promotion. Open messaging, comments, votes, behavioral
tracking, third-party ads, payments, fundraising, and investment transactions
remain outside scope.

The local V2.1 candidate does not implement the whole V2 contract. Automated
claim proof and claim-control actions exist, but controlled real-domain proof
is still open. Candidate V2.1 legal text and recovery mechanics exist locally;
qualified review, deployment authorization, deployment, and public verification
remain later gates. Matching, distribution, marketing, and house promotion are
outside the V2.1 runtime boundary.

The Project Signal Loop shaping work and the three Orbit, Signal Desk, and
Guided Match prototypes remain isolated under
`prototypes/project-signal-loop/`. They are comprehension prototypes, not
field validation or production runtime. Orbit is the current aesthetic
favorite and remains the consistent first treatment if the optional moderated
protocol is resumed, but it has passed `0/5` human sessions. Signal Desk and
Guided Match remain diagnostics. The owner has selected founder utility, not a
prototype preference vote, as the current alpha gate; matching and connections
remain outside the V2.1 runtime.

## Open production gates

1. Complete the legal/operator decisions in
   `docs/14-schema3-legal-release-review.md`, including the Article 13/14,
   DSA-classification, AI Act, provider-fact, and processor-record gates.
   Implementation tests do not certify legal compliance.
2. Keep the local technical freeze separate from legal approval. Apply any
   resulting text/data/workflow corrections additively, then rebuild and
   repeat relevant checks plus the full rehearsal if executable content
   changes.
3. Only then deploy the pinned schema-3 branch, migrate 2→3, verify public
   legal/report/Turnstile flows at desktop/mobile, prove restart persistence,
   and retain the tested schema-2 rollback snapshot.
4. Before any later V2.1 release, complete controlled real-domain proof,
   qualified review of the V2.1 privacy/terms/DSA/AI/retention candidate, apply
   any resulting changes and repeat the now-green local T5 evidence, then obtain
   explicit V2.1 deploy authorization.

## Next exact action

In the local active-account folder review, select
`/Users/udi/work/moinsen/ideas`, complete source, canonical link, responsible
party, and relationship for a representative ten-project canary, approve only
those ten, and inspect the exported local manifest. Then define and test a
separate authenticated canary-ingestion contract before adding any database or
bulk-publication path. Resend is the selected provider only when transactional
product email is introduced; it has no SDK, key, recipient transfer, webhook,
or runtime action today.

Separately, manually send to and reply from the canonical
`business@moinsen.dev` mailbox; the ChatGPT Gmail connector is not part of the
product or test path. Complete the remaining bounded decisions in
`docs/14-schema3-legal-release-review.md`, especially controller capacity,
processor records, Article 14 handling, DSA classification/outcome workflow,
and qualified review. Only the code-frozen schema-3 branch may then be
authorized for the first production release; do not deploy `develop` or
schemas 4–7.

After the responder reaches the controlled host, issue one real local V2.1
claim for `https://ideamap.moinsen.dev/`, install the one-time value through the
documented terminal-only flow, verify once, and remove it. Recruiting `P01` is
no longer a current dependency.
