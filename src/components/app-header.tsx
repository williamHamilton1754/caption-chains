import Link from "next/link";
import { signOut } from "@/app/actions";
import { getAdminSession } from "@/lib/admin";
import { ThemeToggle } from "./theme-toggle";

export async function AppHeader() {
  const { user } = await getAdminSession();

  return (
    <header className="border-b border-black/10 bg-white dark:border-white/10 dark:bg-zinc-950">
      <nav className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3 sm:px-6">
        <Link href="/" className="font-semibold text-black dark:text-white">
          ⛓️ Prompt Chains
        </Link>
        <div className="ml-auto flex items-center gap-3 text-sm">
          <ThemeToggle />
          {user && (
            <>
              <span className="hidden text-zinc-500 md:inline dark:text-zinc-400">{user.email}</span>
              <form action={signOut}>
                <button type="submit" className="text-zinc-600 hover:text-black dark:text-zinc-400 dark:hover:text-white">
                  Sign out
                </button>
              </form>
            </>
          )}
        </div>
      </nav>
    </header>
  );
}
