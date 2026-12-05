import { describe, expect, it } from "vitest";
import {
  analyzeWithUserModel,
  chatgptRedirectAllowed,
  exchangeChatGPTCode,
  exchangeOpenRouterCode,
  listUserModels,
  ModelAccessError,
  parseModelJson,
  readResponsesStream,
  validCredential,
  verifyUserModel,
  VERIFICATION_COMMENTS,
} from "../backend/intelligence/accounts";
import { createSampleWorkspace } from "@gaplens/core";

const comments = () =>
  createSampleWorkspace()
    .signals.slice(0, 3)
    .map((s) => ({ ...s, provenance: "manual" as const }));
const recommendation = (ids: string[]) =>
  JSON.stringify({
    recommendations: [
      { title: "Publish the starter files", rationale: "Three viewers ask for files.", next_step: "Film a 3-minute setup video.", evidence_ids: ids },
    ],
  });
type Call = { url: string; init: RequestInit };
function recorder(reply: (call: Call) => Response) {
  const calls: Call[] = [];
  const fetcher = (async (url: string, init: RequestInit) => {
    const call = { url: String(url), init };
    calls.push(call);
    return reply(call);
  }) as unknown as typeof fetch;
  return { calls, fetcher };
}

describe("user AI accounts", () => {
  it("only accepts known providers, well-formed secrets and model ids", () => {
    expect(() => validCredential({ kind: "evil", secret: "sk-1234567890", model: "x" })).toThrow(ModelAccessError);
    expect(() => validCredential({ kind: "openai", secret: "short", model: "gpt" })).toThrow(/malformed/);
    expect(() => validCredential({ kind: "openai", secret: "sk-1234567890", model: "../../etc" })).toThrow(/model/);
    expect(validCredential({ kind: "deepseek", secret: " sk-1234567890 ", model: "deepseek-flash" }).secret).toBe(
      "sk-1234567890",
    );
  });

  it.each([
    ["deepseek", "https://api.deepseek.com/chat/completions"],
    ["openai", "https://api.openai.com/v1/chat/completions"],
    ["gemini", "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions"],
    ["openrouter", "https://openrouter.ai/api/v1/chat/completions"],
  ] as const)("%s calls its fixed endpoint with the user's key and returns cited advice", async (kind, endpoint) => {
    const input = comments();
    const { calls, fetcher } = recorder(() =>
      Response.json({ choices: [{ message: { content: "```json\n" + recommendation([input[0]!.id]) + "\n```" } }] }),
    );
    const out = await analyzeWithUserModel({ kind, secret: "user-key-123456", model: "some-model" }, input, {}, { fetcher });
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe(endpoint);
    expect((calls[0]!.init.headers as Record<string, string>).Authorization).toBe("Bearer user-key-123456");
    expect(out.result.recommendations[0]!.evidence_ids).toEqual([input[0]!.id]);
    expect(out.analyzed_count).toBe(3);
  });

  it("uses the Anthropic Messages API with x-api-key", async () => {
    const input = comments();
    const { calls, fetcher } = recorder(() =>
      Response.json({ content: [{ type: "text", text: recommendation([input[1]!.id]) }] }),
    );
    await analyzeWithUserModel({ kind: "anthropic", secret: "sk-ant-123456", model: "claude-x" }, input, {}, { fetcher });
    expect(calls[0]!.url).toBe("https://api.anthropic.com/v1/messages");
    const headers = calls[0]!.init.headers as Record<string, string>;
    expect(headers["x-api-key"]).toBe("sk-ant-123456");
    expect(headers.Authorization).toBeUndefined();
  });

  it("ChatGPT plan usage uses the streaming Responses API with store:false and no system items", async () => {
    const input = comments();
    const text = recommendation([input[2]!.id]);
    const stream = [
      'data: {"type":"response.output_text.delta","delta":' + JSON.stringify(text.slice(0, 20)) + "}",
      'data: {"type":"response.output_text.delta","delta":' + JSON.stringify(text.slice(20)) + "}",
      "data: [DONE]",
    ].join("\n\n");
    const { calls, fetcher } = recorder(() => new Response(stream, { headers: { "Content-Type": "text/event-stream" } }));
    const out = await analyzeWithUserModel({ kind: "chatgpt", secret: "oauth-access-token", model: "gpt-x" }, input, {}, { fetcher });
    const body = JSON.parse(String(calls[0]!.init.body));
    expect(calls[0]!.url).toBe("https://api.openai.com/v1/responses");
    expect(body).toMatchObject({ store: false, stream: true });
    expect(body.input.every((m: any) => m.role === "user")).toBe(true);
    expect(body.temperature).toBeUndefined();
    expect(out.result.recommendations).toHaveLength(1);
  });

  it("rejects advice that cites comments the model was not given", async () => {
    const { fetcher } = recorder(() => Response.json({ choices: [{ message: { content: recommendation(["invented-id"]) } }] }));
    await expect(
      analyzeWithUserModel({ kind: "deepseek", secret: "sk-1234567890", model: "deepseek-flash" }, comments(), {}, { fetcher }),
    ).rejects.toMatchObject({ reason: "format" });
  });

  it("never sends illustrative comments to a user model", async () => {
    const { calls, fetcher } = recorder(() => Response.json({}));
    const sample = comments().map((s) => ({ ...s, provenance: "sample" as const }));
    await expect(
      analyzeWithUserModel({ kind: "deepseek", secret: "sk-1234567890", model: "deepseek-flash" }, sample, {}, { fetcher }),
    ).rejects.toMatchObject({ reason: "input" });
    expect(calls).toHaveLength(0);
  });

  it.each([
    [401, "auth"],
    [403, "auth"],
    [402, "quota"],
    [429, "quota"],
    [404, "model"],
    [500, "network"],
  ] as const)("classifies HTTP %s as %s so the browser can disable failing options", async (status, reason) => {
    const { fetcher } = recorder(() => new Response("{}", { status }));
    await expect(
      verifyUserModel({ kind: "openai", secret: "sk-1234567890", model: "gpt-x" }, { fetcher }),
    ).rejects.toMatchObject({ reason });
  });

  it("verification passes only when a real reply cites the fixed test comments", async () => {
    const ok = recorder(() =>
      Response.json({ choices: [{ message: { content: recommendation([VERIFICATION_COMMENTS[0]!.id, VERIFICATION_COMMENTS[1]!.id]) } }] }),
    );
    const result = await verifyUserModel({ kind: "deepseek", secret: "sk-1234567890", model: "deepseek-flash" }, { fetcher: ok.fetcher });
    expect(result).toMatchObject({ ok: true, provider: "deepseek", model: "deepseek-flash", recommendations: 1 });
    const empty = recorder(() => Response.json({ choices: [{ message: { content: '{"recommendations":[]}' } }] }));
    await expect(
      verifyUserModel({ kind: "deepseek", secret: "sk-1234567890", model: "deepseek-flash" }, { fetcher: empty.fetcher }),
    ).rejects.toMatchObject({ reason: "format" });
    const prose = recorder(() => Response.json({ choices: [{ message: { content: "Sure! Here are some ideas." } }] }));
    await expect(
      verifyUserModel({ kind: "deepseek", secret: "sk-1234567890", model: "deepseek-flash" }, { fetcher: prose.fetcher }),
    ).rejects.toMatchObject({ reason: "format" });
  });

  it("lists only chat models the account can call", async () => {
    const { calls, fetcher } = recorder(() =>
      Response.json({ data: [{ id: "gpt-6.1" }, { id: "text-embedding-4" }, { id: "gpt-6.1-audio" }, { id: "dall-e-5" }, { id: "o5-mini" }] }),
    );
    expect(await listUserModels({ kind: "openai", secret: "sk-1234567890" }, { fetcher })).toEqual(["gpt-6.1", "o5-mini"]);
    expect(calls[0]!.init.method).toBe("GET");
  });

  it("extracts JSON from wrapped model text", () => {
    expect(parseModelJson('Here you go: {"recommendations":[]} thanks')).toEqual({ recommendations: [] });
    expect(() => parseModelJson("no json")).toThrow(ModelAccessError);
  });

  it("reads completed Responses API events", async () => {
    const r = new Response(
      'data: {"type":"response.completed","response":{"output":[{"content":[{"type":"output_text","text":"{\\"a\\":1}"}]}]}}\n\n',
    );
    expect(await readResponsesStream(r)).toBe('{"a":1}');
  });
});

describe("account sign-in", () => {
  it("exchanges an OpenRouter PKCE code for the user's own key", async () => {
    const { calls, fetcher } = recorder(() => Response.json({ key: "sk-or-user-123456" }));
    const verifier = "v".repeat(64);
    expect(await exchangeOpenRouterCode("code-12345678", verifier, { fetcher })).toEqual({ key: "sk-or-user-123456" });
    expect(calls[0]!.url).toBe("https://openrouter.ai/api/v1/auth/keys");
    expect(JSON.parse(String(calls[0]!.init.body))).toEqual({
      code: "code-12345678",
      code_verifier: verifier,
      code_challenge_method: "S256",
    });
    await expect(exchangeOpenRouterCode("x", verifier, { fetcher })).rejects.toThrow(ModelAccessError);
  });

  it("restricts ChatGPT sign-in to the 127.0.0.1 loopback callback", () => {
    expect(chatgptRedirectAllowed("http://127.0.0.1:5173/auth/chatgpt/callback")).toBe(true);
    expect(chatgptRedirectAllowed("http://localhost:5173/auth/chatgpt/callback")).toBe(false);
    expect(chatgptRedirectAllowed("https://gaplens.example/auth/chatgpt/callback")).toBe(false);
    expect(chatgptRedirectAllowed("http://127.0.0.1:5173/auth/chatgpt/callback?x=1")).toBe(false);
  });

  it("requires the ChatGPT plan-usage scope before accepting tokens", async () => {
    const base = {
      code: "abc",
      code_verifier: "v".repeat(64),
      client_id: "oaiapp_123",
      redirect_uri: "http://127.0.0.1:5173/auth/chatgpt/callback",
    };
    const denied = recorder(() => Response.json({ access_token: "t", scope: "openid profile email" }));
    await expect(exchangeChatGPTCode(base, { fetcher: denied.fetcher })).rejects.toMatchObject({ reason: "auth" });
    const granted = recorder(() =>
      Response.json({
        access_token: "access",
        refresh_token: "refresh",
        expires_in: 3600,
        scope: "openid offline_access resource.invoke chatgpt.tokens.use.direct",
      }),
    );
    const tokens = await exchangeChatGPTCode(base, { fetcher: granted.fetcher });
    expect(tokens.access_token).toBe("access");
    const form = new URLSearchParams(String(granted.calls[0]!.init.body));
    expect(form.get("grant_type")).toBe("authorization_code");
    expect(form.get("resource")).toBe("https://api.openai.com/v1");
    expect(form.get("redirect_uri")).toBe(base.redirect_uri);
  });
});
