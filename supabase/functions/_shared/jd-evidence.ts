// Pure scoring/grounding rules shared by production scans and regression tests.
export type MatchType = "exact" | "semantic" | "transferable" | "missing";
export interface RequirementEvidence {
  keyword: string;
  jdQuote: string;
  cvQuote: string;
  matchType: MatchType;
  importance: "critical" | "high" | "medium" | "low";
}

const normalise = (text: string) => text.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export function containsTerm(text: string, term: string): boolean {
  const value = normalise(term);
  if (!value) return false;
  return new RegExp(`(^|[^\\p{L}\\p{N}+#])${escape(value)}(?=$|[^\\p{L}\\p{N}+#])`, "u").test(normalise(text));
}

const quoteExists = (source: string, quote: string) =>
  normalise(quote).length >= 8 && normalise(source).includes(normalise(quote));

export function auditRequirements(cv: string, jd: string, raw: unknown) {
  const requirements = new Map<string, RequirementEvidence & { credit: number; literal: boolean }>();
  for (const entry of Array.isArray(raw) ? raw : []) {
    if (!entry || typeof entry.keyword !== "string" || typeof entry.jdQuote !== "string") continue;
    const keyword = entry.keyword.trim();
    if (!containsTerm(jd, keyword) || !quoteExists(jd, entry.jdQuote) || !containsTerm(entry.jdQuote, keyword)) continue;
    const cvQuote = typeof entry.cvQuote === "string" && quoteExists(cv, entry.cvQuote) ? entry.cvQuote : "";
    const literal = containsTerm(cv, keyword);
    const requested = entry.matchType;
    let matchType: MatchType = "missing";
    // Semantic equivalence is an AI judgement, but its cited evidence must exist in the CV.
    if (cvQuote && requested === "semantic") matchType = "semantic";
    if (cvQuote && requested === "transferable") matchType = "transferable";
    // Models sometimes label a meaning-equivalent phrase "exact"; do not erase real evidence.
    if (cvQuote && requested === "exact" && !containsTerm(cvQuote, keyword)) matchType = "semantic";
    if (literal && cvQuote && containsTerm(cvQuote, keyword) && requested === "exact") matchType = "exact";
    // A listed term is wording coverage, not proof of proficiency.
    const credit = matchType === "exact" ? 1 : matchType === "semantic" ? 0.75 : matchType === "transferable" ? 0.4 : literal ? 0.25 : 0;
    const optional = /preferred|nice[- ]to[- ]have|desirable|bonus|a plus|souhait[ée]|appr[ée]ci[ée]/i.test(entry.jdQuote);
    const mandatory = /required|must|essential|mandatory|minimum|indispensable|exig[ée]|obligatoire/i.test(entry.jdQuote);
    const importance: RequirementEvidence["importance"] = optional ? "medium" : mandatory ? "critical" : entry.importance === "high" ? "high" : "medium";
    const checked = { keyword, jdQuote: entry.jdQuote, cvQuote, matchType, importance, credit, literal };
    const previous = requirements.get(normalise(keyword));
    // Conflicting model evidence is resolved conservatively, not by preferring "found".
    if (!previous || credit < previous.credit) requirements.set(normalise(keyword), checked);
  }
  const rows = [...requirements.values()];
  const weight = (r: RequirementEvidence) => r.importance === "critical" ? 3 : r.importance === "high" ? 2 : 1;
  const denominator = rows.reduce((sum, r) => sum + weight(r), 0);
  const score = denominator ? Math.round(100 * rows.reduce((sum, r) => sum + weight(r) * r.credit, 0) / denominator) : null;
  return { requirements: rows, score, literalScore: rows.length ? Math.round(100 * rows.filter(r => r.literal).length / rows.length) : 0 };
}

export function weightedOverall(scores: Record<string, number>): number {
  const value = (key: string) => Number.isFinite(scores[key]) ? Math.max(0, Math.min(100, scores[key])) : 0;
  return Math.round(value("keywordMatch") * 0.35 + value("atsCompatibility") * 0.2 + value("recruiterAppeal") * 0.2 + value("impactClarity") * 0.15 + value("formatScore") * 0.1);
}

const numbers = (text: string) => text.match(/\d+(?:[.,]\d+)*(?:\s?%|\+)?/g) ?? [];
export interface EvidenceRewrite { context: string; before: string; after: string }
export function safeRewrites(cv: string, raw: unknown, unsupportedTerms: string[] = []): EvidenceRewrite[] {
  const sourceNumbers = new Set(numbers(cv));
  const seen = new Set<string>();
  return (Array.isArray(raw) ? raw : []).filter((r): r is EvidenceRewrite => {
    if (!r || typeof r.before !== "string" || typeof r.after !== "string" || typeof r.context !== "string") return false;
    if (r.before.trim().length < 12 || !cv.includes(r.before) || !r.after.trim() || seen.has(r.before)) return false;
    if (/\[[^\]]*\]/.test(r.after) || numbers(r.after).some(n => !sourceNumbers.has(n))) return false;
    if (unsupportedTerms.some(term => containsTerm(r.after, term) && !containsTerm(r.before, term))) return false;
    seen.add(r.before);
    return true;
  }).slice(0, 6);
}

// Preserve all candidate facts: a JD is a specification, never a source of CV claims.
export function applySafeRewrites(cv: string, rewrites: EvidenceRewrite[]): string {
  return rewrites.reduce((text, r) => text.replace(r.before, r.after), cv);
}