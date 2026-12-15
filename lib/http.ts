import type { z } from "zod";
import { UserError } from "./errors.ts";

/** Reads a JSON request and checks its shape, so a route only ever sees what it expects. */
export async function readJson<Schema extends z.ZodType>(request: Request, schema: Schema): Promise<z.infer<Schema>> {
  const body = await request.json().catch(() => {
    throw new UserError("The request could not be read.");
  });
  const result = schema.safeParse(body);
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new UserError(`The request is not valid: ${issue?.path.join(".") || "body"}: ${issue?.message}`);
  }
  return result.data;
}
