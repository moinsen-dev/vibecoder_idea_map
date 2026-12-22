import { ArrowLeft, ExternalLink } from 'lucide-react';
import type { LegalPageId } from './SiteFooter';

interface LegalPageProps {
  page: LegalPageId;
  onBack: () => void;
}

const email = 'business@moinsen.dev';
const phone = '+4915161420930';

function External({ href, children }: { href: string; children: React.ReactNode }) {
  return <a href={href} target="_blank" rel="noreferrer">{children}<ExternalLink aria-hidden="true" /></a>;
}

function Imprint() {
  return (
    <>
      <h1>Impressum</h1>
      <p className="legal-lead">Anbieterkennzeichnung für die Idea Map.</p>

      <section>
        <h2>Angaben gemäß § 5 DDG</h2>
        <address>
          Ulrich Diedrichsen, Einzelunternehmer<br />
          Kippingstraße 27<br />
          20144 Hamburg<br />
          Deutschland
        </address>
        <p>Nicht im Handelsregister eingetragen.</p>
        <p>E-Mail: <a href={`mailto:${email}`}>{email}</a><br />Telefon: <a href={`tel:${phone}`}>+49 1516 1420930</a></p>
        <p>Zentrale Kontaktstelle für Behörden sowie für Nutzerinnen und Nutzer im Sinne von Art. 11 und 12 der Verordnung (EU) 2022/2065 (Digital Services Act): <a href={`mailto:${email}`}>{email}</a>. Sprachen: Deutsch und Englisch.</p>
      </section>

      <section>
        <h2>Umsatzsteuer-Identifikationsnummer</h2>
        <p>Umsatzsteuer-Identifikationsnummer gemäß § 27a Umsatzsteuergesetz: DE299425124</p>
      </section>

      <section>
        <h2>Hinweis zu den Inhalten</h2>
        <p>Idea Map veröffentlicht automatisch erzeugte Kurzinterpretationen öffentlich zugänglicher Quellen. Die Zusammenfassungen können unvollständig oder fehlerhaft sein und stellen keine fachliche Beratung dar. Für Inhalte der verlinkten Originalquellen sind deren jeweilige Anbieter verantwortlich.</p>
        <p>Eine Korrektur oder Entfernung kann jederzeit über <a href={`mailto:${email}`}>{email}</a> oder direkt über „Report or correct“ in der jeweiligen Idee angefragt werden.</p>
      </section>
    </>
  );
}

function Privacy() {
  return (
    <>
      <h1>Datenschutzerklärung</h1>
      <p className="legal-lead">Stand: 22. Dezember 2026</p>
      <p className="legal-note" lang="en">This text is published in German, the language of the operator's jurisdiction, and is legally binding in that form. Questions in English: <a href={`mailto:${email}`}>{email}</a>.</p>

      <section>
        <h2>1. Verantwortlicher</h2>
        <address>Ulrich Diedrichsen<br />Kippingstraße 27<br />20144 Hamburg<br />Deutschland</address>
        <p>E-Mail: <a href={`mailto:${email}`}>{email}</a></p>
      </section>

      <section>
        <h2>2. Zweck des Angebots</h2>
        <p>Idea Map nimmt Links zu öffentlich erreichbaren Webseiten entgegen. Eine lokal betriebene KI prüft die Quelle auf konkrete App-, Tool- oder Automatisierungsideen und kann daraus Titel, Kurzbeschreibung, Kategorie, Schlagwörter und eine grobe Länderzuordnung erzeugen. Akzeptierte Interpretationen werden mit dem Link zur Originalquelle veröffentlicht.</p>
        <p>KI-erzeugte Angaben werden als Interpretation gekennzeichnet. Die Originalquelle bleibt maßgeblich. Die automatisierte Prüfung entscheidet nur über die Aufnahme in diese unverbindliche Übersicht und entfaltet keine rechtliche oder vergleichbar erhebliche Wirkung gegenüber einer Person.</p>
      </section>

      <section>
        <h2>3. Bereitstellung, Hosting und Protokolldaten</h2>
        <p>Die Anwendung läuft auf einem Server der Hetzner Online GmbH in Deutschland. Beim Aufruf werden technisch erforderliche Verbindungsdaten wie IP-Adresse, Zeitpunkt, angeforderte Ressource, Browser- und Geräteinformationen verarbeitet. Die Anwendung selbst speichert die rohe IP-Adresse nicht dauerhaft.</p>
        <p>Der öffentliche Zugriff wird durch Dienste von Cloudflare, Inc. geschützt und über einen Cloudflare Tunnel zum Server geleitet. Cloudflare kann dabei insbesondere IP-Adresse, TLS- und HTTP-Metadaten sowie Sicherheitsereignisse verarbeiten. Rechtsgrundlage ist Art. 6 Abs. 1 lit. f DSGVO; unser berechtigtes Interesse liegt im sicheren, stabilen und missbrauchsarmen Betrieb.</p>
        <p><External href="https://www.hetzner.com/legal/privacy-policy/">Datenschutz bei Hetzner</External> · <External href="https://www.cloudflare.com/privacypolicy/">Datenschutz bei Cloudflare</External></p>
      </section>

      <section>
        <h2>4. Link-Einreichungen und lokale KI</h2>
        <p>Für eine Einreichung ist ein aktiviertes, per E-Mail verifiziertes Mitgliedskonto erforderlich; das öffentliche Browsen und Melden bleibt ohne Konto möglich. Gespeichert werden die normalisierte URL, Quelldomain, Zeitpunkte, Bearbeitungsstatus und Entscheidung, eine private Zuordnung zum einreichenden Konto sowie ein pseudonymisierter Client-Schlüssel. Tracking-Parameter wie UTM-Kennzeichnungen werden aus der URL entfernt. Der Client-Schlüssel wird durch eine HMAC aus einer normalisierten Netzwerkadresse gebildet und für Rate-Limits und Missbrauchsschutz verwendet.</p>
        <p>Ohne Konto können Sie einen Link vorschlagen. Gespeichert werden nur die normalisierte URL, die Quelldomain, Zeitpunkte, der Prüfstatus und der pseudonymisierte Client-Schlüssel; Name oder E-Mail-Adresse werden nicht erhoben. Der Vorschlag wird sofort wie eine gewöhnliche Einreichung verarbeitet: Die Seite wird begrenzt abgerufen und von der lokalen KI auf demselben Server geprüft, die nur konkrete Ideen veröffentlicht und Werbung, Spam und unbelegte Behauptungen ablehnt. Eine veröffentlichte Idee trägt den Hinweis „ohne Konto vorgeschlagen, von der lokalen KI geprüft“. Der Betreiber kann Vorschläge jederzeit einsehen, ablehnen oder veröffentlichte Ideen zurückziehen. Pro Netzwerk sind drei Vorschläge am Tag möglich. Ungeprüfte und abgelehnte Vorschläge werden nach 32 Tagen gelöscht; bei freigegebenen wird der Client-Schlüssel nach 32 Tagen entfernt und nur die Verbindung zur Einreichung bleibt. Rechtsgrundlage ist Art. 6 Abs. 1 lit. f DSGVO (Betrieb eines offenen Ideenverzeichnisses und Missbrauchsschutz).</p>
        <p>Der abrufbare Text der Quelle wird begrenzt und nur zur Prüfung verarbeitet. Er wird nicht als Rohtext gespeichert. Die Analyse läuft mit Ollama auf demselben privaten Server; Quelltexte werden nicht an einen externen KI-Anbieter übermittelt.</p>
        <p>Rechtsgrundlage für die vom Einreichenden gewünschte Prüfung ist Art. 6 Abs. 1 lit. b DSGVO. Für Missbrauchsschutz und Veröffentlichung geeigneter öffentlicher Ideen stützen wir uns auf Art. 6 Abs. 1 lit. f DSGVO.</p>
      </section>

      <section>
        <h2>4a. Suche „Gibt es das schon?“</h2>
        <p>Wenn Sie auf der Startseite eine Idee beschreiben, wird Ihr Text an unseren Server übertragen und dort von lokal laufenden Sprachmodellen (über Ollama) mit den veröffentlichten Projekten verglichen. Der Text wird nur für diese Antwort im Arbeitsspeicher verarbeitet: Wir speichern ihn nicht, werten ihn nicht aus und geben ihn an keinen externen KI-Anbieter weiter. Er wird nicht in die Internetadresse geschrieben. Bitte geben Sie trotzdem keine Namen oder vertraulichen Angaben ein. Zur Begrenzung der Anfragen dient der pseudonymisierte Client-Schlüssel, hier nur im Arbeitsspeicher und nicht in der Datenbank. Das Ergebnis ist eine maschinelle Einschätzung und kann falsch sein.</p>
        <p>Fügen Sie stattdessen einen Link ein, der noch nicht auf der Karte steht, gilt das als Vorschlag ohne Konto nach Abschnitt 4: Die Seite wird gelesen und bei Eignung veröffentlicht. Darauf weist die Startseite hin. Rechtsgrundlage ist Art. 6 Abs. 1 lit. f DSGVO; unser Interesse ist, die gewünschte Auskunft zu geben und Missbrauch zu begrenzen.</p>
      </section>

      <section>
        <h2>5. Veröffentlichte Ideen und öffentliche Quellen</h2>
        <p>Veröffentlicht werden KI-generierter Titel und Kurztext, Kategorie, Typ, Schlagwörter, grobe Länderzuordnung (sofern die Quelle den Ort der Urheberin oder des Urhebers nennt, die Stadt mit ungefährer Position auf Stadtebene; Ortsdaten aus GeoNames, CC BY 4.0, lokal gespeichert, ohne Abruf bei Dritten), Qualitätswerte, Veröffentlichungszeit und die Original-URL. Zusätzlich erscheinen nur begrenzte Vertrauenshinweise: ob die Einreichung über ein verifiziertes Mitgliedskonto erfolgte, dass die Interpretation KI-erzeugt ist und ob ein Creator- oder Organisations-Claim unbestätigt, ausstehend, verifiziert oder widerrufen ist. Die öffentliche Datenschnittstelle kennzeichnet die Interpretation maschinenlesbar als <code>ai_generated</code>; der Dialog trägt zusätzlich <code>data-ai-generated="true"</code>.</p>
        <p>E-Mail-Adresse, Konto-ID, Beweisdaten, private Entscheidungsgründe und die Identität eines ausstehenden Claimants werden nicht veröffentlicht. Die Einreichung eines Links behauptet keine Urheberschaft; ob es sich um ein eigenes Projekt handelt, geben Sie gesondert an (Abschnitt 10). Ein verifizierter Claim belegt nur die geprüfte Kontrolle über die angegebene Quelle beziehungsweise Organisationsdomain und ist keine Empfehlung oder Qualitätsgarantie.</p>
        <p>Wenn eine öffentliche Quelle personenbezogene Angaben enthält, können diese bei der Analyse vorübergehend verarbeitet oder über die Quell-URL mittelbar erkennbar sein. Die Daten stammen in diesem Fall aus der jeweils verlinkten öffentlichen Quelle. Soweit Art. 14 DSGVO anwendbar ist, erfolgt wegen unverhältnismäßigen Aufwands keine Einzelbenachrichtigung (Art. 14 Abs. 5 lit. b DSGVO); stattdessen stellen wir die Informationen öffentlich mit dieser Erklärung bereit, verlinken die Quelle und entfernen eine Karte auf Zuruf. Betroffene können der Verarbeitung widersprechen sowie Berichtigung oder Entfernung verlangen.</p>
      </section>

      <section>
        <h2>6. Missbrauchsschutz, eigene Ideen und maschinelles Lesen</h2>
        <p>Einreichungen sind nur mit einem aktivierten Mitgliedskonto möglich und durch Kontingente je Konto und je pseudonymisiertem Client-Schlüssel begrenzt; Meldungen bleiben ohne Konto möglich und sind je Client-Schlüssel begrenzt. Bei der Aktivierung eines Kontos prüfen wir den Domainteil der E-Mail-Adresse gegen eine lokal gespeicherte Liste bekannter Wegwerf-Anbieter; dabei werden keine Daten an Dritte übermittelt. Konten mit solchen Adressen können nicht aktiviert werden. Rechtsgrundlage ist Art. 6 Abs. 1 lit. f DSGVO.</p>
        <p>Wer eine Idee eingereicht hat, kann sie über das eigene Konto bearbeiten, die Quelle erneut analysieren lassen oder die Idee zurückziehen, solange niemand anderes einen verifizierten Claim auf sie hält. Jede Änderung erzeugt eine neue Revision; öffentlich wird nur angezeigt, dass die aktuelle Fassung vom Einreichenden bearbeitet wurde, nicht von wem. Zurückgezogene Ideen werden nicht mehr öffentlich angezeigt; ihre Revisionen bleiben nach Abschnitt 14 gespeichert.</p>
        <p>Die öffentlichen Inhalte (Ideen, Statistiken) stehen auch Programmen und KI-Agenten zum Lesen zur Verfügung, etwa über <code>/llms.txt</code>, <code>/api/ideas</code> und einzelne Ideen-Seiten. Diese Schnittstellen enthalten ausschließlich die öffentlichen Felder einer Idee und keine Konten, E-Mail-Adressen oder Meldungen.</p>
      </section>

      <section>
        <h2>7. Meldungen, Korrekturen und Entfernungsanfragen</h2>
        <p>Bei einer allgemeinen Meldung speichern wir die betroffene Idee, den Meldegrund, freiwillige Erläuterungen, eine freiwillige Kontakt-E-Mail, Zeitpunkte und einen pseudonymisierten Client-Schlüssel. Die Angaben werden ausschließlich zur Prüfung und Bearbeitung verwendet.</p>
        <p>Bei einer Meldung mutmaßlich rechtswidriger Inhalte wird die genaue Idea-Map-Idee einschließlich verlinkter Quelle automatisch als Fundstelle zugeordnet. Zusätzlich benötigen wir eine Begründung, eine Erklärung nach bestem Wissen sowie grundsätzlich Name und E-Mail-Adresse der meldenden Person. Für Meldungen zu mutmaßlichem sexuellem Missbrauch oder sexueller Ausbeutung von Kindern werden Name und E-Mail-Adresse nicht verlangt und vom Formular nicht übermittelt. Nach Eingang zeigt die Anwendung eine eindeutige Referenz an. Soweit eine Kontaktadresse vorliegt, erfolgen Eingangsbestätigung, Ergebnis, Begründung und Hinweise zu möglichen Rechtsbehelfen über diese Adresse.</p>
        <p>Bitte übermitteln Sie keine Passwörter, Zahlungsdaten, Gesundheitsdaten oder andere besonders sensible Informationen. Nutzen Sie die besondere Ausnahme im Formular ausschließlich für den dort beschriebenen Fall.</p>
        <p>Rechtsgrundlagen sind Art. 6 Abs. 1 lit. c und f DSGVO. Erledigte oder zurückgewiesene Meldungen werden nach 90 Tagen gelöscht; offene Meldungen bleiben bis zum Abschluss der Prüfung gespeichert.</p>
      </section>

      <section>
        <h2>8. Mitgliedskonto und geschützter Bereich</h2>
        <p>Veröffentlichung und Projekt-Claims werden über Cloudflare Access mit E-Mail-Einmalcode geschützt. Bei der ersten Nutzung entstehen eine verifizierte E-Mail-Adresse, stabiler Access-Betreff, Aussteller, Zeitpunkte, Kontostatus und -stufe sowie getrennte Nachweise über die akzeptierte Fassung der Nutzungsbedingungen, die Kenntnisnahme dieser Erklärung und die Volljährigkeitserklärung. Die E-Mail-Verifikation bestätigt keine rechtliche Identität, Expertise, Urheberschaft oder Organisationsberechtigung.</p>
        <p>Die Zuordnung neuer Einreichungen zum Konto bleibt privat. Marketing-Einwilligung, öffentliche Profile und Analytics werden nicht erhoben oder angeboten; Vorschläge und Kontaktanfragen beschreibt Abschnitt 10. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO für angeforderte Konto-, Publikations- und Claim-Funktionen sowie Art. 6 Abs. 1 lit. f DSGVO für Sicherheit, Missbrauchsschutz und nachvollziehbare Moderation.</p>
        <p>Die optionale Folder-Review liest ausschließlich nach Ihrer lokalen Ordnerauswahl begrenzte Projekt-READMEs und Metadaten im Browser. Ordnername, Pfad, README-Inhalt und Bearbeitungen werden dabei nicht an Idea Map übertragen oder in der Datenbank gespeichert. Eine Freigabe erzeugt nur eine von Ihnen lokal heruntergeladene Review-Datei und noch keine Veröffentlichung.</p>
      </section>

      <section>
        <h2>9. Projekt- und Organisations-Claims</h2>
        <p>Ein Mitglied kann privat einen Creator-Claim anlegen. Ein automatisierter Nachweis verwendet eine für 24 Stunden gültige Zufallskennung, die als exakter Klartext unter einer festgelegten HTTPS-Adresse der Projektquelle veröffentlicht werden muss. Die Kennung wird nur einmal angezeigt; in der Datenbank wird nur ihr SHA-256-Prüfwert gespeichert. Abruf, Weiterleitungen, Adressen, MIME-Typ, Zeit und Datenmenge sind technisch begrenzt.</p>
        <p>Für einen Organisations-Claim speichern wir zusätzlich Organisationsname, private Owner- oder Admin-Mitgliedschaft, Domain, Nachweismethode, Prüfsumme, Status, begrenzten Entscheidungsgrund und Zeitpunkte. Die Organisationsdomain muss separat nachgewiesen sein, bevor ein Projekt im Namen der Organisation geclaimt werden kann.</p>
        <p>Gespeichert werden Claim-Status, Methode, begrenzte Entscheidungsgründe und Ereignisse. Beweis-URLs und Prüfsummen sind nur für die Prüfung zugänglich. Ein verifizierter Claim kann an ein anderes aktives Mitglied oder eine verifizierte Organisation übertragen werden; die private Anfrage verfällt nach sieben Tagen und wird erst durch Annahme wirksam. Dabei werden keine Kontaktdaten offengelegt.</p>
        <p>Betroffene Mitglieder können begründete Claim- und Kontobeschränkungen privat anfechten. Appeal-Grund, Ziel, Status, Entscheidung und Zeitpunkte bleiben nichtöffentlich. Organisationen ohne verbleibenden verantwortlichen Owner verlieren Domain-Verifikation und Claim-Rechte.</p>
      </section>

      <section>
        <h2>10. Suchen und Bieten, Vorschläge und Kontaktanfragen</h2>
        <p>Beim Einreichen geben Mitglieder an, ob es sich um ein eigenes Projekt oder ein Fundstück handelt; die Angabe lässt sich unter „My ideas“ ändern. Wir speichern sie zur Einreichung und veröffentlichen sie nicht. Öffentlich erkennbar ist nur, ob eine Kontaktanfrage möglich ist. Das ist ausschließlich bei eigenen Projekten und bei verifizierten persönlichen Claims der Fall; für Fundstücke suchen wir keine Kontaktdaten und schreiben niemanden an.</p>
        <p>Wer eine eigene Idee verwaltet, kann angeben, was sie sucht und anbietet (zum Beispiel Tester, Mitstreiter, Integration, Feedback). Diese Angaben sind öffentlich, gehören zur Idee und laufen nach 90 Tagen ab. Wer sie gesetzt hat, bleibt privat.</p>
        <p>Für Vorschläge ähnlicher Ideen berechnet ein lokal auf unserem Server laufendes Sprachmodell (EmbeddingGemma über Ollama) aus den öffentlichen Feldern einer Idee (Titel, Zusammenfassung, Kategorie, Typ, Tags) einen Zahlenvektor. Dabei werden weder Quelltexte, Konten, E-Mail-Adressen noch Nutzungsverhalten verwendet; es findet keine Profilbildung über Personen statt. Vorschläge nennen stets ihren Grund (zum Beispiel „ähnlich beschrieben“, gemeinsame Tags oder ein passendes Angebot). Sie können Vorschläge für einzelne Ideen oder für Ihr ganzes Konto abschalten; dann erscheinen diese Ideen auch bei anderen nicht als Vorschlag und nehmen keine Kontaktanfragen an.</p>
        <p>Mitglieder können die Person hinter einer Idee über eine strukturierte Anfrage kontaktieren: Anliegen, optional die eigene Idee und eine Notiz von höchstens 500 Zeichen. Die angefragte Person sieht weder Ihre E-Mail-Adresse noch erfahren Sie deren Adresse, solange sie nicht annimmt. Erst mit der Annahme sehen beide die verifizierte E-Mail-Adresse der jeweils anderen Person; die Verbindung kann jederzeit beendet werden. Anfragen können abgelehnt, blockiert oder gemeldet werden; gemeldete Anfragen prüfen wir. Es gibt keine offenen Nachrichten und keine Massenansprache: Anfragen sind auf fünf pro Tag und zwanzig offene begrenzt. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO für die angeforderte Vermittlung sowie Art. 6 Abs. 1 lit. f DSGVO für Missbrauchsschutz.</p>
        <p>Damit eine Anfrage nicht unbemerkt verfällt, erhält die angefragte Person eine kurze E-Mail an ihre Kontoadresse. Sie nennt nur den Titel der eigenen Idee, das Ablaufdatum und den Link zu „My ideas“, nicht aber die anfragende Person oder ihre Notiz. Es sind höchstens drei solcher E-Mails pro Tag; sie enthalten keine Zählpixel und lassen sich unter „My ideas“ abschalten. Den Versand übernimmt der in Abschnitt 13 genannte Dienst Resend. Gespeichert werden der Versandstatus und die Zahl der Versuche zusammen mit der Anfrage. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO.</p>
      </section>

      <section>
        <h2>11. Programme und KI-Agenten mit Ihrer Erlaubnis</h2>
        <p>Sie können einem Programm, etwa einem KI-Assistenten mit dem Idea-Map-MCP-Server, erlauben, Ihre Ideen zu verwalten. Das Programm zeigt dazu einen Code; Sie bestätigen ihn angemeldet unter <code>/connect</code>. Wir speichern den Namen, den das Programm angibt, Zeitpunkte, die Zuordnung zu Ihrem Konto und ausschließlich verschlüsselte Prüfwerte (HMAC) von Code und Zugangsschlüssel, nie den Schlüssel selbst. Das Programm kann Ihre Einreichungen lesen, Links einreichen, Ideen korrigieren, erneut lesen lassen, zurückziehen, Ihre Angabe „eigenes Projekt oder Fundstück“ übermitteln und Suchen und Bieten setzen; es kann keine anderen Personen kontaktieren. Zugänge gelten 90 Tage und lassen sich unter „My ideas“ jederzeit trennen. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO.</p>
      </section>

      <section>
        <h2>12. Cookies, lokaler Speicher und Analytics</h2>
        <p>Idea Map verwendet keine Werbe- oder Analyse-Cookies und keine Reichweitenanalyse. Technisch erforderliche Cookies oder vergleichbare Speicherungen können nur durch Cloudflare-Sicherheitsfunktionen und beim ausdrücklich aufgerufenen Access-Login verwendet werden.</p>
      </section>

      <section>
        <h2>13. Empfänger und Drittlandverarbeitung</h2>
        <p>Auftragsverarbeiter sind Hetzner Online GmbH für den Serverbetrieb, Cloudflare, Inc. für Netzwerk-, Sicherheits- und Access-Dienste sowie Plus Five Five, Inc. (Resend), San Francisco, USA, für den Versand der E-Mails aus Abschnitt 10. Resend erhält dafür die E-Mail-Adresse der angefragten Person und den Text der Nachricht. Cloudflare und Unterauftragsverarbeiter können Daten auch außerhalb des Europäischen Wirtschaftsraums verarbeiten. Die Absicherung erfolgt nach dem Cloudflare Data Processing Addendum insbesondere über Angemessenheitsbeschlüsse oder EU-Standardvertragsklauseln. Für Resend gelten nach dessen Data Processing Addendum die EU-Standardvertragsklauseln.</p>
        <p><External href="https://www.cloudflare.com/cloudflare-customer-dpa/">Cloudflare Data Processing Addendum</External> · <External href="https://www.cloudflare.com/gdpr/subprocessors/">Cloudflare-Unterauftragsverarbeiter</External> · <External href="https://resend.com/legal/dpa">Resend Data Processing Addendum</External> · <External href="https://resend.com/legal/subprocessors">Resend-Unterauftragsverarbeiter</External></p>
      </section>

      <section>
        <h2>14. Speicherdauer</h2>
        <ul>
          <li>Abgelehnte, unlesbare oder fehlgeschlagene Einreichungen: 30 Tage.</li>
          <li>Pseudonymisierte Rate-Limit- und Abuse-Schlüssel: höchstens 32 Tage nach der letzten Aktivität.</li>
          <li>Technische Publikationsereignisse: 30 Tage.</li>
          <li>Erledigte Meldungen: 90 Tage nach Abschluss.</li>
          <li>Claim-Challenges: 24 Stunden gültig; der gespeicherte Challenge-Datensatz wird spätestens 30 Tage nach Verbrauch oder Ablauf entfernt.</li>
          <li>Beweis-URL und Organisations-Prüfsumme: spätestens 30 Tage nach Abschluss entfernt beziehungsweise unkenntlich gemacht.</li>
          <li>Abgelehnte, widerrufene oder zurückgezogene Claims: höchstens 90 Tage, sofern kein offener Claim-Appeal oder eng begrenzter Claim-Hold entgegensteht.</li>
          <li>Abgeschlossene Transfers, widerrufene Organisationsmitgliedschaften und beendete Organisationsverifikationen: höchstens 90 Tage.</li>
          <li>Erledigte Appeals und begrenzte Konto-/Moderationsereignisse: höchstens 180 Tage.</li>
          <li>Offene Kontaktanfragen: verfallen nach 30 Tagen; abgelehnte, verfallene und zurückgezogene Anfragen werden 30 Tage danach gelöscht, beendete Verbindungen nach 90 Tagen, blockierte Anfragen nach 180 Tagen; gemeldete Anfragen bis zur Prüfung. Der Versandstatus der Hinweis-E-Mail wird mit der Anfrage gelöscht.</li>
          <li>Suchen und Bieten: läuft nach 90 Tagen ab und wird 30 Tage danach gelöscht. Ähnlichkeitsvektoren: solange die Idee besteht; sie werden bei jeder Textänderung neu berechnet.</li>
          <li>Anmeldecodes für Programme: 10 Minuten gültig, nach einem Tag gelöscht; Zugangsschlüssel: 90 Tage gültig, 30 Tage nach Ablauf oder Trennung gelöscht.</li>
          <li>Produktionsbackups: rollierend höchstens 35 Tage.</li>
          <li>Veröffentlichte Ideen und Revisionen: solange der Übersichts- und Nachweiszweck besteht oder bis zur Archivierung beziehungsweise berechtigten Entfernung.</li>
          <li>Aktive Konto-, Policy-, Claim-, Organisations- und private Zuordnungsdaten: bis zur Löschung, zum Widerruf oder Ende des jeweiligen Zwecks.</li>
        </ul>
        <p>Ein zeitlich befristeter, dokumentierter Hold kann ausschließlich einen benannten Account-Tombstone, Claim oder Appeal bis zur Prüfung, Freigabe oder zum Ablauf länger sichern. Ein Account-Hold kann dabei die pseudonyme private Einreichungszuordnung vorübergehend erhalten; nach seiner Freigabe oder seinem Ablauf wird der Tombstone bei der nächsten Bereinigung endgültig entfernt. Bei Wiederherstellung eines Backups werden alle seit Beginn des Snapshots protokollierten Lösch-, Archivierungs-, Widerrufs-, Beschränkungs- und Appeal-Vorgänge vor Freigabe des Systems erneut angewendet.</p>
      </section>

      <section>
        <h2>15. Kontolöschung und Ihre Rechte</h2>
        <p>Die Kontolöschung entfernt die Authentifizierungsidentität und E-Mail, private Policy- und Einreichungszuordnungen, Zähler, Mitgliedschaften, Kontaktanfragen, Blockierungen und Programmzugänge und beendet offene Kontovorgänge; nur ein aktiver, eng begrenzter Account-Hold kann eine pseudonyme Einreichungszuordnung vorübergehend erhalten. Persönliche Claims werden widerrufen und deidentifiziert; bei einem allein verantworteten Organisationskonto werden auch dessen Verifikation und Claim-Rechte beendet. Appeals bleiben von der gelöschten Kontenidentität getrennt bearbeitbar. Veröffentlichte, aus einer öffentlichen Quelle abgeleitete Ideen und ihre unveränderliche Revisionshistorie bleiben bestehen, sofern sie nicht aufgrund eines eigenen Berichtigungs-, Widerspruchs- oder Löschgrundes archiviert oder entfernt werden.</p>
        <p>Sie haben nach Maßgabe der DSGVO insbesondere Rechte auf Auskunft, Berichtigung, Löschung, Einschränkung, Datenübertragbarkeit und Widerspruch. Eine erteilte Einwilligung kann mit Wirkung für die Zukunft widerrufen werden. Anfragen richten Sie bitte an <a href={`mailto:${email}`}>{email}</a>.</p>
        <p>Sie können sich außerdem beim <External href="https://datenschutz-hamburg.de/pages/kontakt/">Hamburgischen Beauftragten für Datenschutz und Informationsfreiheit</External> oder einer anderen zuständigen Datenschutzaufsichtsbehörde beschweren.</p>
      </section>

      <section>
        <h2>16. Sicherheit und Änderungen</h2>
        <p>Wir verwenden Zugriffsbeschränkungen, Verschlüsselung während der Übertragung, pseudonymisierte Abuse-Schlüssel, kurzlebige und nur als Prüfsumme gespeicherte Claim-Kennungen, begrenzte Abrufe externer Quellen sowie integritätsgeprüfte Backups mit kontrolliertem Rechte-Replay. Diese Erklärung wird angepasst, wenn sich Funktionen, Anbieter oder Rechtslage ändern.</p>
      </section>
    </>
  );
}

function Terms() {
  return (
    <>
      <h1>Nutzungsbedingungen</h1>
      <p className="legal-lead">Stand: 22. Dezember 2026</p>
      <p className="legal-note" lang="en">This text is published in German, the language of the operator's jurisdiction, and is legally binding in that form. Questions in English: <a href={`mailto:${email}`}>{email}</a>.</p>
      <section>
        <h2>1. Angebot</h2>
        <p>Idea Map ist ein kostenloses, nicht auf Gewinnerzielung ausgerichtetes Experiment zur Übersicht öffentlich geteilter Vibe-Coding-, App- und Tool-Ideen. Es besteht kein Anspruch auf Aufnahme, Verfügbarkeit oder dauerhafte Veröffentlichung.</p>
      </section>
      <section>
        <h2>2. Einreichungen</h2>
        <p>Direkte Einreichungen erfordern ein aktiviertes, per E-Mail verifiziertes Konto und sind Mitgliedern ab 18 Jahren vorbehalten. Ohne Konto kann ein Link vorgeschlagen werden; ein Vorschlag wird von der lokalen KI geprüft und nur veröffentlicht, wenn sie eine konkrete Idee findet; ein Anspruch auf Veröffentlichung besteht nicht. Es dürfen nur öffentlich erreichbare HTTP- oder HTTPS-Links eingereicht werden. Nicht erlaubt sind rechtswidrige Inhalte, Zugangsdaten, vertrauliche Informationen, besondere Kategorien personenbezogener Daten oder Links, deren automatisierter Abruf Schutzmaßnahmen umgehen würde.</p>
        <p>Die Einreichung eines Links behauptet weder Urheberschaft noch Projektkontrolle. Mitglieder geben beim Einreichen wahrheitsgemäß an, ob es ihr eigenes Projekt oder ein Fundstück ist; nur für eigene Projekte können andere eine Kontaktanfrage stellen. Ein fremdes Projekt als eigenes auszugeben, ist untersagt. Mitglieder müssen zur Weitergabe eigener ergänzender Angaben berechtigt sein. Rechte an der Originalquelle verbleiben bei den jeweiligen Rechteinhabern.</p>
        <p>Eine lokal erzeugte Folder-Review ist nur ein bearbeitbarer Vorschlag. Weder der Ordnername noch die Auswahl oder der Export einer Review-Datei bewirken eine Einreichung oder Veröffentlichung.</p>
      </section>
      <section>
        <h2>3. KI-generierte Interpretationen</h2>
        <p>Die KI entscheidet automatisiert, ob eine Quelle eine konkrete Idee enthält. Titel, Zusammenfassungen, Kategorien und Ortsangaben sind unverbindliche Interpretationen und können fehlerhaft sein. Die Originalquelle bleibt maßgeblich.</p>
      </section>
      <section>
        <h2>4. Projekt- und Organisations-Claims</h2>
        <p>Ein öffentlicher Creator- oder Organisationsstatus setzt einen gesonderten Kontrollnachweis über die angegebene Projektquelle beziehungsweise Organisationsdomain voraus. E-Mail-Verifikation allein reicht nicht. Ein Badge bestätigt nur den erfolgreich geprüften Kontrollweg zum Prüfzeitpunkt; er ist keine Empfehlung, Identitätsprüfung oder Zusage über Qualität, Sicherheit oder Rechteinhaberschaft.</p>
        <p>Falsche Claims, Identitätsvortäuschung und Nachweise ohne Berechtigung sind untersagt. Claims können bei Kontrollverlust, Missbrauch, Konflikten oder begründeten Meldungen abgelehnt oder widerrufen werden. Eine Übertragung wird erst nach privater Annahme durch das Zielkonto wirksam.</p>
      </section>
      <section>
        <h2>5. Moderation, Meldungen und Appeals</h2>
        <p>Rechteinhaber und betroffene Personen können Inhalte ohne Konto melden, korrigieren oder entfernen lassen. Offensichtlich rechtswidrige, irreführende oder nicht mehr erreichbare Inhalte können jederzeit archiviert werden. Konto- und Claim-Beschränkungen verwenden begrenzte Gründe; betroffene Mitglieder können eine private Überprüfung beantragen. Es besteht kein Anspruch auf einen bestimmten Moderationsausgang.</p>
      </section>
      <section>
        <h2>6. Unzulässige Nutzung</h2>
        <p>Untersagt sind insbesondere Betrug, Phishing, Malware, Impersonation, rechtswidrige Inhalte, irreführende Finanzwerbung, automatisierte Massenansprache und der Versuch, technische Schutzmaßnahmen oder Abrufgrenzen zu umgehen. Idea Map bietet keine offenen Nachrichten, Zahlungen, Investments, Fundraising oder Werbung an. Kontaktdaten werden nur ausgetauscht, wenn die angefragte Person eine strukturierte Kontaktanfrage annimmt.</p>
        <p>Kontaktanfragen dienen dem Austausch über konkrete Projekte. Werbung, Verkaufsansprache, Anfragen im Namen Dritter und das Weitergeben erhaltener E-Mail-Adressen ohne Zustimmung sind untersagt. Programme, die Sie verbinden, handeln in Ihrem Namen; für ihre Einreichungen und Änderungen sind Sie verantwortlich.</p>
      </section>
      <section>
        <h2>7. Kontolöschung und öffentliche Historie</h2>
        <p>Eine Kontolöschung beendet private Kontofunktionen und Claim-Rechte. Sie entfernt nicht automatisch die aus einer öffentlichen Quelle abgeleitete Projektseite oder deren Revisionshistorie. Gesetzliche Rechte auf Berichtigung, Widerspruch und Löschung bleiben unberührt und können separat geltend gemacht werden.</p>
      </section>
      <section>
        <h2>8. Verfügbarkeit und Haftung</h2>
        <p>Das Angebot wird ohne Verfügbarkeitsgarantie bereitgestellt. Die Haftung nach zwingenden gesetzlichen Vorschriften bleibt unberührt.</p>
      </section>
      <section>
        <h2>9. Kontakt</h2>
        <p>Fragen oder Meldungen: <a href={`mailto:${email}`}>{email}</a>.</p>
      </section>
    </>
  );
}

export function LegalPage({ page, onBack }: LegalPageProps) {
  return (
    <article className="legal-view">
      <button className="legal-back" type="button" onClick={onBack}><ArrowLeft aria-hidden="true" />Back to Idea Map</button>
      <div className="legal-document">
        {page === 'impressum' ? <Imprint /> : null}
        {page === 'datenschutz' ? <Privacy /> : null}
        {page === 'nutzungsbedingungen' ? <Terms /> : null}
      </div>
    </article>
  );
}
