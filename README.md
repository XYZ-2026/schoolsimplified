# school.collegesimplified

A modern, responsive academic learning portal and resource platform built with **Node.js**, **HTML5**, and **CSS3** in a **navy blue, white, and light blue** academic theme.

## Features Included

- **Multi-page structure** with clean extensionless URLs:
  - `/` — Home (hero, upcoming dates panel, navy metrics strip, subject hub quick-access cards, platform features, academic pathways, live announcements, testimonials, newsletter signup)
  - `/academics` — Academics & Subject Learning Hubs:
    - Dedicated chapter-wise learning hubs for all **7 core subjects**: **Mathematics**, **Physics**, **Chemistry**, **Biology**, **English & Communication**, **Computer Science**, and **Humanities & Social Sciences**
    - Each hub includes subject intro, core topic chips, interactive chapter-wise accordions, and keyboard-accessible tabs for **Chapters**, **Books**, **Video Lectures**, **Notes & Guides**, **Practice & Papers**, and **Official Docs**
    - Sticky quick-jump navigation bar with scrollspy, subject/topic filter search, and "Expand visible chapters" control
    - Live searchable/filterable Resource Library (`GET /api/resources`) with preview modal and one-click "Filter library →" shortcuts from each subject hub
    - Core departments (including **College Guidance**) and printable Term 2 mock examination schedule
  - `/about` — About & Contact (mission, principles, faculty placeholders, interactive FAQ accordion, validated inquiry form)
  - Custom branded `404.html` error page
- **Zero-dependency Node.js server** (`server.js`):
  - Safe static asset serving with path-traversal protection and security headers
  - JSON API endpoints:
    - `GET /api/health`
    - `GET /api/announcements` (`?category=`)
    - `GET /api/events`
    - `GET /api/subjects` (`?id=&q=`)
    - `GET /api/resources` (`?grade=&subject=&q=`)
    - `POST /api/contact` (validated, stored in `data/submissions/inquiries.json`)
    - `POST /api/newsletter` (validated, stored in `data/submissions/newsletter.json`)
- **Responsive, animated & accessible**: Semantic HTML5, Plus Jakarta Sans & Inter typography, smooth scroll-reveal animations with `prefers-reduced-motion` support, reading progress bar, and back-to-top button.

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
