# ONE ROUTER

A self-hosted AI chat workspace and OpenAI-compatible API gateway. Connect your own OpenAI, Anthropic, Gemini, Ollama, or compatible providers and switch models in the same conversation.

![Animated preview of ONE ROUTER switching models and showing a chat reply](./apps/site/public/workspace-preview.svg)

## Install

Use Node.js 24 or newer.

1. **GitHub Release:** install the latest released CLI without waiting for npm publication.

   ```sh
   npm install -g https://github.com/Emmraan/one-router/releases/latest/download/onerouter.tgz
   one-router
   ```

2. **Run with `npx`:** available once `onerouter` is published to npm.

   ```sh
   npx onerouter
   ```

3. **Install globally from npm:** available once `onerouter` is published to npm.

   ```sh
   npm i -g onerouter
   one-router
   ```

See the [installation guide](./apps/site/content/docs/installation.mdx) for platform details, [Docker](./apps/site/content/docs/docker.mdx), or [build from source](./apps/site/content/docs/installation.mdx#build-from-source).

## What you can do

- Search and pin chats, attach files, or start a temporary chat.
- Connect OpenAI-compatible tools through your own gateway and model aliases.
- Keep data on your infrastructure and move it with an encrypted archive.

[Documentation source](./apps/site/content/docs) · [Run `/docs` locally](./apps/site/content/docs/development.mdx#run-the-docs-locally) · [MIT License](./LICENSE)
