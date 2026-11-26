## confirm_record
🧾 *交易记账确认*{{warningBlock}}

是否确认将以下交易记录到账簿中？
• 日期: {{txDate}}
• 摘要: {{description}}
• 金额: **{{amount}}**
• 类型: {{kindLabel}}
• 借方科目: {{debitLabel}}
• 贷方科目: {{creditLabel}}{{extraLines}}

👉 回复 **确认**（或 **好**）保存，或回复 **取消** 放弃。

## confirm_settle
💳 *应收/应付结清确认*

是否确认记录以下还款/收款？
• 凭证号: {{refCode}}
• 往来方: {{partyName}} — {{description}}
• 支付金额: **{{payAmount}}**（待结余额: {{outstandingAmount}}）
• 日期: {{txDate}}

👉 回复 **确认** 保存，或回复 **取消** 放弃。

## confirm_update
✏️ *修改交易确认*

是否确认应用以下修改？
{{detailLines}}

👉 回复 **确认** 更新，或回复 **取消** 放弃。

## confirm_delete
🗑️ *撤销/删除交易确认*

确认使用红字冲销凭证作废以下交易吗？
• 凭证号: {{journalNumber}}
• 日期: {{txDate}}
• 摘要: {{description}}
• 金额: **{{totalAmount}}**
• 原因: {{reason}}

👉 回复 **确认** 冲销该交易，或回复 **取消** 保留。

## ocr_mismatch
检测到凭证金额不一致：文字说明为 **{{claimedAmount}}**，而小票 OCR 识别为 **{{receiptAmount}}**。

## ocr_low_conf
小票图片清晰度较低（OCR 置信度 {{confidencePct}}%），请核对以下明细。

## pending_cancelled
❌ *已取消操作*

好的，该记账请求已取消，账簿数据未作任何更改。

## pending_record_success
✅ *交易已记账！*

**{{description}}**（金额 **{{amount}}**）已保存（{{journalNumber}}）。

## pending_settle_success
✅ *还款/结清已记录！*

{{refCode}} 付款已保存（{{settlementJournalNumber}}）。当前状态：**{{status}}**，剩余余额 {{outstandingAmount}}。

## pending_update_success
✅ *交易已更新！*

{{summary}}

## pending_delete_success
✅ *交易已冲销*

交易 {{targetJournalNumber}} 已通过冲销凭证 {{reversalJournalNumber}} 作废。

## disambiguation_list
找到 {{count}} 条匹配记录，请回复对应的编号：
{{listLines}}

## kind_cash
现金 / 普通凭证

## kind_credit
赊账（应付 / 应收）

## kind_asset
固定资产购置

## gate_admin
拒绝访问：内部记账功能仅在店主助手模式下可用。

## gate_not_owner
抱歉，记账、财务报表、税务汇总及报表导出功能仅限已验证的企业店主使用。

## gate_pro_required
抱歉，高级记账 MCP、Google Sheets 同步、OCR 票据识别及 PDF/Excel 导出仅限 **Pro** 套餐使用，请先升级至 Pro 套餐。

## confirm_export
📄 *财务报表导出确认*

是否确认生成并发送以下财务报表文件？
• 文件格式: **{{format}}**
• 期间: {{periodStart}} 至 {{periodEnd}}
• 报表粒度: {{granularity}}

👉 回复 **确认**（或 **好**）开始导出并发送文件，或回复 **取消**。

## pending_export_success
✅ *报表导出完成！*

**{{periodStart}} 至 {{periodEnd}}** 期间的 **{{format}}** 报表（v{{versionNo}}）已生成并作为附件发送给您。{{driveLinks}}

## confirm_doc_action
📝 *商务单据确认*

是否确认处理以下单据？
• 操作: **{{actionTitle}}**
• 类型 / 格式: {{templateLabel}}
• 收件人/客户: {{recipientName}}
• 金额 / 摘要: **{{amount}}**{{extraInfo}}

👉 回复 **确认** 生成并发送文件，或回复 **取消**。

## pending_doc_success
✅ *单据已就绪！*

**{{title}}**（v{{versionNo}}）已处理完成并作为附件发送给您。{{driveLinks}}

## confirm_tax_ntpn
🏛️ *税务状态更新确认*

是否确认保存以下税务状态更新？
• 税期: **{{monthNo}}/{{taxYear}}**
• 缴税状态: **{{paymentStatus}}**{{ntpnInfo}}

👉 回复 **确认** 保存，或回复 **取消**。

## pending_tax_ntpn_success
✅ *税务状态已更新！*

**{{monthNo}}/{{taxYear}}** 期缴税状态已更新为 **{{paymentStatus}}**{{ntpnInfo}}。
