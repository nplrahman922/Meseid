import crypto from "node:crypto";
import type { Tx } from "../../../db/client";
import {
  buildCanonicalSnapshot,
  type GeneralDocTemplateKey,
} from "../general/doc-templates.registry";
import {
  renderAndSaveDocVersion,
  type GeneralDocOutputFormat,
} from "../general/doc-version-persister.helper";

export interface CreateTemplateDocumentInput {
  templateKey: GeneralDocTemplateKey;
  title?: string;
  outputFormat?: GeneralDocOutputFormat;
  fields: Record<string, any>;
}

/**
 * Membuat dokumen bisnis umum baru (invoice/quotation/receipt) dari template JSON terstruktur (v1).
 */
export async function createTemplateDocumentAction(
  tx: Tx,
  ownerId: string,
  input: CreateTemplateDocumentInput
) {
  const [ownerRow] = await tx<{
    business_name: string;
    business_address: string | null;
    city: string | null;
    phone: string | null;
  }[]>`
    SELECT business_name, business_address, city, phone
    FROM owners WHERE id = ${ownerId}::uuid LIMIT 1;
  `;
  const rawFields = input.fields || {};
  const defaultAddr = [ownerRow?.business_address, ownerRow?.city].filter(Boolean).join(", ");
  const snapshot = buildCanonicalSnapshot(
    input.templateKey,
    {
      ...rawFields,
      issuer: {
        businessName: rawFields.issuer?.businessName || ownerRow?.business_name || "Bisnis Saya",
        address: rawFields.issuer?.address || defaultAddr || undefined,
        phone: rawFields.issuer?.phone || ownerRow?.phone || undefined,
        email: rawFields.issuer?.email || undefined,
      },
    },
    ownerRow?.business_name || "Bisnis Saya"
  );

  const documentId = crypto.randomUUID();
  return renderAndSaveDocVersion({
    tx,
    ownerId,
    documentId,
    versionNo: 1,
    snapshot,
    outputFormat: input.outputFormat || "pdf",
    diffSummary: null,
    changeNote: `Dokumen ${snapshot.templateKey} dibuat (v1)`,
    isNewDocument: true,
    title: input.title,
  });
}
