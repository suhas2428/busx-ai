# BUSX AI

**Your Voice. Your Journey. Your Bus.**

A voice-first, multilingual and accessible bus booking app for India. A passenger can book by talking, typing or tapping, and can switch between them at any point.

Without credentials the app runs in **demo mode**: sample buses, a simulated payment and simulated messages, all labelled as such on screen and on the ticket.

## Run it

Needs Node 22 or newer and PostgreSQL 16.

```bash
npm install
```
```bash
cp .env.example .env
```
Fill in `DATA_ENCRYPTION_KEY` (`openssl rand -base64 32`), `CRON_SECRET`, `ADMIN_EMAIL` and `ADMIN_PASSWORD`, then:

```bash
docker compose up -d
```
```bash
npm run db:deploy && npm run db:seed
```
```bash
npm run dev
```

Open http://localhost:3000. The admin dashboard is at `/admin`.

## Check it

| Command | What it covers |
| --- | --- |
| `npm test` | Booking, seat holds, payments, webhooks, refunds, conversation, languages, PDF tickets. |
| `npm run voice:clips` | Records the common Tamil sentences again, after a phrase has changed. Needs `ffmpeg`. |
| `npm run test:e2e` | A real browser against a production build: booking by text, form, voice and keyboard; failures; accessibility; admin. Run `npm run build` first. |
| `npm run typecheck`, `npm run lint` | Types and code rules |

Create the two test databases once:

```bash
docker compose exec db sh -c "createdb -U busx busx_test && createdb -U busx busx_e2e"
```
```bash
DATABASE_URL="postgresql://busx:busx@localhost:5432/busx_test" npm run db:deploy && DATABASE_URL="postgresql://busx:busx@localhost:5432/busx_test" npm run db:seed
```
The first browser run also needs `npx playwright install chromium`.

Browser tests replace the microphone and speech engine with stand-ins.

## How it fits together

```
voice, typing, buttons
        │  Action
        ▼
POST /api/voice/conversation ─► conversation engine ─► booking service ─► bus partner
        ▲                          (src/conversation)    (src/server/booking) ├► payments
        └── reply + screen state                                              └► messages
```

- **The home page is an ordinary booking page.** From, To, date and passengers are boxes on the screen, and they fill in by themselves as the passenger speaks. Either way leads to the same booking.
- **Opening the app starts the conversation.** The assistant speaks, plays a tone and listens on every booking screen, through silence and lost connections, until it hears "stop listening". Two things belong to the browser and cannot be skipped by any website: its own microphone question, once per device, and in some browsers one touch before the first sound. An app installed on the home screen may speak without that touch.
- **Tamil has a voice of its own.** It is a free, open model by AI4Bharat at IIT Madras, taught from recordings of Tamil speakers, and it runs inside this server. Numbers, times, fares, names and English words are written in Tamil first, so they are said the Tamil way. Fixed sentences and the sample timetable are recorded in advance (`npm run voice:clips`) and start at once. Names and other personal details are spoken by the server and never stored. Details and licence: [`models/tamil-voice`](models/tamil-voice/README.md).
- **What is heard is what is shown.** If a device has no voice for a language, a Hindi voice reads the same words written in Hindi letters.
- **Whisper listens.** English words written in Indian scripts, such as "நோ நீட்" for "no need", are understood. If Whisper does not answer, the browser's own recognition takes over.
- **Heard twice before it is refused.** The recogniser's other guesses are checked against the question that was asked, and anything unusable is repeated back with the choices.
- **Only "pay now" pays.** Said aloud after hearing the total. "Yes", typed words and reloads never start a payment.
- **One engine for every input.** Voice, text and buttons send the same actions, so any screen can continue any conversation.
- **The language model only interprets words.** It returns a structured guess, which is validated. It cannot hold seats, pay or cancel.
- **A booking is confirmed only after** the server has verified the payment *and* the bus partner has accepted the seats. If the partner refuses, a refund starts.
- **Providers are replaceable.** Speech, buses, payments and messages each sit behind an interface with a live and a demo adapter.

| Folder | Contents |
| --- | --- |
| `src/domain` | Languages, cities, types, validation rules |
| `src/conversation` | Understanding, steps, replies |
| `src/server` | Booking, bus, payments, messages, tickets, voice, admin |
| `src/voice`, `src/components/voice` | Microphone, playback, interruption, states |
| `src/app` | Screens and API routes |

## Going live

Set `DEMO_MODE="false"`. A service without credentials then reports an error instead of simulating. `.env.example` describes every setting. All of these stay on the server.

| Service | Settings | You also need |
| --- | --- | --- |
| Bus inventory | `BUS_PROVIDER_URL`, `BUS_PROVIDER_API_KEY` | A contract with an inventory partner. Map its fields in `src/server/bus/http.ts`, and match its city and stop IDs. |
| Razorpay | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | A webhook to `/api/payments/webhook` for `payment.captured`, `payment.failed`, `refund.processed`, `refund.failed` |
| Whisper (Groq) | `GROQ_API_KEY` | A free Groq account. It only listens. Tamil is spoken by the built-in voice, and other languages by the device's own. Speech is sent to Groq and not stored here. The free plan allows about 200 answers a day for the whole site (100 for each of two models). When it is used up, or without a key, the browser's own recognition is used, which may send audio to the browser's maker. `GET /api/voice/check?language=ta` shows whether it works. |
| BHASHINI | `BHASHINI_USER_ID`, `BHASHINI_API_KEY`, `BHASHINI_PIPELINE_ID` | An approved account. Adds translation, and speech for the languages Whisper does not cover. |
| Claude | `ANTHROPIC_API_KEY` | For free-form speech. Without it, built-in rules handle common phrases. The default model needs 30-day data retention on the account. |
| WhatsApp Cloud API | `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN` | An approved ticket template |
| SMS (MSG91) | `MSG91_AUTH_KEY`, `MSG91_TEMPLATE_ID` | DLT registration |
| Email (Resend) | `RESEND_API_KEY`, `EMAIL_FROM` | A verified sending domain |

Also needed in production:

- **HTTPS** and the real `APP_URL`. Browsers allow the microphone only over HTTPS, and the session cookie is marked secure from this setting.
- **A schedule** that calls `POST /api/cron/maintenance` every minute with `Authorization: Bearer $CRON_SECRET`. It releases expired holds, settles unclear payments and removes old data.
- **A proxy that sets `x-forwarded-for`** itself. Rate limits rely on it.
- **A safe copy of `DATA_ENCRYPTION_KEY`.** Losing it makes stored passenger details unreadable.

### On Vercel

`vercel.json` holds the region and the maintenance schedule. Each production build also updates the database and creates the admin account and, in demo mode, the sample buses.

1. Import the repository and connect a PostgreSQL database, such as Supabase or Neon from the Vercel Marketplace, which add the settings the app needs. Place it in Mumbai, or change `regions` to match.
2. Set `APP_URL`, `DATA_ENCRYPTION_KEY`, `CRON_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` and `DEMO_MODE` for Production.
3. Deploy.

Supabase offers a web API over the same database. A migration closes every table to it, because the app never uses it and the tables hold passenger details. New tables need the same: `ALTER TABLE "Name" ENABLE ROW LEVEL SECURITY;`. A test checks this.

The free plan runs the schedule at most every 15 minutes. That is enough for the demo. Real payments need the every-minute schedule, which requires a paid plan or another scheduler.

## Known limits

- Menus, labels and some longer replies are in English. The assistant's main phrases are hand-written in 10 languages and need review by native speakers. The other 13 need BHASHINI translation and fall back to English without it.
- Live integrations follow each provider's published interface but have not been run against real accounts.
- Automated accessibility checks pass, but no one has yet tested it with a real screen reader or with disabled passengers. Do this before launch.
- Browser speech support varies. Where it is missing, the app says so and typing works throughout.
- PDF tickets have no letter shapes for Ol Chiki (Santali) or Meitei Mayek (Manipuri).

The fonts in `src/server/ticket/fonts` are under the SIL Open Font License, included beside them.
