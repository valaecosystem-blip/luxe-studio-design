<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Boss Panel structure

- All saved data goes through `src/lib/boss/store.ts` (zustand, browser storage), so it can move to a backend in one place.
- Every change calls `change(...)` there, which also writes the audit line; use `quiet(...)` only for view settings, because the history must be complete.
- Actions needing approval are stored as an `Effect` and run only inside `decide`, so nothing can bypass the Boss.
- The nine modules and their pages are declared in `src/lib/boss/modules.ts`; the sidebar, search and AYRA all read from it.
- The open page lives in the URL (`v`, `split`); on phones no `v` means AYRA fills the screen.
- Views use container queries (`@3xl:`), not screen breakpoints, because panes are resizable.
