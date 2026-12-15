import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";

/**
 * Stands in for Claude, OpenAI, Gemini and Groq in tests: speaks their streaming formats, records what
 * the app sent, and answers by script. Nothing here talks to the internet or costs money.
 */
export type Sent = { path: string; headers: IncomingMessage["headers"]; body: any };

type Reply =
  /** `takenOver`: the model declined, and this one answers instead, or goes on in the middle. */
  | { text: string; ending?: string; takenOver?: { by: string; at: "start" | "middle" } }
  | { tool: { name: string; input: object } }
  | { status: number; error: object };

export type Script = (sent: Sent) => Reply;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const pieces = (text: string) => text.match(/[\s\S]{1,24}/g) ?? [];

export class FakeAi {
  readonly sent: Sent[] = [];
  /** How long to wait between pieces of an answer. */
  pause = 0;
  /** Set when the app hung up before the answer was complete. */
  hungUp = false;
  script: Script = () => ({ text: "The value is dropped when its owner goes out of scope [p. 1]." });
  private server = createServer((request, response) => void this.handle(request, response));

  async start(port = 0): Promise<string> {
    await new Promise<void>((resolve) => this.server.listen(port, "127.0.0.1", resolve));
    return `http://127.0.0.1:${(this.server.address() as AddressInfo).port}`;
  }

  stop(): Promise<void> {
    this.server.closeAllConnections();
    return new Promise((resolve) => this.server.close(() => resolve()));
  }

  get last(): Sent {
    return this.sent.at(-1)!;
  }

  private async handle(request: IncomingMessage, response: ServerResponse) {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(chunk as Buffer);
    const sent = { path: request.url ?? "", headers: request.headers, body: JSON.parse(Buffer.concat(chunks).toString() || "{}") };
    this.sent.push(sent);
    response.on("close", () => {
      if (!response.writableFinished) this.hungUp = true;
    });

    const reply = this.script(sent);
    if ("status" in reply) {
      response.writeHead(reply.status, { "content-type": "application/json" });
      response.end(JSON.stringify(reply.error));
    } else if (sent.path.includes("/messages")) {
      await this.claude(sent, reply, response);
    } else if (sent.path.includes("/responses")) {
      await this.openai(reply, response);
    } else if (sent.path.includes("/chat/completions")) {
      await this.groq(sent, reply, response);
    } else {
      await this.gemini(reply, response);
    }
  }

  private async stream(response: ServerResponse, events: object[], named: boolean) {
    response.writeHead(200, { "content-type": "text/event-stream" });
    for (const event of events) {
      if (response.destroyed) return;
      if (named) response.write(`event: ${(event as { type: string }).type}\n`);
      response.write(`data: ${JSON.stringify(event)}\n\n`);
      if (this.pause) await wait(this.pause);
    }
    response.end();
  }

  private async claude(sent: Sent, reply: Exclude<Reply, { status: number }>, response: ServerResponse) {
    const usage = { input_tokens: 1000, cache_read_input_tokens: 5000, cache_creation_input_tokens: 200, output_tokens: 80 };
    const ending = "tool" in reply ? "tool_use" : (reply.ending ?? "end_turn");
    const content =
      "tool" in reply
        ? [{ type: "tool_use", id: `toolu_${this.sent.length}`, name: reply.tool.name, input: reply.tool.input }]
        : [{ type: "text", text: reply.text }];
    const message = { id: "msg_1", type: "message", role: "assistant", model: sent.body.model, stop_sequence: null, usage };
    if (!sent.body.stream) {
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify({ ...message, content, stop_reason: ending }));
      return;
    }
    const block = (index: number, start: object, deltas: object[] = []) => [
      { type: "content_block_start", index, content_block: start },
      ...deltas.map((delta) => ({ type: "content_block_delta", index, delta })),
      { type: "content_block_stop", index },
    ];
    const write = (index: number, text: string) => block(index, { type: "text", text: "" }, pieces(text).map((piece) => ({ type: "text_delta", text: piece })));
    let blocks: object[];
    if ("tool" in reply) {
      blocks = block(0, { ...content[0], input: {} }, [{ type: "input_json_delta", partial_json: JSON.stringify(reply.tool.input) }]);
    } else if (reply.takenOver) {
      const { by, at } = reply.takenOver;
      const switched = { type: "fallback", from: { model: sent.body.model }, to: { model: by } };
      const half = Math.floor(reply.text.length / 2);
      if (at === "start") message.model = by;
      blocks = at === "start" ? [...block(0, switched), ...write(1, reply.text)] : [...write(0, reply.text.slice(0, half)), ...block(1, switched), ...write(2, reply.text.slice(half))];
    } else {
      blocks = write(0, reply.text);
    }
    await this.stream(
      response,
      [
        { type: "message_start", message: { ...message, content: [], stop_reason: null, usage: { ...usage, output_tokens: 1 } } },
        ...blocks,
        { type: "message_delta", delta: { stop_reason: ending, stop_sequence: null }, usage: { output_tokens: usage.output_tokens } },
        { type: "message_stop" },
      ],
      true,
    );
  }

  private async openai(reply: Exclude<Reply, { status: number }>, response: ServerResponse) {
    const usage = { input_tokens: 1000, input_tokens_details: { cached_tokens: 400 }, output_tokens: 50, output_tokens_details: { reasoning_tokens: 10 } };
    const base = { id: "resp_1", object: "response", created_at: 1, model: "fake", status: "completed" };
    const item =
      "tool" in reply
        ? { type: "function_call", id: "fc_1", call_id: "call_1", name: reply.tool.name, arguments: JSON.stringify(reply.tool.input), status: "completed" }
        : { type: "message", id: "item_1", role: "assistant", status: "completed", content: [{ type: "output_text", text: reply.text, annotations: [] }] };
    const deltas =
      "tool" in reply
        ? [{ type: "response.function_call_arguments.delta", item_id: "fc_1", output_index: 0, delta: JSON.stringify(reply.tool.input) }]
        : pieces(reply.text).map((delta) => ({ type: "response.output_text.delta", item_id: "item_1", output_index: 0, content_index: 0, delta }));
    const opening = "tool" in reply ? { ...item, arguments: "", status: "in_progress" } : { ...item, content: [], status: "in_progress" };
    await this.stream(
      response,
      [
        { type: "response.created", response: { ...base, status: "in_progress" } },
        { type: "response.output_item.added", output_index: 0, item: opening },
        ...deltas,
        { type: "response.output_item.done", output_index: 0, item },
        { type: "response.completed", response: { ...base, output: [item], usage } },
      ],
      true,
    );
  }

  private async groq(sent: Sent, reply: Exclude<Reply, { status: number }>, response: ServerResponse) {
    const usage = { prompt_tokens: 1000, prompt_tokens_details: { cached_tokens: 400 }, completion_tokens: 50, total_tokens: 1050 };
    const base = { id: "chatcmpl_1", created: 1, model: sent.body.model };
    const message =
      "tool" in reply
        ? { role: "assistant", content: null, tool_calls: [{ index: 0, id: "call_1", type: "function", function: { name: reply.tool.name, arguments: JSON.stringify(reply.tool.input) } }] }
        : { role: "assistant", content: reply.text };
    const ending = "tool" in reply ? "tool_calls" : (reply.ending ?? "stop");
    if (!sent.body.stream) {
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify({ ...base, object: "chat.completion", choices: [{ index: 0, message, finish_reason: ending }], usage }));
      return;
    }
    const chunk = (delta: object, finish_reason: string | null = null, more: object = {}) => ({
      ...base,
      object: "chat.completion.chunk",
      choices: [{ index: 0, delta, finish_reason }],
      ...more,
    });
    const deltas = "tool" in reply ? [chunk(message)] : pieces(reply.text).map((content) => chunk({ content }));
    await this.stream(response, [chunk({ role: "assistant", content: "" }), ...deltas, chunk({}, ending, { x_groq: { id: "req_1", usage } })], false);
  }

  private async gemini(reply: Exclude<Reply, { status: number }>, response: ServerResponse) {
    const usageMetadata = { promptTokenCount: 1000, cachedContentTokenCount: 300, candidatesTokenCount: 40, totalTokenCount: 1040 };
    const part = (value: object, finishReason?: string) => ({
      candidates: [{ content: { role: "model", parts: [value] }, index: 0, ...(finishReason ? { finishReason } : {}) }],
      usageMetadata,
    });
    const events =
      "tool" in reply
        ? [part({ functionCall: { name: reply.tool.name, args: reply.tool.input } }, "STOP")]
        : [...pieces(reply.text).map((text) => part({ text })), part({ text: "" }, "STOP")];
    await this.stream(response, events, false);
  }
}
