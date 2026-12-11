import Link from "next/link";
import { NewChainForm } from "@/components/new-chain-form";
import { card } from "@/components/ui";
import { requireAdmin } from "@/lib/admin";
import type { Chain } from "@/lib/chains";

export const metadata = { title: "Your chains" };

export default async function ChainsPage() {
  const { supabase } = await requireAdmin();
  const [{ data, error }, { data: steps }, { data: runs }] = await Promise.all([
    supabase.from("prompt_chains").select("id, name, description, created_at").order("created_at", { ascending: false }),
    supabase.from("prompt_chain_steps").select("chain_id"),
    supabase.from("chain_runs").select("chain_id"),
  ]);

  const chains = (data ?? []) as Chain[];
  const count = (rows: { chain_id: number }[] | null, id: number) => (rows ?? []).filter((r) => r.chain_id === id).length;

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6">
      <h1 className="text-3xl font-semibold tracking-tight text-black dark:text-white">Prompt chains</h1>
      <p className="mt-1 text-zinc-600 dark:text-zinc-400">
        A chain runs several AI prompts in order, passing each step&apos;s output to the next.
      </p>

      {error && <p className="mt-4 text-sm text-red-600 dark:text-red-400">Couldn&apos;t load chains: {error.message}</p>}

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="flex flex-col gap-3">
          {!error && chains.length === 0 && (
            <p className="rounded-xl border border-dashed border-black/15 p-8 text-center text-sm text-zinc-600 dark:border-white/20 dark:text-zinc-400">
              No chains yet. Create your first one.
            </p>
          )}
          {chains.map((chain) => (
            <Link key={chain.id} href={`/chains/${chain.id}`} className={`${card} block p-5 transition-colors hover:border-black/30 dark:hover:border-white/30`}>
              <h2 className="font-medium text-black dark:text-white">{chain.name}</h2>
              {chain.description && <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{chain.description}</p>}
              <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
                {count(steps, chain.id)} {count(steps, chain.id) === 1 ? "step" : "steps"} · {count(runs, chain.id)} generated
              </p>
            </Link>
          ))}
        </div>
        <NewChainForm />
      </div>
    </main>
  );
}
