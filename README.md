# MyMeMo

MyMeMo is a flashcard app for organizing topics, quizzes, and cards, then studying them one card at a time. You can use it as a guest or create an account to access your data across devices.

**Live app:** [https://mymemo.party](https://mymemo.party)

## Features

- Create and organize topics, quizzes, and flashcards.
- Study cards one at a time and move between cards.
- Choose a gallery icon or upload a custom cover image.
- Use the app as a guest, with guest data saved in that browser.
- Import guest data into an account.
- Create an account, verify an email address, sign in, reset a password, and change an account email.
- Manage account settings, including account deletion.
- Switch between day and night themes.
- Read the [Terms of Use](https://mymemo.party/terms-of-use).

Guest data is saved in the browser on that device. It does not automatically sync to another device or get backed up to an account. Clearing the browser’s site data may remove it. If you create an account, you can import your guest data into it.

## UI design previews

These boards show the app’s screen layouts and user flows. They are design mockups, not screenshots of the deployed app.

### Day theme

![MyMeMo day-theme UI mockup](./wireframeDay.png)

### Night theme

![MyMeMo night-theme UI mockup](./wireframeNight.png)

## Hosting and services

- **Frontend:** Cloudflare Pages
- **API:** Render
- **Database:** Render-managed PostgreSQL
- **Image storage:** Cloudflare R2
- **Email:** Resend

The frontend is available at `https://mymemo.party`. The API is available at `https://api.mymemo.party`; its health endpoint is `https://api.mymemo.party/api/health`.

Account data is stored in PostgreSQL. Guest data is stored in the guest’s browser. Uploaded images are stored in R2, while image keys are stored in PostgreSQL. The API uses Resend for account-related email.

## Tech stack

- **Frontend:** React, Vite, React Router, Redux Toolkit, and Redux Persist
- **Backend:** Node.js and Express
- **Database:** PostgreSQL, managed with `node-pg-migrate`
- **Image storage:** Cloudflare R2, accessed through its S3-compatible API
- **Email:** Resend

## Run locally

These steps are optional. They are for developers who want to run a separate copy of MyMeMo on their own computer. They do not change or connect to the live app.

### Requirements

- Node.js **20.19+** or **22.12+**
- PostgreSQL
- A Resend account with a verified sending domain if you want to test email-based account flows

### 1. Install frontend dependencies

From the project root:

```powershell
npm install
```

### 2. Create a local PostgreSQL database

Start PostgreSQL and create an empty database for development. For example, you could name it `mymemo_dev`. Keep your local database username, password, and database name handy for the next step.

### 3. Configure and start the API

Open a second terminal:

```powershell
cd server
npm install
Copy-Item .env.example .env
```

Edit `server/.env`. Set `DATABASE_URL` to your local PostgreSQL connection string, and replace `SESSION_SECRET` with a long, random value. For local development, use:

```env
PORT=5000
DATABASE_URL=postgresql://DB_USER:DB_PASSWORD@localhost:5432/DB_NAME
SESSION_SECRET=replace-with-a-long-random-secret
WEB_ORIGIN=http://localhost:5173
IMAGE_STORAGE=local
```

To test verification, password reset, and account email messages, configure Resend in `server/.env`:

```env
EMAIL_PROVIDER=resend
EMAIL_FROM=MyMeMo <your-verified-sender@example.com>
EMAIL_API_KEY=your-resend-api-key
SUPPORT_EMAIL=your-support-address@example.com
```

To use a Cloudflare R2 bucket locally instead of local disk, set `IMAGE_STORAGE=r2` and provide these values in `server/.env`:

```env
R2_ACCOUNT_ID=your-cloudflare-account-id
R2_BUCKET_NAME=your-bucket-name
R2_ACCESS_KEY_ID=your-r2-access-key-id
R2_SECRET_ACCESS_KEY=your-r2-secret-access-key
```

Keep `.env` private. Do not commit real credentials, passwords, or API keys.

Run the database migrations and start the API from the `server` directory:

```powershell
npm run migrate -- up --envPath .env
npm start
```

The API listens at `http://localhost:5000`. Check that it is running at:

```text
http://localhost:5000/api/health
```

### 4. Start the frontend

In another terminal, from the project root:

```powershell
npm run dev
```

Open the local address printed by Vite, usually:

```text
http://localhost:5173
```

The frontend uses `http://localhost:5000` for the API by default. To use a different API address, set `VITE_API_URL` in a root-level `.env` file:

```env
VITE_API_URL=http://localhost:5000
```

### Useful commands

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

## Production configuration

Production settings and secrets are stored in the hosting providers’ dashboards, not in the frontend code or Git repository.

The API uses environment variables for its database connection, session secret, email provider and credentials, allowed frontend origin, and R2 credentials. The frontend build uses `VITE_API_URL` to locate the API.

Never put database credentials, session secrets, Resend API keys, or R2 credentials in frontend variables or committed files.

## Project status

MyMeMo is deployed at [mymemo.party](https://mymemo.party). The frontend is hosted on Cloudflare Pages, the API and PostgreSQL database are hosted on Render, uploaded images use Cloudflare R2, and account-related email is sent through Resend.