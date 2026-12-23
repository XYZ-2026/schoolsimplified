# school.collegesimplified

A minimalistic, high-professional school portal and academic resource platform built with **Node.js**, **HTML5**, and **CSS3** in a **red, white, and black** (white-dominant) editorial theme.

## Features Included

- **Multi-page structure** with clean extensionless URLs:
  - `/` — Home (hero, upcoming dates panel, stats strip, features, academic tracks, live announcements, testimonials, newsletter signup)
  - `/academics` — Academics & Resources (searchable/filterable live resource library with preview modal, departments, printable exam timetable)
  - `/about` — About & Contact (mission, principles, faculty placeholders, interactive FAQ accordion, validated inquiry form)
  - Custom branded `404.html` error page
- **Zero-dependency Node.js server** (`server.js`):
  - Safe static asset serving with path-traversal protection and security headers
  - JSON API endpoints:
    - `GET /api/health`
    - `GET /api/announcements` (`?category=`)
    - `GET /api/events`
    - `GET /api/resources` (`?grade=&subject=&q=`)
    - `POST /api/contact` (validated, stored in `data/submissions/inquiries.json`)
    - `POST /api/newsletter` (validated, stored in `data/submissions/newsletter.json`)
- **Responsive & accessible** semantic HTML5 and modular CSS design system.

## Project Structure

```text
school.collegesimplified/
├── .gitignore
├── package.json
├── README.md
├── server.js
├── data/
│   └── site-data.json
└── public/
    ├── index.html
    ├── academics.html
    ├── about.html
    ├── 404.html
    ├── css/
    │   └── styles.css
    └── js/
        └── main.js
```

## Quick Start

Requires **Node.js 18+**.

```bash
npm start
```

For auto-reload during development:

```bash
npm run dev
```

Then open [http://localhost:3000](http://localhost:3000).

## License

MIT

