"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getAdminSession } from "@/lib/admin";
import { renderPrompt, type Result, type RunStep, type Step } from "@/lib/chains";
import { CLAUDE_MODEL, runPrompt } from "@/lib/claude";
import { createClient } from "@/lib/supabase/server";

const DENIED = { error: "Only superadmins can do that." };

// Every action re-checks superadmin on the server. RLS checks it again in the database.
async function adminClient() {
  const { supabase, user, isAdmin } = await getAdminSession();
  return user && isAdmin ? { supabase, user } : null;
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

function chainPaths(chainId: number) {
  revalidatePath("/");
  revalidatePath(`/chains/${chainId}`);
  revalidatePath(`/chains/${chainId}/media`);
}

/* Chains */

export async function createChain(name: string, description: string): Promise<Result<{ id: number }>> {
  const admin = await adminClient();
  if (!admin) return DENIED;
  if (!name.trim()) return { error: "Give the chain a name." };

  const { data, error } = await admin.supabase
    .from("prompt_chains")
    .insert({ name: name.trim(), description: description.trim() || null })
    .select("id")
    .single();
  if (error) return { error: error.message };

  revalidatePath("/");
  return { ok: true, id: data.id };
}

export async function updateChain(id: number, name: string, description: string): Promise<Result> {
  const admin = await adminClient();
  if (!admin) return DENIED;
  if (!name.trim()) return { error: "Give the chain a name." };

  const { error } = await admin.supabase
    .from("prompt_chains")
    .update({ name: name.trim(), description: description.trim() || null, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) return { error: error.message };

  chainPaths(id);
  return { ok: true };
}

export async function deleteChain(id: number): Promise<Result> {
  const admin = await adminClient();
  if (!admin) return DENIED;

  const { error } = await admin.supabase.from("prompt_chains").delete().eq("id", id);
  if (error) return { error: error.message };

  revalidatePath("/");
  return { ok: true };
}

// Copies a chain and its steps, so a prompt change can be tried without losing
// the original. Generated results stay with the original chain.
export async function duplicateChain(id: number): Promise<Result<{ id: number }>> {
  const admin = await adminClient();
  if (!admin) return DENIED;
  const { supabase } = admin;

  const { data: chain } = await supabase
    .from("prompt_chains")
    .select("name, description")
    .eq("id", id)
    .maybeSingle<{ name: string; description: string | null }>();
  if (!chain) return { error: "That chain no longer exists." };

  const { data: steps, error: stepsError } = await supabase
    .from("prompt_chain_steps")
    .select("position, name, prompt, uses_image")
    .eq("chain_id", id)
    .order("position");
  if (stepsError) return { error: stepsError.message };

  // Chain names can be up to 80 characters.
  const suffix = " (copy)";
  const { data: copy, error } = await supabase
    .from("prompt_chains")
    .insert({ name: chain.name.slice(0, 80 - suffix.length).trimEnd() + suffix, description: chain.description })
    .select("id")
    .single();
  if (error) return { error: error.message };

  if (steps.length > 0) {
    const { error: copyError } = await supabase
      .from("prompt_chain_steps")
      .insert(steps.map((step) => ({ ...step, chain_id: copy.id })));
    if (copyError) {
      await supabase.from("prompt_chains").delete().eq("id", copy.id);
      return { error: copyError.message };
    }
  }

  revalidatePath("/");
  return { ok: true, id: copy.id };
}

/* Steps */

type StepInput = { name: string; prompt: string; usesImage: boolean };

function stepRow({ name, prompt, usesImage }: StepInput) {
  return { name: name.trim() || "Untitled step", prompt: prompt.trim(), uses_image: usesImage };
}

async function loadSteps(supabase: Awaited<ReturnType<typeof createClient>>, chainId: number) {
  const { data } = await supabase
    .from("prompt_chain_steps")
    .select("id, chain_id, position, name, prompt, uses_image")
    .eq("chain_id", chainId)
    .order("position");
  return (data ?? []) as Step[];
}

export async function createStep(chainId: number, input: StepInput): Promise<Result> {
  const admin = await adminClient();
  if (!admin) return DENIED;
  if (!input.prompt.trim()) return { error: "Write a prompt for this step." };

  const steps = await loadSteps(admin.supabase, chainId);
  const position = (steps.at(-1)?.position ?? 0) + 1;

  const { error } = await admin.supabase
    .from("prompt_chain_steps")
    .insert({ chain_id: chainId, position, ...stepRow(input) });
  if (error) return { error: error.message };

  chainPaths(chainId);
  return { ok: true };
}

export async function updateStep(chainId: number, stepId: number, input: StepInput): Promise<Result> {
  const admin = await adminClient();
  if (!admin) return DENIED;
  if (!input.prompt.trim()) return { error: "A step needs a prompt." };

  const { error } = await admin.supabase
    .from("prompt_chain_steps")
    .update({ ...stepRow(input), updated_at: new Date().toISOString() })
    .eq("id", stepId);
  if (error) return { error: error.message };

  chainPaths(chainId);
  return { ok: true };
}

export async function deleteStep(chainId: number, stepId: number): Promise<Result> {
  const admin = await adminClient();
  if (!admin) return DENIED;

  const { error } = await admin.supabase.from("prompt_chain_steps").delete().eq("id", stepId);
  if (error) return { error: error.message };

  // Close the gap so steps stay numbered 1, 2, 3…
  const remaining = await loadSteps(admin.supabase, chainId);
  await admin.supabase.rpc("reorder_chain_steps", {
    p_chain_id: chainId,
    p_step_ids: remaining.map((s) => s.id),
  });

  chainPaths(chainId);
  return { ok: true };
}

export async function moveStep(chainId: number, stepId: number, direction: -1 | 1): Promise<Result> {
  const admin = await adminClient();
  if (!admin) return DENIED;

  const ids = (await loadSteps(admin.supabase, chainId)).map((s) => s.id);
  const from = ids.indexOf(stepId);
  const to = from + direction;
  if (from === -1 || to < 0 || to >= ids.length) return { ok: true };

  [ids[from], ids[to]] = [ids[to], ids[from]];
  const { error } = await admin.supabase.rpc("reorder_chain_steps", { p_chain_id: chainId, p_step_ids: ids });
  if (error) return { error: error.message };

  chainPaths(chainId);
  return { ok: true };
}

/* Generating media. The browser drives one step at a time, so it can show
   progress and no single request runs for long. */

export async function startRun(chainId: number, imagePath: string): Promise<Result<{ runId: number; total: number }>> {
  const admin = await adminClient();
  if (!admin) return DENIED;

  const steps = await loadSteps(admin.supabase, chainId);
  if (steps.length === 0) return { error: "Add at least one step first." };

  const {
    data: { publicUrl },
  } = admin.supabase.storage.from("photos").getPublicUrl(imagePath);

  const { data, error } = await admin.supabase
    .from("chain_runs")
    .insert({ chain_id: chainId, image_path: imagePath, image_url: publicUrl })
    .select("id")
    .single();
  if (error) return { error: error.message };

  return { ok: true, runId: data.id, total: steps.length };
}

export async function runNextStep(runId: number): Promise<Result<{ done: boolean; step: RunStep | null }>> {
  const admin = await adminClient();
  if (!admin) return DENIED;
  const { supabase } = admin;

  const { data: run } = await supabase
    .from("chain_runs")
    .select("chain_id, image_path, status")
    .eq("id", runId)
    .maybeSingle<{ chain_id: number; image_path: string; status: string }>();
  if (!run) return { error: "That run no longer exists." };
  if (run.status !== "running") return { ok: true, done: true, step: null };

  const finish = async (fields: { status: "succeeded" | "failed"; output?: string; error?: string }) => {
    await supabase
      .from("chain_runs")
      .update({ ...fields, finished_at: new Date().toISOString() })
      .eq("id", runId);
    chainPaths(run.chain_id);
  };

  const steps = await loadSteps(supabase, run.chain_id);
  const { data: finished } = await supabase
    .from("chain_run_steps")
    .select("output")
    .eq("run_id", runId)
    .order("position");
  const outputs = (finished ?? []).map((s) => s.output as string);

  const step = steps[outputs.length];
  if (!step) {
    await finish({ status: "succeeded", output: outputs.at(-1) });
    return { ok: true, done: true, step: null };
  }

  const started = Date.now();
  const prompt = renderPrompt(step.prompt, outputs);
  try {
    let image;
    if (step.uses_image) {
      const { data: file, error } = await supabase.storage.from("photos").download(run.image_path);
      if (error || !file) throw new Error(error?.message ?? "Couldn't read the photo.");
      image = { data: await file.arrayBuffer(), mimeType: file.type || "image/jpeg" };
    }

    const output = await runPrompt({ prompt, image });
    const { data: saved, error } = await supabase
      .from("chain_run_steps")
      .insert({
        run_id: runId,
        position: outputs.length + 1,
        name: step.name,
        prompt,
        uses_image: step.uses_image,
        output,
        model: CLAUDE_MODEL,
        duration_ms: Date.now() - started,
      })
      .select("id, run_id, position, name, prompt, uses_image, output, model, duration_ms")
      .single<RunStep>();
    if (error) throw new Error(error.message);

    const isLast = outputs.length + 1 === steps.length;
    if (isLast) await finish({ status: "succeeded", output });
    return { ok: true, done: isLast, step: saved };
  } catch (error) {
    const message = error instanceof Error ? error.message : "The step failed.";
    await finish({ status: "failed", error: `Step ${outputs.length + 1} (${step.name}): ${message}` });
    return { error: message };
  }
}

export async function deleteRun(chainId: number, runId: number): Promise<Result> {
  const admin = await adminClient();
  if (!admin) return DENIED;

  const { error } = await admin.supabase.from("chain_runs").delete().eq("id", runId);
  if (error) return { error: error.message };

  chainPaths(chainId);
  return { ok: true };
}
