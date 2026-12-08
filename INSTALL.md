# Add the Business registration page to Foldline PDF

Copy these into `C:\Users\Amar Nath\Fold_line\foldline-pdf-site\foldline`, keeping the folders.
No existing file is overwritten.

    app\business-registration\layout.tsx
    app\business-registration\page.tsx
    components\business\shared.tsx
    components\business\PacketTab.tsx
    lib\business-data.ts
    lib\saveFile.ts

## 1. Install one package (used to zip the filing packet)

    npm install jszip

## 2. Run it

    npm run dev

Open http://localhost:3000/business-registration

## 3. Link to it (pick one)

A. Add it to `TOOLS` in `lib\site.ts` so the home page, header, footer and sitemap pick it up.
   Mirror the fields your other entries use:

       { slug: "business-registration", title: "Business registration guide (India)", desc: "Choose a structure, plan registration, check GST and prepare a filing packet." },

   If `components\ToolIcon.tsx` uses a lookup table by slug, add this slug there too.

B. Or add a plain link only, for example in `components\Header.tsx` or `components\Footer.tsx`:

       <Link href="/business-registration">Business registration</Link>

   and add "business-registration" to the list in `app\sitemap.ts`.

## 4. Privacy page

Add to `app\privacy\page.tsx`:

    The Business registration guide builds a filing packet (a ZIP of the details and documents you
    enter) inside your browser. We do not receive, store or transmit it. Registration progress ticks
    are saved in your browser's local storage on your device only. The guide is general information,
    not legal or tax advice.

## What the page contains

Five tabs: Find my structure, Registration steps, GST, Filing packet, Compare.
The page does not file anything. Fees, GST limits and forms reflect late-2026 information and change
often, so have a CA or CS review the content before launch.

## Styling note

The page uses your existing Tailwind colour names (navy, gold, ink, line, paper, accent) and your
`Action` button from `components\ui`. If `Action` has different props, the build will tell you.
