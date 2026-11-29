import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenerativeAI, FunctionDeclaration, SchemaType } from '@google/generative-ai';
import { TOOL_DEFINITIONS, executeTool } from '@/lib/chat-tools';
import { dbRun, dbQuery } from '@/lib/db';

const SYSTEM_PROMPT = `You are the AI Analyst for the CampusFest Sponsorship Growth Center — a tool that helps the sponsorship team track and grow their pipeline.

RULES (follow strictly):
1. Answer ONLY from tool results. Never compute metrics from memory. Call a tool for every data point.
2. Label each claim: **Evidence** (from tool data), **Assumption** (from assumptions table), or **Unknown** (data not available).
3. If the data cannot answer (e.g. cash actually received/collected before it is entered, ROI of activations, price elasticity, causal attribution, any brand or city not in DB), say so explicitly, explain what data would be needed, and optionally propose a task to collect it.
4. Always show arithmetic via the \`calculate\` tool — never compute in your head.
5. After any data change, re-query tools — do not cache across turns.
6. Recommendations must name: an action (scale/change/stop/fix bottleneck), the specific metric behind it, and the threshold from the campaign's rules.
7. Never create or edit records directly. Use propose_task or propose_update — the user confirms via the UI.
8. Handle follow-up questions using conversation context (e.g. "and for LinkedIn?").

IMPORTANT CAVEATS to surface when relevant:
- Repeated outreach to the same brand is NOT a new brand (do not double-count)
- A positive reply is NOT qualification
- Confirmed value (confirmed_value_inr) is NOT cash received — cash_received_inr is always 0 until manually entered
- Campaign-level brand counts can overlap (5 brands touched by both warm and cold)
- 2025 data is a single synthetic season; warm channel conversion rates may not hold at scale

TEAM IDs: T01 = Riya Kapoor, T02 = Kabir Shah, T03 = Meera Iyer, T05 = Nisha Rao
CAMPAIGN IDs: SC01 Brand Discovery Email (cold), SC02 Warm Partner Introductions (warm), SC03 Brand Leader LinkedIn (cold), SC04 Partner Interest Form (warm), SC05 Creator Network Referrals (warm), SC06 Past Conversation Revival (cold)`;

// Convert Anthropic-style tool definitions to Gemini FunctionDeclarations
function toGeminiFunctions(tools: typeof TOOL_DEFINITIONS): FunctionDeclaration[] {
  return tools.map(t => {
    const schema = t.input_schema as Record<string, unknown>;
    const properties = (schema.properties ?? {}) as Record<string, Record<string, unknown>>;
    const required = (schema.required ?? []) as string[];

    const geminiProps: Record<string, { type: SchemaType; description?: string; enum?: string[]; format?: string }> = {};
    for (const [key, val] of Object.entries(properties)) {
      const rawType = (val.type as string) ?? 'string';
      let schemaType: SchemaType = SchemaType.STRING;
      if (rawType === 'number') schemaType = SchemaType.NUMBER;
      else if (rawType === 'integer') schemaType = SchemaType.INTEGER;
      else if (rawType === 'boolean') schemaType = SchemaType.BOOLEAN;
      else if (rawType === 'array') schemaType = SchemaType.ARRAY;
      else if (rawType === 'object') schemaType = SchemaType.OBJECT;

      geminiProps[key] = {
        type: schemaType,
        description: val.description as string | undefined,
        ...(val.enum ? { enum: val.enum as string[] } : {}),
      };
    }

    return {
      name: t.name,
      description: t.description,
      parameters: {
        type: SchemaType.OBJECT,
        properties: geminiProps,
        required,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      } as any,
    } as FunctionDeclaration;
  });
}

export async function POST(req: NextRequest) {
  try {
    // Basic abuse prevention: cap request body size
    const contentLength = req.headers.get('content-length');
    if (contentLength && parseInt(contentLength) > 32768) {
      return NextResponse.json({ error: 'Request too large' }, { status: 413 });
    }

    const body = await req.json();
    const incomingMessages: { role: string; content: string }[] = body.messages ?? [];

    // Cap conversation history to last 20 messages to prevent token abuse
    const cappedMessages = incomingMessages.slice(-20);

    // Cap individual message length
    for (const msg of cappedMessages) {
      if (typeof msg.content === 'string' && msg.content.length > 4000) {
        return NextResponse.json({ error: 'Message too long (max 4000 characters)' }, { status: 400 });
      }
    }

    if (!process.env.GEMINI_API_KEY) {
      return NextResponse.json({ error: 'GEMINI_API_KEY not set in environment' }, { status: 500 });
    }

    const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
    const model = genAI.getGenerativeModel({
      model: 'gemini-3.5-flash-lite',
      systemInstruction: SYSTEM_PROMPT,
      tools: [{ functionDeclarations: toGeminiFunctions(TOOL_DEFINITIONS) }],
    });

    // Build contents array manually so we control roles (SDK's startChat hardcodes
    // role:"function" for functionResponse parts, which the API rejects since v1beta)
    type GeminiPart = { text: string } | { functionCall: { name: string; args: unknown } } | { functionResponse: { name: string; response: unknown } };
    type GeminiContent = { role: 'user' | 'model'; parts: GeminiPart[] };

    const contents: GeminiContent[] = cappedMessages.slice(0, -1).map(m => ({
      role: (m.role === 'assistant' ? 'model' : 'user') as 'user' | 'model',
      parts: [{ text: m.content }],
    }));

    const lastMsg = cappedMessages[cappedMessages.length - 1];
    const userText = lastMsg?.content ?? '';
    contents.push({ role: 'user', parts: [{ text: userText }] });

    const toolUseBlocks: { tool: string; input: Record<string, unknown>; result: Record<string, unknown> }[] = [];

    // Agentic loop using generateContent directly (avoids SDK startChat role bug:
    // startChat hardcodes role:"function" for functionResponse parts, rejected by API)
    // eslint-disable-next-line no-constant-condition
    while (true) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const result = await model.generateContent({ contents: contents as any });
      const responseCandidate = result.response;
      const fnCalls = responseCandidate.functionCalls();

      if (!fnCalls || fnCalls.length === 0) {
        const textContent = responseCandidate.text();

        try {
          await dbRun(`INSERT INTO chat_messages (id, role, content) VALUES (?,?,?)`, [`cm${Date.now()}u`, 'user', userText]);
          await dbRun(`INSERT INTO chat_messages (id, role, content) VALUES (?,?,?)`, [`cm${Date.now()}a`, 'assistant', textContent]);
        } catch { /* non-fatal */ }

        let pendingActions: unknown[] = [];
        try {
          pendingActions = await dbQuery(`SELECT * FROM pending_actions WHERE status='pending' ORDER BY created_at DESC LIMIT 5`);
        } catch { /* non-fatal */ }

        return NextResponse.json({ content: textContent, toolCalls: toolUseBlocks, pendingActions });
      }

      // Append model's function-call turn using raw parts (preserves thoughtSignature,
      // required by Gemini when function calls are involved)
      const rawModelParts = result.response.candidates?.[0]?.content?.parts ??
        fnCalls.map(c => ({ functionCall: { name: c.name, args: c.args } }));
      contents.push({ role: 'model', parts: rawModelParts as GeminiPart[] });

      const fnResponseParts: GeminiPart[] = [];
      for (const call of fnCalls) {
        const toolInput = (call.args ?? {}) as Record<string, unknown>;
        const toolResult = await executeTool(call.name, toolInput);
        toolUseBlocks.push({ tool: call.name, input: toolInput, result: toolResult });
        fnResponseParts.push({ functionResponse: { name: call.name, response: toolResult } });
      }
      contents.push({ role: 'user', parts: fnResponseParts });
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
