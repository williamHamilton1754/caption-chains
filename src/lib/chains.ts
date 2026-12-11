export type Chain = {
  id: number;
  name: string;
  description: string | null;
  created_at: string;
};

export type Step = {
  id: number;
  chain_id: number;
  position: number;
  name: string;
  prompt: string;
  uses_image: boolean;
};

export type Run = {
  id: number;
  chain_id: number;
  image_path: string;
  image_url: string;
  status: "running" | "succeeded" | "failed";
  output: string | null;
  error: string | null;
  created_at: string;
  finished_at: string | null;
};

export type RunStep = {
  id: number;
  run_id: number;
  position: number;
  name: string;
  prompt: string;
  uses_image: boolean;
  output: string;
  model: string;
  duration_ms: number;
};

export type Result<T = object> = ({ ok: true } & T) | { error: string };

// Fills in {{previous}} and {{step:N}} with earlier outputs. A later step that
// names neither still needs its input, so the previous output is added to the end.
// Outputs go in through a function so a "$" in the AI text is kept as written.
export function renderPrompt(template: string, outputs: string[]) {
  const previous = outputs[outputs.length - 1] ?? "";
  const usesPlaceholder = /\{\{\s*(previous|step:\d+)\s*\}\}/.test(template);

  const rendered = template
    .replace(/\{\{\s*previous\s*\}\}/g, () => previous)
    .replace(/\{\{\s*step:(\d+)\s*\}\}/g, (_, n) => outputs[Number(n) - 1] ?? "");

  return usesPlaceholder || outputs.length === 0
    ? rendered
    : `${rendered}\n\nOutput from the previous step:\n${previous}`;
}

export function formatDate(iso: string) {
  return new Date(iso).toLocaleString("en-US", {
    timeZone: "America/New_York",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}
