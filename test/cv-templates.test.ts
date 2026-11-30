import { describe, expect, it } from "vitest";
import { emptyDraft, type CvDraft } from "../src/bot/types.js";
import { CV_TEMPLATES, DEFAULT_TEMPLATE_ID, isTemplateId, renderCv } from "../src/cv/index.js";
import { buildView, esc, formatPhone } from "../src/cv/view.js";

const WA_ID = "27721234567";

function sample(): CvDraft {
  const d = emptyDraft();
  d.details = { firstName: "Thabo", surname: "Mokoena", area: "Soweto", email: "thabo@example.com" };
  d.education = { matric: "completed", school: "Morris Isaacson High", year: 2021, extras: [{ name: "First Aid Level 1", year: 2023 }] };
  d.experience = [{ title: "Car wash attendant", place: "Maponya Mall", dates: "2023 - 2025", description: "Washed cars\nTook cash" }];
  d.skills = ["Teamwork", "Cash handling"];
  d.references = [{ name: "Sipho Dlamini", phone: "+27825551234", relationship: "Former manager" }];
  return d;
}

describe("CV templates", () => {
  it("offers at least four templates with unique ids that fit a WhatsApp list", () => {
    expect(CV_TEMPLATES.length).toBeGreaterThanOrEqual(4);
    expect(new Set(CV_TEMPLATES.map((t) => t.id)).size).toBe(CV_TEMPLATES.length);
    for (const t of CV_TEMPLATES) {
      expect(t.title.length).toBeLessThanOrEqual(24);
      expect(t.description.length).toBeLessThanOrEqual(72);
    }
    expect(isTemplateId(DEFAULT_TEMPLATE_ID)).toBe(true);
  });

  for (const t of CV_TEMPLATES) {
    describe(t.id, () => {
      it("renders every part of a full CV", () => {
        const html = renderCv(t.id, sample(), WA_ID);
        expect(html).toMatch(/^<!doctype html>/);
        for (const text of [
          "Thabo Mokoena", "+27 72 123 4567", "thabo@example.com", "Soweto",
          "Morris Isaacson High", "2021", "First Aid Level 1",
          "Car wash attendant", "Maponya Mall", "Washed cars<br>Took cash",
          "Teamwork", "Sipho Dlamini", "+27 82 555 1234", "Former manager",
        ]) expect(html).toContain(text);
      });

      it("handles a first-time job seeker (no matric, no jobs, references on request)", () => {
        const d = emptyDraft();
        d.details = { firstName: "Lerato", surname: "Nkosi", area: "Mbombela", email: null };
        d.education = { matric: "not_completed", highestGrade: "11", extras: [] };
        d.referencesOnRequest = true;
        const html = renderCv(t.id, d, WA_ID);
        expect(html).toContain("Highest grade passed: Grade 11");
        expect(html).toContain("Available on request.");
        expect(html).not.toMatch(/Experience</);
        expect(html).not.toContain("undefined");
        expect(html).not.toContain("null");
      });

      it("escapes anything the user typed", () => {
        const d = sample();
        d.details.firstName = `<script>alert("x")</script>`;
        d.experience[0]!.description = `<img src=x onerror=alert(1)>`;
        const html = renderCv(t.id, d, WA_ID);
        expect(html).not.toContain("<script>alert");
        expect(html).not.toContain("<img");
        expect(html).toContain("&lt;script&gt;");
      });
    });
  }

  it("falls back to the default template for an unknown id", () => {
    expect(renderCv("no-such-template", sample(), WA_ID)).toBe(renderCv(DEFAULT_TEMPLATE_ID, sample(), WA_ID));
  });
});

describe("CV view helpers", () => {
  it("formats South African numbers and leaves others as +digits", () => {
    expect(formatPhone("27721234567")).toBe("+27 72 123 4567");
    expect(formatPhone("+27825551234")).toBe("+27 82 555 1234");
    expect(formatPhone("447911123456")).toBe("+447911123456");
  });

  it("escapes HTML special characters", () => {
    expect(esc(`<a href="x">Tom & 'Jerry'</a>`)).toBe("&lt;a href=&quot;x&quot;&gt;Tom &amp; &#39;Jerry&#39;&lt;/a&gt;");
  });

  it("labels matric that is still in progress", () => {
    const d = sample();
    d.education.matric = "studying";
    expect(buildView(d, WA_ID).education[0]!.title).toBe("Matric (currently studying)");
  });
});
