import { createContext } from "react";

// Scoped to this mounted app. No contact data in router history or web storage.
export type QuoteDraft = {
  setDirty: (dirty: boolean) => void;
  fields?: Record<string, string>;
  operation?: { fingerprint: string; key: string };
  interrupted?: boolean;
};
export const DraftContext = createContext<QuoteDraft | null>(null);

export function clearDraft(draft: QuoteDraft) {
  draft.setDirty(false);
  delete draft.fields;
  delete draft.operation;
  delete draft.interrupted;
}
