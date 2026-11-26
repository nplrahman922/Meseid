## confirm_record
🧾 *거래 기장 확인*{{warningBlock}}

다음 거래를 장부에 기록할까요?
• 날짜: {{txDate}}
• 적요: {{description}}
• 금액: **{{amount}}**
• 유형: {{kindLabel}}
• 차변 계정: {{debitLabel}}
• 대변 계정: {{creditLabel}}{{extraLines}}

👉 저장하려면 **예**(또는 **확인**), 취소하려면 **취소**라고 답장해 주세요.

## confirm_settle
💳 *미지급금 / 미수금 정산 확인*

다음 결제 내역을 기록할까요?
• 전표 번호: {{refCode}}
• 거래처: {{partyName}} — {{description}}
• 결제 금액: **{{payAmount}}** (잔액: {{outstandingAmount}})
• 날짜: {{txDate}}

👉 저장하려면 **예**, 취소하려면 **취소**라고 답장해 주세요.

## confirm_update
✏️ *거래 수정 확인*

다음 변경 사항을 저장할까요?
{{detailLines}}

👉 수정하려면 **예**, 취소하려면 **취소**라고 답장해 주세요.

## confirm_delete
🗑️ *거래 취소 / 삭제 확인*

역분개 전표로 다음 거래를 취소하시겠습니까?
• 전표 번호: {{journalNumber}}
• 날짜: {{txDate}}
• 적요: {{description}}
• 금액: **{{totalAmount}}**
• 사유: {{reason}}

👉 취소하려면 **예**, 유지하려면 **취소**라고 답장해 주세요.

## ocr_mismatch
영수증 금액 불일치가 감지되었습니다: 메시지 금액은 **{{claimedAmount}}**, OCR 인식 금액은 **{{receiptAmount}}**입니다.

## ocr_low_conf
영수증 이미지가 선명하지 않습니다(OCR 신뢰도 {{confidencePct}}%). 아래 내용을 확인해 주세요.

## pending_cancelled
❌ *작업이 취소되었습니다*

요청하신 회계 작업이 취소되었으며 데이터는 변경되지 않았습니다.

## pending_record_success
✅ *거래가 기록되었습니다!*

**{{description}}** (**{{amount}}**) 내역이 저장되었습니다 ({{journalNumber}}).

## pending_settle_success
✅ *정산이 기록되었습니다!*

{{refCode}} 결제가 저장되었습니다 ({{settlementJournalNumber}}). 상태: **{{status}}**, 남은 잔액 {{outstandingAmount}}.

## pending_update_success
✅ *거래가 수정되었습니다!*

{{summary}}

## pending_delete_success
✅ *거래가 취소되었습니다*

거래 {{targetJournalNumber}} 이(가) 역분개 전표 {{reversalJournalNumber}} (으)로 취소되었습니다.

## disambiguation_list
일치하는 항목이 {{count}}개 있습니다. 원하는 번호를 답장해 주세요:
{{listLines}}

## kind_cash
현금 / 일반 전표

## kind_credit
외상 (매입채무 / 매출채권)

## kind_asset
고정자산 취득

## gate_admin
접근 거부: 내부 회계 기능은 사장님 어시스턴트 모드에서만 활성화됩니다.

## gate_not_owner
죄송합니다. 기장, 재무제표, 세무 요약 및 보고서 내보내기는 인증된 사업주만 이용할 수 있습니다.

## gate_pro_required
죄송합니다. 고급 회계 MCP, Google Sheets 동기화, OCR 영수증 및 PDF/Excel 내보내기 기능은 **Pro** 요금제 전용입니다. 먼저 Pro로 업그레이드해 주세요.

## confirm_export
📄 *재무 보고서 내보내기 확인*

다음 보고서 파일을 생성하여 전송할까요?
• 형식: **{{format}}**
• 기간: {{periodStart}} ~ {{periodEnd}}
• 단위: {{granularity}}

👉 생성 및 전송하려면 **예**, 취소하려면 **취소**라고 답장해 주세요.

## pending_export_success
✅ *보고서 내보내기 완료!*

**{{periodStart}} ~ {{periodEnd}}** 기간의 **{{format}}** 보고서(v{{versionNo}})를 생성하여 파일로 전송했습니다.{{driveLinks}}

## confirm_doc_action
📝 *비즈니스 문서 확인*

다음 문서를 처리할까요?
• 작업: **{{actionTitle}}**
• 종류 / 형식: {{templateLabel}}
• 수신자: {{recipientName}}
• 금액 / 요약: **{{amount}}**{{extraInfo}}

👉 진행 및 전송하려면 **예**, 취소하려면 **취소**라고 답장해 주세요.

## pending_doc_success
✅ *문서 준비 완료!*

**{{title}}**(v{{versionNo}}) 처리를 완료하여 파일로 전송했습니다.{{driveLinks}}

## confirm_tax_ntpn
🏛️ *세무 납부 상태 업데이트 확인*

다음 세무 기록을 저장할까요?
• 과세 기간: **{{monthNo}}/{{taxYear}}**
• 납부 상태: **{{paymentStatus}}**{{ntpnInfo}}

👉 저장하려면 **예**, 취소하려면 **취소**라고 답장해 주세요.

## pending_tax_ntpn_success
✅ *세무 상태가 업데이트되었습니다!*

**{{monthNo}}/{{taxYear}}** 기간의 납부 상태가 **{{paymentStatus}}**(으)로 업데이트되었습니다{{ntpnInfo}}.
