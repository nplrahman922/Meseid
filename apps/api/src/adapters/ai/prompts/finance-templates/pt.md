## confirm_record
🧾 *Confirmação de Lançamento Contábil*{{warningBlock}}

Deseja registrar esta transação na contabilidade?
• Data: {{txDate}}
• Descrição: {{description}}
• Valor: **{{amount}}**
• Tipo: {{kindLabel}}
• Conta Débito: {{debitLabel}}
• Conta Crédito: {{creditLabel}}{{extraLines}}

👉 Responda **Sim** para salvar ou **Cancelar** para descartar.

## confirm_settle
💳 *Confirmação de Liquidação / Pagamento*

Deseja registrar este pagamento?
• Nº Lançamento: {{refCode}}
• Parte: {{partyName}} — {{description}}
• Valor pago: **{{payAmount}}** (Saldo em aberto: {{outstandingAmount}})
• Data: {{txDate}}

👉 Responda **Sim** para confirmar ou **Cancelar** para descartar.

## confirm_update
✏️ *Confirmação de Edição de Transação*

Deseja aplicar as seguintes alterações?
{{detailLines}}

👉 Responda **Sim** para atualizar ou **Cancelar** para descartar.

## confirm_delete
🗑️ *Confirmação de Cancelamento de Transação*

Tem certeza de que deseja estornar esta transação com lançamento de estorno?
• Nº Lançamento: {{journalNumber}}
• Data: {{txDate}}
• Descrição: {{description}}
• Valor: **{{totalAmount}}**
• Motivo: {{reason}}

👉 Responda **Sim** para estornar ou **Cancelar** para manter.

## ocr_mismatch
Divergência detectada no comprovante: a mensagem informa **{{claimedAmount}}**, enquanto o OCR leu **{{receiptAmount}}**.

## ocr_low_conf
Imagem do comprovante com baixa confiança OCR ({{confidencePct}}%). Verifique os detalhes abaixo.

## pending_cancelled
❌ *Ação Cancelada*

Certo, a solicitação contábil foi cancelada e nenhum dado foi alterado.

## pending_record_success
✅ *Transação Registrada!*

**{{description}}** no valor de **{{amount}}** foi salva ({{journalNumber}}).

## pending_settle_success
✅ *Pagamento Registrado!*

Pagamento de {{refCode}} salvo ({{settlementJournalNumber}}). Status: **{{status}}**, saldo restante {{outstandingAmount}}.

## pending_update_success
✅ *Transação Atualizada!*

{{summary}}

## pending_delete_success
✅ *Transação Estornada*

Transação {{targetJournalNumber}} foi estornada pelo lançamento {{reversalJournalNumber}}.

## disambiguation_list
Encontrados {{count}} registros correspondentes. Responda com o número desejado:
{{listLines}}

## kind_cash
Caixa / Diário Geral

## kind_credit
Crédito (A Pagar / A Receber)

## kind_asset
Compra de Ativo Imobilizado

## gate_admin
Acesso negado: os recursos internos de contabilidade só funcionam no modo assistente do proprietário.

## gate_not_owner
Desculpe, contabilidade, relatórios financeiros e exportações só podem ser acessados pelo proprietário verificado.

## gate_pro_required
Desculpe, o MCP contábil, Google Sheets, OCR de recibos e exportação PDF/Excel exigem um plano **Pro** ativo.

## confirm_export
📄 *Confirmação de Exportação de Relatório*

Deseja gerar e enviar o seguinte arquivo de relatório financeiro?
• Formato: **{{format}}**
• Período: {{periodStart}} a {{periodEnd}}
• Escala: {{granularity}}

👉 Responda **Sim** para exportar e enviar ou **Cancelar**.

## pending_export_success
✅ *Relatório Exportado!*

O relatório **{{format}}** do período **{{periodStart}} a {{periodEnd}}** (v{{versionNo}}) foi gerado e enviado como anexo.{{driveLinks}}

## confirm_doc_action
📝 *Confirmação de Documento Comercial*

Deseja processar o seguinte documento?
• Ação: **{{actionTitle}}**
• Tipo / Formato: {{templateLabel}}
• Destinatário: {{recipientName}}
• Valor / Resumo: **{{amount}}**{{extraInfo}}

👉 Responda **Sim** para gerar e enviar ou **Cancelar**.

## pending_doc_success
✅ *Documento Pronto!*

**{{title}}** (v{{versionNo}}) foi processado e enviado como anexo.{{driveLinks}}

## confirm_tax_ntpn
🏛️ *Confirmação de Atualização Fiscal*

Deseja salvar esta atualização fiscal?
• Período Fiscal: **{{monthNo}}/{{taxYear}}**
• Status de Pagamento: **{{paymentStatus}}**{{ntpnInfo}}

👉 Responda **Sim** para salvar ou **Cancelar**.

## pending_tax_ntpn_success
✅ *Status Fiscal Atualizado!*

Status fiscal de **{{monthNo}}/{{taxYear}}** atualizado para **{{paymentStatus}}**{{ntpnInfo}}.
