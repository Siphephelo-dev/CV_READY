import { describe, expect, it } from "vitest";
import { HaikuRewriter, parseBullets } from "../src/ai/rewriter.js";
import { step } from "../src/bot/machine.js";
import { newSession } from "../src/bot/types.js";
import { completeFlow, FakeRewriter, harness, WA_ID } from "./helpers.js";

/** Runs the flow up to the point where the first job's description is asked for. */
async function upToDescription(h: ReturnType<typeof harness>, lang = "lang:en") {
  await h.text("Hi");
  await h.pick(lang);
  await h.tap("consent:yes");
  for (const t of ["Thabo", "Mokoena", "Soweto"]) await h.text(t);
  await h.tap("email:skip");
  await h.tap("matric:completed");
  await h.text("Morris Isaacson High");
  await h.text("2021");
  await h.tap("more:done");
  await h.tap("exp:yes");
  await h.text("Car wash attendant");
  await h.text("Maponya Mall, Soweto");
  await h.text("2023 - 2025");
}

describe("AI rewrite of work experience", () => {
  it("shows the polished bullets in the same turn and waits for a choice", async () => {
    const ai = new FakeRewriter();
    const h = harness({ ai });
    await upToDescription(h);
    const replies = await h.text("I washed cars and took cash from customers");

    expect(replies).toHaveLength(1);
    expect(replies[0]?.type).toBe("buttons");
    expect(replies[0]?.body).toContain("• Washed and dried customers' cars");
    expect(await h.state()).toBe("EXP_CONFIRM");
    expect(ai.calls).toHaveLength(1);
    expect(ai.calls[0]?.job).toEqual({
      title: "Car wash attendant",
      place: "Maponya Mall, Soweto",
      dates: "2023 - 2025",
      description: "I washed cars and took cash from customers",
    });
  });

  it("sends only job details to the AI: no name, phone, email or references", async () => {
    const ai = new FakeRewriter();
    const h = harness({ ai });
    await upToDescription(h);
    await h.text("I washed cars");
    const sentToAi = JSON.stringify(ai.calls);
    expect(sentToAi).not.toContain("Thabo");
    expect(sentToAi).not.toContain("Mokoena");
    expect(sentToAi).not.toContain(WA_ID);
  });

  it("'Looks good' saves the polished version, and the review shows it", async () => {
    const h = harness({ ai: new FakeRewriter() });
    await upToDescription(h);
    await h.text("I washed cars and took cash from customers");
    await h.tap("polish:yes");
    expect(await h.state()).toBe("EXP_MORE");
    await h.tap("more:done");

    const stored = await h.repo.load(WA_ID);
    expect(stored?.draft.experience[0]).toMatchObject({
      description: "I washed cars and took cash from customers",
      descriptionPolished: "Washed and dried customers' cars\nHandled cash payments",
    });

    await h.text("Customer service");
    await h.tap("ref:on_request");
    expect(h.last().body).toContain("– Washed and dried customers' cars");
  });

  it("'Keep my words' keeps the original only", async () => {
    const h = harness({ ai: new FakeRewriter() });
    await upToDescription(h);
    await h.text("I washed cars");
    await h.tap("polish:keep");
    await h.tap("more:done");
    expect((await h.repo.load(WA_ID))?.draft.experience[0]?.descriptionPolished).toBeNull();
  });

  it("'Change it' re-asks only the description and runs the AI again", async () => {
    const ai = new FakeRewriter();
    const h = harness({ ai });
    await upToDescription(h);
    await h.text("I washed cars");
    const replies = await h.tap("polish:edit");
    expect(replies[0]?.body).toMatch(/Tell me again/);
    expect(await h.state()).toBe("EXP_DESCRIPTION");

    await h.text("I washed cars, cleaned inside, and trained 2 new staff");
    expect(await h.state()).toBe("EXP_CONFIRM");
    expect(ai.calls).toHaveLength(2);
    expect(ai.calls[1]?.job).toMatchObject({
      title: "Car wash attendant",
      place: "Maponya Mall, Soweto",
      description: "I washed cars, cleaned inside, and trained 2 new staff",
    });
    const session = await h.sessions.get(WA_ID);
    expect(session?.draft.experience).toHaveLength(1); // replaced, not duplicated
  });

  it("accepts typed answers that match the buttons (isiZulu too)", async () => {
    const h = harness({ ai: new FakeRewriter() });
    await upToDescription(h, "lang:zu");
    const [suggestion] = await h.text("bengigeza izimoto");
    expect(suggestion?.body).toContain("ku-CV yakho");
    await h.text("kuhle");
    expect(await h.state()).toBe("EXP_MORE");
  });

  it("passes the user's chosen language to the AI as a hint", async () => {
    const ai = new FakeRewriter();
    const h = harness({ ai });
    await upToDescription(h, "lang:zu");
    await h.text("bengigeza izimoto");
    expect(ai.calls[0]?.languageHint).toBe("zu");
  });

  it("if the AI gives nothing, the flow carries on exactly as without AI", async () => {
    const h = harness({ ai: new FakeRewriter(null) });
    await upToDescription(h);
    const replies = await h.text("I washed cars");
    expect(await h.state()).toBe("EXP_MORE");
    expect(replies.at(-1)?.body).toMatch(/Saved ✅/);
  });

  it("if the AI throws, the user is not stuck", async () => {
    const h = harness({ ai: new FakeRewriter(new Error("network down")) });
    await upToDescription(h);
    await h.text("I washed cars");
    expect(await h.state()).toBe("EXP_MORE");
  });

  it("the whole flow still works with no AI configured", async () => {
    const h = harness();
    await completeFlow(h);
    expect(await h.state()).toBe("REVIEW");
  });

  it("confirming the 5th job finishes the section", async () => {
    const h = harness({ ai: new FakeRewriter() });
    await upToDescription(h);
    for (let i = 1; i <= 5; i++) {
      if (i > 1) {
        await h.tap("more:add");
        await h.text(`Job ${i}`);
        await h.text("Somewhere");
        await h.text("2024");
      }
      await h.text(`Did things ${i}`);
      await h.tap("polish:yes");
    }
    expect(await h.state()).toBe("SKILLS");
    expect((await h.repo.load(WA_ID))?.draft.experience).toHaveLength(5);
  });

  it("HELP while confirming shows the suggestion again", async () => {
    const h = harness({ ai: new FakeRewriter() });
    await upToDescription(h);
    await h.text("I washed cars");
    const replies = await h.text("help");
    expect(replies.at(-1)?.body).toContain("• Handled cash payments");
    expect(await h.state()).toBe("EXP_CONFIRM");
  });

  it("EDIT → Work experience asks the AI again for the new answers", async () => {
    const ai = new FakeRewriter();
    const h = harness({ ai });
    await upToDescription(h);
    await h.text("I washed cars");
    await h.tap("polish:yes");
    await h.tap("more:done");
    await h.text("Customer service");
    await h.tap("ref:on_request");
    expect(await h.state()).toBe("REVIEW");

    await h.text("EDIT");
    await h.pick("edit:experience");
    await h.tap("exp:yes");
    await h.text("Shelf packer");
    await h.text("Spar, Umlazi");
    await h.text("2025 - now");
    await h.text("bengi-pack-a ama-shelves");
    expect(await h.state()).toBe("EXP_CONFIRM");
    expect(ai.calls).toHaveLength(2);
    await h.tap("polish:yes");
    await h.tap("more:done");
    expect(await h.state()).toBe("REVIEW");

    const exp = (await h.repo.load(WA_ID))?.draft.experience;
    expect(exp).toHaveLength(1);
    expect(exp?.[0]).toMatchObject({ title: "Shelf packer", descriptionPolished: expect.any(String) });
  });

  it("drops an AI result that arrives when the conversation has moved on", () => {
    const s = { ...newSession(WA_ID), state: "SKILLS" as const };
    const res = step(s, WA_ID, { kind: "ai_rewrite", index: 0, bullets: ["x"] });
    expect(res.replies).toEqual([]);
    expect(res.session).toEqual(s);
  });
});

describe("parseBullets", () => {
  it("reads a clean JSON array", () => {
    expect(parseBullets('["Served customers", "Kept the shop clean"]')).toEqual(["Served customers", "Kept the shop clean"]);
  });
  it("tolerates text and code fences around the array, and strips bullet marks", () => {
    expect(parseBullets('Here you go:\n```json\n["• Served customers", "- Packed shelves"]\n```')).toEqual([
      "Served customers",
      "Packed shelves",
    ]);
  });
  it("keeps at most 4 bullets and shortens very long ones", () => {
    const out = parseBullets(JSON.stringify(["a", "b", "c", "d", "e"]))!;
    expect(out).toHaveLength(4);
    const long = parseBullets(JSON.stringify(["x".repeat(500)]))![0]!;
    expect(long.length).toBeLessThanOrEqual(140);
  });
  it("returns null for junk, empty arrays and non-strings", () => {
    expect(parseBullets("Sorry, I can't help with that")).toBeNull();
    expect(parseBullets("[]")).toBeNull();
    expect(parseBullets("[1, 2]")).toBeNull();
    expect(parseBullets("[broken")).toBeNull();
  });
});

describe("HaikuRewriter", () => {
  const job = { title: "Shelf packer", place: "Spar, Umlazi", dates: "2024 - now", description: "bengi-pack-a ama-shelves" };

  function fakeClient(reply: () => Promise<unknown>) {
    const requests: any[] = [];
    const client = {
      messages: {
        create: (req: any) => {
          requests.push(req);
          return reply();
        },
      },
    } as any;
    return { client, requests };
  }

  it("sends the job to the configured model and returns the bullets", async () => {
    const { client, requests } = fakeClient(async () => ({
      content: [{ type: "text", text: '["Packed shelves and kept stock tidy"]' }],
    }));
    const ai = new HaikuRewriter({ apiKey: "test", model: "claude-haiku-5-5", client });
    expect(await ai.rewriteExperience(job, "zu")).toEqual(["Packed shelves and kept stock tidy"]);
    expect(requests[0].model).toBe("claude-haiku-5-5");
    expect(requests[0].system).toMatch(/JSON array/);
    expect(JSON.parse(requests[0].messages[0].content)).toEqual({ language_hint: "zu", job });
  });

  it("returns null (never throws) when the API fails or replies with junk", async () => {
    const errors: unknown[] = [];
    const log = { error: (o: object) => errors.push(o) };
    const failing = new HaikuRewriter({ apiKey: "t", model: "m", log, client: fakeClient(async () => { throw new Error("529 overloaded"); }).client });
    expect(await failing.rewriteExperience(job)).toBeNull();
    const junk = new HaikuRewriter({ apiKey: "t", model: "m", log, client: fakeClient(async () => ({ content: [{ type: "text", text: "Hello!" }] })).client });
    expect(await junk.rewriteExperience(job)).toBeNull();
    expect(errors).toHaveLength(2);
  });
});
