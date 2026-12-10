# Prompt Chains

Superadmin tool for building multi-step AI prompt chains for Caption the City. It shares the main app's Supabase database.

- Create, edit, duplicate and delete chains
- Create, edit, delete and reorder steps
- Run a chain on a photo with Claude, watching each step finish
- View everything a chain generated, with each step's exact prompt and output
- System, light and dark themes

Each step can use `{{previous}}` (the last step's output) or `{{step:N}}` (a specific step's output). If a later step uses neither, the previous output is added to the end of its prompt.

## Security

Every route needs Google sign-in and `profiles.is_superadmin = true`, and RLS enforces the same rule in the database (`supabase/prompt-chains.sql`).

## Environment variables

| Name | Value |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | same as the main app |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | same as the main app |
| `ANTHROPIC_API_KEY` | for running chains (Secret) |
