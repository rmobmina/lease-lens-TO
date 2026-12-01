# LeaseLensTO

A visual guide to Toronto’s rental building inspections, created by Reena Obmina, Tess Madison, and Hargun Badhesha for **CSC316: Data Visualization** at the University of Toronto.

It draws on the City of Toronto’s **RentSafeTO** apartment building evaluations to help renters explore inspection scores, see which items need attention, and track how scores change over time.

**[Explore the Application →](https://lease-lens-flame.vercel.app/dashboard/)** 

[![LeaseLens homepage: the headline ‘Your next home is more than a score.’ beside an architectural line drawing of downtown Toronto, with evaluated rental buildings drawn in blue](docs/screenshots/homepage.webp)](https://youtu.be/6BDoYHAGhUI)

## Contents

1. [What is LeaseLens?](#what-is-leaselens)
2. [Features](#features)
   - [Explore and address search](#explore-and-address-search)
   - [Building summary](#building-summary)
   - [Building X-Ray](#building-x-ray)
   - [Compare buildings](#compare-buildings)
   - [Score history](#score-history)
   - [Display settings](#display-settings)
   - [About](#about)
3. [How to run LeaseLens](#how-to-run-leaselens)
   - [Use the website](#use-the-website)
   - [Run it on your own computer](#run-it-on-your-own-computer)
   - [Run the checks](#run-the-checks)
4. [Libraries used](#libraries-used)
   - [Loaded by the website](#loaded-by-the-website)
   - [Used for development](#used-for-development)
   - [Hosting](#hosting)
5. [Data](#data)
6. [Credits](#credits)

## What is LeaseLens?

When you rent an apartment in Toronto, the City may have inspected the building. Its **RentSafeTO** program checks apartment buildings with three or more storeys or 10 or more units, and gives each one a score out of 100.

LeaseLens helps first-time renters look past that single number. You can search for a building and see where it sits in the city. You can see what the inspectors actually found, and how its score has changed over time.

## Features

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

## Libraries used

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

All data comes from **City of Toronto Open Data**, under the [Open Government Licence – Toronto](https://open.toronto.ca/open-data-licence/). Every field of every file and how it is used for this project is described in the **[data dictionary](DATA_DICTIONARY.md)**.

## Credits

**Data** from City of Toronto Open Data, [Open Government Licence - Toronto](https://open.toronto.ca/open-data-licence/):
- [Apartment Building Evaluations (RentSafeTO)](https://open.toronto.ca/dataset/apartment-building-evaluation/): every score and item rating
- [3D Massing](https://open.toronto.ca/dataset/3d-massing/): building outlines and heights for the X-Ray and homepage
- [City Wards](https://open.toronto.ca/dataset/city-wards/): ward boundaries
- [Toronto Centreline](https://open.toronto.ca/dataset/toronto-centreline-tcl/): streets in the homepage drawing

**Base map:** © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors.

LeaseLens is an independent student project. It is not an official City of Toronto service. The code is released under the [MIT License](LICENSE).
