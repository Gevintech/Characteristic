# Working on this project from an Android phone

You don't need a PC.

- **Play / test the app:** open the Vercel URL in Chrome, then choose ⋮ → *Add to Home screen* (or *Install app*). It then runs full-screen and offline.
- **Ask for changes:** use Claude Code in the Claude app (claude.ai/code). The work runs in the cloud and is pushed to GitHub.
- **Review changes:** the GitHub app shows commits, pull requests and the CI results (green ✓ / red ✗).
- **Deploy:** connect the GitHub repo to Vercel once, from vercel.com in your phone's browser. Every push to `main` then deploys automatically, and every pull request gets a preview link.
- **Secrets (Phase 3):** add Supabase keys in GitHub → Settings → Secrets and in Vercel → Project → Environment Variables. Never paste keys into code or chat.
