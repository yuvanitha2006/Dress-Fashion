# Stillform — Premium men's clothing storefront

A responsive React, TypeScript, Vite and Tailwind CSS storefront integrated with a FastAPI and PostgreSQL backend. Authentication, customer profile and addresses, categories, products, variants and orders load through the versioned API. Payment processing is not included.

## Run locally

Requirements: Node.js 20.19+ or 22.12+, npm, Python 3.12, and PostgreSQL.

Configure `backend/.env` from `backend/.env.example` and keep it private. The frontend uses the root `.env.local` value `VITE_API_BASE_URL=http://127.0.0.1:8001/api/v1`; `.env.local` is ignored by Git. The root `.env.example` documents the same local default.

```powershell
npm install
npm run build
npm run dev
```

Open `http://127.0.0.1:5173`. Start the backend separately in another PowerShell window:

```powershell
cd backend
.\.venv\Scripts\Activate.ps1
uvicorn app.main:app --reload --host 127.0.0.1 --port 8001
```

The API is served at `http://127.0.0.1:8001/api/v1`. The backend's default CORS origins include both `http://127.0.0.1:5173` and `http://localhost:5173`; add any other exact Vite origin to `CORS_ORIGINS` before starting FastAPI. Keep refresh requests same-origin by using `127.0.0.1` consistently in the browser and API URLs.

To create and preview a production build:

```powershell
npm run build
npm run preview
```

## Storefront pages and navigation

- `/` — home page with two large, fully clickable collection cards, new arrivals, editorial promotion, best sellers, trending edit, brand note, and premium footer.
- `/collections/full-sleeve` and `/collections/half-sleeve` — separate product collections with price, size, colour, and category filters and featured, price, newest, and popularity sorting.
- `/products/:slug` — product gallery, size and colour selection, quantity, stock, size guide, delivery information, and related products.
- `/login`, `/register`, `/forgot-password`, and `/reset-password` — responsive forms connected to the API, with validation and request status states.
- `/account`, `/account/addresses`, `/account/orders` — customer profile, saved-address, and order views protected by backend authentication.
- `/search` — visual search shell; catalog search has not been connected to this page.
- `/wishlist`, `/cart` — live customer wishlist and cart pages; guests retain cart variant IDs and quantities in local storage, while prices and stock are quoted by the API.
- Information pages continue to use editable placeholders until final business details are supplied.

## Visual assets

The two collection editorial images in `public/images` are brand editorial assets. Product details are loaded from PostgreSQL through the catalog API; `src/data/products.ts` contains response types and mapping only. The catalog starts empty until products, categories and variants are added by an administrator.

## Current scope

The frontend uses the FastAPI auth, catalog, cart and wishlist APIs. Short-lived access tokens are held in memory; refresh tokens are sent as HttpOnly cookies and rotated by the server. Checkout and payments are not included. If the catalog has no matching records, the storefront presents an empty state instead of sample products.

## Store administration

After applying migrations, create the first administrator from a trusted local terminal. This one-time command refuses to run after an administrator exists. It prompts for the password without echoing it; public registration continues to create customers only.

```powershell
cd backend
.\.venv\Scripts\Activate.ps1
python -m app.cli create-first-admin
```

Sign in at `/admin/login`. The dashboard and product manager load live PostgreSQL data. New products start as drafts. Add their categories, images and size/colour variants, review the preview, and mark them active when ready to publish. Variant selling prices, optional original prices and inventory are tracked for each size/colour combination.

Image uploads require the administrator role and send validated JPG, PNG or WebP files (5 MB maximum by default) through the backend to Cloudinary. Set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` and `CLOUDINARY_API_SECRET` in `backend/.env`. The API secret stays server-side. Upload remains unavailable until Cloudinary is configured. `IMAGE_UPLOAD_MAX_BYTES` sets the server-side file limit up to 25 MB.

The product taxonomy migration adds eight missing product categories idempotently and stores collection membership (`full-sleeve` or `half-sleeve`) on each product. These two collection labels are not category records. Existing category rows are retained; legacy collection-child categories are detached from their former collection parent after product collection values are backfilled.

## Backend setup (Phase 5)

The backend is under `backend/` and targets Python 3.12, FastAPI, PostgreSQL, SQLAlchemy 2, Pydantic 2 and Alembic. It serves the storefront API and admin catalog tools. Payment processing is not included.

### Requirements

- Python 3.12 (the `pyproject.toml` package metadata requires it).
- PostgreSQL 15+ and a database role with permission to create/use the application database.

### Create a local PostgreSQL database

Start PostgreSQL, then connect with an administrator account, for example:

```powershell
psql -U postgres -h 127.0.0.1 -d postgres
```

The configured local database is `dress_store`, owned by `dress_store_user`. For a fresh PostgreSQL installation, create a dedicated role and database (use a new local password):

```sql
CREATE ROLE dress_store_user LOGIN PASSWORD 'replace-with-a-local-password';
CREATE DATABASE dress_store OWNER dress_store_user;
```

### Install and configure

From the repository root in PowerShell:

```powershell
cd backend
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements-dev.txt
Copy-Item .env.example .env
```

Edit `backend/.env` and set `DATABASE_URL` with your local role/password/database and set `JWT_SECRET_KEY` to a fresh random value of at least 32 characters. Keep `.env` private; it is ignored by Git. Configure `CORS_ORIGINS` with the exact frontend origins you use, separated by commas.

### Migrations and server

```powershell
alembic upgrade head
uvicorn app.main:app --reload --host 127.0.0.1 --port 8001
```

The health endpoint is `http://127.0.0.1:8001/api/v1/health`. Interactive API docs are at `http://127.0.0.1:8001/api/v1/docs` and ReDoc at `http://127.0.0.1:8001/api/v1/redoc`.

Create a later schema migration after model changes with `alembic revision --autogenerate -m "describe the change"`, review the generated migration, then apply it with `alembic upgrade head`.

### Tests

Run the backend test suite from `backend/`:

```powershell
pytest
```

The API tests run against an isolated temporary PostgreSQL schema and do not alter the store's application tables.

### API and authentication notes

All endpoints are under `/api/v1`. Customer registration/login, email or mobile login, short-lived access tokens, rotating refresh cookies, logout invalidation, current user, password-reset request/confirmation, customer profile and addresses, public categories/products, and admin catalog management are included. Passwords use Argon2 hashes; API response schemas exclude hashes. Admin access is role checked; public registration always creates a customer. Password-reset token delivery requires a future email/SMS provider. See `/api/v1/docs` for the interactive endpoint reference.
