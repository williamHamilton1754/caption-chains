"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { createChain } from "@/app/actions";
import { card, input, primaryButton } from "./ui";

export function NewChainForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await createChain(name, description);
      if ("error" in result) setError(result.error);
      else router.push(`/chains/${result.id}`);
    });
  }

  return (
    <form onSubmit={submit} className={`${card} flex flex-col gap-3 p-5`}>
      <h2 className="font-medium text-black dark:text-white">New prompt chain</h2>
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        maxLength={80}
        placeholder="Name, e.g. Photo to funny captions"
        aria-label="Chain name"
        className={input}
      />
      <input
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        placeholder="What does this chain do? (optional)"
        aria-label="Chain description"
        className={input}
      />
      {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
      <button type="submit" disabled={pending || !name.trim()} className={`${primaryButton} self-start`}>
        {pending ? "Creating…" : "Create chain"}
      </button>
    </form>
  );
}
