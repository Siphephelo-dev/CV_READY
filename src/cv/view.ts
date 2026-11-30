import type { CvDraft } from "../bot/types.js";

/**
 * Everything a CV template needs, already formatted and HTML-escaped.
 * Templates only arrange these values; they never touch the raw draft, so escaping happens in one place.
 */
export interface CvView {
  name: string;
  phone: string;
  area?: string;
  email?: string;
  education: Array<{ title: string; detail?: string; when?: string }>;
  experience: Array<{ title: string; place: string; dates: string; description: string }>;
  skills: string[];
  /** null means "Available on request". */
  references: Array<{ name: string; relationship: string; phone: string }> | null;
}

const ENTITIES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

/** Escapes text typed by users before it goes into HTML. */
export function esc(value: unknown): string {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ENTITIES[c]!);
}

/** Escapes, then keeps the user's line breaks. */
const escMultiline = (value: string) => esc(value).replace(/\r?\n/g, "<br>");

/** "27721234567" or "+27721234567" → "+27 72 123 4567". Other numbers are shown as +digits. */
export function formatPhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  const sa = digits.match(/^27(\d{2})(\d{3})(\d{4})$/);
  return sa ? `+27 ${sa[1]} ${sa[2]} ${sa[3]}` : `+${digits}`;
}

/** "11" → "Grade 11"; "grade 11" or anything else is kept as typed. */
function gradeLabel(grade: string): string {
  return /^\d{1,2}$/.test(grade.trim()) ? `Grade ${grade.trim()}` : grade;
}

/** CVs are written in English, since that is what most South African employers expect. */
export function buildView(draft: CvDraft, waId: string): CvView {
  const { details, education: edu } = draft;

  const education: CvView["education"] = [];
  if (edu.matric === "completed" || edu.matric === "studying") {
    education.push({
      title: edu.matric === "completed" ? "Matric (National Senior Certificate)" : "Matric (currently studying)",
      detail: edu.school ? esc(edu.school) : undefined,
      when: edu.year ? esc(edu.year) : undefined,
    });
  } else if (edu.matric === "not_completed" && edu.highestGrade) {
    education.push({ title: `Highest grade passed: ${esc(gradeLabel(edu.highestGrade))}` });
  }
  for (const x of edu.extras) education.push({ title: esc(x.name), when: x.year ? esc(x.year) : undefined });

  return {
    name: esc([details.firstName, details.surname].filter(Boolean).join(" ")),
    phone: esc(formatPhone(waId)),
    area: details.area ? esc(details.area) : undefined,
    email: details.email ? esc(details.email) : undefined,
    education,
    experience: draft.experience.map((j) => ({
      title: esc(j.title),
      place: esc(j.place),
      dates: esc(j.dates),
      description: escMultiline(j.description),
    })),
    skills: draft.skills.map(esc),
    references:
      draft.referencesOnRequest || draft.references.length === 0
        ? null
        : draft.references.map((r) => ({ name: esc(r.name), relationship: esc(r.relationship), phone: esc(formatPhone(r.phone)) })),
  };
}

/** Wraps a template's body in a full A4 HTML page, ready for a headless browser to print to PDF. */
export function page(title: string, css: string, body: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${title} - CV</title>
<style>
@page { size: A4; margin: 0; }
*, *::before, *::after { box-sizing: border-box; }
html, body { margin: 0; padding: 0; }
body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
h1, h2, h3, p, ul { margin: 0; padding: 0; }
ul { list-style: none; }
.sheet { width: 210mm; min-height: 297mm; margin: 0 auto; background: #fff; }
.keep { break-inside: avoid; }
@media screen { body { background: #e9e9e9; padding: 16px 0; } .sheet { box-shadow: 0 2px 12px rgba(0,0,0,.15); } }
${css}
</style>
</head>
<body>
${body}
</body>
</html>`;
}

/** Font stacks that also resolve on a Linux server (Liberation / DejaVu), where the PDF will be made. */
export const SANS = `"Helvetica Neue", Arial, "Liberation Sans", "DejaVu Sans", sans-serif`;
export const SERIF = `Georgia, "Liberation Serif", "DejaVu Serif", "Times New Roman", serif`;

export const REFERENCES_ON_REQUEST = "Available on request.";
