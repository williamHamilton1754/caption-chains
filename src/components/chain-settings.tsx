"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteChain, duplicateChain, updateChain } from "@/app/actions";
import type { Chain } from "@/lib/chains";
import { dangerButton, input, primaryButton, secondaryButton } from "./ui";

export function ChainSettings({ chain }: { chain: Chain }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(chain.name);
  const [description, setDescription] = useState(chain.description ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function save() {
    if (pending || !name.trim()) return;
    setError(null);
    startTransition(async () => {
      const result = await updateChain(chain.id, name, description);
      if ("error" in result) setError(result.error);
      else setEditing(false);
    });
  }

  function remove() {
    if (!confirm(`Delete "${chain.name}", its steps and everything it generated? This can't be undone.`)) return;
    setError(null);
    startTransition(async () => {
      const result = await deleteChain(chain.id);
      if ("error" in result) setError(result.error);
      else router.push("/");
    });
  }

  function duplicate() {
    setError(null);
    startTransition(async () => {
      const result = await duplicateChain(chain.id);
      if ("error" in result) setError(result.error);
      else router.push(`/chains/${result.id}`);
    });
  }

  if (editing) {
    return (
      <form
        className="flex flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} aria-label="Chain name" className={input} />
        <input
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="What does this chain do? (optional)"
          aria-label="Chain description"
          className={input}
        />
        {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
        <div className="flex gap-2">
          <button type="submit" disabled={pending || !name.trim()} className={primaryButton}>
            Save
          </button>
          <button
            type="button"
            onClick={() => {
              setName(chain.name);
              setDescription(chain.description ?? "");
              setError(null);
              setEditing(false);
            }}
            disabled={pending}
            className={secondaryButton}
          >
            Cancel
          </button>
        </div>
      </form>
    );
  }

  return (
    <div className="flex flex-wrap items-start gap-3">
      <div className="min-w-0 flex-1">
        <h1 className="text-3xl font-semibold tracking-tight text-black dark:text-white">{chain.name}</h1>
        {chain.description && <p className="mt-1 text-zinc-600 dark:text-zinc-400">{chain.description}</p>}
        {error && <p className="mt-1 text-sm text-red-600 dark:text-red-400">{error}</p>}
      </div>
      <button type="button" onClick={() => setEditing(true)} disabled={pending} className={secondaryButton}>
        Edit chain
      </button>
      <button type="button" onClick={duplicate} disabled={pending} className={secondaryButton}>
        Duplicate chain
      </button>
      <button type="button" onClick={remove} disabled={pending} className={dangerButton}>
        Delete chain
      </button>
    </div>
  );
}
