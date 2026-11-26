## confirm_record
🧾 *Transaction Confirmation*{{warningBlock}}

Would you like me to record this transaction?
• Date: {{txDate}}
• Description: {{description}}
• Amount: **{{amount}}**
• Type: {{kindLabel}}
• Debit Account: {{debitLabel}}
• Credit Account: {{creditLabel}}{{extraLines}}

👉 Reply **Yes** to save or **Cancel** to discard.

## confirm_settle
💳 *Settlement Confirmation*

Would you like to record this payment?
• Journal No.: {{refCode}}
• Party: {{partyName}} — {{description}}
• Pay Amount: **{{payAmount}}** (Outstanding: {{outstandingAmount}})
• Date: {{txDate}}

👉 Reply **Yes** to confirm or **Cancel** to discard.

## confirm_update
✏️ *Transaction Update Confirmation*

Would you like to apply these changes?
{{detailLines}}

👉 Reply **Yes** to update or **Cancel** to discard.

## confirm_delete
🗑️ *Transaction Cancellation Confirmation*

Are you sure you want to void this transaction with a reversal journal?
• Journal No.: {{journalNumber}}
• Date: {{txDate}}
• Description: {{description}}
• Amount: **{{totalAmount}}**
• Reason: {{reason}}

👉 Reply **Yes** to void or **Cancel** to keep it.

## ocr_mismatch
Receipt amount mismatch detected: text states **{{claimedAmount}}**, while receipt OCR shows **{{receiptAmount}}**.

## ocr_low_conf
Receipt image confidence is low ({{confidencePct}}%). Please verify the details below.

## pending_cancelled
❌ *Action Cancelled*

Okay, the bookkeeping request has been cancelled and no data was changed.

## pending_record_success
✅ *Transaction Recorded!*

**{{description}}** for **{{amount}}** has been saved ({{journalNumber}}).

## pending_settle_success
✅ *Payment Recorded!*

Payment for {{refCode}} has been saved ({{settlementJournalNumber}}). Status: **{{status}}**, remaining balance {{outstandingAmount}}.

## pending_update_success
✅ *Transaction Updated!*

{{summary}}

## pending_delete_success
✅ *Transaction Voided*

Transaction {{targetJournalNumber}} has been voided with reversal journal {{reversalJournalNumber}}.

## disambiguation_list
Found {{count}} matching entries. Reply with the option number:
{{listLines}}

## kind_cash
Cash / General Journal

## kind_credit
Credit (Payable / Receivable)

## kind_asset
Fixed Asset Purchase

## gate_admin
Access denied: internal bookkeeping features are only active in owner assistant mode.

## gate_not_owner
Sorry, bookkeeping, financial reports, tax summaries, and report exports can only be accessed by the verified business owner.

## gate_pro_required
Sorry, automated bookkeeping MCP, Google Sheets sync, OCR receipts, and PDF/Excel report exports require an active **Pro** plan. Please upgrade to Pro in your Meseid dashboard.

## confirm_export
📄 *Financial Report Export Confirmation*

Would you like to generate and send the following report file?
• Format: **{{format}}**
• Period: {{periodStart}} to {{periodEnd}}
• Scale: {{granularity}}

👉 Reply **Yes** to export & send file or **Cancel** to discard.

## pending_export_success
✅ *Report Export Ready!*

The **{{format}}** report for **{{periodStart}} to {{periodEnd}}** (v{{versionNo}}) has been generated and sent as a file attachment.{{driveLinks}}

## confirm_doc_action
📝 *Business Document Confirmation*

Would you like to process the following document?
• Action: **{{actionTitle}}**
• Type / Format: {{templateLabel}}
• Recipient: {{recipientName}}
• Total / Summary: **{{amount}}**{{extraInfo}}

👉 Reply **Yes** to generate & send file or **Cancel** to discard.

## pending_doc_success
✅ *Document Ready!*

**{{title}}** (v{{versionNo}}) has been processed and sent as a file attachment.{{driveLinks}}

## confirm_tax_ntpn
🏛️ *PP 55 Tax Payment Update Confirmation*

Would you like to save the following tax record update?
• Tax Period: **{{monthNo}}/{{taxYear}}**
• Payment Status: **{{paymentStatus}}**{{ntpnInfo}}

👉 Reply **Yes** to save or **Cancel** to discard.

## pending_tax_ntpn_success
✅ *Tax Status Updated!*

Tax payment status for period **{{monthNo}}/{{taxYear}}** updated to **{{paymentStatus}}**{{ntpnInfo}}.
