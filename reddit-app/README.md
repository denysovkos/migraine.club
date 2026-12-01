# migraineclub: Reddit app for r/MigraineClub

A [Devvit](https://developers.reddit.com/) app. Reddit hosts and runs it, so it needs no API keys or secrets.

## Blog sharing

Every hour (`scheduler.tasks.blog-sync` in `devvit.json`), on Reddit's servers, the app reads
`https://www.migraine.club/blog/feed.xml` and shares the next unshared blog post to the subreddit
it's installed in, as a link post from the app account.

- It posts at most one per run, oldest first, and only posts from the last 14 days.
- It tracks shared posts by slug (the RSS `guid`) in the app's Redis (`blog:shared`, per
  subreddit). Editing a post never reposts it, but renaming its file would.
- Moderators can share right away from the subreddit menu: **Share new blog post now**.
- Feed parsing and post selection are in `src/core/blogFeed.ts` (unit tested). Reddit and Redis
  calls are in `src/core/blogSync.ts`.

Blog posts themselves live in `../apps/server/content/blog/`. See the README there.

## Deploy

Nothing runs on your machine. Reddit hosts the app, and the `Reddit app deploy` GitHub workflow
(`.github/workflows/reddit-app.yml`) uploads a new version whenever `reddit-app/` changes on `main`.

One-time setup:

1. Run `npx devvit login` once in this folder, as the app owner. Copy the whole content of
   `~/.devvit/token` into the GitHub repository secret `DEVVIT_AUTH_TOKEN`. If the token later
   expires, the workflow fails, and you repeat this step.
2. In the Actions tab, run **Reddit app deploy** → `upload`. An uploaded version can only be
   installed on subreddits with fewer than 200 members. For a bigger r/MigraineClub, run it with
   `publish`, which submits the app for Reddit's review.
3. As a moderator, install the app on r/MigraineClub from
   https://developers.reddit.com/apps/migraineclub.

After that, publishing a blog post is all it takes. Within about an hour of the post going live,
the app shares it. The app fetches from `www.migraine.club` (the bare domain redirects there), so Reddit reviews that domain on upload.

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
