import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChainSettings } from "@/components/chain-settings";
import { ChainTabs } from "@/components/chain-tabs";
import { DeleteRunButton } from "@/components/delete-run-button";
import { card } from "@/components/ui";
import { requireAdmin } from "@/lib/admin";
import { formatDate, type Chain, type Run, type RunStep } from "@/lib/chains";

export const metadata = { title: "Generated media" };

const STATUS = { running: "Running", succeeded: "Finished", failed: "Failed" };

// Everything a specific chain has produced, with each step's prompt and output.
export default async function ChainMediaPage({ params }: PageProps<"/chains/[id]/media">) {
  const { supabase } = await requireAdmin();
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();

  const [{ data: chain }, { data: runData }] = await Promise.all([
    supabase.from("prompt_chains").select("id, name, description, created_at").eq("id", id).maybeSingle<Chain>(),
    supabase
      .from("chain_runs")
      .select("id, chain_id, image_path, image_url, status, output, error, created_at, finished_at")
      .eq("chain_id", id)
      .order("created_at", { ascending: false }),
  ]);
  if (!chain) notFound();

  const runs = (runData ?? []) as Run[];
  const { data: stepData } = runs.length
    ? await supabase
        .from("chain_run_steps")
        .select("id, run_id, position, name, prompt, uses_image, output, model, duration_ms")
        .in("run_id", runs.map((r) => r.id))
        .order("position")
    : { data: [] };
  const steps = (stepData ?? []) as RunStep[];

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6">
      <Link href="/" className="text-sm text-zinc-500 hover:text-black dark:hover:text-white">
        ← All chains
      </Link>
      <div className="mt-3">
        <ChainSettings key={`${chain.name}-${chain.description}`} chain={chain} />
      </div>

      <ChainTabs chainId={id} active="media" runCount={runs.length} />

      {runs.length === 0 && (
        <p className="mt-6 rounded-xl border border-dashed border-black/15 p-8 text-center text-sm text-zinc-600 dark:border-white/20 dark:text-zinc-400">
          Nothing generated yet.{" "}
          <Link href={`/chains/${id}`} className="underline">
            Run this chain
          </Link>{" "}
          on a photo to see the results here.
        </p>
      )}

      <div className="mt-6 flex flex-col gap-4">
        {runs.map((run) => (
          <article key={run.id} className={`${card} flex flex-col gap-4 p-4 sm:flex-row`}>
            <div className="relative h-40 w-full shrink-0 overflow-hidden rounded-lg bg-zinc-100 sm:w-40 dark:bg-zinc-800">
              <Image src={run.image_url} alt={`Photo used in run ${run.id}`} fill sizes="(max-width: 640px) 100vw, 160px" className="object-cover" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                <span className="rounded-full bg-zinc-100 px-2 py-0.5 font-medium text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                  {run.status === "failed" ? "⚠ " : ""}
                  {STATUS[run.status]}
                </span>
                {formatDate(run.created_at)}
                <span className="ml-auto">
                  <DeleteRunButton chainId={id} runId={run.id} />
                </span>
              </div>

              {run.output && <p className="mt-2 whitespace-pre-wrap text-sm text-black dark:text-white">{run.output}</p>}
              {run.error && <p className="mt-2 text-sm text-red-600 dark:text-red-400">{run.error}</p>}

              <details className="mt-3 text-sm">
                <summary className="cursor-pointer text-zinc-600 dark:text-zinc-400">See each step</summary>
                <ol className="mt-2 flex flex-col gap-3">
                  {steps
                    .filter((s) => s.run_id === run.id)
                    .map((s) => (
                      <li key={s.id} className="border-l-2 border-black/10 pl-3 dark:border-white/15">
                        <p className="font-medium text-black dark:text-white">
                          {s.position}. {s.name}
                        </p>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                          {s.model} · {(s.duration_ms / 1000).toFixed(1)}s{s.uses_image ? " · with photo" : ""}
                        </p>
                        <p className="mt-1 whitespace-pre-wrap font-mono text-xs text-zinc-600 dark:text-zinc-400">{s.prompt}</p>
                        <p className="mt-1 whitespace-pre-wrap text-black dark:text-zinc-100">{s.output}</p>
                      </li>
                    ))}
                </ol>
              </details>
            </div>
          </article>
        ))}
      </div>
    </main>
  );
}
