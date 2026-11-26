## confirm_record
🧾 *Confirmation d'Écriture Comptable*{{warningBlock}}

Souhaitez-vous enregistrer cette transaction dans la comptabilité ?
• Date : {{txDate}}
• Libellé : {{description}}
• Montant : **{{amount}}**
• Type : {{kindLabel}}
• Compte Débit : {{debitLabel}}
• Compte Crédit : {{creditLabel}}{{extraLines}}

👉 Répondez **Oui** pour enregistrer ou **Annuler** pour abandonner.

## confirm_settle
💳 *Confirmation de Règlement*

Souhaitez-vous enregistrer ce paiement ?
• N° Écriture : {{refCode}}
• Tiers : {{partyName}} — {{description}}
• Montant payé : **{{payAmount}}** (Reste dû : {{outstandingAmount}})
• Date : {{txDate}}

👉 Répondez **Oui** pour confirmer ou **Annuler** pour abandonner.

## confirm_update
✏️ *Confirmation de Modification*

Souhaitez-vous appliquer ces modifications ?
{{detailLines}}

👉 Répondez **Oui** pour mettre à jour ou **Annuler** pour abandonner.

## confirm_delete
🗑️ *Confirmation d'Annulation de Transaction*

Voulez-vous annuler cette transaction via une écriture de contre-passation ?
• N° Écriture : {{journalNumber}}
• Date : {{txDate}}
• Libellé : {{description}}
• Montant : **{{totalAmount}}**
• Motif : {{reason}}

👉 Répondez **Oui** pour annuler ou **Annuler** pour la conserver.

## ocr_mismatch
Écart détecté sur le justificatif : le message indique **{{claimedAmount}}**, alors que l'OCR lit **{{receiptAmount}}**.

## ocr_low_conf
Confiance OCR faible sur l'image ({{confidencePct}}%). Veuillez vérifier les détails ci-dessous.

## pending_cancelled
❌ *Action Annulée*

D'accord, l'opération comptable a été annulée sans aucune modification des données.

## pending_record_success
✅ *Transaction Enregistrée !*

**{{description}}** d'un montant de **{{amount}}** a été enregistrée ({{journalNumber}}).

## pending_settle_success
✅ *Règlement Enregistré !*

Le paiement de {{refCode}} a été enregistré ({{settlementJournalNumber}}). Statut : **{{status}}**, solde restant {{outstandingAmount}}.

## pending_update_success
✅ *Transaction Mise à Jour !*

{{summary}}

## pending_delete_success
✅ *Transaction Annulée*

L'écriture {{targetJournalNumber}} a été annulée par l'écriture inverse {{reversalJournalNumber}}.

## disambiguation_list
{{count}} écritures correspondantes trouvées. Répondez avec le numéro choisi :
{{listLines}}

## kind_cash
Trésorerie / Journal Général

## kind_credit
Crédit (Dettes / Créances)

## kind_asset
Achat d'Immobilisation

## gate_admin
Accès refusé : la comptabilité interne est réservée au mode assistant du propriétaire.

## gate_not_owner
Désolé, la comptabilité, les rapports financiers et les exports sont réservés au propriétaire vérifié.

## gate_pro_required
Désolé, le MCP comptable avancé, Google Sheets, l'OCR des reçus et l'export PDF/Excel nécessitent un abonnement **Pro** actif.

## confirm_export
📄 *Confirmation d'Export du Rapport Financier*

Souhaitez-vous générer et envoyer le rapport suivant ?
• Format : **{{format}}**
• Période : {{periodStart}} au {{periodEnd}}
• Échelle : {{granularity}}

👉 Répondez **Oui** pour exporter et envoyer le fichier ou **Annuler**.

## pending_export_success
✅ *Rapport Exporté !*

Le rapport **{{format}}** pour la période **{{periodStart}} au {{periodEnd}}** (v{{versionNo}}) a été généré et envoyé en pièce jointe.{{driveLinks}}

## confirm_doc_action
📝 *Confirmation de Document Commercial*

Souhaitez-vous traiter le document suivant ?
• Action : **{{actionTitle}}**
• Type / Format : {{templateLabel}}
• Destinataire : {{recipientName}}
• Montant / Résumé : **{{amount}}**{{extraInfo}}

👉 Répondez **Oui** pour générer et envoyer ou **Annuler**.

## pending_doc_success
✅ *Document Prêt !*

**{{title}}** (v{{versionNo}}) a été traité et envoyé en pièce jointe.{{driveLinks}}

## confirm_tax_ntpn
🏛️ *Confirmation de Mise à Jour Fiscale*

Souhaitez-vous enregistrer cette mise à jour fiscale ?
• Période Fiscale : **{{monthNo}}/{{taxYear}}**
• Statut de Paiement : **{{paymentStatus}}**{{ntpnInfo}}

👉 Répondez **Oui** pour enregistrer ou **Annuler**.

## pending_tax_ntpn_success
✅ *Statut Fiscal Mis à Jour !*

Le statut fiscal pour **{{monthNo}}/{{taxYear}}** a été mis à jour : **{{paymentStatus}}**{{ntpnInfo}}.
