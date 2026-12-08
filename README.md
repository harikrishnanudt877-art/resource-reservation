# CampusSphere

CampusSphere is a multi-college campus resource reservation app with a React/Vite frontend and an Express/Mongoose API.

## Local development

1. Copy `backend/.env.example` to `backend/.env` and configure MongoDB Atlas, the JWT secrets, and the allowed frontend origin. Keep `.env` files private.
2. Install dependencies if needed with `npm install --prefix backend` and `npm install --prefix frontend`.
3. Start the API on port 5001 with `npm run dev --prefix backend`.
4. Start the frontend on port 5173 with `npm run dev --prefix frontend`.
5. Run checks with `npm run build --prefix backend`, `npm test --prefix backend`, `npm run lint --prefix frontend`, `npm test --prefix frontend`, and `npm run build --prefix frontend`.

The public college directory contains active, provisioned campus records only. Student registration choices are further limited to campuses whose registration is open. The department list is loaded from the selected campus.

## College onboarding

1. An institution submits a request at `/college-onboarding`. The request is pending and does not create or publish a campus.
2. A separately provisioned platform operator signs in at `/platform`, reviews the request, and approves or rejects it.
3. Approval creates the campus and a seven-day, one-time first-Admin invitation in a MongoDB transaction. The new campus starts with student registration closed.
4. There is no email delivery integration yet. The operator copies the invitation link once and sends it to the verified institutional contact. If the link expires or is lost, the operator can issue a replacement from the approved request.
5. The invited contact sets the first Admin password at `/accept-campus-admin-invitation`. The Admin then signs in through `/login` and can manage campus policies, including opening student registration.

To provision the initial platform operator, set `PLATFORM_ADMIN_NAME`, `PLATFORM_ADMIN_EMAIL`, and a strong `PLATFORM_ADMIN_PASSWORD` (at least 16 characters) in `backend/.env`, then run `npm run seed:platform-admin --prefix backend`. The command does not overwrite an existing operator. Do not run it with production credentials from an untrusted machine.

Platform operator sessions use separate cookies and authentication from college accounts. Platform routes are not accessible using a campus Admin session. No campus records are created until a platform operator approves a request.

Platform Admin sign-in is at `http://localhost:5173/platform` during local development. It uses the `PLATFORM_ADMIN_EMAIL` and `PLATFORM_ADMIN_PASSWORD` configured during provisioning, not a college Admin's credentials. The platform login limiter allows 8 attempts per 15 minutes. If local development is locked out, stop and restart the backend dev process (`npm run dev --prefix backend`) to clear its in-memory counter; this does not change the rate limit or provide a production bypass. In production, wait for the cooldown rather than restarting services to evade it.
