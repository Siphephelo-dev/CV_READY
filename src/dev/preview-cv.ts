// Writes every CV template, filled with sample data, to preview/ so you can open them in a browser.
//   npm run preview:cv
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { CvDraft } from "../bot/types.js";
import { CV_TEMPLATES, renderCv } from "../cv/index.js";

const WA_ID = "27721234567";

/** A full CV: matric, a course, two jobs, skills and references. */
const full: CvDraft = {
  details: { firstName: "Thabo", surname: "Mokoena", area: "Soweto, Gauteng", email: "thabo.mokoena@example.com" },
  education: {
    matric: "completed",
    school: "Morris Isaacson High School",
    year: 2021,
    extras: [
      { name: "First Aid Level 1", year: 2023 },
      { name: "Introduction to Computers (Excel, Word)", year: 2024 },
    ],
  },
  experience: [
    {
      title: "Car Wash Attendant",
      place: "Maponya Mall, Soweto",
      dates: "2023 - 2025",
      description: "Washed and valeted up to 30 cars a day. Took cash and card payments and balanced the till at closing.",
    },
    {
      title: "Packer (Holiday Job)",
      place: "Shoprite, Pimville",
      dates: "Dec 2022 - Jan 2023",
      description: "Packed shelves, helped customers find products and kept the store neat during the festive season.",
    },
  ],
  skills: ["Customer service", "Cash handling", "Teamwork", "Time management", "Microsoft Excel", "isiZulu", "English"],
  references: [
    { name: "Sipho Dlamini", phone: "+27825551234", relationship: "Former manager, Maponya Mall Car Wash" },
    { name: "Nomsa Khumalo", phone: "+27731112222", relationship: "Supervisor, Shoprite Pimville" },
  ],
  referencesOnRequest: false,
};

/** A first-time job seeker: no matric, no work experience, references on request. */
const starter: CvDraft = {
  details: { firstName: "Lerato", surname: "Nkosi", area: "Mbombela, Mpumalanga", email: null },
  education: { matric: "not_completed", highestGrade: "11", extras: [] },
  experience: [],
  skills: ["Reliable", "Quick learner", "Sepedi", "English"],
  references: [],
  referencesOnRequest: true,
};

const outDir = path.resolve("preview");
mkdirSync(outDir, { recursive: true });
const links: string[] = [];
for (const t of CV_TEMPLATES) {
  for (const [label, draft] of [["full", full], ["starter", starter]] as const) {
    const file = `${t.id}-${label}.html`;
    writeFileSync(path.join(outDir, file), renderCv(t.id, draft, WA_ID));
    links.push(`<li><a href="${file}">${t.title}, ${label}</a>: ${t.description}</li>`);
  }
}
writeFileSync(path.join(outDir, "index.html"), `<!doctype html><meta charset="utf-8"><title>CV templates</title><h1>CV templates</h1><ul>${links.join("")}</ul>`);
console.log(`Wrote ${links.length} previews. Open ${path.join(outDir, "index.html")}`);
