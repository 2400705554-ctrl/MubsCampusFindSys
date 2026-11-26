# CampusFind — GitHub Pages package

This package keeps the original CampusFind appearance and project files, adds a GitHub Pages entry point (`index.html`), and saves the current front-end page state in the browser session.

## Publish the files
1. Create a GitHub repository.
2. Upload **all files and folders inside this package** to the repository root (not the ZIP itself).
3. Open **Settings → Pages**.
4. Under “Build and deployment”, choose **Deploy from a branch**.
5. Select `main` and `/ (root)`, then Save.
6. Open the published URL. `index.html` redirects to `overview.html`.

## Important hosting limitation
The original CampusFind application is a **PHP + MySQL** system. GitHub Pages only hosts static HTML, CSS, and JavaScript; it cannot run `api.php`, `create_admin.php`, PHP sessions, or the MySQL database.

Therefore this GitHub Pages package is a static front-end deployment scaffold. Authentication, registrations, reports, claims, admin actions, and database-backed content will not work correctly on GitHub Pages unless the PHP backend is replaced with a hosted API/database or the app is converted into a true browser-only application.

The added helper does not change the design. It records the current page in `sessionStorage` and applies a saved theme preference. This is **not** a substitute for server-side storage, and data is not shared between browsers/devices.

## To host the complete working system
Use PHP hosting (or deploy the PHP backend to a service that supports PHP) plus MySQL. Import `database.sql`, configure database credentials securely, and keep PHP/API files off a static-only host. Refer to the original project setup instructions below.

---
# CampusFind local setup (XAMPP)

## Overview

CampusFind uses PHP sessions and MySQL. Keep the project inside XAMPP's web root; open [overview.html](overview.html) through Apache rather than directly from File Explorer.

1. Copy the project folder to `C:\xampp\htdocs\campusfind`.
2. Start **Apache** and **MySQL** in the XAMPP Control Panel.
3. Open `http://localhost/phpmyadmin`, select **Import**, and import `database.sql`.
   If CampusFind is already installed, select the `campusfind` database, open the **SQL** tab, and run this one-time migration before updating the application:

   ```sql
   ALTER TABLE items
     ADD COLUMN original_submission MEDIUMTEXT DEFAULT NULL,
     ADD COLUMN is_published TINYINT(1) NOT NULL DEFAULT 1,
     ADD COLUMN image_mode ENUM('photo', 'icon') NOT NULL DEFAULT 'photo',
     ADD COLUMN display_icon VARCHAR(32) DEFAULT NULL;
   ```

   Existing listings remain published. New student reports are held for staff review; staff can edit the listing, retain the original submitted copy, choose a photo or an icon, and publish it. Student and admin dashboards show the leading Lost and Found categories among published student reports. Students who reported either side receive in-app notifications for each potential lost/found match; reporters are also notified when their report is approved, when a claim affects their report, and when their reported item is taken. Admins receive notifications for potential matches and every claim awaiting review. Taken-item notifications remain available if staff later reopen a listing. Returned or recovered items are removed from Browse.
   
   If you already ran the moderation migration above, also run this one-time migration to enable approval notifications:

   ```sql
   ALTER TABLE items
     ADD COLUMN published_at TIMESTAMP NULL DEFAULT NULL;
   ```

   If approval notifications are already enabled, add the timestamp used to notify reporters when an item is taken:

   ```sql
   ALTER TABLE items
     ADD COLUMN taken_at TIMESTAMP NULL DEFAULT NULL;
   ```
4. In a terminal, create the first staff administrator:

   ```powershell
   C:\xampp\php\php.exe C:\xampp\htdocs\campusfind\create_admin.php
   ```

   Use an `@mubs.ac.ug` or `@gmail.com` address and a password with at least 6 characters. The setup command only works while there is no administrator account.
5. Open `http://localhost/CampusFindSystem/`. Guests can view the overview, browse listings, and preview Lost/Found report forms, but must register or sign in before submitting a report. Students can register from the account menu; an administrator can create staff or admin accounts using an `@mubs.ac.ug` or `@gmail.com` address.

## Understanding reference IDs

New item IDs use `LR-<number>` for lost reports and `FR-<number>` for found reports. New claim IDs use `CLM-<number>`. The number is the database record's auto-increment ID, so lost and found reports share one sequence while claims have their own. Existing IDs keep their current format so old references remain valid.

CampusFind also has named page entry points:
- `overview.html`, `overview.css`, and `overview.js`
- `browse.html`, `browse.css`, and `browse.js`
- `report-lost.html`, `report-lost.css`, and `report-lost.js`
- `report-found.html`, `report-found.css`, and `report-found.js`
- `claims.html`, `claims.css`, and `claims.js`
- `admin-dashboard.html`, `admin-dashboard.css`, and `admin-dashboard.js`
- `admin-manage.html`, `admin-manage.css`, and `admin-manage.js`

Each page also loads `shared-ui.css` and shared JavaScript files for application state, notifications, dialogs, event handling, report forms, and startup. The HTML entry points contain the full single-page application, so they load all page scripts to preserve in-app navigation without changing the existing UI.

The default database connection is XAMPP's local MySQL (`127.0.0.1`, database `campusfind`, user `root`, empty password). If you configured another database password or user, set `CAMPUSFIND_DB_HOST`, `CAMPUSFIND_DB_NAME`, `CAMPUSFIND_DB_USER`, and `CAMPUSFIND_DB_PASSWORD` in Apache's environment before starting it. Do not expose this development configuration to the public internet without configuring credentials, HTTPS, and production hardening.

Uploaded photos are stored in the database, with a 2 MB per-image limit. The original report, including its initial photo, is retained for staff and is not exposed to students. Passwords are stored as PHP password hashes; sessions use HTTP-only, same-site cookies.
