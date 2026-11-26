## confirm_record
🧾 *Buchungsbestätigung*{{warningBlock}}

Möchten Sie diese Transaktion in der Buchhaltung erfassen?
• Datum: {{txDate}}
• Beschreibung: {{description}}
• Betrag: **{{amount}}**
• Art: {{kindLabel}}
• Soll-Konto: {{debitLabel}}
• Haben-Konto: {{creditLabel}}{{extraLines}}

👉 Antworten Sie mit **Ja** zum Speichern oder **Abbrechen** zum Verwerfen.

## confirm_settle
💳 *Bestätigung der Zahlung / Begleichung*

Möchten Sie diese Zahlung verbuchen?
• Beleg-Nr.: {{refCode}}
• Geschäftspartner: {{partyName}} — {{description}}
• Zahlungsbetrag: **{{payAmount}}** (Offener Betrag: {{outstandingAmount}})
• Datum: {{txDate}}

👉 Antworten Sie mit **Ja** zum Bestätigen oder **Abbrechen**.

## confirm_update
✏️ *Bestätigung der Buchungsänderung*

Möchten Sie folgende Änderungen übernehmen?
{{detailLines}}

👉 Antworten Sie mit **Ja** zum Aktualisieren oder **Abbrechen**.

## confirm_delete
🗑️ *Bestätigung der Stornierung*

Möchten Sie diese Buchung per Stornobuchung aufheben?
• Beleg-Nr.: {{journalNumber}}
• Datum: {{txDate}}
• Beschreibung: {{description}}
• Betrag: **{{totalAmount}}**
• Grund: {{reason}}

👉 Antworten Sie mit **Ja** zum Stornieren oder **Abbrechen** zum Beibehalten.

## ocr_mismatch
Abweichung beim Belegbetrag erkannt: Nachricht nennt **{{claimedAmount}}**, OCR-Scan zeigt **{{receiptAmount}}**.

## ocr_low_conf
Geringe OCR-Erkennungssicherheit ({{confidencePct}}%). Bitte prüfen Sie die Angaben unten.

## pending_cancelled
❌ *Vorgang abgebrochen*

Alles klar, der Buchungsvorgang wurde abgebrochen und keine Daten wurden geändert.

## pending_record_success
✅ *Transaktion gebucht!*

**{{description}}** über **{{amount}}** wurde gespeichert ({{journalNumber}}).

## pending_settle_success
✅ *Zahlung verbucht!*

Zahlung für {{refCode}} wurde gespeichert ({{settlementJournalNumber}}). Status: **{{status}}**, Restbetrag {{outstandingAmount}}.

## pending_update_success
✅ *Transaktion aktualisiert!*

{{summary}}

## pending_delete_success
✅ *Transaktion storniert*

Buchung {{targetJournalNumber}} wurde durch Stornobuchung {{reversalJournalNumber}} aufgehoben.

## disambiguation_list
{{count}} passende Einträge gefunden. Antworten Sie mit der gewünschten Nummer:
{{listLines}}

## kind_cash
Kasse / Allgemeines Journal

## kind_credit
Kredit (Verbindlichkeit / Forderung)

## kind_asset
Anlagevermögen-Kauf

## gate_admin
Zugriff verweigert: Die interne Buchhaltung ist nur im Eigentümer-Assistentenmodus aktiv.

## gate_not_owner
Entschuldigung, Buchhaltung, Finanzberichte, Steuern und Exporte sind nur für den verifizierten Inhaber zugänglich.

## gate_pro_required
Entschuldigung, Buchhaltungs-MCP, Google Sheets-Sync, Beleg-OCR und PDF/Excel-Exporte erfordern ein aktives **Pro**-Paket.

## confirm_export
📄 *Bestätigung des Finanzberichts-Exports*

Möchten Sie die folgende Berichtsdatei erstellen und senden?
• Format: **{{format}}**
• Zeitraum: {{periodStart}} bis {{periodEnd}}
• Umfang: {{granularity}}

👉 Antworten Sie mit **Ja** zum Exportieren oder **Abbrechen**.

## pending_export_success
✅ *Berichtsexport fertig!*

Der Bericht (**{{format}}**) für **{{periodStart}} bis {{periodEnd}}** (v{{versionNo}}) wurde erstellt und als Dateianhang gesendet.{{driveLinks}}

## confirm_doc_action
📝 *Bestätigung für Geschäftsdokument*

Möchten Sie das folgende Dokument verarbeiten?
• Aktion: **{{actionTitle}}**
• Typ / Format: {{templateLabel}}
• Empfänger: {{recipientName}}
• Betrag / Zusammenfassung: **{{amount}}**{{extraInfo}}

👉 Antworten Sie mit **Ja** zum Erstellen oder **Abbrechen**.

## pending_doc_success
✅ *Dokument fertig!*

**{{title}}** (v{{versionNo}}) wurde verarbeitet und als Dateianhang gesendet.{{driveLinks}}

## confirm_tax_ntpn
🏛️ *Bestätigung der Steueraktualisierung*

Möchten Sie diese Steueraktualisierung speichern?
• Steuerzeitraum: **{{monthNo}}/{{taxYear}}**
• Zahlungsstatus: **{{paymentStatus}}**{{ntpnInfo}}

👉 Antworten Sie mit **Ja** zum Speichern oder **Abbrechen**.

## pending_tax_ntpn_success
✅ *Steuerstatus aktualisiert!*

Steuerstatus für **{{monthNo}}/{{taxYear}}** auf **{{paymentStatus}}** aktualisiert{{ntpnInfo}}.
