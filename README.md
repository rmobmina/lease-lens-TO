# LeaseLensTO

A visual guide to Toronto’s rental building inspections, created by Reena Obmina, Tess Madison, and Hargun Badhesha for **CSC316: Data Visualization** at the University of Toronto.

It draws on the City of Toronto’s **RentSafeTO** apartment building evaluations to help renters explore inspection scores, see which items need attention, and track how scores change over time.

**[Explore the Application →](https://lease-lens-flame.vercel.app/dashboard/)** · **[▶ Watch the project video](https://youtu.be/6BDoYHAGhUI)** · **[Data dictionary](DATA_DICTIONARY.md)**

[![LeaseLens project video on YouTube](https://img.youtube.com/vi/6BDoYHAGhUI/hqdefault.jpg)](https://youtu.be/6BDoYHAGhUI)

*The project video: a walkthrough of the story and the main features (opens on YouTube).*

![LeaseLens homepage: the headline ‘Your next home is more than a score.’ beside an architectural line drawing of downtown Toronto, with evaluated rental buildings drawn in blue](docs/screenshots/homepage.webp)

## Contents

1. [What is LeaseLens?](#what-is-leaselens)
2. [The data story](#the-data-story)
   - [Where you look matters](#1-where-you-look-matters)
   - [The same score can hide different issues](#2-the-same-score-can-hide-different-issues)
   - [One inspection is a snapshot](#3-one-inspection-is-a-snapshot)
3. [The story, step by step](#the-story-step-by-step)
4. [Features](#features)
   - [Explore and address search](#explore-and-address-search)
   - [Building summary](#building-summary)
   - [Building X-Ray](#building-x-ray)
   - [Compare buildings](#compare-buildings)
   - [Score history](#score-history)
   - [Display settings](#display-settings)
   - [About](#about)
5. [How to run LeaseLens](#how-to-run-leaselens)
   - [Use the website](#use-the-website)
   - [Run it on your own computer](#run-it-on-your-own-computer)
   - [Run the checks](#run-the-checks)
   - [Build for production](#build-for-production)
6. [Libraries used](#libraries-used)
   - [Loaded by the website](#loaded-by-the-website)
   - [Used for development](#used-for-development)
   - [Hosting](#hosting)
7. [Data](#data)
8. [Project folders](#project-folders)
9. [Credits](#credits)

## What is LeaseLens?

When you rent an apartment in Toronto, the City may have inspected the building. Its **RentSafeTO** program checks apartment buildings with three or more storeys or 10 or more units, and gives each one a score out of 100.

LeaseLens helps first-time renters look past that single number. You can search for a building and see where it sits in the city. You can see what the inspectors actually found, and how its score has changed over time.

## The data story

**Your next home is more than a score.**

Most buildings score highly. Half of the 3,590 buildings inspected under the current system scored 92 or more, and the middle half scored between 87 and 96. When so many scores are close together, the number alone doesn't tell you much. LeaseLens shows three things the score hides.

### 1. Where you look matters

![Map of Toronto's 25 wards shaded from blue to red, with Davenport outlined and labelled ‘26% scored 81 or below’. The story caption reads: In Davenport, 24 of 92 evaluated buildings (26%) scored 81 or below, more than twice the citywide 11%](docs/screenshots/story-3-location.webp)
*Davenport highlighted in the guided story. Red wards have more low-scoring buildings than the city average; blue wards have fewer. Striped wards have fewer than 30 evaluated buildings, so their share is less certain.*

Low scores are not spread evenly across Toronto. LeaseLens marks a building as being in the city's **lowest-scoring 10%** if its latest score is 81 or below. Because many buildings are tied at 81, this group is 11% of all buildings.

- In **Davenport**, 24 of 92 buildings (**26%**) are in that group, more than twice the city average.
- In **Don Valley West**, only 5 of 170 (**3%**) are.

These figures compare the 21 wards that have at least 50 inspected buildings.

### 2. The same score can hide different issues

![Two buildings that both scored 92 compared by inspection category. 200 Jameson Ave, on the left, has 5 of 10 safety and records items and 1 of 13 shared spaces items rated low, shown in red. 77 Quebec Ave, on the right, has no items rated low; its bars are all blue](docs/screenshots/story-5-compare.webp)
*Two buildings with the same score, compared by inspection category. Red marks items rated 0 or 1; blue marks items rated 2 or 3.*

**200 Jameson Ave** and **77 Quebec Ave** are in the same ward, and both scored **92**. But inspectors found different things.

- At **200 Jameson Ave**, 6 items were rated low (1 out of 3). Five were records the landlord must keep or post: the electrical safety plan, tenant notification board, state of good repair plan, pest control log and vital service plan. The sixth was the hallway walls and ceilings.
- At **77 Quebec Ave**, no items were rated low.

### 3. One inspection is a snapshot

![Every evaluation of 77 Quebec Ave on a timeline: under the current system the score rose from 85 in 2024 to 92 in 2026, drawn as a solid line. Earlier scores of 71, 67 and 74 from the 2017 to 2023 system are a separate dashed line on a shaded background, not joined to the newer ones](docs/screenshots/story-6-history.webp)
*Score history for 77 Quebec Ave. Scores from the old and new systems are shown side by side but never joined.*

Scores change from one inspection to the next. **77 Quebec Ave** went from **85** in August 2024 to **92** in September 2026. Across the city, a building's next score was higher 64% of the time and lower 29% of the time. That's based on 3,216 pairs of back-to-back inspections.

**Watch out for the 2023 change.** The City changed how it scores buildings in 2023:

| | Before 2023 | Since 2023 |
|---|---|---|
| What is rated | 20 categories | Up to 50 items |
| Rating scale | 1 to 5 | 1 to 3 (0 if an item couldn't be inspected) |

Because the two systems measure different things, their scores can't be compared directly. LeaseLens shows older scores as a separate dashed line and never connects them to newer ones.

## The story, step by step

The guided story, **Beyond the Score**, opens from **Story** in the header or **Follow the story** on the homepage. It has seven steps. Each asks one question, answers it in a few sentences, and moves the map, the X-Ray or a chart to show the answer. Every number is computed from the data when the page loads; the figures below are from the committed data.

**1. What does a building’s score tell you?** You’ve found an apartment in a building that scored 92. The map shows the whole city.

![Story step 1 of 7, ‘What does a building’s score tell you?’, over the map of Toronto’s wards](docs/screenshots/story-1-setting.webp)
*Step 1 sets the scene: a 92 out of 100, and what you’d want to know before booking a viewing.*

**2. How does a 92 compare with other buildings?** It’s right in the middle: half of all 3,590 buildings scored 92 or more, and the middle half sit between 87 and 96, a band just 9 points wide.

![Story step 2: a histogram of the latest score of 3,590 buildings, bunched between 80 and 100, with the median of 92 marked and the middle half, 87 to 96, shaded](docs/screenshots/story-2-distribution.webp)
*Step 2: most scores sit in a narrow band near the top, so the number alone can’t tell buildings apart.*

**3. Does it matter where you look?** Yes. In Davenport, 24 of 92 evaluated buildings (26%) scored 81 or below, more than twice the citywide 11%. *Compare all wards* opens the ward comparison. (Screenshot in [Where you look matters](#1-where-you-look-matters).)

**4. What did inspectors actually find?** The story flies to 200 Jameson Ave and opens its X-Ray. It scored 92, the city’s middle score, yet 6 of its 45 rated items were low, and 5 of those are in safety and records: the plans, logs and notices a landlord must keep. *Open the cutaway* and then *Focus on records* step through the model; *Citywide problems* opens the most common problems across the city.

![Story step 4: the X-Ray of 200 Jameson Ave in Focus mode on safety and records. The inspection board is shown flat in the corner of the viewer: five red tiles rated 1 (electrical, pest control, repair plan, notices and vital services) and five blue tiles rated 2 or 3; the side panel lists the poorly rated records](docs/screenshots/story-4-building.webp)
*Step 4, after* Focus on records*: the safety and records board for 200 Jameson Ave, where 5 of its 6 low ratings are.*

**5. Can two buildings with the same score have different problems?** Yes. 200 Jameson Ave and 77 Quebec Ave, both in Parkdale-High Park, both scored 92. Inspectors rated 6 items low at the first and none at the second. *Show every item* lists all 50 items side by side. (Screenshot in [The same score can hide different issues](#2-the-same-score-can-hide-different-issues).)

**6. Has the score changed over time?** Often, yes. 77 Quebec Ave scored 85 in August 2024, then 92 in September 2026. Across 3,216 re-inspections, 64% scored higher and 29% lower. *All re-inspections* opens the citywide chart. (Screenshot in [One inspection is a snapshot](#3-one-inspection-is-a-snapshot).)

**7. What should you check before signing a lease?** Three checks, each linked to the part of LeaseLens that answers it: compare the area, check the history, and read the inspection.

![Story step 7, ‘What should you check before signing a lease?’, with three numbered checks: 01 Compare the area, 02 Check the history, 03 Read the inspection, each with a link](docs/screenshots/story-7-resolution.webp)
*Step 7 ends the story with three checks and a button to explore a building yourself.*

## Features

Each feature lists what a renter can use it for. All screenshots show the real website with real City data.

### Explore and address search

**Use it to:** find a building you're considering and see its score in context.

![The Explore map of Toronto's 25 wards shaded by share of low-scoring buildings, with ‘200 Jameson’ typed in the header search and one suggestion: 200 Jameson Ave, Parkdale-High Park, score 92](docs/screenshots/explore-address-search.webp)
*Start typing an address. Each suggestion shows the building's ward and latest score.*

The map starts with Toronto's 25 wards. Zoom in to see groups of buildings, then single buildings. **Analysis** opens one chart beside the map (score distribution, ward comparison, re-inspection changes, building age, common problems or biggest changes). **Filters** shows only the lowest-scoring buildings, or switches to the 2017 – 2023 scoring system. **Saved** keeps up to 4 buildings in your browser. Every view has its own address, so Back, Forward and shared links work.

### Building summary

**Use it to:** see a building's score, what was rated poorly, and where to go next.

![The building card for 200 Jameson Ave over the map: score 92 out of 100, 6 of 45 items rated poorly, last inspected June 18, 2025, built 1962, 12 storeys, 100 units, with buttons for inspection details, score history, compare nearby and questions to ask the landlord](docs/screenshots/building-summary.webp)
*Select a building on the map, or pick it from the search, to open its card.*

From the card you can open the full inspection, the score history, nearby buildings (the closest evaluated buildings within 1.5 km and their typical score), or a list of questions to ask the landlord.

### Building X-Ray

**Use it to:** see which parts of a building were rated poorly, on a 3D model of that building.

The X-Ray shows one inspection on a 3D model. The building's outline and height are real, from the City's 3D Massing data; a label says when a match was approximate. **The inside of the building is for illustration only.** It is not a floor plan, and it doesn't show where in the building a problem was found. The side panel lists five categories with how many items in each were rated poorly.

Three modes look at the building in different ways:

| Exterior | Cutaway | Focus |
|---|---|---|
| ![X-Ray of 200 Jameson Ave from outside: a 12-storey building among grey neighbours, with five inspection categories listed beside it](docs/screenshots/xray-exterior.webp) | ![The same building in Cutaway mode, with the inspection board and rated objects shown in their rating colours](docs/screenshots/xray-cutaway.webp) | ![Focus mode on Shared spaces: one floor opened up, with the hallway walls outlined in red and labelled ‘Hallway walls and ceilings, rated 1 of 3, illustrative’](docs/screenshots/xray-focus-shared-spaces.webp) |
| *The whole building in its street.* | *The building opened at a corner.* | *One category at a time, up close.* |

**The inspection board.** Record items (signs, plans and logs) are tiles on a board outside the building, each with an icon, a short name and its rating. When the 3D board would be hard to read (edge-on, too small or hidden behind the building), the same board appears flat inside the viewer instead, so only one board is ever shown.

![Focus on Safety and records at 200 Jameson Ave: a board of ten icon tiles. Five are red, rated 1: electrical, pest control, repair plan, notices and vital services. Five are blue: emergency, cleaning, maintenance, numbering and requests. Callouts name four of the red tiles](docs/screenshots/xray-focus-records-board.webp)
*The safety and records board. Each tile shows its rating in the corner.*

**Selecting an item.** Choose an item in the side panel, or a tile or object in the model, and its callout is highlighted.

![The Electrical safety plan selected: its row in the side panel and its callout on the board are both outlined](docs/screenshots/xray-item-selected.webp)
*The electrical safety plan, selected from the list.*

Each rated item has a target in the model, including amenities only some buildings have:

| Mail | Pool |
|---|---|
| ![1 Flemington Rd in Focus on Shared spaces: the mailbox bank in the lobby is outlined in red and labelled ‘Mail receptacles, rated 1 of 3’](docs/screenshots/xray-mail.webp) | ![1 Flemington Rd with Pools selected: the outdoor pool is outlined in blue and labelled ‘Pools, rated 3 of 3’](docs/screenshots/xray-pool.webp) |
| *The mailbox bank, rated 1 of 3.* | *The pool, rated 3 of 3.* |

**History** (the second tab) plots every inspection of the building. **Compare with another building** opens Compare with this building already chosen. **Methodology** explains the method.

### Compare buildings

**Use it to:** compare two buildings side by side, item by item.

There are two ways in:

1. **From an X-Ray**, with **Compare with another building**. The building becomes Building A, and a building with the same score is suggested as Building B.
2. **From the map**, with the **Compare** tool. Pick any two buildings on the map or with the search, then select **Compare**. They don't need the same score.

| From an X-Ray | From the map |
|---|---|
| ![Compare buildings with 200 Jameson Ave as Building A and 35 Park Home Ave suggested as Building B, both scored 92, on the By category tab](docs/screenshots/compare-from-xray.webp) | ![The map's Compare mode card with 77 Quebec Ave as Building A and 200 Jameson Ave as Building B, both marked on the map, and a Compare button](docs/screenshots/compare-mode-map.webp) |
| *Opened from 200 Jameson Ave's X-Ray: a same-score building is suggested.* | *Two buildings picked on the map.* |

You can also type an address in either field, or open **Example pairs** for buildings that share a score. A one-line summary says how the two differ. Four tabs show the pair in more or less detail:

- **By category:** each building's items by rating, category by category. Beside it, both scores on Toronto's score histogram, and each building's items split by rating.
- **Every item:** every inspected item with both buildings' ratings side by side. Filter to items rated differently, or rated low in either building.
- **Score changes:** each building's scores over time.
- **All of Toronto:** each category's share of low ratings across the city, with both buildings marked.

![Every item tab comparing 77 Quebec Ave and 200 Jameson Ave on safety and records: the electrical safety plan, tenant notification board and state of good repair plan are rated 3 at 77 Quebec Ave and 1 at 200 Jameson Ave, marked as different](docs/screenshots/compare-every-item.webp)
*The Every item tab, filtered to the Records category.*

### Score history

**Use it to:** check whether the latest score is part of a pattern or a sudden change.

Open it from a building's card (**Score history**) or from the **History** tab in the X-Ray. It plots every inspection and says how much the score changed since the one before. Older scores are drawn dashed and never joined to newer ones.

![The History tab for 200 Jameson Ave, headed ‘Up 1 point since the previous inspection’: 91 in September 2023, then 92 in June 2025 on a solid line; older scores of 63, 90 and 92 from the 2017 to 2023 system on a separate dashed line](docs/screenshots/xray-history.webp)
*Score history for 200 Jameson Ave.*

### Display settings

**Use it to:** make the website easier to read.

![The Display settings panel open from the header, with options for theme (System, Light, Dark), text size (100%, 115%, 130%), contrast (Standard, High), font (Standard, Easy to read) and motion (System, Reduced)](docs/screenshots/display-settings.webp)
*Choose light or dark mode, larger text, higher contrast, an easier-to-read font, or less motion.*

Your choices are saved in your browser. Charts don't rely on colour alone, so they can be read with any colour vision.

### About

**Use it to:** learn how to use LeaseLens and how the scores work.

![The About page, headed ‘A score is a starting point.’, with three numbered steps (Explore Toronto, Inspect a building, Compare and review its history) and sections on understanding the scores, sources and methodology, and limitations](docs/screenshots/about.webp)
*The About page, with the project credits at the bottom.*

## How to run LeaseLens

### Use the website

Open **[lease-lens-flame.vercel.app/dashboard](https://lease-lens-flame.vercel.app/dashboard/)** in any up-to-date browser (Chrome, Firefox, Safari or Edge). There's nothing to install.

### Run it on your own computer

LeaseLens is a plain website: HTML, CSS and JavaScript files with no build step. You only need to serve the folder with a small local web server.

**You need**
- **Python 3**, to run the local web server. Check by typing `python3 --version` in a terminal (`python --version` on Windows).
- **An internet connection.** The map tiles, fonts and the D3, Leaflet and Three.js libraries load from the internet.

**Steps**

1. **Get the code.** Download this repository as a ZIP from GitHub (green **Code** button → **Download ZIP**) and unzip it. Or clone it:
   ```sh
   git clone https://github.com/rmobmina/lease-lens-TO.git
   ```
2. **Open a terminal in the project folder,** the folder that contains `dashboard`, `data` and `shared` (`lease-lens-TO` if you cloned it):
   ```sh
   cd lease-lens-TO
   ```
3. **Start the web server:**
   ```sh
   python3 -m http.server 8000
   ```
   On Windows, use `python -m http.server 8000`.
4. **Open <http://localhost:8000/dashboard/>** in your browser.
5. **To stop the server,** go back to the terminal and press `Ctrl + C`.

There is **no build step and no data preparation**. The files in `dashboard/`, `shared/` and `data/` are the production site exactly as Vercel serves it; `vercel.json` only sends `/` to `/dashboard/`. The processed data in `dashboard/data/` is committed, so you don't need to rebuild it. To rebuild it anyway, see [Raw inputs](DATA_DICTIONARY.md#raw-inputs-and-rebuilding-the-data) in the data dictionary.

### Run the checks

You need **Node.js 18 or newer** (check with `node --version`).

```sh
npm install        # installs d3, the only dependency, used by the tests
npm test           # 116 tests, run against the real data
npm run check      # checks that every JavaScript file parses
```

### Build for production

There is **no build step**: the repository is the production site. Vercel serves the repository root as static files with no build command, and [`vercel.json`](vercel.json) only redirects `/` to `/dashboard/`. To publish your own copy, import the repository into Vercel (Framework preset: *Other*, build command and output directory left empty), or copy the `dashboard/`, `shared/` and `data/` folders to any static host, keeping them side by side.

## Libraries used

LeaseLens doesn't use a framework, a bundler or a build step. The website loads a few libraries straight from public CDNs, so there's nothing to install to view it. Everything else (the charts, map layers, story and 3D scene) is our own code in `dashboard/js/` and `shared/js/`.

### Loaded by the website

| Library | Version | Loaded from | What it does in LeaseLens | Licence |
|---|---|---|---|---|
| [D3.js](https://d3js.org/) | 7.9.0 | cdnjs | Reads the CSV data and draws every chart: the score histograms, comparisons, score history, story charts and tooltips | ISC |
| [Leaflet](https://leafletjs.com/) (JavaScript and CSS) | 1.9.4 | cdnjs | The Explore map: ward shapes, building groups, single buildings, zoom and pan | BSD 2-Clause |
| [Three.js](https://threejs.org/) | 0.160.0 | jsDelivr | The 3D Building X-Ray. Downloaded only when the X-Ray opens | MIT |
| Three.js `OrbitControls` add-on | 0.160.0 | jsDelivr | Rotating, zooming and panning the 3D building | MIT |
| Three.js `RoomEnvironment` add-on | 0.160.0 | jsDelivr | Soft lighting for the 3D building | MIT |
| [OpenStreetMap](https://www.openstreetmap.org/copyright) map tiles | — | tile.openstreetmap.org | The background street map under the wards and buildings | © OpenStreetMap contributors (ODbL) |
| [Space Grotesk](https://fonts.google.com/specimen/Space+Grotesk) | 400–700 | Google Fonts | The site's typeface | SIL Open Font License |
| [Atkinson Hyperlegible](https://fonts.google.com/specimen/Atkinson+Hyperlegible) | 400, 700 | Google Fonts | The "Easy to read" font in Display settings. Downloaded only when chosen | SIL Open Font License |

### Used for development

These are only needed to run the tests or rebuild the data, not to view the site.

| Tool | Version | What it's used for |
|---|---|---|
| [Node.js](https://nodejs.org/) | 18 or newer (we used 22) | Runs the automated tests (`npm test`) and the syntax check (`npm run check`) |
| Node built-in modules | — | `node:test` and `node:assert` (the test runner), `node:fs`, `node:path`, `node:url`, `node:vm` and `node:child_process` (loading the site's code and data in the tests) |
| [d3](https://www.npmjs.com/package/d3) from npm | ^7.9.0 (in `package.json`) | The same D3 the website uses, so the tests compute numbers exactly as the site does. `npm install` also adds D3's own sub-packages (`d3-array`, `d3-scale` and so on) |
| [Python 3](https://www.python.org/) | Any Python 3 | Serving the site locally, and the data scripts in `scripts/` |
| Python standard library | — | `csv`, `json`, `math`, `statistics`, `struct`, `collections`, `os` and `sys`, for reading the City's files and writing the processed map, 3D and homepage data. No extra packages |

### Hosting

The public website is hosted on [Vercel](https://vercel.com/) as plain static files.

## Data

All data comes from **City of Toronto Open Data**, under the [Open Government Licence – Toronto](https://open.toronto.ca/open-data-licence/). Every field of every file is described in the **[data dictionary](DATA_DICTIONARY.md)**: its meaning, type, allowed values, missing values, and how the files join.

| File | What it is |
|---|---|
| [`data/apartment_building_evaluations_pre_2023.csv`](data/apartment_building_evaluations_pre_2023.csv) | 11,760 inspections from September 2017 to May 2023 (old scoring system) |
| [`data/apartment_building_evaluations_2023_current.csv`](data/apartment_building_evaluations_2023_current.csv) | 6,806 inspections from June 2023 to September 2026 (current scoring system) |
| [`dashboard/data/massing/`](dashboard/data/massing/) | Building outlines and heights for the X-Ray, made from the City's 3D Massing by `scripts/build_massing.py` |
| [`dashboard/data/wards/toronto-wards.json`](dashboard/data/wards/toronto-wards.json) | Ward boundaries for the map, simplified by `scripts/build_wards.py` |
| [`dashboard/data/hero/`](dashboard/data/hero/) | The homepage drawing, made by `scripts/build_hero.py` |
| [`data/raw/wards/city-wards-data-4326.geojson`](data/raw/wards/city-wards-data-4326.geojson) | The City's ward boundaries, unchanged; the input to `scripts/build_wards.py` |

The raw City Wards file the ward script reads is committed in [`data/raw/wards/`](data/raw/wards/). The 3D Massing and Toronto Centreline files are too large for the repository. The [data dictionary](DATA_DICTIONARY.md#raw-inputs-and-rebuilding-the-data) gives the download links and the commands to rebuild. How LeaseLens cleans the data, and which rows it leaves out, is in [Data quality and cleaning](DATA_DICTIONARY.md#data-quality-and-cleaning).

## Project folders

```
lease-lens/
├── dashboard/        The website
│   ├── index.html    The single page that holds every view
│   ├── css/          Styles: colours, type, layout (light and dark themes)
│   ├── js/           The app's code
│   │   ├── main.js       Starts the app, handles navigation between views
│   │   ├── model.js      Turns the inspection records into scores, rankings and comparisons
│   │   ├── app/          Routes, the display settings panel, and the open and close animation
│   │   ├── atlas/        The Explore map and address search
│   │   ├── home/         The homepage drawing
│   │   ├── sections/     Each view: building card, X-Ray, comparison, analysis panels
│   │   ├── story/        The guided story, Beyond the Score
│   │   └── xray/         The 3D Building X-Ray: scene, building, rooms, board, data loading
│   └── data/         Processed map, 3D and homepage data
├── shared/js/        Loads and cleans the two CSV files (used by the dashboard and the tests)
├── data/             The RentSafeTO CSV files, and raw/wards/ (the City ward boundaries)
├── DATA_DICTIONARY.md  Every field of every dataset
├── scripts/          Python scripts that prepare the processed data
├── tests/            Automated tests, run against the real data
├── story/            An earlier prototype chapter (score changes over time)
└── docs/             README screenshots, the massing match report and a process-book entry
```

## Credits

**Data** from City of Toronto Open Data, [Open Government Licence - Toronto](https://open.toronto.ca/open-data-licence/):
- [Apartment Building Evaluations (RentSafeTO)](https://open.toronto.ca/dataset/apartment-building-evaluation/): every score and item rating
- [3D Massing](https://open.toronto.ca/dataset/3d-massing/): building outlines and heights for the X-Ray and homepage
- [City Wards](https://open.toronto.ca/dataset/city-wards/): ward boundaries
- [Toronto Centreline](https://open.toronto.ca/dataset/toronto-centreline-tcl/): streets in the homepage drawing

**Base map:** © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors.

**Team:** Reena Obmina, Tess Madison and Hargun Badhesha, for **CSC316: Data Visualization**, University of Toronto.

LeaseLens is an independent student project. It is not an official City of Toronto service. The code is released under the [MIT License](LICENSE).
