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
      <p className="legal-lead">Stand: 20. Dezember 2026</p>
      <p className="legal-note" lang="en">This text is published in German, the language of the operator's jurisdiction, and is legally binding in that form. Questions in English: <a href={`mailto:${email}`}>{email}</a>.</p>

      <section>
        <h2>1. Verantwortlicher</h2>
        <address>Ulrich Diedrichsen<br />Kippingstraße 27<br />20144 Hamburg<br />Deutschland</address>
        <p>E-Mail: <a href={`mailto:${email}`}>{email}</a></p>
      </section>

      <section>
        <h2>2. Zweck des Angebots</h2>
        <p>Idea Map nimmt Links zu öffentlich erreichbaren Webseiten entgegen. Eine lokal betriebene KI prüft die Quelle auf konkrete App-, Tool- oder Automatisierungsideen und kann daraus Titel, Kurzbeschreibung, Kategorie, Schlagwörter und eine grobe Länderzuordnung erzeugen. Akzeptierte Interpretationen werden mit dem Link zur Originalquelle veröffentlicht.</p>
        <p>Die automatisierte Prüfung entscheidet nur über die Aufnahme in diese unverbindliche Übersicht. Sie entfaltet keine rechtliche oder vergleichbar erhebliche Wirkung gegenüber einer Person.</p>
      </section>

      <section>
        <h2>3. Bereitstellung, Hosting und Protokolldaten</h2>
        <p>Die Anwendung läuft auf einem Server der Hetzner Online GmbH in Deutschland. Beim Aufruf werden technisch erforderliche Verbindungsdaten wie IP-Adresse, Zeitpunkt, angeforderte Ressource, Browser- und Geräteinformationen verarbeitet. Die Anwendung selbst speichert die rohe IP-Adresse nicht dauerhaft.</p>
        <p>Der öffentliche Zugriff wird durch Dienste von Cloudflare, Inc. geschützt und über einen Cloudflare Tunnel zum Server geleitet. Cloudflare kann dabei insbesondere IP-Adresse, TLS- und HTTP-Metadaten sowie Sicherheitsereignisse verarbeiten. Rechtsgrundlage ist Art. 6 Abs. 1 lit. f DSGVO; unser berechtigtes Interesse liegt im sicheren, stabilen und missbrauchsarmen Betrieb.</p>
        <p><External href="https://www.hetzner.com/legal/privacy-policy/">Datenschutz bei Hetzner</External> · <External href="https://www.cloudflare.com/privacypolicy/">Datenschutz bei Cloudflare</External></p>
      </section>

      <section>
        <h2>4. Link-Einreichungen und lokale KI</h2>
        <p>Gespeichert werden die normalisierte URL, Quelldomain, Zeitpunkte, Bearbeitungsstatus und Entscheidung sowie ein pseudonymisierter Client-Schlüssel. Tracking-Parameter wie UTM-Kennzeichnungen werden aus der URL entfernt. Der Client-Schlüssel wird durch eine HMAC aus einer normalisierten Netzwerkadresse gebildet und für Rate-Limits und Missbrauchsschutz verwendet.</p>
        <p>Der abrufbare Text der Quelle wird begrenzt und nur zur Prüfung verarbeitet. Er wird nicht als Rohtext gespeichert. Die Analyse läuft mit Ollama auf demselben privaten Server; Quelltexte werden nicht an einen externen KI-Anbieter übermittelt.</p>
        <p>Rechtsgrundlage für die vom Einreichenden gewünschte Prüfung ist Art. 6 Abs. 1 lit. b DSGVO. Für Missbrauchsschutz und Veröffentlichung geeigneter öffentlicher Ideen stützen wir uns auf Art. 6 Abs. 1 lit. f DSGVO.</p>
      </section>

      <section>
        <h2>5. Veröffentlichte Ideen und öffentliche Quellen</h2>
        <p>Veröffentlicht werden KI-generierter Titel und Kurztext, Kategorie, Typ, Schlagwörter, grobe Länderzuordnung, Qualitätswerte, Veröffentlichungszeit und die Original-URL. Die Darstellung bezeichnet diese Angaben sichtbar als KI-Interpretation; die öffentliche Datenschnittstelle kennzeichnet sie zusätzlich mit <code>interpretation: ai_generated</code>. Die Creator-Identität wird nicht automatisch als Profil übernommen.</p>
        <p>Wenn eine öffentliche Quelle personenbezogene Angaben enthält, können diese bei der Analyse vorübergehend verarbeitet oder über die Quell-URL mittelbar erkennbar sein. Die Daten stammen in diesem Fall aus der jeweils verlinkten öffentlichen Quelle. Soweit Art. 14 DSGVO anwendbar ist, erfolgt wegen unverhältnismäßigen Aufwands keine Einzelbenachrichtigung (Art. 14 Abs. 5 lit. b DSGVO); stattdessen stellen wir die Informationen öffentlich mit dieser Erklärung bereit, verlinken die Quelle und entfernen eine Karte auf Zuruf. Betroffene können der Verarbeitung widersprechen sowie Berichtigung oder Entfernung verlangen.</p>
      </section>

      <section>
        <h2>6. Cloudflare Turnstile</h2>
        <p>Zum Schutz der Einreichungs- und Meldeformulare verwenden wir Cloudflare Turnstile. Turnstile verarbeitet nach Angaben von Cloudflare unter anderem IP-Adresse, TLS-Fingerprint, User-Agent, Sitekey und Herkunftsseite, um Menschen von automatisierten Zugriffen zu unterscheiden. Bei der serverseitigen Verifikation wird die IP-Adresse an Cloudflare übermittelt.</p>
        <p>Rechtsgrundlage ist Art. 6 Abs. 1 lit. f DSGVO. Soweit Turnstile technisch erforderliche Informationen auf dem Endgerät nutzt, erfolgt dies nach § 25 Abs. 2 Nr. 2 TDDDG. Turnstile wird nicht zu Werbung oder Reichweitenmessung eingesetzt.</p>
        <p><External href="https://www.cloudflare.com/turnstile-privacy-policy/">Turnstile Privacy Addendum</External></p>
      </section>

      <section>
        <h2>7. Meldungen, Korrekturen und Entfernungsanfragen</h2>
        <p>Bei einer allgemeinen Meldung speichern wir die betroffene Idee, den Meldegrund, freiwillige Erläuterungen, eine freiwillige Kontakt-E-Mail, Zeitpunkte und einen pseudonymisierten Client-Schlüssel. Die Angaben werden ausschließlich zur Prüfung und Bearbeitung verwendet.</p>
        <p>Bei einer Meldung mutmaßlich rechtswidriger Inhalte wird die genaue Idea-Map-Idee einschließlich verlinkter Quelle automatisch als Fundstelle zugeordnet. Zusätzlich benötigen wir eine Begründung, eine Erklärung nach bestem Wissen sowie grundsätzlich Name und E-Mail-Adresse der meldenden Person. Für Meldungen zu mutmaßlichem sexuellem Missbrauch oder sexueller Ausbeutung von Kindern werden Name und E-Mail-Adresse nicht verlangt und vom Formular nicht übermittelt. Nach Eingang zeigt die Anwendung eine eindeutige Referenz an. Soweit eine Kontaktadresse vorliegt, erfolgen Eingangsbestätigung, Ergebnis, Begründung und Hinweise zu möglichen Rechtsbehelfen über diese Adresse.</p>
        <p>Bitte übermitteln Sie keine Passwörter, Zahlungsdaten, Gesundheitsdaten oder andere besonders sensible Informationen. Nutzen Sie die besondere Ausnahme im Formular ausschließlich für den dort beschriebenen Fall.</p>
        <p>Rechtsgrundlagen sind Art. 6 Abs. 1 lit. c und f DSGVO. Erledigte oder zurückgewiesene Meldungen werden nach 90 Tagen gelöscht; offene Meldungen bleiben bis zum Abschluss der Prüfung gespeichert.</p>
      </section>

      <section>
        <h2>8. Optionaler Account-Bereich</h2>
        <p>Bestimmte zukünftige Creator- und Tester-Funktionen werden über Cloudflare Access mit E-Mail-Einmalcode geschützt. Bei Nutzung speichern wir eine verifizierte E-Mail-Adresse, den stabilen Access-Betreff, Aussteller, Anlege- und letzte Zugriffszeit sowie freiwillige Claims oder Verbindungswünsche. Ohne Nutzung des Account-Bereichs wird kein Idea-Map-Konto angelegt.</p>
        <p>Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO für angeforderte Account-Funktionen und Art. 6 Abs. 1 lit. f DSGVO für deren Absicherung. Eine Löschung kann jederzeit per E-Mail verlangt werden; Claims und Verbindungswünsche werden dabei mitgelöscht.</p>
      </section>

      <section>
        <h2>9. Cookies, lokaler Speicher und Analytics</h2>
        <p>Idea Map verwendet keine Werbe- oder Analyse-Cookies und keine Reichweitenanalyse. Technisch erforderliche Cookies oder vergleichbare Speicherungen können nur durch Cloudflare-Sicherheitsfunktionen und beim ausdrücklich aufgerufenen Access-Login verwendet werden.</p>
      </section>

      <section>
        <h2>10. Empfänger und Drittlandverarbeitung</h2>
        <p>Auftragsverarbeiter sind Hetzner Online GmbH für den Serverbetrieb und Cloudflare, Inc. für Netzwerk-, Sicherheits-, Turnstile- und Access-Dienste. Cloudflare und Unterauftragsverarbeiter können Daten auch außerhalb des Europäischen Wirtschaftsraums verarbeiten. Die Absicherung erfolgt nach dem Cloudflare Data Processing Addendum insbesondere über Angemessenheitsbeschlüsse oder EU-Standardvertragsklauseln.</p>
        <p><External href="https://www.cloudflare.com/cloudflare-customer-dpa/">Cloudflare Data Processing Addendum</External> · <External href="https://www.cloudflare.com/gdpr/subprocessors/">Cloudflare-Unterauftragsverarbeiter</External></p>
      </section>

      <section>
        <h2>11. Speicherdauer</h2>
        <ul>
          <li>Abgelehnte, unlesbare oder fehlgeschlagene Einreichungen: 30 Tage.</li>
          <li>Pseudonymisierte Rate-Limit- und Abuse-Schlüssel: höchstens 32 Tage nach der letzten Aktivität.</li>
          <li>Technische Publikationsereignisse: 30 Tage.</li>
          <li>Erledigte Meldungen: 90 Tage nach Abschluss.</li>
          <li>Produktionsbackups: rollierend höchstens 35 Tage.</li>
          <li>Veröffentlichte Ideen und Revisionen: solange der Übersichts- und Nachweiszweck besteht oder bis zur Archivierung beziehungsweise berechtigten Entfernung.</li>
          <li>Accountdaten: bis zur Löschung des Accounts oder einer entsprechenden Anfrage.</li>
        </ul>
        <p>Bei Wiederherstellung eines Backups werden zwischenzeitliche Lösch- und Widerspruchsvorgänge erneut angewendet.</p>
      </section>

      <section>
        <h2>12. Ihre Rechte</h2>
        <p>Sie haben nach Maßgabe der DSGVO insbesondere Rechte auf Auskunft, Berichtigung, Löschung, Einschränkung, Datenübertragbarkeit und Widerspruch. Eine erteilte Einwilligung kann mit Wirkung für die Zukunft widerrufen werden. Anfragen richten Sie bitte an <a href={`mailto:${email}`}>{email}</a>.</p>
        <p>Sie können sich außerdem beim <External href="https://datenschutz-hamburg.de/pages/kontakt/">Hamburgischen Beauftragten für Datenschutz und Informationsfreiheit</External> oder einer anderen zuständigen Datenschutzaufsichtsbehörde beschweren.</p>
      </section>

      <section>
        <h2>13. Sicherheit und Änderungen</h2>
        <p>Wir verwenden Zugriffsbeschränkungen, Verschlüsselung während der Übertragung, pseudonymisierte Abuse-Schlüssel, begrenzte Abrufe externer Quellen sowie überprüfte Backups. Diese Erklärung wird angepasst, wenn sich Funktionen, Anbieter oder Rechtslage ändern.</p>
      </section>
    </>
  );
}

function Terms() {
  return (
    <>
      <h1>Nutzungsbedingungen</h1>
      <p className="legal-lead">Stand: 20. Dezember 2026</p>
      <p className="legal-note" lang="en">This text is published in German, the language of the operator's jurisdiction, and is legally binding in that form. Questions in English: <a href={`mailto:${email}`}>{email}</a>.</p>
      <section>
        <h2>1. Angebot</h2>
        <p>Idea Map ist ein kostenloses, nicht auf Gewinnerzielung ausgerichtetes Experiment zur Übersicht öffentlich geteilter Vibe-Coding-, App- und Tool-Ideen. Es besteht kein Anspruch auf Aufnahme, Verfügbarkeit oder dauerhafte Veröffentlichung.</p>
      </section>
      <section>
        <h2>2. Einreichungen</h2>
        <p>Es dürfen nur öffentlich erreichbare HTTP- oder HTTPS-Links eingereicht werden. Nicht erlaubt sind rechtswidrige Inhalte, Zugangsdaten, vertrauliche Informationen, besondere Kategorien personenbezogener Daten oder Links, deren automatisierter Abruf Schutzmaßnahmen umgehen würde.</p>
      </section>
      <section>
        <h2>3. KI-generierte Interpretationen</h2>
        <p>Die KI entscheidet automatisiert, ob eine Quelle eine konkrete Idee enthält. Titel, Zusammenfassungen, Kategorien und Ortsangaben sind unverbindliche Interpretationen und können fehlerhaft sein. Die Originalquelle bleibt maßgeblich.</p>
      </section>
      <section>
        <h2>4. Rechte und Meldungen</h2>
        <p>Einreichende bestätigen nicht, Urheber oder Creator der verlinkten Idee zu sein. Rechteinhaber und betroffene Personen können Inhalte melden, korrigieren oder entfernen lassen. Offensichtlich rechtswidrige, irreführende oder nicht mehr erreichbare Inhalte können jederzeit archiviert werden.</p>
      </section>
      <section>
        <h2>5. Verfügbarkeit und Haftung</h2>
        <p>Das Angebot wird ohne Verfügbarkeitsgarantie bereitgestellt. Die Haftung nach zwingenden gesetzlichen Vorschriften bleibt unberührt.</p>
      </section>
      <section>
        <h2>6. Kontakt</h2>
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
