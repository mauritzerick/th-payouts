# VND bulk payouts

Internal desk for a single VND settlement. Operations enters the amount. Anything over **150,000,000 VND** is split into legs and sent as one HelloClever batch.

The payee on first load matches the usual Thinking Horizon settlement. It is saved in the browser, so the next payout only needs an amount.

## Run

```bash
npm install
cp .env.example .env.local
npm run build
npm run start
```

Open [http://localhost:3010](http://localhost:3010). The server listens on this machine only, so another device on the network cannot send a payout. Set `DESK_PASSWORD` in `.env.local`. The desk and the payout API stay closed until that password is entered. Use `npm run dev` while editing the desk, then build and start again before a live settlement.

## API key

Sending stays off until both HelloClever headers are in `.env.local`:

```bash
CLEVER_APP_ID=
CLEVER_SECRET_KEY=
```

The desk posts to `POST /api/v2/payouts` on `https://api-merchant.helloclever.co` with `app-id` and `secret-key`. Keys stay on the server.

Webhook URL and authorization can be typed on the desk, or set as `CLEVER_WEBHOOK_URL` and `CLEVER_WEBHOOK_AUTH` and left blank on the form.

Set `CLEVER_DRY_RUN=true` to rehearse the queue without calling HelloClever. Leave it unset once the key is in place.

## Split

| Amount | Legs |
| --- | --- |
| 100,000,000 | one payout |
| 150,000,000 | one payout, at the cap |
| 299,000,000 | 150,000,000 + 149,000,000 |
| 450,000,000 | 150,000,000 + 150,000,000 + 150,000,000 |

Each leg is at least 10,000 VND. A remainder that would fall under that minimum is pulled back so the last leg stays valid. The desk stops at 100 legs (15 billion VND).
