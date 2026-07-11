# groweasy ai - intelligent csv crm importer

<p align="center">
  <img src="./public/screenshot.png" alt="groweasy ai importer screenshot" width="100%" />
</p>

<p align="center">
  <img src="https://img.shields.io/badge/framework-next.js%2016-black?style=flat-square&logo=next.js" alt="next.js" />
  <img src="https://img.shields.io/badge/backend-express.js-black?style=flat-square&logo=express" alt="express" />
  <img src="https://img.shields.io/badge/inference-groq%20lpu-orange?style=flat-square" alt="groq lpu" />
  <img src="https://img.shields.io/badge/styles-tailwind%20v4-blue?style=flat-square&logo=tailwind-css" alt="tailwind css" />
  <img src="https://img.shields.io/badge/pr--welcome-friendly-brightgreen?style=flat-square" alt="pr welcome" />
  <img src="https://img.shields.io/badge/license-MIT-green?style=flat-square" alt="license" />
</p>

an elegant, high-throughput data refractor pipeline. automatically maps business lead sheets, sanitizes ambiguous phone coordinates, and extracts crm statuses semantically.

---

## architecture & design system (lumen · day foundry)

this application strictly implements the **lumen (day foundry)** design principles under the hallmark guidelines:
1. **lowercase prose commitment**: all headings, labels, buttons, and running copy are presented in lowercase to build a cohesive technical-journal layout.
2. **uppercase mono registers**: technical readouts, section index eyebrows (`01 · ingestion module`), and stat labels are highlighted in UPPERCASE monospace.
3. **hand-engineered svg apparatus**: features a custom prism refractor graphics widget at coordinates selection.
4. **three-stat row**: displays stats using upright transitional `instrument serif` numerals in a high-contrast division bar.
5. **zero-bloat pipeline**: uses native fetch calls for openai-compatible groq completions. dependencies remain minimal and lightweight.

---

## features

- **csv drag & drop zone**: instant client-side csv parsing powered by papaparse.
- **coordinate mapping schema**: allows manual overrides or automatic synonym pre-selection.
- **groq ai fallback mapping**: calls `llama-3.1-8b-instant` when headers are unclear.
- **semantic batch processing**: groups rows into batches of 25 to determine lead status (`good_lead_follow_up`, `did_not_connect`, `bad_lead`, `sale_done`) from unstructured discussion notes.
- **strict zod validation**: validates emails and normalizes phone coordinates, resolving country codes automatically.

---

## installation

1. clone this repository:
   ```bash
   git clone <repo-url>
   cd groweasy-csv-importer
   ```

2. install package dependencies:
   ```bash
   npm install
   ```

3. configure the environment variable:
   create a `.env.local` file at the root:
   ```env
   GROQ_API_KEY=your_groq_api_key_here
   ```

4. boot the development server:
   ```bash
   npm run dev
   ```

5. open [http://localhost:3000](http://localhost:3000) to view the interface.

---

## deployment on vercel

this application is built to be instantly deployable on vercel as a single project:
- the frontend runs as standard next.js pages/app router.
- the backend runs as an express app serverless function inside `src/pages/api/import.ts`.
- routing handles both local next.js proxies and vercel edge rewrites automatically.
