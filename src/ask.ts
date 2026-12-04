import { JudgeError, RETRYABLE_JUDGE_CODES, toJudgeError } from "@dcwt/drift";
import type { Judge, JudgeRequest, JudgeVerdict } from "@dcwt/drift";

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * One judge call, retried once on a transient provider error. Anything
 * else — or a second failure — throws for the caller to turn into a skip.
 * Shared by docs-drift and review-gate; run.ts keeps its own worker copy.
 */
export async function askWithRetry(
  judge: Judge,
  request: JudgeRequest,
): Promise<JudgeVerdict> {
  try {
    return await judge.judge(request);
  } catch (err) {
    if (!(err instanceof JudgeError) || !RETRYABLE_JUDGE_CODES.has(err.code)) throw err;
    await delay(err.retryAfterMs ?? 1000);
    return judge.judge(request);
  }
}

export function skipReason(err: unknown): string {
  const e = toJudgeError(err);
  return `${e.code}: ${e.message}`;
}
