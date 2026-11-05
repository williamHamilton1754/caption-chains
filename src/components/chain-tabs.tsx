import Link from "next/link";

export function ChainTabs({ chainId, active, runCount }: { chainId: number; active: "steps" | "media"; runCount: number }) {
  const tabs = [
    { key: "steps", label: "Steps", href: `/chains/${chainId}` },
    { key: "media", label: `Generated media (${runCount})`, href: `/chains/${chainId}/media` },
  ];

  return (
    <nav className="mt-6 flex gap-1 border-b border-black/10 dark:border-white/10">
      {tabs.map((tab) => (
        <Link
          key={tab.key}
          href={tab.href}
          aria-current={active === tab.key ? "page" : undefined}
          className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${
            active === tab.key
              ? "border-foreground text-black dark:text-white"
              : "border-transparent text-zinc-500 hover:text-black dark:text-zinc-400 dark:hover:text-white"
          }`}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
