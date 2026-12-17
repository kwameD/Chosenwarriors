# Chosen Warriors

Chosen Warriors is a Vite and React ministry website for prayer, events, community connection, and the Chosen to Rescue foundation.

## Local setup

Use Node.js 22.13+ (or 24 LTS) and run `npm ci`, then `npm run dev`. The public site runs at http://127.0.0.1:4173/ and administration at http://127.0.0.1:4173/#admin. The public site works without a password. Set a unique `ADMIN_PASSWORD` in the server environment or an ignored local `.env` and restart to enable the editor. Never prefix this variable with `VITE_`. For production Express hosting, serve the app over HTTPS so the secure cookie works.

## Tech Stack

- React
- Vite
- Tailwind CSS
- Express
- Nodemailer
- Lucide React
- Vitest
- React Testing Library

## Project Structure

```text
src/
  components/
    layout/       Shared page layout components
    ui/           Reusable UI primitives
  config/         Site-wide settings, navigation, and links
  content/        Ministry content displayed by sections
  sections/       Page sections composed by App.jsx
  test/           Test setup files
server/           Express backend for email delivery and production hosting
```

## Email Setup

Contact messages and prayer requests are saved before the backend attempts email notification to `chosenwarriorsofficial@gmail.com`. Local development can use SMTP by copying `.env.example` to `.env` and adding ministry email credentials:

```bash
cp .env.example .env
```

Without SMTP variables, the local backend saves records to the inbox without sending or logging message contents. Newsletter subscriptions are deduplicated by email. No marketing emails are sent automatically.

In production, Terraform deploys an AWS Lambda API and configures Amplify to proxy `/api/*` to it. Deploy the Terraform changes before releasing a frontend build that needs the new admin routes. The AWS API stores new submissions in a separate DynamoDB table. Historical emails and local SQLite records are not imported. Production email is sent through AWS SES, not Gmail SMTP. After `terraform apply`, verify the SES sender identity email sent to `chosenwarriorsofficial@gmail.com`. If the AWS account is still in the SES sandbox, request production access before sending to unverified recipients.

## Database

The backend uses SQLite through Node's built-in `node:sqlite` module. By default, records are stored at `data/chosen-warriors.sqlite`, which is ignored by Git. The database stores contact messages, prayer requests, newsletter signups, and admin-edited site content. Images are stored in an uploads directory alongside the database. Treat the database as confidential. Published content, event passcodes and uploaded images are public.

## Admin Editing

Visit `#admin` to search prayer requests, contact messages and subscribers. The editor manages event details, the homepage highlight, photos and cropping, leadership, testimonies, the featured YouTube sermon and community links. Changes across sections are published together. Sign out when finished. Local sessions use HTTP-only cookies; AWS sessions use revocable tokens with an eight-hour lifetime.

Set the sensitive Terraform variable `admin_password` using your secure deployment environment. Avoid passwords in CLI history. Protect the Terraform state. Configure the SES sender and verify the admin login, inbox and upload flow after deploying. Email delivery failures do not remove saved submissions.

## Scripts

```bash
npm run dev
npm run build
npm run preview
npm test
npm run test:all
npm run test:unit
npm run test:integration
npm run test:regression
npm run test:e2e
npm run test:e2e:headed
```

## Testing

The test suite is organized by purpose:

- Unit tests cover reusable UI components.
- Integration tests cover interactive component behavior.
- Regression tests cover the main page structure and key calls to action.
- End-to-end tests run on a dedicated server on port 4198 with an isolated SQLite database and email disabled. They cover visitor navigation, forms, layout, login, publication, and sign-out. Lambda unit tests mock AWS requests.

Run everything with:

```bash
npm run test:all
```

Before the first local E2E run, install Chromium:

```bash
npx playwright install chromium
```

## Deployment

The repository includes an AWS Amplify build specification in `amplify.yml`. The production build outputs to `dist/`.
