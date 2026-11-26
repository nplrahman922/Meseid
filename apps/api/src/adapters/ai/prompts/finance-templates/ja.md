## confirm_record
🧾 *取引記帳の確認*{{warningBlock}}

以下の取引を帳簿に記録してもよろしいですか？
• 日付: {{txDate}}
• 内容: {{description}}
• 金額: **{{amount}}**
• 種別: {{kindLabel}}
• 借方勘定: {{debitLabel}}
• 貸方勘定: {{creditLabel}}{{extraLines}}

👉 保存する場合は **はい**、中止する場合は **キャンセル** と返信してください。

## confirm_settle
💳 *買掛・売掛精算の確認*

以下の決済・消込を記録してもよろしいですか？
• 仕訳番号: {{refCode}}
• 取引先: {{partyName}} — {{description}}
• 支払金額: **{{payAmount}}**（残高: {{outstandingAmount}}）
• 日付: {{txDate}}

👉 保存する場合は **はい**、中止する場合は **キャンセル** と返信してください。

## confirm_update
✏️ *取引修正の確認*

以下の変更を適用してもよろしいですか？
{{detailLines}}

👉 更新する場合は **はい**、中止する場合は **キャンセル** と返信してください。

## confirm_delete
🗑️ *取引取消・削除の確認*

反対仕訳を作成して以下の取引を取り消しますか？
• 仕訳番号: {{journalNumber}}
• 日付: {{txDate}}
• 内容: {{description}}
• 金額: **{{totalAmount}}**
• 理由: {{reason}}

👉 取り消す場合は **はい**、維持する場合は **キャンセル** と返信してください。

## ocr_mismatch
証憑金額の不一致を検出しました：メッセージでは **{{claimedAmount}}**、レシートOCRでは **{{receiptAmount}}** と読み取られました。

## ocr_low_conf
レシート画像の認識精度が低いです（OCR信頼度 {{confidencePct}}%）。以下の内容をご確認ください。

## pending_cancelled
❌ *操作をキャンセルしました*

承知いたしました。この記帳リクエストはキャンセルされ、データは変更されていません。

## pending_record_success
✅ *取引を記録しました！*

**{{description}}**（金額 **{{amount}}**）を保存しました（{{journalNumber}}）。

## pending_settle_success
✅ *精算を記録しました！*

{{refCode}} の支払いを保存しました（{{settlementJournalNumber}}）。ステータス：**{{status}}**、残高 {{outstandingAmount}}。

## pending_update_success
✅ *取引を更新しました！*

{{summary}}

## pending_delete_success
✅ *取引を取り消しました*

取引 {{targetJournalNumber}} は反対仕訳 {{reversalJournalNumber}} により取り消されました。

## disambiguation_list
{{count}} 件の一致する項目が見つかりました。選択する番号を返信してください：
{{listLines}}

## kind_cash
現金・一般仕訳

## kind_credit
掛取引（買掛金・売掛金）

## kind_asset
固定資産の取得

## gate_admin
アクセス拒否：社内記帳機能はオーナーアシスタントモードでのみ有効です。

## gate_not_owner
恐れ入りますが、記帳、財務諸表、税務サマリー、およびレポート出力は認証済みオーナーのみご利用いただけます。

## gate_pro_required
恐れ入りますが、高度な記帳MCP、Googleスプレッドシート同期、OCRレシート読取、PDF/Excel出力は **Pro** プラン限定です。Proプランへアップグレードしてください。

## confirm_export
📄 *財務レポート出力の確認*

以下のレポートファイルを作成・送信してもよろしいですか？
• 形式: **{{format}}**
• 期間: {{periodStart}} 〜 {{periodEnd}}
• 粒度: {{granularity}}

👉 出力して送信する場合は **はい**、中止する場合は **キャンセル** と返信してください。

## pending_export_success
✅ *レポート出力完了！*

**{{periodStart}} 〜 {{periodEnd}}** の **{{format}}** レポート（v{{versionNo}}）を作成し、ファイルとして送信しました。{{driveLinks}}

## confirm_doc_action
📝 *ビジネス書類の確認*

以下の書類処理を実行してもよろしいですか？
• 操作: **{{actionTitle}}**
• 種類 / 形式: {{templateLabel}}
• 宛先 / 顧客: {{recipientName}}
• 金額 / 概要: **{{amount}}**{{extraInfo}}

👉 作成・送信する場合は **はい**、中止する場合は **キャンセル** と返信してください。

## pending_doc_success
✅ *書類の準備が完了しました！*

**{{title}}**（v{{versionNo}}）を処理し、ファイルとして送信しました。{{driveLinks}}

## confirm_tax_ntpn
🏛️ *税務ステータス更新の確認*

以下の税務記録を保存してもよろしいですか？
• 課税期間: **{{monthNo}}/{{taxYear}}**
• 納付状況: **{{paymentStatus}}**{{ntpnInfo}}

👉 保存する場合は **はい**、中止する場合は **キャンセル** と返信してください。

## pending_tax_ntpn_success
✅ *税務ステータスを更新しました！*

**{{monthNo}}/{{taxYear}}** 期の納付状況を **{{paymentStatus}}** に更新しました{{ntpnInfo}}。
