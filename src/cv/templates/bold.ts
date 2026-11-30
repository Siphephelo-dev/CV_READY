import { page, REFERENCES_ON_REQUEST, SANS, type CvView } from "../view.js";

/** Bold: dark header band, orange accent headings and a timeline for jobs. Stands out the most. */
export function bold(v: CvView): string {
  const contact = [v.phone, v.email, v.area].filter(Boolean).map((c) => `<li>${c}</li>`).join("");
  const section = (title: string, inner: string) => `<section><h2><span>${title}</span></h2>${inner}</section>`;

  const body = `
  <main class="sheet">
    <header>
      <h1>${v.name}</h1>
      <ul class="contact">${contact}</ul>
    </header>
    <div class="content">
      ${v.experience.length
        ? section(
            "Work Experience",
            `<div class="timeline">${v.experience
              .map((j) => `
              <div class="item keep">
                <p class="when">${j.dates}</p>
                <h3>${j.title}</h3>
                <p class="place">${j.place}</p>
                <p>${j.description}</p>
              </div>`)
              .join("")}</div>`,
          )
        : ""}
      ${v.education.length
        ? section(
            "Education",
            v.education
              .map((e) => `
              <div class="edu keep">
                <div><h3>${e.title}</h3>${e.detail ? `<p class="place">${e.detail}</p>` : ""}</div>
                ${e.when ? `<span class="badge">${e.when}</span>` : ""}
              </div>`)
              .join(""),
          )
        : ""}
      ${v.skills.length ? section("Skills", `<ul class="skills">${v.skills.map((s) => `<li>${s}</li>`).join("")}</ul>`) : ""}
      ${section(
        "References",
        v.references
          ? `<div class="refs">${v.references.map((r) => `<div class="ref keep"><h3>${r.name}</h3><p class="place">${r.relationship}</p><p>${r.phone}</p></div>`).join("")}</div>`
          : `<p>${REFERENCES_ON_REQUEST}</p>`,
      )}
    </div>
  </main>`;

  const ink = "#1c2433";
  const accent = "#e07a1f";
  const css = `
  .sheet { font-family: ${SANS}; font-size: 10pt; line-height: 1.5; color: #2a2f3a; }
  header { background: ${ink}; color: #fff; padding: 16mm 18mm 11mm; border-bottom: 2.5mm solid ${accent}; }
  h1 { font-size: 30pt; font-weight: 800; text-transform: uppercase; letter-spacing: 1px; line-height: 1.05; }
  .contact { display: flex; flex-wrap: wrap; gap: 1mm 8mm; margin-top: 4mm; color: #c9d1de; }
  .content { padding: 10mm 18mm 15mm; }
  section { margin-bottom: 8mm; }
  h2 { font-size: 12pt; font-weight: 800; text-transform: uppercase; letter-spacing: 1px; color: ${ink};
       display: flex; align-items: center; gap: 3mm; margin-bottom: 4mm; }
  h2::before { content: ""; width: 7mm; height: 2mm; background: ${accent}; }
  h2::after { content: ""; flex: 1; height: .4mm; background: #dde1e7; }
  h3 { font-size: 11pt; font-weight: 700; color: ${ink}; }
  .place { color: #66708a; }
  .timeline { border-left: .6mm solid #dde1e7; margin-left: 1.5mm; padding-left: 6mm; }
  .item { position: relative; margin-bottom: 5mm; }
  .item::before { content: ""; position: absolute; left: -8.1mm; top: 1.2mm; width: 3.4mm; height: 3.4mm;
                  border-radius: 50%; background: ${accent}; border: .8mm solid #fff; }
  .when { font-size: 8.5pt; font-weight: 700; color: ${accent}; text-transform: uppercase; letter-spacing: 1px; }
  .edu { display: flex; justify-content: space-between; align-items: flex-start; gap: 6mm; margin-bottom: 3.5mm; }
  .badge { background: #f4f5f7; color: ${ink}; font-weight: 700; font-size: 9pt; padding: .6mm 2.6mm; border-radius: 1mm; white-space: nowrap; }
  .skills { display: flex; flex-wrap: wrap; gap: 2mm; }
  .skills li { border: .35mm solid ${ink}; color: ${ink}; font-weight: 600; padding: .5mm 3mm; border-radius: 4mm; font-size: 9pt; }
  .refs { display: grid; grid-template-columns: 1fr 1fr; gap: 4mm 10mm; }
  `;

  return page(v.name, css, body);
}
