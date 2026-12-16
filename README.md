# Toolshare

Toolshare is a shared tool library built with React, TypeScript, Vite, Express and SQLite. Use Node.js 22.11 or newer. The npm scripts enable Node's built-in SQLite module.

## Try the demo

```sh
npm ci
npm run dev
```

Open [the local library](http://127.0.0.1:5173). The demo has 60 tools, sample borrowers and loan history. It opens automatically as the volunteer. Anyone with access to the demo can change all loans. Keep it local and use sample data only.

## Volunteer setup

```sh
npm run build
DEMO=false npm start
```

Open [the local server](http://127.0.0.1:3000) and create the single volunteer account before allowing network access. The first setup closes registration. Keep `DEMO=false` on each restart. A fresh volunteer database starts empty. Add tools with a photo or one of the 60 built-in illustrations.

Existing databases keep their records. If a previous community database has more than one password account, set `VOLUNTEER_NAME` to the exact existing account name chosen to manage the library. Only that account can sign in. Other names stay on file as borrowers.

Use persistent storage for `data/library.sqlite` or specify a path with `LIBRARY_DB`. The demo uses `data/demo.sqlite`. Keep the files separate. The default `HOST` is 127.0.0.1. Use HTTPS and `SECURE_COOKIE=true` behind a reverse proxy.

## Daily use

- **Overdue tools** shows all open items past their deadline, oldest first, even when you filter the inventory below. Check the borrower and due date, then use **Mark returned** after collection. A reservation marked **Not picked up** can be canceled without recording a return.
- The inventory opens as a list. Search by tool or borrower, filter by category or status, or switch to the grid.
- **New loan** records the borrower’s name without creating a login. Type the name and choose **Awaiting pickup** for a reservation or **Picked up** if the borrower has the tool. The default is 14 days starting today. Expand **Edit dates** to change the start, duration or due date. Open an active tool and choose **Edit loan dates** to adjust the schedule later. Recording pickup preserves the deadline.
- **Active loans** lists all outstanding tools in due-date order. **History** includes pickups, returns and cancellations. Times display in the viewer’s local time zone.

Run `npm test` and `npm run build` to verify the app. See [artwork notes](docs/artwork.md) for illustration sources.
