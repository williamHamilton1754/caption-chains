import Link from "next/link";
import { notFound } from "next/navigation";
import { ChainSettings } from "@/components/chain-settings";
import { ChainTabs } from "@/components/chain-tabs";
import { RunPanel } from "@/components/run-panel";
import { StepList } from "@/components/step-list";
import { requireAdmin } from "@/lib/admin";
import type { Chain, Step } from "@/lib/chains";

export const metadata = { title: "Chain" };

export default async function ChainPage({ params }: PageProps<"/chains/[id]">) {
  const { supabase, user } = await requireAdmin();
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();

  const [{ data: chain }, { data: steps }, { count }, { data: posts }] = await Promise.all([
    supabase.from("prompt_chains").select("id, name, description, created_at").eq("id", id).maybeSingle<Chain>(),
    supabase.from("prompt_chain_steps").select("id, chain_id, position, name, prompt, uses_image").eq("chain_id", id).order("position"),
    supabase.from("chain_runs").select("id", { count: "exact", head: true }).eq("chain_id", id),
    supabase.from("posts").select("image_path, image_url").order("created_at", { ascending: false }).limit(8),
  ]);
  if (!chain) notFound();

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6">
      <Link href="/" className="text-sm text-zinc-500 hover:text-black dark:hover:text-white">
        ← All chains
      </Link>
      <div className="mt-3">
        <ChainSettings key={`${chain.name}-${chain.description}`} chain={chain} />
      </div>

      <ChainTabs chainId={id} active="steps" runCount={count ?? 0} />

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_340px]">
        <StepList chainId={id} steps={(steps ?? []) as Step[]} />
        <RunPanel
          chainId={id}
          userId={user.id}
          stepCount={steps?.length ?? 0}
          photos={(posts ?? []).map((p) => ({ path: p.image_path, url: p.image_url }))}
        />
      </div>
    </main>
  );
}
