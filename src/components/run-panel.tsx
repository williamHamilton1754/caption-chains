"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { runNextStep, startRun } from "@/app/actions";
import type { RunStep } from "@/lib/chains";
import { createClient } from "@/lib/supabase/client";
import { card, primaryButton, secondaryButton } from "./ui";

const MAX_SIDE = 1280;

// Shrinks big phone photos to a JPEG before upload.
async function toJpeg(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Couldn't read that image."))), "image/jpeg", 0.85),
  );
}

type Photo = { path: string; url: string };

export function RunPanel({
  chainId,
  userId,
  stepCount,
  photos,
}: {
  chainId: number;
  userId: string;
  stepCount: number;
  photos: Photo[];
}) {
  const router = useRouter();
  const [choice, setChoice] = useState<Photo | null>(null);
  const [uploaded, setUploaded] = useState<Photo[]>([]);
  const [uploading, setUploading] = useState(false);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<{ total: number; steps: RunStep[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [finished, setFinished] = useState(false);

  async function upload(file: File | undefined) {
    if (!file) return;
    setError(null);
    setUploading(true);
    try {
      if (!file.type.startsWith("image/")) throw new Error("Please choose an image file.");
      const supabase = createClient();
      const path = `${userId}/chains/${Date.now()}.jpg`;
      const { error: uploadError } = await supabase.storage
        .from("photos")
        .upload(path, await toJpeg(file), { contentType: "image/jpeg" });
      if (uploadError) throw new Error(uploadError.message);

      const photo = { path, url: supabase.storage.from("photos").getPublicUrl(path).data.publicUrl };
      setUploaded((list) => [photo, ...list]);
      setChoice(photo);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  }

  async function generate() {
    if (!choice) return;
    setError(null);
    setFinished(false);
    setRunning(true);
    setProgress(null);

    try {
      const started = await startRun(chainId, choice.path);
      if ("error" in started) {
        setError(started.error);
        return;
      }

      const total = started.total;
      setProgress({ total, steps: [] });

      // One request per step, so progress shows up as each one finishes.
      for (;;) {
        const result = await runNextStep(started.runId);
        if ("error" in result) {
          setError(result.error);
          break;
        }
        const step = result.step;
        if (step) setProgress((p) => ({ total, steps: [...(p?.steps ?? []), step] }));
        if (result.done) {
          setFinished(true);
          break;
        }
      }
    } catch {
      // A dropped connection or a timeout rejects the request instead of returning an error.
      setError("Lost the connection while running. Reload the page, then check Generated media.");
    } finally {
      setRunning(false);
      router.refresh();
    }
  }

  const allPhotos = [...uploaded, ...photos];
  const last = progress?.steps.at(-1);

  return (
    <section className={`${card} p-5`}>
      <h2 className="font-medium text-black dark:text-white">Generate</h2>
      <p className="mt-0.5 text-sm text-zinc-600 dark:text-zinc-400">Pick a photo and run every step in order.</p>

      <div className="mt-3 grid grid-cols-4 gap-2">
        {allPhotos.map((photo) => (
          <button
            key={photo.path}
            type="button"
            disabled={running}
            aria-pressed={choice?.path === photo.path}
            aria-label="Use this photo"
            onClick={() => setChoice(photo)}
            className={`aspect-square overflow-hidden rounded-lg border-2 ${
              choice?.path === photo.path ? "border-foreground" : "border-transparent"
            }`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- includes just-uploaded photos */}
            <img src={photo.url} alt="" className="h-full w-full object-cover" />
          </button>
        ))}
      </div>

      <label className={`${secondaryButton} mt-3 block cursor-pointer text-center`}>
        {uploading ? "Uploading…" : "Upload a new photo"}
        <input
          type="file"
          accept="image/*"
          className="sr-only"
          disabled={running || uploading}
          onChange={(e) => {
            upload(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </label>

      <button
        type="button"
        onClick={generate}
        disabled={!choice || running || stepCount === 0}
        className={`${primaryButton} mt-3 w-full`}
      >
        {running ? `Running step ${(progress?.steps.length ?? 0) + 1} of ${progress?.total ?? stepCount}…` : "✨ Run this chain"}
      </button>
      {stepCount === 0 && <p className="mt-2 text-xs text-zinc-500">Add a step first.</p>}
      {stepCount > 0 && !choice && <p className="mt-2 text-xs text-zinc-500">Choose a photo first.</p>}

      {error && <p className="mt-3 text-sm text-red-600 dark:text-red-400">{error}</p>}

      {progress && progress.steps.length > 0 && (
        <ol className="mt-4 flex flex-col gap-2 border-t border-black/5 pt-3 text-sm dark:border-white/10">
          {progress.steps.map((step) => (
            <li key={step.id} className="text-zinc-600 dark:text-zinc-400">
              ✓ {step.position}. {step.name} <span className="text-xs">({(step.duration_ms / 1000).toFixed(1)}s)</span>
            </li>
          ))}
        </ol>
      )}

      {finished && last && (
        <div className="mt-3">
          <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">Result</p>
          <p className="mt-1 whitespace-pre-wrap text-sm text-black dark:text-white">{last.output}</p>
          <Link href={`/chains/${chainId}/media`} className="mt-2 inline-block text-sm underline text-zinc-600 dark:text-zinc-400">
            See everything this chain generated →
          </Link>
        </div>
      )}
    </section>
  );
}
