"use client";

import { useState, useTransition } from "react";
import { deleteRun } from "@/app/actions";
import { dangerButton } from "./ui";

export function DeleteRunButton({ chainId, runId }: { chainId: number; runId: number }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <>
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          if (!confirm("Delete this result?")) return;
          startTransition(async () => {
            const result = await deleteRun(chainId, runId);
            if ("error" in result) setError(result.error);
          });
        }}
        className={`${dangerButton} px-2 py-1`}
      >
        Delete
      </button>
      {error && <span className="text-xs text-red-600 dark:text-red-400">{error}</span>}
    </>
  );
}
