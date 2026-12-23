# Bibliotheca Pro — Private Library Management (PRD)

## Problem Statement
Software for private library owners to manage their library business: student profiles, self attendance (button click / QR), book management, seat management (fixed monthly or daily/shift dynamic), library admin profile, rights console, student fee management (manual cash/offline), time management, admin console, public landing page.
Auth: Email/password only; Google sign-in has been removed. Current requirements and verification at the end of this document supersede historical entries.

## Stack
React + Tailwind/Shadcn frontend, FastAPI backend, MongoDB, jsPDF, Emergent Google Auth, Emergent crons.

## Implemented
- MVP: landing page, email/password + Google auth, admin console (seat map, students, attendance, books, fee ledger), student dashboard
- APIs: /api/auth, /api/seats, /api/students, /api/attendance, /api/books, /api/fees, /api/cron/shift-cleanup
- Seeded demo data
- PDF fee receipts (jsPDF) — student can download receipt
- Profile edit modal for admin + student (PUT /api/auth/profile)
- Auto shift transfer cron (.emergent/crons.yml → /api/cron/shift-cleanup)

## June 2026 fixes (this session)
- Fixed backend hard crash: /app/backend/models/profile.py had JavaScript import syntax → rewritten as valid Python
- AdminDashboard.js: added ProfileEditModal import + state + "Edit Profile" button (data-testid=admin-edit-profile-btn)
- StudentDashboard.js: removed DOM-listener hack, added real React "Edit Profile" button (data-testid=student-edit-profile-btn)
- Verified via testing agent: 20/20 backend pytest, all frontend flows pass (/app/test_reports/iteration_3.json)

## Backlog
- P0: Replace hardcoded mock data — AdminDashboard KPI cards, student fee history & issued-books rows → real API data
- P1: Secure /api/cron/shift-cleanup with a shared secret; timezone-aware shift boundaries
- P1: QR code scanning for attendance (currently button-based with QR iconography)
- P2: Rights/permissions console for staff roles; tighten CORS_ORIGINS in backend/.env
- P2: data-testids on ProfileEditModal save/cancel

## 2026-06 Update
- Added owner "Add Book" UI (title, author, total copies) in Books tab -> POST /api/books; book category now defaults to "General".
- Remove book already available via Trash icon (blocked if copies still issued).
- Verified end-to-end via browser: book added and listed successfully; test record cleaned up.
- Pending: full E2E testing agent run (user opted to self-test).

## 2026-06 Public Library Directory
- Library profile extended: city/state/country/pincode/address, phone, public email, description, timings, shift-wise monthly fees, facilities list, Google Maps link, photos, is_listed toggle (hidden until owner publishes; requires city/state/country/address/phone).
- Object storage (Emergent) used for library photos: POST/DELETE /api/libraries/my/photos, public serve GET /api/public/libraries/photo/{path}. EMERGENT_LLM_KEY added to backend/.env.
- Public API: GET /api/public/libraries?q=&city=&state=&country=, /api/public/locations, /api/public/libraries/{code} (includes live shift-wise seat availability).
- Frontend: landing page "Find a study library near you" search section (LibraryDirectory.js), public detail page /library/:code (PublicLibraryPage.js) with Join-with-code CTA, owner "Library Profile" tab (LibraryProfilePanel.js).
- Verified via curl + browser: profile save, photo upload, city search, detail page, mobile view.
- Backlog: ratings/reviews on public listings, embedded map.

## 2026-06 Reviews + Apply Flow
- Reviews (api/reviews.py): members-only, one per student per library (editable), owner can reply once. GET /api/reviews/my, POST /api/reviews, GET /api/reviews/library (owner), POST /api/reviews/{id}/reply.
- Public: ratings aggregated into /api/public/libraries (sorted by rating desc) and /api/public/libraries/{code}; GET /api/public/libraries/{code}/reviews (user_id hidden).
- Frontend: Stars.js, StudentReviewCard.js (student "Rate Library" tab), OwnerReviewsPanel.js (under owner Library Profile tab), review stars on directory cards + reviews section on public page.
- Apply flow (ApplyModal.js): public library page "Apply to this library" -> name, phone, email, self-set password, shift -> POST /api/auth/register -> lands in owner Pending Approvals. Featured/paid boost NOT built (user declined).
- Verified via curl + browser: review post/update, owner reply, public rating display, apply -> pending approvals.

## 2026-06 Apply Alerts
- New/rejoin student applications now create an owner notification (_notify_owner_of_application in api/auth.py) shown in the owner bell.
- Bell and Pending Approvals panel poll every 20s so applications surface without a refresh.
- Verified via curl: application -> owner notification present with student name and shift.

## 2026-06 Check-out, Day Register & Leave
- QR re-scan now checks the student out (seat released, check_out_time set); third scan errors. Student portal also has an explicit Check Out button (POST /api/attendance/check-out).
- Owner Day Register (GET /api/attendance/register) lists every approved student with status PRESENT / CHECKED_OUT / ON_LEAVE / ABSENT / NOT_MARKED plus counts and filter chips; owner actions: mark-present/{id}, mark-absent/{id}, mark-leave/{id}, check-out/{attendance_id}, change-seat, cancel leave. Replaces old LiveAttendance component (removed).
- Leave: students apply instantly with optional date range + reason (POST /api/attendance/leave, GET /api/attendance/leave/my, DELETE /api/attendance/leave/{id}); leaves collection. Attendance blocked while on leave and leave blocked after attendance. Owner stat card shows "N on leave".
- Verified via curl + browser (owner register incl. filters, student on-leave state, mobile view). Test data cleaned up.

## 2026-06 Attendance Calendar, Joining Date & Cross-Library Credit History
- GET /api/attendance/calendar?month=YYYY-MM[&user_id=] returns per-day status (PRESENT/CHECKED_OUT/ABSENT/ON_LEAVE) + monthly summary. AttendanceCalendar.js shown in student portal and inside owner StudentDetailModal.
- Approval now REQUIRES joining_date (ApproveRequest.joining_date); PendingApprovals has a date field defaulting to today; joining date also editable in StudentDetailModal (StudentUpdate.joining_date) and shown as an info tile.
- GET /api/students/{id}/credit-history matches the person by email OR phone across all libraries and reports per-library months paid/unpaid, total outstanding, last payment receipt and defaulter flag. CreditHistory.js renders in Pending Approvals (before approving) and in the student detail modal.
- Verified via curl + browser with a seeded second library: defaulter banner "Left Rs 1,000 unpaid at a previous library" and calendar render. Test data cleaned up.

## 2026-09 Super Admin CRM + Staff Management
- Library model: added `verification_status` (UNVERIFIED/VERIFIED/REJECTED), `verification_note`, `verified_at`. Public directory + detail + reviews now filter by verified only — unverified libraries are hidden from search.
- Backend routers (registered before platform_admin to win /verify path):
  - `platform_billing.py` (super admin): POST /platform/libraries/{id}/verify (verify/reject/reset), GET /platform/subscriptions (all libs w/ collected/due totals + default plan), PUT /platform/libraries/{id}/subscription (rate/status/next-due), POST /platform/libraries/{id}/subscription/record-payment (manual cash entry, auto-bumps next_due_date +1 month, marks ACTIVE), GET/POST /platform/queries[/{id}[/reply|/close]].
  - `owner_billing.py` (owner): GET /owner/subscription (self subscription + payments + verification_status), GET/POST /owner/queries[/{id}[/reply]] (two-way support thread to super admin).
  - `staff.py` (owner): CRUD /staff, POST /staff/{id}/check-in|check-out|mark-absent, GET /staff/attendance/today (day-register w/ counts), GET /staff/{id}/log?month=YYYY-MM (attendance log + summary). Public: POST /staff/scan {code} — self check-in/out via QR (BIBLIO:STAFF:<code> or raw code); GET /staff/scan/{code} — lookup.
- Suspension model changed to READ-ONLY: `get_current_admin` allows GETs while library is SUSPENDED but returns 402 on POST/PUT/PATCH/DELETE. Exception: `/api/owner/queries` and `/api/owner/subscription` remain writable so owners can still contact platform to reactivate.
- Seed auto-verifies existing libraries and creates a TRIAL subscription at Rs 249/month for each.
- Frontend: PlatformConsole rewritten with 5 tabs, OwnerBillingPanel + banner, StaffPanel + QR + monthly log, StaffAttendPage `/staff-attend/:code`, inline SuspendedOverlay banner.

## 2026-09 Staff Payslip
- `GET /api/staff/{id}/log` returns a `payroll` block: per_day_rate = wage/days_in_month, deduction = per_day_rate × absent_days, net_pay = wage − deduction, payslip_number, month_label, library header.
- Frontend `generatePayslip` in `lib/pdfGenerator.js` renders a branded PDF; `StaffLogModal` shows a payslip card + Download button when the staff member has a wage set.

## 2026-09 Staff Login + Role-Based Access + Leaves + Activity Log
- Staff now have real login accounts. `POST /api/staff` requires `email` + `password`; the endpoint creates a linked `users` doc with `role: STAFF`. Only the library owner (`ADMIN`) can create or delete staff. Managers (staff with `role: Manager`) can edit staff and approve leaves, but cannot delete.
- `core/auth.py` new deps:
  - `get_admin_or_manager` — ADMIN or STAFF with role="Manager" scoped to same library. Read-only when library suspended.
  - `get_current_staff` — any authenticated active staff (self endpoints).
- Auth `/me` + `/login` return `staff`, `staff_role`, `is_manager` when role=STAFF so the frontend can gate tabs.
- New endpoints:
  - `GET /api/staff/leaves/mine`, `POST /api/staff/leaves/mine` — staff-self apply and list.
  - `GET /api/staff/leaves`, `POST /api/staff/leaves/{id}/approve|reject` — owner/manager decisions.
  - `GET /api/staff/activities[?staff_id=...]` — full activity feed with action + meta + staff info.
  - `GET /api/staff/me/profile`, `POST /api/staff/me/check-in`, `POST /api/staff/me/check-out`, `GET /api/staff/me/log?month=` — staff self-service.
- `staff_activities` collection now written on every: STAFF_ADDED, STAFF_UPDATED, STAFF_REMOVED, CHECK_IN, CHECK_OUT (with method + time + check-in reference), MARKED_ABSENT, LEAVE_REQUESTED / APPROVED / REJECTED (from/to/by).
- Frontend:
  - Login + ProtectedRoute route STAFF users to `/admin`.
  - AdminDashboard filters visible tabs by role: Owner sees all; Manager sees everything except Billing & Support and Library Profile (which are owner-only); non-manager staff only see `My Panel`, Seat Map, Students, QR, Day Register, Books, Fee Ledger, Messages, Complaints. Stats bar hidden for staff.
  - New `StaffSelfPanels.js` exports `MyStaffPanel` (personal check-in/out, monthly attendance table, apply-leave modal, leaves history), `StaffLeavesApproval` (owner/manager approve/reject), `StaffActivityLog` (feed with color-coded action pills + timestamps).
  - `StaffPanel` gets a third sub-tab `Leaves` (badge = pending count), and the Add Staff modal now requires login email + password (edit modal can also reset password), with an inline note explaining Manager vs. other-role permissions.
- Test creds added in `/app/memory/test_credentials.md`: Manager `mira@pinsec.demo` / `Mira@123!`, Guard `ram@pinsec.demo` / `Ram@123!`.
- Verified via curl: manager can list staff (200) but cannot access billing (403); non-manager cannot list staff (403), can self check-in and apply leave (200); manager approves the leave; activity log shows LEAVE_APPROVED, LEAVE_REQUESTED, CHECK_IN, STAFF_ADDED for both. Only owner can DELETE (manager delete = 403).

## 2026-09 Manual Receipt / Advance (Owner + Manager)
- New: Owner and Manager can create a manual fee record for any student — either a back-dated "Last Month Receipt" or a prepaid "Advance Payment".
- Backend (`api/fees.py`):
  - `POST /api/fees/manual` (get_admin_or_manager): validates student in library, blocks duplicate user+month, creates a Fee (optionally marked PAID with receipt), and books a Fees INCOME ledger entry. Manager entries = PENDING (owner approval), Owner entries = ACTIVE — same rule as `/pay`.
  - `GET /api/fees/students-mini` (get_admin_or_manager): active approved students (id, name, number, monthly_fee) for the picker.
  - `get_fees` now shows the full library fee list to Managers (previously filtered to own user_id); refactored ledger booking into `_book_fee_income` helper reused by `/pay` and `/manual`.
  - Fee docs carry `record_type` (RECEIPT/ADVANCE) and optional `note`.
- Frontend (`AdminDashboard.js` FeeLedger): "Manual Receipt / Advance" button opens `ManualFeeModal` — type toggle (auto-sets month to last/next month), student select (prefills monthly_fee), month, amount, payment method, record-as-paid toggle, note. Fee table shows Advance/Manual tags.
- Verified via curl: owner receipt+advance → ACTIVE ledger; manager receipt → PENDING ledger; duplicate month → 400; manager now sees all 214 fees. Modal renders correctly (screenshot).

## 2026-09 Super Admin Credential Change + Password Reset Power
- Super admin login changed: `Alfez@pinsecacademy.com` / `Alfez@123` (old `superadmin@bibliothecapro.com` no longer works). Updated live DB record + `scripts/migrate_multitenant.py` constants. Email login is case-sensitive.
- New: Super admin can reset ANY user's login password (library owner, staff, or student), except other SUPER_ADMINs.
  - Backend `POST /api/platform/users/{user_id}/reset-password` (get_super_admin, body `{new_password}`) — bcrypt-hashes via passlib, min 4 chars, wipes the target's `user_sessions` (forces re-login), notifies the user. Route declared BEFORE `/users/{user_id}/{action}` to avoid shadowing.
  - Frontend `PlatformConsole.js`: "Reset Password" action on each row of Libraries (owner) and Students tabs → `ResetPasswordModal` (new + confirm password).
- Verified via curl: new super admin login OK, old creds 401, owner+student password reset then login with new password OK, <4 char rejected 400. Modal renders (screenshot). Sheeba's owner password restored to Admin@123! after testing.

## 2026-09 Super Admin: View + Edit Library & Student Details
- Super admin can now open a full detail modal for any library and any student and edit their info (previously only suspend/verify/reset-password).
- Backend (`platform_admin.py`, all get_super_admin):
  - `GET /api/platform/libraries/{id}/detail` — library + owner + student/seat counts.
  - `PUT /api/platform/libraries/{id}/details` — edit name, address, city, state, country, pincode, phone, contact_email, description, opens_at, closes_at, maps_link, is_listed.
  - `GET /api/platform/students/{user_id}/detail` — student + library name + fees + paid/pending totals + seat + complaints + attendance days.
  - `PUT /api/platform/students/{user_id}/details` — edit name, phone, shift, monthly_fee, joining_date, is_active.
- Frontend (`PlatformConsole.js`): "Details" (pencil) button on each Libraries and Students row opens `LibraryDetailModal` / `StudentDetailModal` (view header + editable form). 
- Verified via curl: library detail + edit (city/phone) persisted; student detail + edit (fee/shift) persisted. Library modal confirmed via screenshot. Test edits reverted afterward.


## 2026-09 Production CORS Fix (login + register-owner on pinslib.in)
- Bug: On https://pinslib.in, creating a new library and all role logins failed with generic fallback toasts. Deployer RCA confirmed: OPTIONS preflight was rejected at production because the deployed `CORS_ORIGINS` secret did not include `https://pinslib.in`, so axios threw with no response → frontend fell back to "Could not create your library" / "Login failed".
- Fix (server.py): Hard-coded `pinslib.in`, `www.pinslib.in`, and `http://localhost:3000` into the allow-list AND added `allow_origin_regex` covering `*.pinslib.in`, `*.emergent.host`, `*.preview.emergentagent.com`. Production is now resilient to a stale/mis-set `CORS_ORIGINS` secret.
- Verified by testing_agent: 21/21 pytest cases pass on preview. Preflight from pinslib.in / www.pinslib.in / emergent.host returns 200 with correct `access-control-allow-origin`. All 4 role logins succeed (Super Admin, Owner, Manager, Student). Report: /app/test_reports/iteration_5.json. Test file: /app/backend/tests/test_cors_and_auth.py.
- Requires redeploy of https://pinslib.in for the fix to reach real users.

## 2026-09 Super Admin Auto-Seed on Startup
- Bug: Super admin login on production (pinslib.in) returned "Invalid credentials" for `Alfez@pinsecacademy.com` / `Alfez@123` because the credential-change migration was only run against the preview DB — production DB never got the user.
- Fix (`/app/backend/server.py`): Added `_ensure_super_admin()` called from `@app.on_event("startup")`. Idempotent — checks `db.users.find_one({email: SUPER_ADMIN_EMAIL})` and only inserts if missing. Safe to run on every backend boot; existing hashed_password is preserved on subsequent restarts.
- Verified by testing_agent: 24/24 pytest cases pass (`/app/test_reports/iteration_6.json`). Confirmed (a) fresh-DB recreation with valid $2b$ bcrypt hash, (b) idempotency across 2 restarts (no duplicate, hash unchanged), (c) login 200 + role=SUPER_ADMIN, wrong password → 401, /me → SUPER_ADMIN, (d) full CORS + 4-role regression from iteration_5 still green.
- Test file: `/app/backend/tests/test_super_admin_seed.py`.
- Requires a redeploy of pinslib.in — production will self-heal on first startup.


## Student mock-test offer and Cashfree payment requirement (current session)
- Added a featured mock-test offer on the student dashboard overview: ₹19/month, one daily timed test, ad-free practice, instant scoring, and full answer review. External destination configured using `REACT_APP_MOCKTEST_URL`.
- User approved excluding unconfirmed Aakash/Unacademy affiliations. The external site's public landing confirms timed tests, scoring and answer review, but not institute affiliation or ₹19 checkout availability.
- Frontend QA passed on desktop, 390px and 320px, including new-tab navigation, accessibility basics, unique test IDs and existing student-tab regression: `/app/test_reports/iteration_8.json`. No data mutations or auth changes.
- NEW requirement supersedes the original unrestricted external link: keep the button clickable, collect ₹19 via LIVE Cashfree, and redirect only after authoritative server-confirmed payment. Access is one month with manual renewal, NOT recurring/autopay.
- Cashfree integration is NOT IMPLEMENTED yet. The current CTA still opens the external site without checking payment; do not describe it as protected or live payment-enabled.
- Cashfree playbook obtained. Next prerequisites: live Payment Gateway App ID + Secret (none present in backend configuration), approved checkout domain, and clarify whether user needs only a verified redirect or full destination enforcement. Never grant access from frontend/query-string success flags; verify Cashfree order/payment amount/currency and handle duplicate webhook/return safely.
- External URL protection requires server-side subscription enforcement in the separate mock-test application; access to that code/API has NOT been confirmed. Source-app redirect checks cannot stop direct URL access.
- Owner/admin account remains `sheeba@pinsecacademy.com`; existing credentials are unchanged.
- Other inherited backlog remains deferred: PWA verification, legal hash-scroll fix, multi-tenant/financial E2E QA, advance auto-apply, staff password-reset UI, student fee-history detail. Keep mock-test payments separate from library student-fee/ledger records.

## 2026-11-24 Sitemap + Android app (in progress) + Cashfree wiring
- Sitemap: dynamic `GET /api/public/sitemap.xml` (home, login, privacy, terms + every listed/active/verified library `/library/{code}`), built from `PUBLIC_SITE_URL` env. Static `/sitemap.xml` = sitemap index pointing to it. `/robots.txt` blocks /admin, /student, /platform, /auth, /attend, /staff-attend, /api (except sitemap). Verified via curl on preview (200, application/xml). Needs redeploy + PUBLIC_SITE_URL=https://pinslib.in in production.
- Android (user choice: direct APK from website + Play Store AAB; full website; two apps): `/app/android` Trusted Web Activity project with flavors `library` ("Pinslib Library", in.pinslib.library, opens /) and `owner` ("Pinslib Owner", in.pinslib.owner, opens /admin). Release keystore at `/app/android/keystore` (KEEP SAFE — needed for every Play Store update). `/.well-known/assetlinks.json` added with keystore SHA256. NOT BUILT YET: container is aarch64; toolchain in /opt (JDK17 aarch64, cmdline-tools, Gradle 8.7, lzhiyong aarch64 aapt2 override) was wiped — must be reinstalled and `gradle assembleRelease bundleRelease` run, then copy APKs to `frontend/public/downloads/pinslib-{library,owner}.apk` and re-add `<AndroidAppDownloads />` (component exists) to LandingPage.
- Cashfree mock-test: router mounted at /api/mocktests, payment indexes on startup, route `/student/mocktest-payment`, StudentDashboard now uses `MockTestOffer`. CASHFREE_CLIENT_ID / CASHFREE_CLIENT_SECRET still missing (request via secure secrets card). UNTESTED.


## 2026-11-24 Android apps built
- Built signed release APKs + AABs from `/app/android` (TWA, androidbrowserhelper 2.5.0, minSdk 21, target 34). Toolchain at /root/android-build (aarch64 JDK17, SDK 34, Gradle 8.7, aapt2 override `-Pandroid.aapt2FromMavenOverride=/root/android-build/arm-tools/build-tools/aapt2`).
- Direct downloads: `frontend/public/downloads/pinslib-library.apk` (in.pinslib.library, opens https://pinslib.in/) and `pinslib-owner.apk` (in.pinslib.owner, opens /admin). Play Store bundles: `/app/android/release/*.aab`.
- Verified: apksigner signature SHA-256 matches `/.well-known/assetlinks.json`; labels/launch URLs correct; files served 200 as application/vnd.android.package-archive. Homepage section `AndroidAppDownloads` restored. NOT yet installed on a real Android phone.
- When uploading to Play with Play App Signing, add Google's app-signing SHA-256 to assetlinks.json, or the app will show a browser address bar.

## 2026-11-24 Play Store listing copy
- Wrote `/app/android/PLAY_STORE_LISTING.md`: app names, short + full descriptions, 8 screenshot captions each for Pinslib Library and Pinslib Owner, contact/privacy details and graphics checklist. Lengths checked against Play limits (30/80/4000).

## 2026-11-24 New logo + favicon
- User uploaded new logo (navy ring + orange needle). Made the upload public; `BrandLogo.js` now uses its public URL (all headers, login, payment page). Regenerated favicon.ico, favicon-16/32, apple-touch-icon, pinslib-icon-192/512 (PWA) from it; bumped favicon `?v=pinslib-2` and service-worker cache `pinslib-v2`. Verified by screenshot (landing desktop + login mobile). Android app icons still use the OLD logo (rebuild needed).

## 2026-12-11 Install as web app only (no APK)
- User: no Android APK download; only add-to-home-screen, button text "Install the app now".
- `lib/pwaInstall.js` captures `beforeinstallprompt` globally; `startInstall()` shows the native install dialog (Android/desktop Chrome, Edge) or opens the steps sheet. `InstallPrompt` banner (owner/student) → "Add Pinslib to your home screen" + "Install the app now". `InstallAppButton` sheet: "Install the app now" when native prompt available, else iPhone Safari steps / Chrome menu steps. APK files + `AndroidAppDownloads` removed; tour/SEO texts updated. Manifest name "Pinslib Library", `start_url` `/login?source=pwa` (redirects to the right console), SW cache v4. `/app/android` project left in repo but unused.
- Self-verified by screenshot (banner text, sheet fallback, no .apk links, manifest). Native install dialog cannot fire in headless browser — not verified on a real phone.

## 2026-12-11 Mobile overflow fixes + Add to Home Screen
- Reported on iPhone Safari (production): notifications dropdown off-screen left; Billing Payment History empty text cut off.
- NotificationsBell panel: fixed full-width (left/right 12px) under header on mobile, absolute w-80 on ≥sm.
- Global: `lib/responsiveTables.js` (MutationObserver, started in index.js) auto-adds `data-label` from table headers; CSS turns every `.overflow-x-auto > table` (and `.mobile-cards`) into stacked label/value cards under 640px, empty-state rows wrap. `.tabbar` now wraps instead of side-scrolling. Balance-sheet chart no min-width on mobile. Header role label nowrap. Two-line cells wrapped in one div.
- `InstallAppButton.js`: phone icon in owner/student headers (mobile, hidden when installed) → sheet with iPhone Share → Add to Home Screen steps, Android native "Add to Home Screen" (beforeinstallprompt) or Chrome menu steps + APK download. SW cache bumped to pinslib-v3.
- Testing: iteration_12.json 100% (all 14 owner sections + 4 student tabs no horizontal overflow at 360/390; install sheet iOS/Android). Follow-ups fixed after: tabbar wrap, chart, header label, card cells. Not verified on a real iPhone (Chromium only).

## 2026-12-10 Onboarding tutorial
- `OnboardingTour.js` (portal to body; header backdrop-blur breaks fixed children): step-by-step tour — Owner/Staff 10 steps (profile, seats, students, approvals, QR, fees, WhatsApp reminders, more sections, Android app), Student 9 steps (approval, QR check-in, seat/attendance, fees/receipts, books, messages/complaints, rate, app). Auto-opens on first login per user per browser (`pinslib_tour_done_<user_id>`, after mobile number is set); "?" button in Admin/Student headers replays it. Bottom sheet on mobile, centered on desktop. Verified by screenshot (auto-open, next, skip persists, reopen).

## 2026-12-10 Super-admin permanent delete
- `core/purge.py`: `purge_student` (frees seat, deletes the user + all rows with their user_id/student_id in every collection, their message threads/messages) and `purge_library` (all users of the library incl. owner/staff/students via purge, then every row with that library_id in every collection, owner queries + messages, then the library). Hard delete by explicit user request, narrowly filtered.
- Endpoints (super admin only): `POST /api/platform/students/{id}/delete` body `{confirm:"DELETE"}`, `POST /api/platform/libraries/{id}/delete` body `{confirm:<library code>}`.
- UI: red trash buttons in Platform Libraries & Students rows → `DeleteForeverModal` (type DELETE / library code to enable).
- Verified with curl on seeded TEST_ library/students (wrong confirm 400, no session 401, full cascade, zero leftovers, real library untouched) + screenshot of the modal. Testing agent not run.

## 2026-12-10 Mandatory mobile + super-admin login tracking
- `core/phone.py` `require_phone` (10-digit Indian → "+91 XXXXXXXXXX", or +international 11–15 digits). Enforced on owner sign-up (phone now required), student self-register, owner add/edit student, super-admin student edit, and new `PUT /api/auth/phone`.
- `PhoneRequiredGate.js`: blocking modal for any logged-in ADMIN/STUDENT without a phone (with "Not you? Log out").
- Login tracking: every login sets `users.last_login_at`, `login_count` and inserts `login_events` (name, email, role, library, method, ip, user_agent, at; index on at). `GET /api/platform/logins?role=&limit=` (super admin). Platform console: Libraries table shows Registered (+NEW < 7 days), Owner Last Login (+count), owner mobile; new "Login Activity" tab with role filters + Refresh.
- Google sign-in: user said not needed — no changes (existing "Continue with Google" button untouched).
- Testing: iteration_11.json 100% (17/17 backend, frontend flows). Follow-ups done (current phone in logins, super-admin phone validation, gate logout, refresh). Cleaned TEST_ users + 4 orphan TEST libraries.

## 2026-12-10 App-like mobile layout
- `BottomTabBar.js` (fixed bottom nav, <1024px via `hooks/useIsMobile.js`). Owner: Seats, Students, Approvals, Fees + More (opens NavDrawer, now controlled/`hideTrigger`); staff: My Panel/Seats/Students/QR (or Seats/Students/Fees/QR for managers). Student: Home, Messages, Complaints, Rate (green).
- Pending approvals moved to their own "Approvals" section (owner) with badge + `approvals-alert` banner on other sections; `PendingApprovals` has `showEmpty`/`onCount`.
- Mobile: stats tiles only on Seats; Students list renders as cards; tables with class `mobile-cards` (student fee table, owner Fee Ledger, complaints, detail-modal fee table) stack into label/value cards under 640px; slimmer headers; main `pb-24` for nav; install popup sits above nav; toasts top-center. Desktop tab bar wraps (all 14 tabs visible). Student detail modal closes on Escape; CreditHistory safe map.
- Testing: iteration_10.json 95% (only failure = stats on all tabs, fixed and re-verified by screenshot).

## 2026-11-26 Bulk fee reminders
- `BulkFeeReminders.js`: "Fee Reminders" button in owner Students section opens a list of active students with dues + mobile (sorted by highest due), Short/Full message toggle, big "Send next: <name>" button and per-row Send/Resend. Each tap opens wa.me with the message ready; sent ticks stored per day in localStorage (`pinslib_fee_reminders_YYYY-MM-DD`), "Start over" resets. Shows count of students with dues but no mobile.

## 2026-11-26 SEO + WhatsApp/Call fee reminders
- SEO (owners + students, all Indian states): rich index.html (title, description, keywords, canonical, OG/Twitter, JSON-LD Organization/WebSite/SoftwareApplication, crawlable noscript links). `lib/seo.js` `useSeo` hook sets per-page title/description/canonical/OG/JSON-LD. New pages: `/library-management-software` (owner landing + FAQPage JSON-LD), `/study-libraries` (36 states/UTs), `/study-libraries/:state` (directory filtered by state + owner pitch, Breadcrumb JSON-LD). Public library page has `Library` JSON-LD with address + rating. Landing H1 changed to "Library management software for study libraries in India". Footer + header links to new pages. Sitemap now has 6 static + 36 state pages + listed libraries. `/login?mode=owner` opens owner signup.
- WhatsApp/Call (`StudentContactActions.js`): in Students list rows and student detail modal header — Call (tel:+91…) and WhatsApp menu with "Short fee reminder" / "Full fee details" (pending months, amounts, due dates, total). Opens owner's own WhatsApp via wa.me with message pre-typed (no API).
- Testing: /app/test_reports/iteration_9.json — 100% pass (popup, drawers, tiles, modal, WhatsApp/Call, SEO, sitemap). Follow-ups done: /login own SEO, duplicate CSS removed, student app popup button green.
- Remaining cosmetic: desktop owner tab bar overflows (13 tabs); fee table in detail modal needs scroll hint on mobile.

## 2026-11-26 Mobile UI: drawer nav, compact tiles, full-screen modals, app popup
- `NavDrawer.js` (shadcn Sheet, left): on <lg screens Owner console and Student portal show a "Section" button opening a side drawer with all sections (badges for messages/complaints); desktop keeps the tab bar.
- Owner stats tiles: 2 per row on mobile, medium size (smaller padding/fonts).
- Modals (`.modal-backdrop/.modal-card/.modal-head`): full-screen on mobile with sticky header + close button, body scroll locked (`body:has(.modal-backdrop)`). Fixes student profile modal jumping/scrolling off screen.
- `InstallPrompt.js` rewritten: on /admin offers Pinslib Owner APK, on /student offers Pinslib Library APK; shows every visit unless dismissed this session or running inside the Android app (TWA referrer / standalone). iOS shows Add to Home Screen hint.
- Self-checked via screenshots at 390px. User asked for no testing agent run on the tile change.

## 2026-11-26 Mock-test 2-day free trial
- Added "2-day free trial" as the first benefit and a "First 2 days free" badge under the ₹500/year price in `MockTestOffer.js`. Verified by screenshot (desktop + 390px) as demo student.

## 2026-11-24 Mock-test offer: ₹500/year, direct link
- User decision: no payment inside Pinslib. Student dashboard card (`MockTestOffer.js`) now shows ₹500 / year and the "Go to Mock Tests" button opens https://mocktest.pinslib.in/ in a new tab; students subscribe on that site. Cashfree checkout UI removed from the card (backend /api/mocktests router + /student/mocktest-payment page remain but are unused). Verified by screenshot on desktop + 390px.


## 2026-12-11 PWA update prompt for owners & students
- `public/service-worker.js` bumped to `pinslib-v5`; auto-skipWaiting removed, now swaps only on `SKIP_WAITING` message so users control the update moment.
- `src/serviceWorkerRegistration.js` rewritten: detects a waiting worker, fires `pinslib:update-ready`, polls `registration.update()` hourly and on window focus.
- New `src/components/UpdatePrompt.js` shows a top-banner "New version available — Update now" for library owners (`/admin`) and students (`/student`); mounted in `App.js`. Reloads the app after the new SW takes control.

## 2026-12-11 Purpose field + attend-page updates + Google sign-in removed
- Added `purpose` field (exam the student is preparing for) to `models/user.py`, `StudentUpdate` in `api/students.py`, `AddStudentModal.js`, `Login.js` (student self-register) and `StudentDetailModal.js` (display + edit).
- New `components/MockTestAd.js` compact mock-test promo without pricing; rendered on `AttendPage.js` for both the not-logged-in state and the logged-in check-in card.
- Attendance QR not-logged-in state now shows a prominent "Register with this library" CTA with the library code.
- Removed Google sign-in: dropped the `/api/auth/google/callback` endpoint, `GoogleAuthCallback` model and `httpx` usage from `api/auth.py`; removed `AuthCallback` route and hash-session handling from `context/AuthContext.js` + `App.js`; removed the "Continue with Google" button from `pages/Login.js`. All logins are email + password only.


## 2026-12-22 Owner-agreed student fees + equal monthly EMI — complete in preview
### Latest requirements (supersede historical fee behavior)
- Owner sets each student's fee at approval; optional EMI is **equal monthly installments**, with owner-entered total, installment count and first due date. User explicitly requested actual student fees in the fee ledger, not defaults.
- Manual/offline collection only. No lender, interest, payment gateway or automatic debit introduced. Existing paid receipts must not be retroactively changed.

### Implemented
- Removed the Rs 1200 presets in Pending Approvals and Add Student. Explicit monthly fee is required (0 allowed), or EMI total/count/first due date. Both flows create actual ledger records immediately. Pending drafts survive live polling.
- EMI is a finite schedule of 2–60 monthly installments; paise rounding reconciles exactly to the agreed total in the final installment. Month-end/leap-year dates clamp correctly. No additional recurring monthly charges for EMI students, including after the last installment.
- `models/fee.py` FeeTerms validates terms; `core/student_fees.py` builds schedules, creates invoices idempotently, and synchronizes explicitly changed unpaid monthly fees. Fee records carry billing_type, plan_id, installment number/count and plan_total; users carry fee_plan.
- Invoice generation uses saved actual fees, skips missing/zero fees and pre-joining months. Student registration cannot set its own fee/student number. Owner Add Student assigns system student numbers.
- Owner monthly-fee corrections update unpaid ordinary invoices only; paid/manual/EMI records remain untouched. A positive fee change creates the current month's invoice if missing. Profile-only or unchanged-fee edits do not rewrite ledger amounts. Fixed EMI plans cannot be overwritten by a monthly-fee edit.
- Owner fee ledger, student detail, student list and student portal show EMI plans and installment amounts. Manual receipt picker switches to each selected student's fee; EMI collection uses existing installment rows. Currency rows use two decimals; zero-charge rows cannot be paid; payment buttons disable during submission.
- Receipt/advance/approval form dates use the browser's local calendar. Backend fee accounting dates use Asia/Kolkata, consistent with the existing Indian library workflow. Re-admission defaults to today's joining date.
- Fixed concurrent manual/generate/create invoices via shared deterministic monthly fee IDs plus unique index/upsert; paid status compare-and-set prevents duplicate receipt/income. Student numbers now use an atomic per-library counter, initialized above existing IDs (existing historical IDs were not renumbered).
- Owner and student fee reads and writes remain library scoped; fee edit/approval restricted to owner (existing platform support editor retained). Student detail/dashboard/leave exclude fees from other libraries. Existing manager collection permissions retained.

### Verification
- Frontend production build compiled successfully. Final report `/app/test_reports/iteration_15.json`: **53/53 backend tests pass**; targeted frontend checks pass. Iterations 13–14 covered complete owner/student monthly+EMI flows, 390px mobile, polling persistence, payment races, tenant/role denial and profile edits.
- Regression suite: `/app/backend/tests/test_owner_fee_plans.py`; UI fixture helper: `tests/ui_fee_fixture.py`. All temporary test tenants/accounts/financial rows removed. Existing data and permanent credentials unchanged.
- No deployment requested for this fee change; **preview only, not published**.

### Current prioritized backlog / unfinished earlier work
- P1: Complete earlier transactional-email request: signup, owner-add, approval, removal and fee reminders. `core/emails.py` exists but event wiring/delivery are unfinished; managed email provisioning must be checked using the managed-email skill/tools. Desired Reply-To: official@pinslib.in. Do not claim sending is working.
- P1: Previously added purpose fields and attendance QR no-price mock-test ad/library registration CTA still need their own full frontend verification (not covered by this finance batch).
- P2: Attendance/leave daily boundaries still use UTC in several places; review separately for early-morning India dates. Not changed by fee accounting fixes.
- P2: Existing inherited unrelated backlog remains deferred: real-device PWA verification, legal hash-scroll, staff password-reset UI, advance-credit auto-application and broader non-fee financial/role lifecycle QA. No unrelated refactoring was performed.
- Optional enhancement: student EMI repayment progress and due-next summary; not implemented.
