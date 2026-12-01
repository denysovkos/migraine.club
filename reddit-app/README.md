# migraineclub: Reddit app for r/MigraineClub

A [Devvit](https://developers.reddit.com/) app. Reddit hosts and runs it, so it needs no API keys or secrets.

## Blog sharing

Every hour (`scheduler.tasks.blog-sync` in `devvit.json`), on Reddit's servers, the app shares the next unshared blog post to the subreddit it's installed in. It posts the **full text** from the app account, ending with a link to the original and the not-medical-advice note.

- **Where the posts come from:** they're **bundled into the app**. Reddit rejected the app's request to fetch from `migraine.club`, and app settings hold at most 250 characters. `npm run generate` (`scripts/generate-posts.ts`, run before every build) writes the recent and upcoming posts from `apps/server/content/blog/` into `src/generated/posts.json`. That file is git-ignored but included in the source zip for Reddit's review. When a post is merged, the **Reddit app deploy** workflow publishes a new version.
- **Which posts get shared:** at most one per run, oldest first. The hourly run shares a post at **14:00 UTC on its date** (`SHARE_HOUR_UTC`); the moderator menu shares a due post right away. Only posts from the last 14 days.
- **Duplicates:** shared slugs are tracked in the app's Redis (`blog:shared:text`, per subreddit). Editing a post never reposts it, but renaming its file would.
- **Share right away:** moderators can use the subreddit menu, **Share new blog post now**.

Blog posts themselves live in `../apps/server/content/blog/`. See the README there.

## Deploy

Nothing runs on your machine. The **Reddit app deploy** GitHub workflow (`.github/workflows/reddit-app.yml`) does everything:

- **When `reddit-app/` or a post in `apps/server/content/blog/` changes on `main`:** it waits until every post whose date has come is live on www.migraine.club. Then it publishes a new version, with the posts bundled in, and upgrades the install on every subreddit in `SUBREDDITS` (r/MigraineClub and r/migraineclub_dev). Reddit reviews the version in the background, and it's usable right away as an unlisted app.
- **Every day (05:30 UTC):** it uses the saved login, which refreshes it when needed, and fails loudly if the login no longer works.

All CLI calls go through `scripts/devvit-ci.sh`, which fails the run if the CLI stops at a prompt or prints `Error:`, even when it exits 0.

**Login rotation:** every job restores the login from the `DEVVIT_AUTH_TOKEN` secret into `~/.devvit/token`, and the CLI refreshes it there when its access token has expired. `scripts/devvit-login.sh save` then writes the refreshed login back into the secret. With the daily run, the login keeps itself current, and nobody needs to run `devvit login` again. Saving needs the `DEVVIT_SECRET_WRITER` secret: a fine-grained personal access token limited to this repository, with **Secrets: Read and write**. Without it, runs still work but warn that the refreshed login wasn't saved.

Only if the login is ever revoked: run `npx devvit login` in this folder, then `gh secret set DEVVIT_AUTH_TOKEN < ~/.devvit/token`.

---

# Devvit Mod Tool Template

A template for building Reddit moderation tools using Devvit web. This template provides a complete foundation for creating custom moderation tools with bulk comment management capabilities.

## Features

This template includes a working mod tool called **"Mop"** that demonstrates:

- **Bulk Comment Management**: Remove or lock multiple comments at once
- **Thread-level Actions**: "Mop comments" - Remove/lock a comment and all its replies
- **Post-level Actions**: "Mop post comments" - Remove/lock all comments on a post
- **Flexible Options**:
  - Remove comments, lock comments, or both
  - Skip distinguished comments (moderator/admin posts)
- **Permission Checks**: Only moderators with proper permissions can use the tool
- **User-friendly Forms**: Interactive forms with clear options and validation

## Tech Stack

- [Devvit](https://developers.reddit.com/): Reddit's platform for building and deploying apps
- [Vite](https://vite.dev/): Fast build tool for the web components
- [Hono](https://hono.dev/): Lightweight web framework for backend logic
- [TypeScript](https://www.typescriptlang.org/): Type-safe development

## Getting Started

1. **Clone this template** or use it as a starting point for your mod tool
2. **Install dependencies**:
   ```bash
   npm install
   ```
3. **Configure your app** in `devvit.json`:
   - Update the app name
   - Set your development subreddit
4. **Start developing**:
   ```bash
   npm run dev
   ```
5. **Test your changes** in your development subreddit

## Project Structure

```
src/
├── index.ts          # Main server setup with Hono routes
├── core/
│   └── nuke.ts       # Core moderation logic for bulk operations
└── routes/
    ├── api.ts        # Public API endpoints
    ├── forms.ts      # Form submission handlers
    ├── menu.ts       # Context menu item handlers
    └── triggers.ts   # App lifecycle triggers
```

## Customizing Your Mod Tool

This template is designed to be easily customizable:

1. **Modify existing actions**: Edit the nuke functionality in `src/core/nuke.ts`
2. **Add new menu items**: Update `devvit.json` and add handlers in `src/routes/menu.ts`
3. **Create new forms**: Add form definitions and handlers in `src/routes/forms.ts`
4. **Add API endpoints**: Extend `src/routes/api.ts` for external integrations

## Commands

- `npm run dev`: Starts development mode with live reload on your test subreddit
- `npm run build`: Builds your mod tool for production
- `npm run deploy`: Uploads a new version of your app to Reddit
- `npm run launch`: Publishes your app for review and public use
- `npm run login`: Authenticates your CLI with Reddit
- `npm run type-check`: Runs TypeScript type checking, linting, and formatting

## How It Works

The template demonstrates Reddit mod tool development through the "Mop" feature:

1. **Context Menu Integration**: Click on the Mod Shield icon in a comment to see custom mod actions
2. **Permission Validation**: Automatically checks if the user has moderation permissions
3. **Interactive Forms**: Presents options through Reddit's native form system
4. **Reddit API**: Processes multiple comments using Reddit's API

## Development Notes

- **Permissions**: The app requires `reddit: true` permission to access Reddit's API
- **User Types**: Menu items are restricted to `moderator` user type

## Deployment

1. Test thoroughly in your development subreddit
2. Run `npm run deploy` to upload your app
3. Use `npm run launch` to submit for Reddit's app review process
4. Once approved, users can install your mod tool from Reddit's app directory

This template provides everything you need to build powerful, user-friendly moderation tools for Reddit communities.
