import { page, REFERENCES_ON_REQUEST, SANS, SERIF, type CvView } from "../view.js";

/** Classic: one column, serif headings, thin rules. Safe for any employer or applicant-tracking system. */
export function classic(v: CvView): string {
  const contact = [v.phone, v.email, v.area].filter(Boolean).join(` <span class="dot">·</span> `);

  const section = (title: string, inner: string) => `
    <section>
      <h2>${title}</h2>
      ${inner}
    </section>`;

  const entry = (title: string, sub: string | undefined, when: string | undefined, body = "") => `
    <div class="entry keep">
      <div class="row"><h3>${title}</h3>${when ? `<span class="when">${when}</span>` : ""}</div>
      ${sub ? `<p class="sub">${sub}</p>` : ""}
      ${body}
    </div>`;

  const body = `
  <main class="sheet">
    <header>
      <h1>${v.name}</h1>
      <p class="contact">${contact}</p>
    </header>
    ${v.experience.length ? section("Work Experience", v.experience.map((j) => entry(j.title, j.place, j.dates, `<p class="desc">${j.description}</p>`)).join("")) : ""}
    ${v.education.length ? section("Education", v.education.map((e) => entry(e.title, e.detail, e.when)).join("")) : ""}
    ${v.skills.length ? section("Skills", `<p class="skills">${v.skills.map((s, i) => `<span class="nowrap">${s}${i < v.skills.length - 1 ? ` <span class="dot">·</span>` : ""}</span>`).join(" ")}</p>`) : ""}
    ${section(
      "References",
      v.references
        ? `<div class="refs">${v.references.map((r) => `<div class="keep"><h3>${r.name}</h3><p class="sub">${r.relationship}</p><p>${r.phone}</p></div>`).join("")}</div>`
        : `<p>${REFERENCES_ON_REQUEST}</p>`,
    )}
  </main>`;

  const css = `
  .sheet { padding: 20mm 22mm; font-family: ${SANS}; font-size: 10.5pt; line-height: 1.5; color: #222; }
  header { text-align: center; padding-bottom: 6mm; border-bottom: 1.5px solid #222; margin-bottom: 7mm; }
  h1 { font-family: ${SERIF}; font-size: 26pt; font-weight: normal; letter-spacing: .5px; }
  .contact { margin-top: 2mm; color: #444; }
  .dot { margin: 0 1.2mm; color: #999; }
  .nowrap { white-space: nowrap; }
  section { margin-bottom: 7mm; }
  h2 { font-family: ${SERIF}; font-size: 12pt; font-weight: bold; text-transform: uppercase; letter-spacing: 1.5px;
       border-bottom: 1px solid #bbb; padding-bottom: 1mm; margin-bottom: 3mm; }
  .entry { margin-bottom: 4mm; }
  .row { display: flex; justify-content: space-between; align-items: baseline; gap: 6mm; }
  h3 { font-size: 10.5pt; font-weight: bold; }
  .when { color: #555; white-space: nowrap; }
  .sub { font-style: italic; color: #444; }
  .desc { margin-top: 1mm; }
  .refs { display: grid; grid-template-columns: 1fr 1fr; gap: 4mm 10mm; }
  `;

  return page(v.name, css, body);
}
