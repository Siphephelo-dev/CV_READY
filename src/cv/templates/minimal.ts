import { page, REFERENCES_ON_REQUEST, SANS, type CvView } from "../view.js";

/** Minimal: lots of white space, section labels in a narrow left column, no colour. */
export function minimal(v: CvView): string {
  const row = (label: string, inner: string) => `
    <section class="row">
      <h2>${label}</h2>
      <div>${inner}</div>
    </section>`;

  const contact = [v.phone, v.email, v.area].filter(Boolean).map((c) => `<li>${c}</li>`).join("");

  const body = `
  <main class="sheet">
    <header>
      <h1>${v.name}</h1>
      <ul class="contact">${contact}</ul>
    </header>
    ${v.experience.length
      ? row(
          "Experience",
          v.experience
            .map((j) => `
            <div class="item keep">
              <p class="when">${j.dates}</p>
              <h3>${j.title}, <span class="place">${j.place}</span></h3>
              <p>${j.description}</p>
            </div>`)
            .join(""),
        )
      : ""}
    ${v.education.length
      ? row(
          "Education",
          v.education
            .map((e) => `
            <div class="item keep">
              ${e.when ? `<p class="when">${e.when}</p>` : ""}
              <h3>${e.title}${e.detail ? `, <span class="place">${e.detail}</span>` : ""}</h3>
            </div>`)
            .join(""),
        )
      : ""}
    ${v.skills.length ? row("Skills", `<p>${v.skills.map((s) => `<span class="nowrap">${s}</span>`).join(", ")}</p>`) : ""}
    ${row(
      "References",
      v.references
        ? v.references.map((r) => `<div class="item keep"><h3>${r.name}</h3><p>${r.relationship}<br>${r.phone}</p></div>`).join("")
        : `<p>${REFERENCES_ON_REQUEST}</p>`,
    )}
  </main>`;

  const css = `
  .sheet { padding: 24mm 24mm 20mm; font-family: ${SANS}; font-size: 10pt; line-height: 1.6; color: #2b2b2b; }
  header { margin-bottom: 12mm; }
  h1 { font-size: 30pt; font-weight: 300; letter-spacing: -.5px; line-height: 1.1; }
  .contact { display: flex; flex-wrap: wrap; gap: 1mm 7mm; margin-top: 3mm; color: #6b6b6b; }
  .row { display: grid; grid-template-columns: 34mm 1fr; gap: 6mm; padding: 5mm 0; border-top: .5px solid #d6d6d6; }
  h2 { font-size: 8pt; font-weight: 600; text-transform: uppercase; letter-spacing: 2px; color: #8a8a8a; padding-top: .8mm; }
  .item { margin-bottom: 4mm; }
  .item:last-child { margin-bottom: 0; }
  h3 { font-size: 10.5pt; font-weight: 600; }
  .place { font-weight: 400; color: #555; }
  .nowrap { white-space: nowrap; }
  .when { font-size: 8.5pt; color: #8a8a8a; letter-spacing: .5px; }
  `;

  return page(v.name, css, body);
}
