import type { LanguageModelUsage } from "ai";
import { all, run } from "../db.ts";
import { costOf, type ChosenModel, type Tokens } from "./models.ts";

export type Spent = { tokens: Tokens; cost: number | null };

/** Notes down what an answer used, so the Settings page can show the month's total. */
export function recordUsage(chosen: ChosenModel, purpose: "chat" | "test", usage: LanguageModelUsage): Spent {
  const tokens: Tokens = {
    input: usage.inputTokens ?? 0,
    cached: usage.inputTokenDetails?.cacheReadTokens ?? 0,
    cacheWrite: usage.inputTokenDetails?.cacheWriteTokens ?? 0,
    output: usage.outputTokens ?? 0,
  };
  const cost = costOf(chosen, tokens);
  run(
    "INSERT INTO usage (created_at, model, purpose, input_tokens, cached_tokens, output_tokens, cost) VALUES (?, ?, ?, ?, ?, ?, ?)",
    Date.now(),
    `${chosen.provider}:${chosen.id}`,
    purpose,
    tokens.input,
    tokens.cached,
    tokens.output,
    cost,
  );
  return { tokens, cost };
}

export type MonthlyUsage = { model: string; requests: number; tokens: number; cost: number | null };

export function usageThisMonth(now = new Date()): MonthlyUsage[] {
  return all<MonthlyUsage>(
    `SELECT model, count(*) AS requests, sum(input_tokens + output_tokens) AS tokens, sum(cost) AS cost
     FROM usage WHERE created_at >= ? GROUP BY model ORDER BY cost DESC`,
    new Date(now.getFullYear(), now.getMonth(), 1).getTime(),
  );
}
