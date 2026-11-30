import { page, REFERENCES_ON_REQUEST, SANS, type CvView } from "../view.js";

/** Modern: teal sidebar (contact, skills, references) beside a main column (experience, education). */
export function modern(v: CvView): string {
  const contactItem = (label: string, value?: string) =>
    value ? `<li><span class="label">${label}</span>${value}</li>` : "";

  const main = (title: string, inner: string) => `<section><h2>${title}</h2>${inner}</section>`;
  const side = (title: string, inner: string) => `<section class="side-sec"><h2>${title}</h2>${inner}</section>`;

  const body = `
  <main class="sheet">
    <aside>
      ${side("Contact", `<ul class="contact">${contactItem("Phone", v.phone)}${contactItem("Email", v.email)}${contactItem("Area", v.area)}</ul>`)}
      ${v.skills.length ? side("Skills", `<ul class="skills">${v.skills.map((s) => `<li>${s}</li>`).join("")}</ul>`) : ""}
      ${side(
        "References",
        v.references
          ? v.references.map((r) => `<div class="ref keep"><strong>${r.name}</strong><span>${r.relationship}</span><span>${r.phone}</span></div>`).join("")
          : `<p>${REFERENCES_ON_REQUEST}</p>`,
      )}
    </aside>
    <div class="content">
      <h1>${v.name}</h1>
      ${v.experience.length
        ? main(
            "Work Experience",
            v.experience
              .map((j) => `
              <div class="item keep">
                <h3>${j.title}</h3>
                <p class="meta">${j.place}<span class="sep">|</span>${j.dates}</p>
                <p>${j.description}</p>
              </div>`)
              .join(""),
          )
        : ""}
      ${v.education.length
        ? main(
            "Education",
            v.education
              .map((e) => `
              <div class="item keep">
                <h3>${e.title}</h3>
                ${e.detail || e.when ? `<p class="meta">${[e.detail, e.when].filter(Boolean).join(`<span class="sep">|</span>`)}</p>` : ""}
              </div>`)
              .join(""),
          )
        : ""}
    </div>
  </main>`;

  const teal = "#1f5560";
  const css = `
  .sheet { display: grid; grid-template-columns: 68mm 1fr; font-family: ${SANS}; font-size: 10pt; line-height: 1.5; color: #263238;
           /* gradient (not the aside's own background) so the sidebar colour carries on to page 2 */
           background: linear-gradient(to right, ${teal} 68mm, #fff 68mm); }
  aside { color: #e8f1f2; padding: 20mm 7mm 15mm 9mm; }
  .content { padding: 18mm 14mm 15mm 11mm; }
  h1 { font-size: 27pt; line-height: 1.1; font-weight: 700; color: ${teal}; margin-bottom: 8mm; }
  h2 { font-size: 10pt; text-transform: uppercase; letter-spacing: 2px; font-weight: 700; margin-bottom: 3mm; }
  section { margin-bottom: 8mm; }
  .content h2 { color: ${teal}; border-bottom: 2px solid ${teal}; padding-bottom: 1.5mm; }
  aside h2 { color: #fff; border-bottom: 1px solid rgba(255,255,255,.35); padding-bottom: 1.5mm; }
  .contact li { margin-bottom: 2.5mm; word-break: break-word; }
  .label { display: block; font-size: 8pt; text-transform: uppercase; letter-spacing: 1px; color: #9cc3c9; }
  .skills { display: flex; flex-wrap: wrap; gap: 2mm; }
  .skills li { background: rgba(255,255,255,.14); border-radius: 3mm; padding: .6mm 2.6mm; font-size: 9pt; }
  .ref { display: flex; flex-direction: column; margin-bottom: 3.5mm; }
  .ref span { color: #c9dfe2; font-size: 9pt; }
  .item { margin-bottom: 5mm; }
  h3 { font-size: 11pt; font-weight: 700; }
  .meta { color: #5b7279; font-size: 9.5pt; margin-bottom: 1mm; }
  .sep { margin: 0 2mm; color: #b0c4c8; }
  `;

  return page(v.name, css, body);
}
