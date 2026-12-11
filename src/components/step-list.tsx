"use client";

import { useState, useTransition } from "react";
import { createStep, deleteStep, moveStep, updateStep } from "@/app/actions";
import type { Step } from "@/lib/chains";
import { card, dangerButton, input, primaryButton, secondaryButton } from "./ui";

type Draft = { name: string; prompt: string; usesImage: boolean };

function StepFields({ draft, onChange, isFirst }: { draft: Draft; onChange: (d: Draft) => void; isFirst: boolean }) {
  return (
    <div className="flex flex-col gap-2">
      <input
        value={draft.name}
        onChange={(e) => onChange({ ...draft, name: e.target.value })}
        placeholder="Step name, e.g. Describe the photo"
        aria-label="Step name"
        className={input}
      />
      <textarea
        value={draft.prompt}
        onChange={(e) => onChange({ ...draft, prompt: e.target.value })}
        rows={4}
        placeholder={isFirst ? "e.g. Describe this photo in plain text." : "e.g. Here is a description: {{previous}} Write something funny about it."}
        aria-label="Step prompt"
        className={`${input} font-mono`}
      />
      <label className="flex items-center gap-2 text-sm text-zinc-700 dark:text-zinc-300">
        <input
          type="checkbox"
          checked={draft.usesImage}
          onChange={(e) => onChange({ ...draft, usesImage: e.target.checked })}
        />
        Send the photo to the AI on this step
      </label>
      <p className="text-xs text-zinc-500 dark:text-zinc-400">
        Use <code>{"{{previous}}"}</code> for the last step&apos;s output, or <code>{"{{step:1}}"}</code> for a specific step&apos;s.
      </p>
    </div>
  );
}

function StepCard({ step, index, total }: { step: Step; index: number; total: number }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Draft>({ name: step.name, prompt: step.prompt, usesImage: step.uses_image });
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function run(action: () => Promise<{ ok: true } | { error: string }>, after?: () => void) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if ("error" in result) setError(result.error);
      else after?.();
    });
  }

  return (
    <li className={`${card} flex gap-3 p-4`}>
      <div className="flex shrink-0 flex-col items-center gap-1">
        <button
          type="button"
          aria-label={`Move step ${index + 1} up`}
          disabled={pending || index === 0}
          onClick={() => run(() => moveStep(step.chain_id, step.id, -1))}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 disabled:opacity-25 dark:hover:bg-zinc-800"
        >
          ▲
        </button>
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-foreground text-sm font-semibold text-background">
          {index + 1}
        </span>
        <button
          type="button"
          aria-label={`Move step ${index + 1} down`}
          disabled={pending || index === total - 1}
          onClick={() => run(() => moveStep(step.chain_id, step.id, 1))}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 disabled:opacity-25 dark:hover:bg-zinc-800"
        >
          ▼
        </button>
      </div>

      <div className="min-w-0 flex-1">
        {editing ? (
          <>
            <StepFields draft={draft} onChange={setDraft} isFirst={index === 0} />
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                disabled={pending || !draft.prompt.trim()}
                onClick={() => run(() => updateStep(step.chain_id, step.id, draft), () => setEditing(false))}
                className={primaryButton}
              >
                Save step
              </button>
              <button
                type="button"
                disabled={pending}
                onClick={() => {
                  setDraft({ name: step.name, prompt: step.prompt, usesImage: step.uses_image });
                  setError(null);
                  setEditing(false);
                }}
                className={secondaryButton}
              >
                Cancel
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-medium text-black dark:text-white">{step.name}</h3>
              {step.uses_image && (
                <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                  📷 Uses photo
                </span>
              )}
              <span className="ml-auto flex">
                <button type="button" onClick={() => setEditing(true)} className={`${secondaryButton} border-0 px-2 py-1`}>
                  Edit
                </button>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => {
                    if (confirm(`Delete step ${index + 1}, "${step.name}"?`)) {
                      run(() => deleteStep(step.chain_id, step.id));
                    }
                  }}
                  className={`${dangerButton} px-2 py-1`}
                >
                  Delete
                </button>
              </span>
            </div>
            <p className="mt-2 whitespace-pre-wrap font-mono text-sm text-zinc-700 dark:text-zinc-300">{step.prompt}</p>
          </>
        )}
        {error && <p className="mt-2 text-sm text-red-600 dark:text-red-400">{error}</p>}
      </div>
    </li>
  );
}

function AddStep({ chainId, isFirst }: { chainId: number; isFirst: boolean }) {
  const blank: Draft = { name: "", prompt: "", usesImage: isFirst };
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Draft>(blank);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className={`${secondaryButton} self-start`}>
        + Add step
      </button>
    );
  }

  function add() {
    setError(null);
    startTransition(async () => {
      const result = await createStep(chainId, draft);
      if ("error" in result) {
        setError(result.error);
      } else {
        setDraft({ ...blank, usesImage: false });
        setOpen(false);
      }
    });
  }

  return (
    <div className={`${card} p-4`}>
      <h3 className="mb-3 font-medium text-black dark:text-white">New step</h3>
      <StepFields draft={draft} onChange={setDraft} isFirst={isFirst} />
      {error && <p className="mt-2 text-sm text-red-600 dark:text-red-400">{error}</p>}
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={add} disabled={pending || !draft.prompt.trim()} className={primaryButton}>
          {pending ? "Adding…" : "Add step"}
        </button>
        <button type="button" onClick={() => setOpen(false)} disabled={pending} className={secondaryButton}>
          Cancel
        </button>
      </div>
    </div>
  );
}

export function StepList({ chainId, steps }: { chainId: number; steps: Step[] }) {
  return (
    <div className="flex flex-col gap-3">
      {steps.length === 0 && (
        <p className="rounded-xl border border-dashed border-black/15 p-6 text-center text-sm text-zinc-600 dark:border-white/20 dark:text-zinc-400">
          This chain has no steps yet. Add the first one.
        </p>
      )}
      <ol className="flex flex-col gap-3">
        {steps.map((step, index) => (
          // The position in the key resets a card when its place in the chain changes.
          <StepCard key={`${step.id}-${step.position}`} step={step} index={index} total={steps.length} />
        ))}
      </ol>
      <AddStep chainId={chainId} isFirst={steps.length === 0} />
    </div>
  );
}
