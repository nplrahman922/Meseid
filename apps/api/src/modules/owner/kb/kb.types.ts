export type KbMediaMimeType = "image/jpeg" | "image/png" | "image/webp";

export interface KnowledgeBaseMediaRecord {
  id: string;
  owner_id: string;
  kb_id: string;
  file_name: string;
  mime_type: KbMediaMimeType;
  storage_key: string;
  byte_size: number;
  alt_description?: string | null;
  sort_order: number;
  created_at: Date;
}

export interface KnowledgeBaseRecord {
  id: string;
  owner_id: string;
  category: string;
  title: string;
  content: string;
  is_internal: boolean;
  send_as_separate_bubble: boolean;
  created_at: Date;
  updated_at: Date;
  media?: KnowledgeBaseMediaRecord[];
}

export interface CreateKnowledgeBaseInput {
  category: string;
  title: string;
  content: string;
  is_internal?: boolean;
  send_as_separate_bubble?: boolean;
}

export interface UpdateKnowledgeBaseInput {
  category?: string;
  title?: string;
  content?: string;
  is_internal?: boolean;
  send_as_separate_bubble?: boolean;
}

export interface UploadKbMediaInput {
  fileName: string;
  mimeType: string;
  bytes: Uint8Array;
  altDescription?: string;
}
