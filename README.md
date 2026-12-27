# BookLink

BookLink helps readers sell used books and negotiate exchanges with an optional cash adjustment. This development build uses fictional data only. Keep it on localhost until the deployment checks below are complete.

## Local setup

From the Git repository root, use Node.js and npm. The audit used Node 24.18.0 and npm 11.16.0.

```powershell
npm.cmd ci --prefix backend
npm.cmd ci --prefix frontend
```

For a disposable demo, run **npm.cmd run seed --prefix backend** after installing dependencies. Open http://127.0.0.1:4177/login and choose Mira or Ravi, then Sign In. This command builds the separate demo client and starts a fresh loopback-only MongoDB replica set. It needs no cloud credentials. Stop with Ctrl+C. Restarting discards the demo changes. Both accounts are ordinary readers. The 36 fictional listings include two completed purchases, leaving 34 available books across six categories.

For regular development, use the following setup. The local backend/.env has already been created on the audit machine. For a fresh clone, copy backend/.env.example to backend/.env and set JWT_SECRET to the output of the following command. Keep the resulting file private.

```powershell
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Run these commands from the repository root in separate terminals. The backend launches a single-node MongoDB replica set on loopback port 27018 for transactions. It overrides MONGODB_URI for this process and stores data in .mongo-replica, separate from the old standalone database. The first run may download MongoDB.

```powershell
npm.cmd run dev:replica --prefix backend
npm.cmd run dev --prefix frontend
```

Open http://localhost:5173 and check http://localhost:4000/api/health for an ok response. The frontend defaults to http://localhost:4000/api. Set VITE_API_URL in frontend/.env to override it. Keep FRONTEND_URL aligned with the browser origin for Socket.IO. Use Ctrl+C in each terminal to stop. Run `npm.cmd run build --prefix frontend` to build the web client.

## Phase 0 audit · 2026-12-15

Both locked installs and direct dependency checks passed. Vite served the HTML and React entry modules and built 101 modules with stale browser metadata warnings. Browser interactions remain untested.

An isolated MongoDB 7.0.24 run with two fictional accounts verified the following.

| HTTP check | Observed |
| --- | --- |
| Health with database connected | 200 |
| Register and repeat the same email | 201 then 409 |
| Login and retrieve profile | 200 each |
| Anonymous profile and listing creation | 401 each |
| Create listing and browse | 201 then 200 with one result |
| Edit another account's listing | 403 |

The API now waits for MongoDB before listening. Missing configuration and an unreachable database both stopped startup in testing. Health reflects Mongoose connection state.

## Phase 1 · Accounts and permissions

Use http://localhost:5173 consistently. Cookies are tied to the hostname. Register with a fictional address and matching passwords of 10 or more characters (maximum 72 UTF-8 bytes). Open the local mail link in the backend terminal and click Verify email. Settings supports editing your profile, resending verification and signing out everywhere. Forgot password uses the same mail channel.

Build the frontend first with `npm.cmd run build --prefix frontend` to include the production routing test. Run `npm.cmd test --prefix backend` from the repository root. The tests start their own temporary MongoDB instance, which may download a binary on first run. They do not use the development database.

### Design and trade-offs

- A 15-minute signed access cookie identifies the session. Refresh rotates a random credential with a fixed seven-day deadline. MongoDB stores its digest and a TTL index removes expired records. Every protected request checks expiry, active account and session membership, trading a database lookup for immediate revocation. Old localStorage tokens no longer work.
- Verification links expire in one hour and reset links in 15 minutes. Each is consumed in a single conditional update. Password reset invalidates existing sessions. Development without SMTP prints links to the private terminal. Never publish those logs.
- A regular user can buy and sell. Authorization checks listing ownership, offer direction and transaction participation on the server. Reviews require a completed transaction. Public registration cannot grant admin access. Administrative accounts require a verified address, admin role and explicit adminApproved flag assigned by a trusted operator. This prevents prior self-registered admins from retaining privileges automatically.
- The browser check covered registration, verification, saved settings across reload and logout. Integration tests cover the API including duplicate registration, permissions, password reset, suspension and session rotation. Listing descriptions are now saved.

## Phase 2 · Marketplace

Use **List a book** with a verified account. A draft needs a title. Publishing needs an author, category, condition, city, sale price unless exchange-only, and two to six photographs. Put the front cover first and an interior page second. For defects, choose a used grade, describe the issue and include a close-up. The server enforces counts and file validity. Sellers are responsible for the accuracy of the photographs and descriptions.

- Upload JPEG, PNG or WebP up to 6 MB each and 32 megapixels. Sharp rotates, strips metadata and encodes a WebP with a maximum dimension of 1600 pixels. Development writes files under backend/uploads, outside Git. Keep this directory with the local database. Production requires CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET in the backend environment. Live Cloudinary delivery and cleanup have not been tested. Default Cloudinary URLs are public to anyone with the link even after pausing. Use only non-sensitive images.
- ISBN is optional. The verified-user metadata endpoint checks Google Books then Open Library. Set GOOGLE_BOOKS_API_KEY for dedicated quota. Verify the suggestions before publishing. Manual entry remains available during an outage.
- Search uses escaped case-insensitive substring matching for title, author and ISBN. This works for a small catalog but can scan many documents. Benchmark indexed search before scaling. Category, city, price, grade and exchange filters can be combined. Search and page selections are encoded in the URL.
- Dashboard lists drafts, paused and active listings. Preview, reorder photos and edit before publishing. Pausing hides a book from discovery and new offers. Under Saved, mutual matches show available exchange books you saved whose owners saved one of your available exchange books. This rule is deterministic and does not rank books by price or distance.

### Local verification

Run the backend tests and frontend build as above. In a disposable database the browser check covered desktop and mobile layouts, sign-in, two synthetic image uploads, preview, publication, pause, resume and author search. Google Books reported a daily quota error. The fallback returned metadata for ISBN 9780140328721 in a direct service check. Tests use mocked provider responses for repeatability. For a manual retest, publish a listing with non-sensitive photos, search from another account, save both accounts’ exchange listings reciprocally and check Saved → mutual matches. Pause one listing and confirm the match disappears.

## Phase 3 · Render deployment

For an isolated production preview, set BOOKLINK_DB_NAME to booklink_preview in Render. This overrides the database name in MONGODB_URI for application data. Grant the database user access to the preview database. Do not reuse legacy records without a migration.

The root render.yaml builds the React client and starts Express as one free web service. The production client calls /api on the same HTTPS origin. Express handles browser refreshes on nested pages, keeps missing API paths separate from React and serves hashed assets with immutable caching. The local Vite workflow is unchanged.

1. Connect the repository to a [Render Blueprint](https://dashboard.render.com/blueprints) on main. Check that the free plan is selected. [Free services](https://render.com/docs/free) sleep after inactivity and block common SMTP ports.
2. Use a dedicated MongoDB Atlas database with a database-scoped read/write user. Allow the service's outbound IP ranges in Atlas. Set MONGODB_URI with a database name, for example booklink_preview. Do not use the local database or production customer records.
3. Enter CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET in Render's environment settings. Use a separate image environment for this preview. Set RESEND_API_KEY and MAIL_FROM for a verified sender. Leave SMTP_URL unset for the Blueprint. Never commit the values or include them in VITE_* variables.
4. Render generates JWT_SECRET and provides RENDER_EXTERNAL_URL. Leave FRONTEND_URL unset unless using a custom HTTPS origin. TRUST_PROXY_HOPS is set to one for the expected reverse proxy. Verify it against the live forwarding chain before opening registration. Keep this setting unset locally.
5. Check /api/health, /books and a direct /settings refresh. Register a test reader, verify email, publish two non-sensitive photos, check mobile search, sign out, sign back in, delete the listing and verify asset cleanup. Check a restart for persistence. If startup fails, inspect the deployment logs without publishing secrets.

Local checks use a disposable database, mock email responses and dummy cloud settings. They do not confirm a live deployment, actual mail delivery or remote image storage.

### Before deployment

1. Use NODE_ENV=production, HTTPS, a strong JWT_SECRET, a mail provider and MAIL_FROM. Use the Render origin or set FRONTEND_URL to an exact origin without a trailing slash. Serve the API on the same site as the frontend for Strict cookies. Leave VITE_API_URL unset for same-origin hosting. Verify real delivery and proxy settings. Rate limiting currently uses process-local IP counters.
2. Before importing legacy accounts, reconcile case-insensitive email duplicates, normalize addresses, map buyer/seller roles to user and review any admin grants. Existing records were not migrated.
3. Check the deployed WebSocket connection and verify two independent sessions. Plan access controls for moderation before handling real reports.
4. Validate Cloudinary and repeat the reservation tests on an isolated hosted replica set.
5. The frontend ESLint configuration is still missing. Live Google Books results, mail delivery, hosted sockets and public deployment remain unverified.

## Phase 4 · Offers and handoffs

Send a purchase request or offer a published exchange book. For a cash adjustment choose who pays. BookLink records the agreement in rupees. Payment happens offline. Check Dashboard for incoming requests, sent offers and handoffs. The dashboard refreshes every 20 seconds.

Each counteroffer changes the revision so a delayed response cannot accept older terms. Acceptance claims all involved listings and closes competing requests in one MongoDB transaction. If either claim fails, both roll back. Retrying acceptance cannot create another deal.

Either participant can cancel before the first confirmation. The default deadline is 48 hours (RESERVATION_HOURS). A minute-by-minute check releases unconfirmed reservations and holds partially confirmed ones for manual review. Both confirmations are required for completion and reviews.

Local checks covered concurrent buyers, rollback, retries and expiry. In a browser, two fictional accounts exchanged books with a ₹50 adjustment. The first confirmation left the deal reserved and the second enabled reviews.

## Phase 5 · Consent and messaging

From a published listing, a verified reader can choose **Request chat**, select a reason and add up to 160 characters. The owner can accept, decline or block in **Messages**. Requests expire after seven days. The unique requester/listing index prevents repeated introductions even after a decline or expiry. Blocking permanently closes chats across all listings between the two accounts. Reports are stored for manual review. Approved admins can triage reports from Dashboard.

The API derives both identities from the session and listing. Only participants in an accepted conversation can load history or send messages. Each send increments a conversation sequence and writes the message in the same database transaction. This orders concurrent sends and conflicts with a simultaneous block. History loads 50 messages at a time. Opening a visible conversation acknowledges incoming messages through the newest loaded sequence.

Socket.IO sends a content-free refresh signal to the two users' rooms after a change. The client retrieves data through authenticated HTTP, including typing activity and receipts. A 30-second refresh handles missed signals. Notifications are in-app counts for pending incoming requests and unread messages. Socket rooms and rate limits are process-local. Chat text cannot change an offer or reservation.

Install both projects before testing. The integration test uses the frontend Socket.IO client against the local backend and a disposable replica set. Browser checks covered the introduction, acceptance, reply, unread count and saved history after signing back in.

## Phase 6 · Matching, reviews and reports

Dashboard → Wishlist includes unavailable saved items so they can be removed without exposing a hidden listing. Exchange matches pairs available swap listings when each owner saved the other book. A map keyed by book ID finds the reader's matching listings without exposing anyone else's wishlist. Pairs in the same city come first, then smaller absolute price gaps, with unknown gaps last within each city group. Stable pair IDs break ties. The offer form preselects the eligible book. Cash is always chosen separately.

Filter My listings by status. After both readers confirm a handoff, each can rate the other once from Handoffs. The review and updated rating are written in one database transaction. Reviews received appear on the dashboard and on the reader's listings. Public reviews omit transaction IDs.

Verified readers can report a listing or chat. Approved admins can open Dashboard → Manage reports, dismiss or mark a report reviewed, or pause a published listing. Pausing is reversible by the owner. The queue shows the submitted reason without exposing chat history. Resubmitting a report updates and reopens the same record. This is basic moderation. Larger catalogs will need pagination for dashboard pairs, reviews and reports.

Local verification covered the ranked match API, unavailable listings, permissions, review validation and report resolution. The browser check followed a matched pair to the preselected offer form and a fictional listing report through moderator review and closure.

## Phase 7 · Quality checks and local demo

Run these commands in order after installing both projects. Use npm instead of npm.cmd on Linux or macOS.

~~~powershell
npm.cmd run build --prefix frontend
npm.cmd test --prefix backend
npm.cmd run test:demo --prefix backend
~~~

The production-mode test serves the compiled React bundle with a temporary database, checks secure cookies, origin handling, invalid requests, routing and the absence of demo login options. A separate check rejects standalone MongoDB in production because trades require transactions. These local tests cannot validate hosted credentials, email delivery, image uploads or public connectivity.

The demo check fetches the compiled page and JS asset, signs in both readers, checks admin denial, cover delivery, messages and mutual matches, then negotiates a ₹50 swap, confirms both handoffs and submits a review through HTTP. It uses its own temporary data. This is an API test with static asset checks. Browser interaction is checked separately.

Manual walkthrough

1. Sign in as Mira, open Messages and inspect the two sample conversations.
2. Open Dashboard → Exchange matches, find Operating Systems and choose Offer this swap. Confirm Data Structures is selected. Add ₹50 payable by Mira and submit.
3. Sign out and sign in as Ravi. Accept the incoming swap and confirm its simulated handoff.
4. Return as Mira. Confirm the second handoff and leave a review. The matched books should now be unavailable in search.
5. Search for a nonexistent title and use Browse all books to recover.

The quality workflow runs on pushes to main, pull requests and manual dispatch. It builds, tests, and packages the production frontend for seven days. No deployment credentials are used and the workflow has no publish-to-host step. Deploy the integrated backend and frontend only after the hosted checks are authorized.

## Two-tab walkthrough on the hosted preview

A verified reader on the booklink_preview database can choose Dashboard → Create demo reader once. Open Ravi in another tab and keep the first tab on your own dashboard. Both tabs share the login session. Ravi has no separate password or administrator permissions. Use Return to my profile to switch back. Signing out ends both views.

Practice data includes five books per side, two incoming offers, reciprocal saves, a pending chat and a simulated accepted chat. Counter the purchase as yourself, refresh Ravi’s Sent view and accept there. Confirm the simulated handoff in each tab, then review. Practice ratings are excluded from public reviews and averages. New listings created in Ravi’s tab are practice listings. Your own new listings use the normal public flow. Use non-sensitive photos because hosted image URLs can be shared. Reopening Ravi preserves progress.
