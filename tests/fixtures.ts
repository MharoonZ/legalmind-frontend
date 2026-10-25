// Synthetic data for UI behavior only. These are not legal-accuracy fixtures.
export const publication = "3181ffc8-fa34-474a-a531-156928817d35";
export const instrument = "11111111-1111-4111-8111-111111111111";
const citation = {
  evidence_id: "chunk:22222222-2222-4222-8222-222222222222", publication_id: publication,
  legal_version_id: instrument, revision_id: instrument, provision_id: instrument, chunk_id: instrument,
  law: "Synthetic Test Act", edition: "test edition", jurisdiction: "TEST", kind: "section", label: "5",
  reference_path: "f:test/s:5", quote: "A synthetic source quotation for interface testing only.",
  source_span_id: instrument, file_id: instrument, file_sha256: "a".repeat(64), filename: "synthetic.pdf",
  page_index: 3, source_url: null,
};
export const answered = {
  status: "answered", question: "What does the synthetic provision say?",
  answer: "The cited PDF text says:\nA synthetic source quotation for interface testing only.",
  publication_id: publication, claims: [{ text: citation.quote, evidence_id: citation.evidence_id, citation_indexes: [0] }],
  citations: [citation], clarification_question: null, clarification_options: [], limitations: ["Synthetic fixture: not legal advice."], missing_support: null,
};
export const insufficient = { ...answered, status: "insufficient_evidence", claims: [], citations: [],
  answer: "I can't determine the answer from the approved PDFs currently in this collection.", missing_support: "No relevant source was found." };
