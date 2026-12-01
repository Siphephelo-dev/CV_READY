import type { InboundMessage } from "../whatsapp/parse.js";
import type { MessageSender } from "../whatsapp/client.js";
import type { SessionStore } from "../store/session-store.js";
import type { CvRepository } from "../store/cv-repository.js";
import { NoopRewriter, type CvRewriter } from "../ai/rewriter.js";
import { step } from "./machine.js";
import type { Effect, Outgoing, Session, StepResult } from "./types.js";

export interface Logger {
  info(obj: object, msg?: string): void;
  error(obj: object, msg?: string): void;
}

export interface EngineDeps {
  sessions: SessionStore;
  repo: CvRepository;
  sender: MessageSender;
  consentVersion: string;
  /** AI used to polish CV text. Defaults to no AI (the user's own words are kept). */
  ai?: CvRewriter;
  log?: Logger;
}

/** Safety net: one AI round per message is all the flow needs; never loop more than this. */
const MAX_AI_ROUNDS = 2;

/**
 * Glue between WhatsApp, the pure state machine and storage. For each inbound message:
 *   1. drop duplicates (Meta retries webhooks)
 *   2. lock the user so their messages are handled one at a time, in order
 *   3. load the session (Redis → else rebuild from Supabase → else new)
 *   4. run the state machine
 *   5. if it asked for AI work, call the model and run the state machine again with the result
 *   6. apply side effects (database writes)        ← before replying, so we never confirm unsaved data
 *   7. save/delete the session, then send replies
 */
export class Engine {
  constructor(private readonly deps: EngineDeps) {}

  async handle(msg: InboundMessage): Promise<void> {
    const { sessions, sender, log } = this.deps;
    if (!(await sessions.markSeen(msg.id))) {
      log?.info({ id: msg.id }, "duplicate message ignored");
      return;
    }

    await sessions.withLock(msg.from, async () => {
      // Blue ticks straight away, so the user knows we got it while the AI is thinking.
      await sender.markRead(msg.id).catch((err) => log?.error({ err }, "markRead failed"));

      const session = await this.loadSession(msg.from);
      let result = step(session, msg.from, msg.input);
      const replies: Outgoing[] = [...result.replies];

      for (let round = 0; round < MAX_AI_ROUNDS; round++) {
        const ai = result.effects.find((e): e is Extract<Effect, { type: "rewriteExperience" }> => e.type === "rewriteExperience");
        if (!ai || !result.session) break;
        // Save anything that came before the AI request, then ask the model and step again with its answer.
        await this.applyEffects({ ...result, effects: result.effects.filter((e) => e !== ai) });
        const bullets = await this.rewrite(result.session, ai.index);
        result = step(result.session, msg.from, { kind: "ai_rewrite", index: ai.index, bullets });
        replies.push(...result.replies);
      }
      await this.applyEffects(result);

      if (result.session) await sessions.save(result.session);
      else await sessions.delete(msg.from);

      for (const reply of replies) await sender.send(msg.from, reply);
    });
  }

  /** Calls the AI for one job. Any failure means "no suggestion": the conversation must never get stuck on the AI. */
  private async rewrite(session: Session, index: number): Promise<string[] | null> {
    const job = session.draft.experience[index];
    if (!job) return null;
    const ai = this.deps.ai ?? new NoopRewriter();
    const started = Date.now();
    const bullets = await ai
      .rewriteExperience(
        { title: job.title, place: job.place, dates: job.dates, description: job.description },
        session.preferredLanguage ?? session.lang,
      )
      .catch((err) => {
        this.deps.log?.error({ err }, "AI rewrite failed");
        return null;
      });
    this.deps.log?.info({ ms: Date.now() - started, ok: Boolean(bullets) }, "AI rewrite");
    return bullets;
  }

  /** Redis is a cache of the conversation. If it's gone, rebuild from the durable copy. */
  private async loadSession(waId: string): Promise<Session | null> {
    const cached = await this.deps.sessions.get(waId);
    if (cached) return cached;
    const stored = await this.deps.repo.load(waId);
    if (!stored) return null;
    return {
      waId,
      userId: stored.userId,
      preferredLanguage: stored.preferredLanguage ?? undefined,
      lang: stored.uiLanguage,
      // If they never finished, the simplest safe option is to show the review screen; EDIT takes them anywhere.
      state: "REVIEW",
      draft: stored.draft,
      scratch: {},
      editing: false,
    };
  }

  private async applyEffects(result: StepResult): Promise<void> {
    const { repo, consentVersion } = this.deps;
    const s = result.session;
    for (const effect of result.effects) {
      switch (effect.type) {
        case "consent":
          if (s) s.userId = await repo.recordConsent(s.waId, s.preferredLanguage, s.lang, consentVersion);
          break;
        case "saveLanguage":
          if (s?.userId) await repo.saveLanguage(s.userId, s.preferredLanguage, s.lang);
          break;
        case "saveSection":
          if (s?.userId) await repo.saveSection(s.userId, effect.section, s.draft);
          break;
        case "completed":
          if (s?.userId) await repo.markCompleted(s.userId);
          break;
        case "deleteUser":
          await repo.deleteUser(effect.waId);
          break;
        case "rewriteExperience":
          break; // handled in handle(), before effects are applied
      }
    }
  }
}
