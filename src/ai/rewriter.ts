import Anthropic from "@anthropic-ai/sdk";
import { REWRITE_EXPERIENCE_SYSTEM, rewriteExperienceUserMessage } from "./prompts.js";

export interface ExperienceInput {
  title: string;
  place: string;
  dates: string;
  description: string;
}

/**
 * Anything that can polish CV text: Claude Haiku in production, a fake in tests, a no-op when no API key is set.
 * Implementations must never throw for "the AI didn't work": return null and the bot carries on with the user's own words.
 */
export interface CvRewriter {
  /** Returns 1–4 CV bullets in English, or null if the AI is unavailable or its answer was unusable. */
  rewriteExperience(job: ExperienceInput, languageHint?: string): Promise<string[] | null>;
}

export const MAX_BULLETS = 4;
export const MAX_BULLET_LENGTH = 140;

/** Pulls a JSON array of strings out of the model's reply. Tolerates text around the array. */
export function parseBullets(text: string): string[] | null {
  const start = text.indexOf("[");
  const end = text.lastIndexOf("]");
  if (start === -1 || end <= start) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(text.slice(start, end + 1));
  } catch {
    return null;
  }
  if (!Array.isArray(parsed)) return null;
  const bullets = parsed
    .filter((b): b is string => typeof b === "string")
    .map((b) => b.replace(/^[\s•\-*]+/, "").replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .map((b) => (b.length <= MAX_BULLET_LENGTH ? b : b.slice(0, MAX_BULLET_LENGTH - 1).trimEnd() + "…"));
  return bullets.length ? bullets.slice(0, MAX_BULLETS) : null;
}

export interface HaikuRewriterOptions {
  apiKey: string;
  model: string;
  /**
   * Per-request timeout. The engine calls the AI while holding the user's Redis lock (15 s),
   * so timeout × (retries + 1) must stay well under that.
   */
  timeoutMs?: number;
  maxRetries?: number;
  log?: { error(obj: object, msg?: string): void };
  /** For tests: inject a pre-built client. */
  client?: Pick<Anthropic, "messages">;
}

export class HaikuRewriter implements CvRewriter {
  private readonly client: Pick<Anthropic, "messages">;

  constructor(private readonly opts: HaikuRewriterOptions) {
    this.client =
      opts.client ??
      new Anthropic({ apiKey: opts.apiKey, timeout: opts.timeoutMs ?? 5_000, maxRetries: opts.maxRetries ?? 1 });
  }

  async rewriteExperience(job: ExperienceInput, languageHint?: string): Promise<string[] | null> {
    try {
      const res = await this.client.messages.create({
        model: this.opts.model,
        max_tokens: 400,
        system: REWRITE_EXPERIENCE_SYSTEM,
        // Only the job itself goes to the model: no name, phone number, email or references (POPIA: minimum data).
        messages: [{ role: "user", content: rewriteExperienceUserMessage(job, languageHint) }],
      });
      const text = res.content.map((b) => (b.type === "text" ? b.text : "")).join("");
      const bullets = parseBullets(text);
      if (!bullets) this.opts.log?.error({ text: text.slice(0, 300) }, "AI reply was not a usable bullet list");
      return bullets;
    } catch (err) {
      this.opts.log?.error({ err }, "AI rewrite request failed");
      return null;
    }
  }
}

/** Used when no API key is configured: the bot keeps the user's own words and skips the confirm step. */
export class NoopRewriter implements CvRewriter {
  async rewriteExperience(): Promise<null> {
    return null;
  }
}
