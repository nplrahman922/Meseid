## confirm_record
🧾 *Confirmación de Registro Contable*{{warningBlock}}

¿Deseas registrar esta transacción en la contabilidad?
• Fecha: {{txDate}}
• Descripción: {{description}}
• Monto: **{{amount}}**
• Tipo: {{kindLabel}}
• Cuenta Débito: {{debitLabel}}
• Cuenta Crédito: {{creditLabel}}{{extraLines}}

👉 Responde **Sí** para guardar o **Cancelar** para descartar.

## confirm_settle
💳 *Confirmación de Liquidación / Pago*

¿Deseas registrar este pago?
• Nº Asiento: {{refCode}}
• Contraparte: {{partyName}} — {{description}}
• Monto a pagar: **{{payAmount}}** (Saldo pendiente: {{outstandingAmount}})
• Fecha: {{txDate}}

👉 Responde **Sí** para confirmar o **Cancelar** para descartar.

## confirm_update
✏️ *Confirmación de Edición de Transacción*

¿Deseas aplicar los siguientes cambios?
{{detailLines}}

👉 Responde **Sí** para actualizar o **Cancelar** para descartar.

## confirm_delete
🗑️ *Confirmación de Anulación de Transacción*

¿Seguro que deseas anular esta transacción mediante un asiento de reversión?
• Nº Asiento: {{journalNumber}}
• Fecha: {{txDate}}
• Descripción: {{description}}
• Monto: **{{totalAmount}}**
• Motivo: {{reason}}

👉 Responde **Sí** para anular o **Cancelar** para conservarla.

## ocr_mismatch
Se detectó diferencia en el comprobante: el mensaje indica **{{claimedAmount}}**, mientras que el OCR del recibo muestra **{{receiptAmount}}**.

## ocr_low_conf
La imagen del recibo tiene baja confianza OCR ({{confidencePct}}%). Por favor verifica los datos abajo.

## pending_cancelled
❌ *Acción Cancelada*

De acuerdo, la solicitud contable fue cancelada y no se modificó ningún dato.

## pending_record_success
✅ *¡Transacción Registrada!*

**{{description}}** por **{{amount}}** se guardó correctamente ({{journalNumber}}).

## pending_settle_success
✅ *¡Pago Registrado!*

El pago de {{refCode}} se guardó ({{settlementJournalNumber}}). Estado: **{{status}}**, saldo restante {{outstandingAmount}}.

## pending_update_success
✅ *¡Transacción Actualizada!*

{{summary}}

## pending_delete_success
✅ *Transacción Anulada*

La transacción {{targetJournalNumber}} fue anulada con el asiento de reversión {{reversalJournalNumber}}.

## disambiguation_list
Se encontraron {{count}} coincidencias. Responde con el número de tu elección:
{{listLines}}

## kind_cash
Caja / Asiento General

## kind_credit
Crédito (Por Pagar / Por Cobrar)

## kind_asset
Compra de Activo Fijo

## gate_admin
Acceso denegado: la contabilidad interna solo está activa en el modo asistente del propietario.

## gate_not_owner
Lo sentimos, la contabilidad, reportes financieros, impuestos y exportaciones solo están disponibles para el propietario verificado.

## gate_pro_required
Lo sentimos, el MCP contable avanzado, Google Sheets, OCR de recibos y exportación PDF/Excel requieren el plan **Pro** activo.

## confirm_export
📄 *Confirmación de Exportación de Reporte*

¿Deseas generar y enviar el siguiente archivo de reporte financiero?
• Formato: **{{format}}**
• Período: {{periodStart}} a {{periodEnd}}
• Escala: {{granularity}}

👉 Responde **Sí** para exportar y enviar o **Cancelar**.

## pending_export_success
✅ *¡Reporte Exportado!*

El reporte **{{format}}** del período **{{periodStart}} a {{periodEnd}}** (v{{versionNo}}) ha sido generado y enviado como archivo adjunto.{{driveLinks}}

## confirm_doc_action
📝 *Confirmación de Documento Comercial*

¿Deseas procesar el siguiente documento?
• Acción: **{{actionTitle}}**
• Tipo / Formato: {{templateLabel}}
• Destinatario: {{recipientName}}
• Total / Resumen: **{{amount}}**{{extraInfo}}

👉 Responde **Sí** para generar y enviar o **Cancelar**.

## pending_doc_success
✅ *¡Documento Listo!*

**{{title}}** (v{{versionNo}}) ha sido procesado y enviado como archivo adjunto.{{driveLinks}}

## confirm_tax_ntpn
🏛️ *Confirmación de Actualización Fiscal*

¿Deseas guardar esta actualización tributaria?
• Período Fiscal: **{{monthNo}}/{{taxYear}}**
• Estado de Pago: **{{paymentStatus}}**{{ntpnInfo}}

👉 Responde **Sí** para guardar o **Cancelar**.

## pending_tax_ntpn_success
✅ *¡Estado Fiscal Actualizado!*

El estado fiscal de **{{monthNo}}/{{taxYear}}** se actualizó a **{{paymentStatus}}**{{ntpnInfo}}.
