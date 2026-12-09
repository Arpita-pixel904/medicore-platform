export function redactPii(text: string): { redactedText: string; redactionCount: number } {
  let count = 0;
  const patterns: Array<[RegExp, string]> = [
    [/\b[\w.-]+@[\w.-]+\.\w{2,}\b/g, '[REDACTED_EMAIL]'],
    [/(\+91[-\s]?)?[6-9]\d{9}\b/g, '[REDACTED_PHONE]'],
    [/\bMRN-\d+\b/gi, '[REDACTED_MRN]'],
    [/\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g, '[REDACTED_GOV_ID]'],
  ];

  let result = text;
  for (const [regex, placeholder] of patterns) {
    result = result.replace(regex, () => {
      count += 1;
      return placeholder;
    });
  }
  return { redactedText: result, redactionCount: count };
}