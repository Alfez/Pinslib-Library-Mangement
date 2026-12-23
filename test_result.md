#====================================================================================================
# START - Testing Protocol - DO NOT EDIT OR REMOVE THIS SECTION
#====================================================================================================

# THIS SECTION CONTAINS CRITICAL TESTING INSTRUCTIONS FOR BOTH AGENTS
# BOTH MAIN_AGENT AND TESTING_AGENT MUST PRESERVE THIS ENTIRE BLOCK

# Communication Protocol:
# If the `testing_agent` is available, main agent should delegate all testing tasks to it.
#
# You have access to a file called `test_result.md`. This file contains the complete testing state
# and history, and is the primary means of communication between main and the testing agent.
#
# Main and testing agents must follow this exact format to maintain testing data. 
# The testing data must be entered in yaml format Below is the data structure:
# 
## user_problem_statement: {problem_statement}
## backend:
##   - task: "Task name"
##     implemented: true
##     working: true  # or false or "NA"
##     file: "file_path.py"
##     stuck_count: 0
##     priority: "high"  # or "medium" or "low"
##     needs_retesting: false
##     status_history:
##         -working: true  # or false or "NA"
##         -agent: "main"  # or "testing" or "user"
##         -comment: "Detailed comment about status"
##
## frontend:
##   - task: "Task name"
##     implemented: true
##     working: true  # or false or "NA"
##     file: "file_path.js"
##     stuck_count: 0
##     priority: "high"  # or "medium" or "low"
##     needs_retesting: false
##     status_history:
##         -working: true  # or false or "NA"
##         -agent: "main"  # or "testing" or "user"
##         -comment: "Detailed comment about status"
##
## metadata:
##   created_by: "main_agent"
##   version: "1.0"
##   test_sequence: 0
##   run_ui: false
##
## test_plan:
##   current_focus:
##     - "Task name 1"
##     - "Task name 2"
##   stuck_tasks:
##     - "Task name with persistent issues"
##   test_all: false
##   test_priority: "high_first"  # or "sequential" or "stuck_first"
##
## agent_communication:
##     -agent: "main"  # or "testing" or "user"
##     -message: "Communication message between agents"

# Protocol Guidelines for Main agent
#
# 1. Update Test Result File Before Testing:
#    - Main agent must always update the `test_result.md` file before calling the testing agent
#    - Add implementation details to the status_history
#    - Set `needs_retesting` to true for tasks that need testing
#    - Update the `test_plan` section to guide testing priorities
#    - Add a message to `agent_communication` explaining what you've done
#
# 2. Incorporate User Feedback:
#    - When a user provides feedback that something is or isn't working, add this information to the relevant task's status_history
#    - Update the working status based on user feedback
#    - If a user reports an issue with a task that was marked as working, increment the stuck_count
#    - Whenever user reports issue in the app, if we have testing agent and task_result.md file so find the appropriate task for that and append in status_history of that task to contain the user concern and problem as well 
#
# 3. Track Stuck Tasks:
#    - Monitor which tasks have high stuck_count values or where you are fixing same issue again and again, analyze that when you read task_result.md
#    - For persistent issues, use websearch tool to find solutions
#    - Pay special attention to tasks in the stuck_tasks list
#    - When you fix an issue with a stuck task, don't reset the stuck_count until the testing agent confirms it's working
#
# 4. Provide Context to Testing Agent:
#    - When calling the testing agent, provide clear instructions about:
#      - Which tasks need testing (reference the test_plan)
#      - Any authentication details or configuration needed
#      - Specific test scenarios to focus on
#      - Any known issues or edge cases to verify
#
# 5. Call the testing agent with specific instructions referring to test_result.md
#
# IMPORTANT: Main agent must ALWAYS update test_result.md BEFORE calling the testing agent, as it relies on this file to understand what to test next.

#====================================================================================================
# END - Testing Protocol - DO NOT EDIT OR REMOVE THIS SECTION
#====================================================================================================



#====================================================================================================
# Testing Data - Main Agent and testing sub agent both should log testing data below this section
#====================================================================================================

## Pinslib branding replacement — current task
- User confirmed replacing app branding with their supplied gold/navy emblem, favicon and mobile app icons; browser title must be exactly PINSLIB.
- Implemented: shared BrandLogo on landing/login/public library, owner/staff/student/platform headers and both attendance pages. Prepared cropped transparent PNG, multi-resolution ICO, PNG favicons, Apple icon and 192/512 PWA icons. Updated HTML title, description and manifest.
- Preserve tenant names and custom logos on PDFs; no PDF, backend or auth-logic changes.
- Testing required: frontend branding across real public and authenticated routes; exact document.title after navigation/reload; all icon resources load as images with correct dimensions; logo on mobile; no branding-induced console errors. Use credentials from /app/memory/test_credentials.md (authoritative rather than handoff).
- Existing backlog: comprehensive financial lifecycle, tenant/role isolation and cron QA remains outstanding, unrelated to this frontend branding request.


## Owner-agreed fees and EMI — current task
- User: owner sets student fees at approval, optional equal monthly installments; fee ledger must use actual student fees, not defaults.
- Implemented: required explicit monthly fee (including 0) or finite total/count/first-due EMI terms; approval/add creates real fee rows; student and owner views label EMI; no default Rs 1200; approval drafts survive live refresh.
- Backend: models/fee.py FeeTerms, core/student_fees.py schedule and idempotent invoice creation, students.py approval/add/update, fees.py generation and scoped payment recording. Monthly fee correction updates unpaid ordinary invoices only; paid/manual/EMI history is preserved. Student self-registration cannot set its own monthly fee.
- Verify with isolated TEST records: monthly + EMI approval, rounding and end-of-month/leap-year dates, zero and missing/invalid amounts, no duplicate invoices/payments, no monthly invoices after EMI completion, student dashboard amounts, income ledger amounts, owner/staff/foreign-tenant authorization, mobile UI, approval drafts across 5-second polling, add-student and manual-picker defaults.
- Existing emails feature from earlier session remains incomplete and outside this fee-change batch. No online payment gateway or automatic debit is used.
- Use /app/memory/test_credentials.md for existing accounts. Do not change existing student balances or credentials; clean up test data. Create regression tests in /app/backend/tests.


## Fee-plan QA follow-up (iteration 13)
- Fixed reported races: manual receipts share deterministic monthly fee IDs with generation and use atomic insert-once; student numbers now use a library atomic sequence initialized above existing IDs, not student counts. Self-registration cannot choose a student number.
- Fixed fee edits: profile-only edits omit monthly_fee; backend ignores unchanged fee amounts. Positive fee changes create the current-month invoice if missing; paid/manual history remains preserved. Zero-amount payment rejected and UI shows No payment due.
- Fixed pending_dues tenant filter, local-calendar joining/receipt/advance dates, re-admission joining defaults, in-flight Record Cash disabling, shorter mobile EMI label, and consistent 2-decimal invoice/notification amounts.
- Retest full regression plus new scenarios in iteration_13 action items. Native date inputs intentionally retained for existing mobile-friendly form conventions; switching widgets is not required for correctness.
- Iteration 14 passed 48 backend tests and frontend flows; tester fixed DuplicateKeyError races in generated/create fee routes. Main agent reviewed those changes.
- Final follow-up: backend fee dates now use the app's Indian accounting calendar, same-month manual due dates cannot precede joining, detail payment buttons disable while pending, summary amounts use 2 decimals, and student detail/dashboard/leave fee queries are library-scoped. Platform receipt period also uses local date.
- VERIFIED: iteration_15.json, 53/53 backend regressions and all targeted frontend checks passed; earlier iteration_14 verified full owner/student desktop/mobile flows. Build compiled successfully. All test tenants removed; existing data/credentials unchanged. No open fee-feature issues. Unrelated attendance UTC-date behavior noted for backlog only.
