export interface ReviewVerdict {
  approved: boolean;
  defectSummary?: string;
  normalizedNotes: string;
}

export function parseVerificationReview(rawReviewText: string | undefined): ReviewVerdict {
  const clean = String(rawReviewText || '').trim();
  if (!clean) {
    return {
      approved: false,
      defectSummary: 'Sem retorno do verificador.',
      normalizedNotes: 'Verificador não retornou parecer.',
    };
  }
  const defectMatch = /\bDEFECT:\s*([^\n]+)/i.exec(clean);
  if (defectMatch) {
    return {
      approved: false,
      defectSummary: defectMatch[1].trim(),
      normalizedNotes: clean.slice(0, 240),
    };
  }
  if (/\bAPPROVED\b/i.test(clean)) {
    return {
      approved: true,
      normalizedNotes: 'Consistência e completude confirmadas.',
    };
  }
  // Treat concise non-defect notes as advisory approval with note preserved
  return {
    approved: true,
    normalizedNotes: clean.slice(0, 200),
  };
}
