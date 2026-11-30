import type { CvDraft } from "../bot/types.js";
import { bold } from "./templates/bold.js";
import { classic } from "./templates/classic.js";
import { minimal } from "./templates/minimal.js";
import { modern } from "./templates/modern.js";
import { buildView, type CvView } from "./view.js";

export interface CvTemplate {
  id: string;
  /** WhatsApp list row title: max 24 characters. */
  title: string;
  /** WhatsApp list row description: max 72 characters. */
  description: string;
  render: (v: CvView) => string;
}

/**
 * Every CV template the user can choose from, in menu order.
 * To add one: write a (v: CvView) => string function in templates/ and add it here.
 * The ids are stored in the database, so never rename one that is in use.
 */
export const CV_TEMPLATES: readonly CvTemplate[] = [
  { id: "classic", title: "Classic", description: "Traditional and simple. Suits any job.", render: classic },
  { id: "modern", title: "Modern", description: "Coloured sidebar with your contact details and skills.", render: modern },
  { id: "minimal", title: "Minimal", description: "Clean, lots of white space, no colour.", render: minimal },
  { id: "bold", title: "Bold", description: "Dark header and orange accents. Stands out.", render: bold },
];

export const DEFAULT_TEMPLATE_ID = "classic";

export function isTemplateId(id: string): boolean {
  return CV_TEMPLATES.some((t) => t.id === id);
}

/** Builds the CV as a complete HTML page. Unknown ids fall back to the default template. */
export function renderCv(templateId: string, draft: CvDraft, waId: string): string {
  const template = CV_TEMPLATES.find((t) => t.id === templateId) ?? CV_TEMPLATES.find((t) => t.id === DEFAULT_TEMPLATE_ID)!;
  return template.render(buildView(draft, waId));
}
