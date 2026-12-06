# MyMeMo

MyMeMo is a flashcard app for organizing topics, quizzes, and cards, then studying them in a focused card view. It supports guest use, user accounts, and day and night themes.

## UI design previews

These boards show the app’s screen layouts and user flows. They are design mockups, not screenshots of a deployed app.

### Day theme

![MyMeMo day-theme UI mockup](./wireframeDay.png)

### Night theme

![MyMeMo night-theme UI mockup](./wireframeNight.png)

## Features

- Create and organize topics, quizzes, and flashcards.
- Study quiz cards one at a time and move between cards.
- Choose a gallery icon or upload a custom cover image.
- Use the app as a guest, with guest data saved in the browser.
- Create an account and import guest data into it.
- Verify an email address, sign in, reset a password, and change an account email.
- Manage account settings, including account deletion.
- Switch between day and night themes.

## Tech stack

- **Frontend:** React, Vite, React Router, Redux Toolkit, and Redux Persist.
- **Backend:** Node.js and Express.
- **Database:** PostgreSQL, managed with `node-pg-migrate`.
- **Email:** Resend for verification, password reset, and account email messages.
- **Image uploads:** Stored on the API server’s local filesystem during development.

## Run locally

### Requirements

- Node.js **20.19+** or **22.12+**.
- PostgreSQL.
- A Resend account and verified sender address if you want to test email-based account flows.

### 1. Install frontend dependencies

From the project root:

```powershell
npm install
```

### 2. Configure and start the API

Open a second terminal:

```powershell
cd server
npm install
Copy-Item .env.example .env
```

Edit `server/.env` and set the database connection and session secret. For local development, set the frontend origin to Vite’s default address:

```env
PORT=5000
DATABASE_URL=postgresql://DB_USER:DB_PASSWORD@localhost:5432/DB_NAME
SESSION_SECRET=replace-with-a-long-random-secret
WEB_ORIGIN=http://localhost:5173
```

To enable verification, password reset, and email-change messages, configure Resend in the same file:

```env
EMAIL_PROVIDER=resend
EMAIL_FROM=MyMeMo <your-verified-sender@example.com>
EMAIL_API_KEY=your-resend-api-key
SUPPORT_EMAIL=your-support-address@example.com
```

Keep `.env` private. Do not commit real credentials or API keys.

Run the database migrations and start the API from the `server` directory:

```powershell
npm run migrate -- up --envPath .env
npm start
```

The API listens on `http://localhost:5000`. You can check that it is running at:

```text
http://localhost:5000/api/health
```

### 3. Start the frontend

In another terminal, from the project root:

```powershell
npm run dev
```

Open the local address printed by Vite, usually:

```text
http://localhost:5173
```

The frontend uses `http://localhost:5000` for the API by default. To use a different API address, set `VITE_API_URL` in a root-level `.env` file.

## Useful commands

Run these from the project root:

```powershell
npm run dev
npm run build
npm run preview
```

Run these from the `server` directory:

```powershell
npm start
npm run migrate -- up --envPath .env
```

## Project status

MyMeMo is under active development and has not been deployed yet. Account data is stored in PostgreSQL. Guest data is stored in the user’s browser. Uploaded images are currently stored on the API server’s local filesystem; object storage and production hosting are still planned.

The UI boards above are mockups. Add screenshots of the running app and its live URL here after deployment.