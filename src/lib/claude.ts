import Anthropic from "@anthropic-ai/sdk";

// Anthropic Claude. Set ANTHROPIC_API_KEY in your environment;
// ANTHROPIC_MODEL is optional.
export const CLAUDE_MODEL = process.env.ANTHROPIC_MODEL || "claude-opus-5-5";

// Superadmin-only tool, so show the real cause.
function describeError(error: unknown) {
  console.error("Claude request failed", error);

  if (!process.env.ANTHROPIC_API_KEY) {
    return "ANTHROPIC_API_KEY isn't set for this deployment. Add it in Vercel and redeploy.";
  }
  if (error instanceof Anthropic.AuthenticationError) {
    return "Claude rejected the API key (401). Paste a fresh key into ANTHROPIC_API_KEY and redeploy.";
  }
  if (error instanceof Anthropic.APIError && error.status) {
    return `Claude error ${error.status}: ${error.message}`;
  }
  return `Couldn't reach Claude: ${error instanceof Error ? error.message : String(error)}`;
}

// Runs one step: a prompt, plus the photo if this step uses it.
export async function runPrompt({
  prompt,
  image,
}: {
  prompt: string;
  image?: { data: ArrayBuffer; mimeType: string };
}) {
  const client = new Anthropic();
  const content: Anthropic.Beta.BetaContentBlockParam[] = [{ type: "text", text: prompt }];
  if (image) {
    content.unshift({
      type: "image",
      source: {
        type: "base64",
        media_type: image.mimeType === "image/png" ? "image/png" : "image/jpeg",
        data: Buffer.from(image.data).toString("base64"),
      },
    });
  }

  let response: Anthropic.Beta.BetaMessage;
  try {
    response = await client.beta.messages.create({
      model: CLAUDE_MODEL,
      max_tokens: 16000,
      // If the model declines for policy reasons, retry on Anthropic's
      // recommended fallback model instead of failing.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low" },
      messages: [{ role: "user", content }],
    });
  } catch (error) {
    throw new Error(describeError(error));
  }

  if (response.stop_reason === "refusal") {
    throw new Error("The AI declined this step. Try a different photo or prompt.");
  }

  const text = response.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("\n").trim();
  if (!text) {
    throw new Error("The AI returned nothing for this step.");
  }
  return text;
}
