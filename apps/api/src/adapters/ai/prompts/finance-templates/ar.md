## confirm_record
🧾 *تأكيد تسجيل المعاملة*{{warningBlock}}

هل ترغب في تسجيل هذه المعاملة في الدفاتر؟
• التاريخ: {{txDate}}
• البيان: {{description}}
• المبلغ: **{{amount}}**
• النوع: {{kindLabel}}
• حساب المدين: {{debitLabel}}
• حساب الدائن: {{creditLabel}}{{extraLines}}

👉 أرسل **نعم** للحفظ أو **إلغاء** للتراجع.

## confirm_settle
💳 *تأكيد تسوية الذمم*

هل ترغب في تسجيل هذه الدفعة؟
• رقم القيد: {{refCode}}
• الطرف: {{partyName}} — {{description}}
• المبلغ المدفوع: **{{payAmount}}** (المتبقي: {{outstandingAmount}})
• التاريخ: {{txDate}}

👉 أرسل **نعم** للتأكيد أو **إلغاء** للتراجع.

## confirm_update
✏️ *تأكيد تعديل المعاملة*

هل ترغب في حفظ التعديلات التالية؟
{{detailLines}}

👉 أرسل **نعم** للتحديث أو **إلغاء** للتراجع.

## confirm_delete
🗑️ *تأكيد إلغاء / حذف المعاملة*

هل أنت متأكد من إلغاء المعاملة التالية عبر قيد عكسي؟
• رقم القيد: {{journalNumber}}
• التاريخ: {{txDate}}
• البيان: {{description}}
• المبلغ: **{{totalAmount}}**
• السبب: {{reason}}

👉 أرسل **نعم** للإلغاء أو **إلغاء** للإبقاء عليها.

## ocr_mismatch
تم اكتشاف اختلاف في مبلغ الإيصال: الرسالة تذكر **{{claimedAmount}}** بينما قرأ المسح الضوئي (OCR) **{{receiptAmount}}**.

## ocr_low_conf
صورة الإيصال غير واضحة تماماً (ثقة المسح الضوئي {{confidencePct}}%). يرجى مراجعة التفاصيل أدناه.

## pending_cancelled
❌ *تم إلغاء الإجراء*

حسناً، تم إلغاء طلب القيد المحاسبي ولم يتم تغيير أي بيانات.

## pending_record_success
✅ *تم تسجيل المعاملة بنجاح!*

تم حفظ **{{description}}** بمبلغ **{{amount}}** ({{journalNumber}}).

## pending_settle_success
✅ *تم تسجيل التسوية!*

تم حفظ دفعة {{refCode}} ({{settlementJournalNumber}}). الحالة: **{{status}}**، الرصيد المتبقي {{outstandingAmount}}.

## pending_update_success
✅ *تم تحديث المعاملة!*

{{summary}}

## pending_delete_success
✅ *تم إلغاء المعاملة*

تم إلغاء المعاملة {{targetJournalNumber}} عبر القيد العكسي {{reversalJournalNumber}}.

## disambiguation_list
تم العثور على {{count}} قيود مطابقة. أرسل رقم الاختيار المطلوب:
{{listLines}}

## kind_cash
نقدي / قيد عام

## kind_credit
آجل (ذمم دائنة / مدينة)

## kind_asset
شراء أصل ثابت

## gate_admin
تم رفض الوصول: ميزة المحاسبة الداخلية نشطة فقط في وضع مساعد المالك.

## gate_not_owner
عذراً، الوصول إلى المحاسبة والتقارير المالية والضرائب وتصدير الملفات مقتصر على مالك العمل الموثق فقط.

## gate_pro_required
عذراً، ميزات المحاسبة المتقدمة (MCP) ومزامنة Google Sheets ومسح الإيصالات (OCR) وتصدير PDF/Excel متاحة فقط في باقة **Pro**. يرجى الترقية إلى باقة Pro أولاً.

## confirm_export
📄 *تأكيد تصدير التقرير المالي*

هل ترغب في إنشاء وإرسال ملف التقرير التالي؟
• الصيغة: **{{format}}**
• الفترة: {{periodStart}} إلى {{periodEnd}}
• النطاق: {{granularity}}

👉 أرسل **نعم** للتصدير والإرسال أو **إلغاء** للتراجع.

## pending_export_success
✅ *التقرير المالي جاهز!*

تم إنشاء تقرير **{{format}}** للفترة **{{periodStart}} إلى {{periodEnd}}** (v{{versionNo}}) وإرساله كمرفق.{{driveLinks}}

## confirm_doc_action
📝 *تأكيد مستند العمل*

هل ترغب في معالجة المستند التالي؟
• الإجراء: **{{actionTitle}}**
• النوع / الصيغة: {{templateLabel}}
• المستلم: {{recipientName}}
• الإجمالي / الملخص: **{{amount}}**{{extraInfo}}

👉 أرسل **نعم** للإنشاء والإرسال أو **إلغاء** للتراجع.

## pending_doc_success
✅ *المستند جاهز!*

تمت معالجة **{{title}}** (v{{versionNo}}) وإرساله كمرفق.{{driveLinks}}

## confirm_tax_ntpn
🏛️ *تأكيد تحديث سجل الضريبة*

هل ترغب في حفظ تحديث الضريبة التالي؟
• الفترة الضريبية: **{{monthNo}}/{{taxYear}}**
• حالة السداد: **{{paymentStatus}}**{{ntpnInfo}}

👉 أرسل **نعم** للحفظ أو **إلغاء** للتراجع.

## pending_tax_ntpn_success
✅ *تم تحديث حالة الضريبة!*

تم تحديث حالة الضريبة للفترة **{{monthNo}}/{{taxYear}}** إلى **{{paymentStatus}}**{{ntpnInfo}}.
