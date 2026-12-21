# TeleCore Web

A self-hosted Telegram web-client starter. It uses GramJS (Telegram MTProto API) from a Node.js server.

## What is included

- Phone-number login and Telegram login code flow
- Two-step verification password flow
- Dialog list, recent message history and text sending
- Responsive dark interface
- Server-side Telegram client objects (the browser never receives the MTProto session string)

## Requirements

- Node.js 18 or newer
- Your own Telegram API ID and API Hash from https://my.telegram.org

## Run locally

1. Install Node.js.
2. Copy `.env.example` to `.env`.
3. Put your API ID and API Hash in `.env`.
4. Set `SESSION_SECRET` to a long random value.
5. In this folder run:

   ```bash
   npm install
   npm start
   ```

6. Open http://localhost:3000

## Important security and deployment notes

- This starter keeps Telegram client objects in server memory. Restarting the server ends active client sessions; it does not persist Telegram session strings to disk.
- Do not deploy this publicly as-is. Before public hosting, add HTTPS, CSRF protection, rate limiting, secure session storage, account isolation, audit logging and a production session store.
- Never ask users to send you their Telegram login codes or two-step verification passwords. Users should enter credentials only into their own trusted deployment.
- Keep `.env` private and never commit it to GitHub.
- Follow Telegram API terms and branding requirements. This is an independent client and is not an official Telegram product.
- This starter focuses on text conversations. Media upload/download, group/channel administration, inline bots, calls and secret chats are not implemented.
