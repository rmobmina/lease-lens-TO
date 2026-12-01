# LeaseLens data dictionary

This file lists every field in every dataset LeaseLens ships. It was checked against the files in this repository and the code that reads them: [`shared/js/data.js`](shared/js/data.js) loads the CSV files, and [`dashboard/js/xray/massing-data.js`](dashboard/js/xray/massing-data.js), [`dashboard/js/atlas/map.js`](dashboard/js/atlas/map.js) and [`dashboard/js/home/hero-atlas.js`](dashboard/js/home/hero-atlas.js) load the JSON files. Counts are from the committed files.

All sources are City of Toronto Open Data, published under the [Open Government Licence – Toronto](https://open.toronto.ca/open-data-licence/).

## Contents

1. [Datasets at a glance](#datasets-at-a-glance)
2. [How the datasets join](#how-the-datasets-join)
3. [RentSafeTO evaluations (the two CSV files)](#rentsafeto-evaluations-the-two-csv-files)
4. [Building massing (`dashboard/data/massing/`)](#building-massing-dashboarddatamassing)
5. [Ward boundaries (`dashboard/data/wards/toronto-wards.json`)](#ward-boundaries-dashboarddatawardstoronto-wardsjson)
6. [Homepage drawing (`dashboard/data/hero/`)](#homepage-drawing-dashboarddatahero)
7. [Massing match report (`docs/massing-matches.csv`)](#massing-match-report-docsmassing-matchescsv)
8. [Fields LeaseLens derives at load time](#fields-leaselens-derives-at-load-time)
9. [Data quality and cleaning](#data-quality-and-cleaning)
10. [Raw inputs and rebuilding the data](#raw-inputs-and-rebuilding-the-data)

## Datasets at a glance

| File | Rows or records | Kind | Made by | Used for |
|---|---|---|---|---|
| [`data/apartment_building_evaluations_pre_2023.csv`](data/apartment_building_evaluations_pre_2023.csv) | 11,760 evaluations of 3,513 buildings | Source, unchanged | City of Toronto | Every view, when the 2017 – 2023 system is chosen; histories |
| [`data/apartment_building_evaluations_2023_current.csv`](data/apartment_building_evaluations_2023_current.csv) | 6,806 evaluations of 3,590 buildings | Source, unchanged | City of Toronto | Every view (the default system) |
| [`dashboard/data/massing/0.json` … `63.json`](dashboard/data/massing/) | 3,657 buildings across 64 files | Derived | [`scripts/build_massing.py`](scripts/build_massing.py) | The X-Ray's 3D building; the selected building's outline on the map |
| [`dashboard/data/massing/index.json`](dashboard/data/massing/index.json) | 1 summary | Derived | `scripts/build_massing.py` | Documentation and checks only |
| [`dashboard/data/wards/toronto-wards.json`](dashboard/data/wards/toronto-wards.json) | 25 wards | Derived | [`scripts/build_wards.py`](scripts/build_wards.py) | The Explore map's ward shapes |
| [`dashboard/data/hero/toronto-hero.json`](dashboard/data/hero/toronto-hero.json) | 9,769 buildings, 2,739 street lines, 309 rentals | Derived | [`scripts/build_hero.py`](scripts/build_hero.py) | The homepage drawing |
| [`dashboard/data/hero/toronto-hero.svg`](dashboard/data/hero/toronto-hero.svg) | 1 drawing | Derived | `scripts/build_hero.py` | The homepage drawing before scripts run, or without them |
| [`docs/massing-matches.csv`](docs/massing-matches.csv) | 3,657 buildings | Derived report | `scripts/build_massing.py` | Reviewing how each building was matched (not loaded by the site) |
| [`data/raw/wards/city-wards-data-4326.geojson`](data/raw/wards/city-wards-data-4326.geojson) | 25 wards | Source, unchanged | City of Toronto | Input to `scripts/build_wards.py` (not loaded by the site) |

**Source** fields are copied as published. **Derived** fields are computed by a script in `scripts/` from the sources; the script named in each section is the exact recipe.

## How the datasets join

- **`RSN`** (the building's RentSafeTO registration number) is the key everywhere. It is the same in both CSV files, so a building's evaluations from both systems join on it. It is also the key in each massing file, in `rent[].rsn` of the homepage data, and in `docs/massing-matches.csv`.
- **Massing file for a building:** `dashboard/data/massing/<RSN mod 64>.json`, then the entry under the RSN as a string. For example, RSN `4153029` is in `5.json` because 4,153,029 mod 64 = 5.
- **Ward:** the CSV `WARD` number (1–25) matches the ward file's `properties.ward` once padded to two digits (`"01"`–`"25"`). LeaseLens pads it when loading.
- **Evaluation:** one CSV row. `_id` is unique only within its own file, so LeaseLens identifies a row as `<system>-<_id>` (for example `cur-412`).

## RentSafeTO evaluations (the two CSV files)

Source: [Apartment Building Evaluations](https://open.toronto.ca/dataset/apartment-building-evaluation/), retrieved as the two CSV resources on that page. Each row is **one evaluation (inspection) of one building**. A building appears once per evaluation.

| | `…_pre_2023.csv` | `…_2023_current.csv` |
|---|---|---|
| Dates | 2017-09-13 to 2023-05-30 | 2023-06-05 to 2026-09-28 |
| Scoring system | 20 categories, each rated 1–5 | Up to 50 items, each rated 0–3 |
| Column names | `UNDERSCORES` | `SPACES` |
| Columns | 40 | 71 |

**The two systems are not comparable.** They rate different things on different scales. LeaseLens never joins a score from one system to a score from the other.

### Identification, building and location fields

The name differs between files only by underscores versus spaces. Missing counts are given as old file / current file.

| Field (old / current) | Meaning | Type | Units or allowed values | Missing | Kind |
|---|---|---|---|---|---|
| `_id` | Row number in the City's file | Integer | 1 to the row count | 0 / 0 | Source |
| `RSN` | Building registration number; the key that joins everything | Integer stored as text | 7 digits (4152554 – 5872163) | 0 / 0 | Source |
| `YEAR_REGISTERED` / `YEAR REGISTERED` | Year the building registered with RentSafeTO | Integer | 2017 – 2023 (old), 2017 – 2026 (current) | 305 / 83 blank | Source |
| `YEAR_EVALUATED` / `YEAR EVALUATED` | Year recorded for the evaluation | Integer | 2017 – 2021 (old), 2023 – 2026 (current) | 2,009 / 0 blank | Source. Unreliable: the old file stops at 2021, and one current row holds `202510`. LeaseLens takes the year from the evaluation date instead and flags any mismatch |
| `YEAR_BUILT` / `YEAR BUILT` | Year built, as reported by the owner | Integer | 1805 – 2022 (old), 1805 – 2026 (current) | 46 / 18 blank | Source |
| `PROPERTY_TYPE` / `PROPERTY TYPE` | Who owns the building | Text | `PRIVATE`, `TCHC` (Toronto Community Housing), `SOCIAL HOUSING` | 0 / 0 | Source |
| `WARD` | Ward number, 25-ward model (2018) | Integer | 1 – 25 | 0 / 0 | Source |
| `WARDNAME` | Ward name | Text | 25 names, e.g. `Davenport` | 0 / 0 | Source |
| `SITE_ADDRESS` / `SITE ADDRESS` | Street address | Text, upper case | Seven old rows start `** CREATED IN ERROR **`; some end `--CLOSED` | 0 / 0 | Source |
| `CONFIRMED_STOREYS` / `CONFIRMED STOREYS` | Storeys | Integer | 3 – 51 | 0 / 0 | Source |
| `CONFIRMED_UNITS` / `CONFIRMED UNITS` | Apartment units | Integer | 10 – 793 | 0 / 0 | Source |
| `EVALUATION_COMPLETED_ON` / `EVALUATION COMPLETED ON` | Date of the evaluation | Date | `YYYY-MM-DD` | 0 / 0 | Source |
| `NO_OF_AREAS_EVALUATED` / `NO OF AREAS EVALUATED` | How many rating columns were rated (not `N/A`) | Integer | 0 – 20 (old), 26 – 50 (current) | 0 / 0 | Source |
| `GRID` | Bylaw enforcement area code | Text | e.g. `W0233`; 327 / 332 distinct | 0 / 0 | Source. Not used by LeaseLens |
| `LATITUDE` | Building location | Decimal degrees (WGS84) | 43.588 – 43.814 | 231 / 229 blank | Source |
| `LONGITUDE` | Building location | Decimal degrees (WGS84) | −79.615 – −79.149 | 231 / 229 blank | Source |
| `X` | Building location, projected | Metres (City projected grid) | 295,531 – 332,968 | 93 / 45 blank | Source. Used only to estimate a missing latitude and longitude |
| `Y` | Building location, projected | Metres (City projected grid) | 4,827,372 – 4,852,475 | 93 / 45 blank | Source. As `X` |

### Score fields

| Field | File | Meaning | Type | Allowed values | Missing | Kind |
|---|---|---|---|---|---|---|
| `SCORE` | Old | Overall score | Integer | 0 – 100 | 0 | Source |
| `RESULTS_OF_SCORE` | Old | What the score meant for the next evaluation | Text | `Evaluation needs to be conducted in 1 year` / `in 2 years` / `in 3 years`, `Building Audit` | 0 | Source. Not shown |
| `CURRENT BUILDING EVAL SCORE` | Current | **The overall score LeaseLens shows**: proactive plus reactive | Integer | 17 – 100 | 0 | Source |
| `PROACTIVE BUILDING SCORE` | Current | Weighted score from the routine evaluation of the items that apply | Integer | 17 – 100 | 0 | Source |
| `CURRENT REACTIVE SCORE` | Current | Deduction for open Orders or Notices of Violation | Integer | −13 – 0 (0 in 6,297 rows) | 0 | Source |

### Rating fields: one column per inspected item

Every remaining column holds one rating from the evaluation. The values mean:

| Value | Old file (1–5) | Current file (0–3) |
|---|---|---|
| Highest rating | 5 | 3 |
| **Rated low** (LeaseLens's "rated poorly") | 1 or 2 | 0 or 1 |
| `0` | — | **Not evaluated, counted as a rating**: the item couldn't be inspected (blocked, access refused). The City scores it as 0, so LeaseLens counts it as rated low |
| `N/A` | Item doesn't apply (no pool, no elevator) | Same |
| Blank | Not recorded | Not recorded |

**Stray spaces.** 320 cells in the current file (and 4 in the old file) carry a leading or trailing space, such as `" 3"` or `" N/A"`. LeaseLens trims every value before reading it, and the counts below are after trimming.

`N/A` and blank are both **not evaluated**: LeaseLens stores them as missing, never counts them as a pass or a problem, and keeps them apart in the record (`naCats`, `blankCats`). The "X-Ray category" is LeaseLens's own grouping of items into five parts of the building ([`dashboard/js/xray-model.js`](dashboard/js/xray-model.js)); it is derived, not in the source.

**Old file: 20 categories, rated 1–5.**
| Column | LeaseLens name | X-Ray category | Rated rows | `N/A` | Blank |
|---|---|---|---|---|---|
| `ENTRANCE_LOBBY` | Entrance lobby | Shared spaces | 11,758 | 1 | 1 |
| `ENTRANCE_DOORS_WINDOWS` | Entrance doors and windows | Exterior envelope | 11,759 | 0 | 1 |
| `SECURITY` | Security | Building systems | 11,754 | 5 | 1 |
| `STAIRWELLS` | Stairwells | Shared spaces | 11,757 | 2 | 1 |
| `LAUNDRY_ROOMS` | Laundry rooms | Shared spaces | 11,104 | 655 | 1 |
| `INTERNAL_GUARDS_HANDRAILS` | Interior guards and handrails | Shared spaces | 11,757 | 2 | 1 |
| `GARBAGE_CHUTE_ROOMS` | Garbage chute rooms | Parking, grounds and waste | 5,102 | 6,657 | 1 |
| `GARBAGE_BIN_STORAGE_AREA` | Garbage bin storage area | Parking, grounds and waste | 11,749 | 10 | 1 |
| `ELEVATORS` | Elevators | Building systems | 6,897 | 4,862 | 1 |
| `STORAGE_AREAS_LOCKERS` | Storage areas and lockers | Shared spaces | 4,773 | 6,986 | 1 |
| `INTERIOR_WALL_CEILING_FLOOR` | Interior walls, ceilings and floors | Shared spaces | 11,758 | 1 | 1 |
| `INTERIOR_LIGHTING_LEVELS` | Interior lighting levels | Building systems | 11,758 | 1 | 1 |
| `GRAFFITI` | Graffiti | Shared spaces | 11,721 | 38 | 1 |
| `EXTERIOR_CLADDING` | Exterior cladding | Exterior envelope | 11,751 | 8 | 1 |
| `EXTERIOR_GROUNDS` | Exterior grounds | Parking, grounds and waste | 11,745 | 14 | 1 |
| `EXTERIOR_WALKWAYS` | Exterior walkways | Parking, grounds and waste | 11,754 | 5 | 1 |
| `BALCONY_GUARDS` | Balcony guards | Exterior envelope | 7,973 | 3,786 | 1 |
| `WATER_PEN_EXT_BLDG_ELEMENTS` | Water penetration (exterior) | Exterior envelope | 11,754 | 5 | 1 |
| `PARKING_AREA` | Parking area | Parking, grounds and waste | 10,704 | 1,055 | 1 |
| `OTHER_FACILITIES` | Other facilities | Shared spaces | 2,254 | 9,505 | 1 |

**Current file: 50 items, rated 0–3.** The City's definition of each item is on the [dataset page](https://open.toronto.ca/dataset/apartment-building-evaluation/) under *Data Features*.
| Column | LeaseLens name | X-Ray category | Rated rows | `N/A` | Blank |
|---|---|---|---|---|---|
| `NUMBERING OF PROPERTY` | Numbering of property | Safety and records | 6,806 | 0 | 0 |
| `EXTERIOR GROUNDS` | Exterior grounds | Parking, grounds and waste | 6,737 | 69 | 0 |
| `FENCING` | Fencing | Parking, grounds and waste | 5,168 | 1,638 | 0 |
| `RETAINING WALLS` | Retaining walls | Parking, grounds and waste | 3,182 | 3,624 | 0 |
| `CATCH BASINS / STORM DRAINAGE` | Catch basins and storm drainage | Parking, grounds and waste | 5,524 | 1,282 | 0 |
| `BUILDING EXTERIOR` | Building exterior | Exterior envelope | 6,787 | 19 | 0 |
| `BALCONY GUARDS` | Balcony guards | Exterior envelope | 4,576 | 2,230 | 0 |
| `WINDOWS` | Windows | Exterior envelope | 6,800 | 6 | 0 |
| `EXT. RECEPTACLE STORAGE AREA` | Outdoor garbage storage area | Parking, grounds and waste | 6,129 | 677 | 0 |
| `EXTERIOR WALKWAYS` | Exterior walkways | Parking, grounds and waste | 6,745 | 61 | 0 |
| `CLOTHING DROP BOXES` | Clothing drop boxes | Parking, grounds and waste | 541 | 6,265 | 0 |
| `ACCESSORY BUILDINGS` | Accessory buildings | Parking, grounds and waste | 801 | 6,005 | 0 |
| `INTERCOM` | Intercom | Building systems | 6,719 | 87 | 0 |
| `EMERGENCY CONTACT SIGN` | Emergency contact sign | Safety and records | 6,806 | 0 | 0 |
| `LOBBY - WALLS AND CEILING` | Lobby walls and ceilings | Shared spaces | 6,708 | 98 | 0 |
| `LOBBY FLOORS` | Lobby floors | Shared spaces | 6,710 | 96 | 0 |
| `LAUNDRY ROOM` | Laundry room | Shared spaces | 6,483 | 323 | 0 |
| `INT. RECEPTACLE STORAGE AREA` | Indoor garbage storage area | Parking, grounds and waste | 1,547 | 5,259 | 0 |
| `MAIL RECEPTACLES` | Mail receptacles | Shared spaces | 6,356 | 450 | 0 |
| `EXTERIOR DOORS` | Exterior doors | Exterior envelope | 6,800 | 6 | 0 |
| `STORAGE AREAS/LOCKERS MAINT.` | Storage areas and lockers | Shared spaces | 3,502 | 3,304 | 0 |
| `POOLS` | Pools | Shared spaces | 451 | 6,355 | 0 |
| `OTHER AMENITIES` | Other amenities | Shared spaces | 1,442 | 5,364 | 0 |
| `PARKING AREAS` | Parking areas | Parking, grounds and waste | 6,063 | 743 | 0 |
| `ABANDONED EQUIP./DERELICT VEH.` | Abandoned equipment / vehicles | Parking, grounds and waste | 6,806 | 0 | 0 |
| `GARBAGE/COMPACTOR ROOM` | Garbage / compactor room | Parking, grounds and waste | 2,977 | 3,829 | 0 |
| `ELEVATOR MAINTENANCE` | Elevator maintenance | Building systems | 4,066 | 2,740 | 0 |
| `ELEVATOR COSMETICS` | Elevator cosmetics | Building systems | 4,061 | 2,745 | 0 |
| `INT. HALLWAY - WALLS / CEILING` | Hallway walls and ceilings | Shared spaces | 6,783 | 23 | 0 |
| `INTERIOR HALLWAY FLOORS` | Hallway floors | Shared spaces | 6,783 | 23 | 0 |
| `INT. LOBBY / HALLWAY LIGHTING` | Lobby and hallway lighting | Building systems | 6,789 | 17 | 0 |
| `COMMON AREA VENTILATION` | Common area ventilation | Building systems | 5,012 | 1,794 | 0 |
| `ELECTRICAL SERVICES / OUTLETS` | Electrical services and outlets | Building systems | 6,269 | 537 | 0 |
| `CHUTE ROOMS - MAINTENANCE` | Garbage chute rooms | Parking, grounds and waste | 2,982 | 3,824 | 0 |
| `STAIRWELL - WALLS AND CEILING` | Stairwell walls and ceilings | Shared spaces | 6,791 | 15 | 0 |
| `STAIRWELL - LANDING AND STEPS` | Stairwell landings and steps | Shared spaces | 6,801 | 5 | 0 |
| `STAIRWELL LIGHTING` | Stairwell lighting | Building systems | 6,790 | 16 | 0 |
| `INT. HANDRAIL / GUARD - SAFETY` | Handrails and guards (safety) | Shared spaces | 6,796 | 10 | 0 |
| `INT. HANDRAIL / GUARD - MAINT.` | Handrails and guards (upkeep) | Shared spaces | 6,795 | 11 | 0 |
| `GRAFFITI` | Graffiti | Shared spaces | 6,806 | 0 | 0 |
| `BUILDING CLEANLINESS` | Building cleanliness | Shared spaces | 6,806 | 0 | 0 |
| `COMMON AREA PESTS` | Common area pests | Shared spaces | 6,806 | 0 | 0 |
| `TENANT NOTIFICATION BOARD` | Tenant notification board | Safety and records | 6,806 | 0 | 0 |
| `PEST CONTROL LOG` | Pest control log | Safety and records | 6,806 | 0 | 0 |
| `MAINTENANCE LOG` | Maintenance log | Safety and records | 6,806 | 0 | 0 |
| `CLEANING LOG` | Cleaning log | Safety and records | 6,806 | 0 | 0 |
| `VITAL SERVICE PLAN` | Vital service plan | Safety and records | 6,806 | 0 | 0 |
| `ELECTRICAL SAFETY PLAN` | Electrical safety plan | Safety and records | 6,806 | 0 | 0 |
| `STATE OF GOOD REPAIR PLAN` | State of good repair plan | Safety and records | 6,806 | 0 | 0 |
| `TENANT SERVICE REQUEST LOG` | Tenant service request log | Safety and records | 6,806 | 0 | 0 |

## Building massing (`dashboard/data/massing/`)

Built by [`scripts/build_massing.py`](scripts/build_massing.py) from the City's [3D Massing](https://open.toronto.ca/dataset/3d-massing/) (2025 shapefile) and the two evaluation CSVs. Each of the 64 files is a JSON object keyed by RSN (as a string). The value is one building:

**Coordinates.** All positions are in a local frame for that building: **metres east (x) and north (y)** of the centre of its matched footprint. Rings are flat arrays `[x0, y0, x1, y1, …]`.

| Field | Meaning | Type | Units or allowed values | Present | Kind |
|---|---|---|---|---|---|
| `rsn` | Building registration number (joins to `RSN`) | Text | 7 digits | All 3,657 | Source |
| `storeys` | Registered storeys, from the latest evaluation | Number or null | Storeys | All | Source (CSV) |
| `units` | Registered units, from the latest evaluation | Number or null | Units | All | Source (CSV) |
| `provenance` | Where the shape comes from | Text | `massing` (3,483: matched to the City's massing), `approximate` (170: no reliable match, so the X-Ray draws a generic block and says so), `unavailable` (4: no coordinates) | All | Derived |
| `height_m` | Height of the tallest matched part; estimated at 3 m per storey for `approximate` | Number | Metres | 3,653 (not `unavailable`) | Derived |
| `point` | The evaluation's address point | `[x, y]` | Local metres | 3,483 (`massing` only) | Derived |
| `masses` | The matched building parts | Array | See below | 3,483 | Derived |
| `masses[].rings` | Outline: outer ring first, then any holes; simplified to 0.15 m | Array of flat rings | Local metres | | Derived from Source |
| `masses[].base` | Height of the part's bottom (0 for parts on the ground) | Number | Metres | | Source (`MIN_HEIGHT`, 0 below 0.5 m) |
| `masses[].top` | Height of the part's roof | Number | Metres | | Source (`AVG_HEIGHT`, else `MAX_HEIGHT`) |
| `masses[].roof` | True for a rooftop part (penthouse) standing on another part | Boolean | 2,165 true, 4,118 false | | Derived |
| `masses[].hsrc` | How the City measured the height | Text | `Lidar-Derived`, `3D Model`, `Site Plan` | | Source (`HEIGHT_SRC`) |
| `masses[].bsrc` | How the City drew the outline | Text | `Photogrammetrics`, `3D Model`, `Site Plan` | | Source (`BLDG_SRC`) |
| `context` | Neighbouring buildings within 110 m, drawn grey for context | Array | See below | 3,483 | Derived from Source |
| `context[].r` | Outer ring | Flat ring | Local metres | | Derived |
| `context[].b` | Base height | Number | Metres | | Source |
| `context[].t` | Top height | Number | Metres | | Source |
| `match` | How the building was matched | Object | See below | All | Derived |
| `match.method` | `contains`: the address point is inside the footprint (3,327). `nearest`: the nearest footprint within 15 m (156) | Text | | `massing` only | Derived |
| `match.confidence` | `high` (3,042): contained and the height fits 2.3–4.8 m per storey. `medium` (441): any other accepted match | Text | | `massing` only | Derived |
| `match.distance_m` | Distance from the address point to the footprint | Number | Metres (0 when contained) | `massing` only | Derived |
| `match.parts` | Number of matched parts | Integer | ≥ 1 | `massing` only | Derived |
| `match.height_per_storey` | Height divided by storeys | Number or null | Metres per storey | `massing` only | Derived |
| `match.note` | Why the match was accepted or refused, in words; empty when there is nothing to add | Text | | All | Derived |
| `match.ambiguous` | True when two footprints were about equally close | Boolean | | `approximate` only | Derived |
| `match.candidate_height_m` | Height of a footprint that was found but refused because it didn't fit the storeys | Number or null | Metres | `approximate` only | Derived |

### How buildings are matched to the massing

The 3D Massing records are building parts: a footprint polygon (holes allowed) with heights above ground. Despite its name, the "WGS84" shapefile stores Web Mercator metres, so `build_massing.py` converts them to true ground metres (× cos latitude) before writing the local frame. The closest footprint is **not** assumed to be correct. For each `RSN`, using its latest evaluation:

1. **Address point:** `LATITUDE`/`LONGITUDE`, or, if missing, estimated from `X`/`Y` with the same fit the site uses.
2. **Seeds:** every ground-level part that contains the point (`method: contains`). If none, the nearest substantial footprint (≥ 60 m², ≥ 4 m tall) within 15 m (`method: nearest`). If a separate footprint is within 4 m of that distance, the match is ambiguous: the storeys decide if exactly one fits, otherwise no shape is assigned.
3. **Rooftop parts** (`MIN_HEIGHT` > 0: penthouses, mechanical rooms) resting on a seed are added on top (`roof: true`).
4. **Height check:** tallest roof ÷ `CONFIRMED STOREYS` must be 2.3 – 4.8 m. If the seeds are too low (the point fell in a podium or wing), touching parts are added and the check repeated. A fit that works only with one storey below grade is accepted at `medium` confidence.
5. Anything else is **not assigned** (`provenance: approximate`): 100 buildings whose heights don't fit the storeys, 48 with no footprint within 15 m and 22 ambiguous. The X-Ray draws a hatched block sized from storeys and units, labelled *Approximate model*.

Heights use `AVG_HEIGHT`, or `MAX_HEIGHT` where the average is 0. The files cover 3,657 of the 3,658 RSNs in the CSVs: the missing one, 399 The West Mall, appears only in rows marked `** CREATED IN ERROR **`. The 4 `unavailable` buildings are units of 33 Flamborough Dr, which have no coordinates.

**Real versus illustrative.** Only the outline, parts and heights (and the grey neighbours) come from this data. The windows, balconies, rooms, inspection-item objects and the records board in the X-Ray are illustrative, placed by `dashboard/js/xray/` for every building alike. They are not a floor plan and don't show where a problem was found.

`index.json` summarises the files: `source` and `url` (the massing dataset), `shards` (64), `buildings` (3,657) and `counts` (buildings per `provenance` and per `provenance:confidence`).

## Ward boundaries (`dashboard/data/wards/toronto-wards.json`)

Built by [`scripts/build_wards.py`](scripts/build_wards.py) from the City's [City Wards](https://open.toronto.ca/dataset/city-wards/) dataset (25-ward model, December 2018). A GeoJSON `FeatureCollection`.

| Field | Meaning | Type | Values | Kind |
|---|---|---|---|---|
| `type` | GeoJSON type | Text | `FeatureCollection` | Source |
| `source` | Citation for the boundaries | Text | | Derived |
| `simplified_m` | Simplification tolerance applied to every ring | Number | 12 metres | Derived |
| `features[]` | One ward each | Array | 25 features | Source |
| `features[].properties.ward` | Ward code; joins to `WARD` padded to two digits | Text | `"01"` – `"25"` | Source (`AREA_SHORT_CODE`) |
| `features[].properties.name` | Ward name | Text | e.g. `Etobicoke North` | Source (`AREA_NAME`) |
| `features[].geometry` | Ward outline, simplified and rounded to 5 decimals (about 1 m) | GeoJSON `MultiPolygon` | Longitude, latitude (WGS84) | Derived from Source |

The map computes each ward's share of low scores when it loads ([`dashboard/js/atlas/logic.js`](dashboard/js/atlas/logic.js)). The file holds no scores.

## Homepage drawing (`dashboard/data/hero/`)

Built by [`scripts/build_hero.py`](scripts/build_hero.py) from the 3D Massing, the [Toronto Centreline](https://open.toronto.ca/dataset/toronto-centreline-tcl/) and the massing files above. It covers downtown, from Bathurst St to the Don River and from the islands to Bloor St.

**Coordinates.** Integers in **metres east (x) and north (y)** of `origin`. Lines are delta-encoded: `[x0, y0, dx1, dy1, dx2, dy2, …]`, where each pair after the first is the offset from the previous point.

| Field | Meaning | Type | Units or values | Kind |
|---|---|---|---|---|
| `v` | File format version | Integer | `1` | Derived |
| `origin` | The point the coordinates are measured from (near King St W and Bay St) | `[longitude, latitude]` | `[-79.384, 43.648]` | Derived |
| `bbox` | The covered area's south-west and north-east corners | `[[x, y], [x, y]]` | Metres | Derived |
| `extent` | Bounds of every drawn building point | `[x0, y0, x1, y1]` | Metres | Derived |
| `sources` | Citations | Array of text | | Derived |
| `simplified` | What was dropped or simplified, in words | Text | | Derived |
| `b[]` | Buildings: `[top, base, x0, y0, dx, dy, …]` | Array of integer arrays | Heights in metres, rounded to 1 m; footprints under 140 m² and buildings under 4 m left out | Derived from Source |
| `r[]` | Streets: `[class, x0, y0, dx, dy, …]` | Array of integer arrays | `class`: 3 expressway, 2 major arterial, 1 minor arterial or collector, 0 local | Derived from Source |
| `s[]` | Shoreline lines | Array of integer arrays | Delta-encoded metres | Derived from Source |
| `rent[]` | RentSafeTO buildings in the area with a reliable massing match | Array | 309 | Derived |
| `rent[].rsn` | Building registration number (joins to `RSN`) | Text | | Source |
| `rent[].address` | Address, title case | Text | | Source |
| `rent[].b` | Positions in `b[]` of the building's parts | Array of integers | | Derived |
| `labels[]` | Street names drawn on the map | Array | 5 | Derived |
| `labels[].name` | Street name | Text | e.g. `Yonge St` | Source |
| `labels[].at` | Where the label sits | `[x, y]` | Metres | Derived |
| `labels[].dir` | Direction of the street at that point | `[dx, dy]` | Metres | Derived |
| `frame` | The projected box the page and the SVG both fit, so they line up | `[x0, y0, x1, y1]` | Projected units | Derived |

`toronto-hero.svg` is the same drawing as a static image (taller buildings, streets and shoreline), for the moment before scripts run.

## Massing match report (`docs/massing-matches.csv`)

One row per building, written by `scripts/build_massing.py` for reviewing matches. The site doesn't load it.

| Column | Meaning | Values |
|---|---|---|
| `rsn` | Building registration number | 7 digits |
| `address` | Latest address | Text |
| `provenance` | As `provenance` above | `massing`, `approximate`, `unavailable` |
| `confidence` | As `match.confidence` | `high`, `medium`, or blank |
| `method` | As `match.method` | `contains`, `nearest`, or blank |
| `distance_m` | As `match.distance_m` | Metres, or blank |
| `storeys` | Registered storeys | Integer, or blank |
| `height_m` | As `height_m` | Metres, or blank |
| `masses` | Number of matched parts | Integer |
| `note` | As `match.note` | Text |

## Fields LeaseLens derives at load time

These are not stored in any file. [`shared/js/data.js`](shared/js/data.js) and [`dashboard/js/model.js`](dashboard/js/model.js) compute them in the browser and in the tests.

| Field | Meaning | How it's derived |
|---|---|---|
| `era` | Scoring system | `pre` (old file) or `cur` (current file) |
| `uid` | Unique evaluation id | `<era>-<_id>` |
| `address` | Clean address | `SITE ADDRESS` without `** CREATED IN ERROR **` or `--CLOSED` |
| `yearEvaluated` | Year of the evaluation | From the evaluation date, not `YEAR EVALUATED` |
| `ward` | Ward code | `WARD` padded to two digits |
| `lat`, `lon` | Location used on the map | `LATITUDE`/`LONGITUDE`; else estimated from `X`/`Y` by a least-squares fit to the rows that have both (flag `coords-derived`); else missing (`coords-missing`) |
| `age`, `decade` | Building age at the evaluation, and the decade built | `yearEvaluated − YEAR BUILT`; `floor(YEAR BUILT / 10) × 10`. Null when `YEAR BUILT` is blank |
| `coordSource` | Where `lat`/`lon` came from | `given` (in the file), `derived-from-XY` (446 rows) or `missing` (14 rows) |
| `scorePctInEra` | Percentile rank of a score within its own scoring system | Share of that system's scores at or below it, × 100. Lets the two systems share one colour scale without comparing their scores |
| `evalIndex`, `evalCount` | Position of an evaluation in its building's history, and the building's total | Every evaluation of an `RSN` across both files, sorted by date |
| `flags` | Data issues found in the row | `created-in-error`, `closed`, `no-ratings`, `duplicate-rsn-date`, `year-built-missing`, `year-evaluated-mismatch`, `score-not-proactive+reactive`, `coords-derived`, `coords-missing` |
| Excluded rows | Left out of every count and chart | Rows flagged `created-in-error`, `no-ratings` or `duplicate-rsn-date`, and rows with no score (`EXCLUDED_FLAGS` in `model.js`). Every row is still loaded |
| `latest` | Each building's newest evaluation in a system | Latest date per `RSN` |
| `t10`, `t25` | Score thresholds for "lowest 10%" and "lowest 25%" | The 10th and 25th percentile of `latest` scores, rounded down (81 and 87 in the current system). A score at or below the threshold is in the group, so ties make it slightly larger than 10% or 25% |
| Rated low | An item rated poorly | A numeric rating ≤ `poorMax`: 0 or 1 (current), 1 or 2 (old) (`PERIODS` in `model.js`). `N/A` and blank are never rated low |
| Poor-rating count, e.g. "6 of 45 items rated poorly" | How many of an evaluation's applicable items were rated low | Numerator: items rated low. Denominator: items with a numeric rating (not `N/A`, not blank). Counted per X-Ray category and summed for the building (`xray-model.js`) |
| Item problem rate | Citywide share of buildings with an item rated low | Over each building's `latest` evaluation: buildings rating the item low ÷ buildings with that item rated (`itemProblemRates` in `model.js`). The story only uses items rated in at least 30 buildings |
| Ward low share | Share of a ward's buildings in the lowest-scoring group | Buildings in the ward with `latest` score ≤ `t10` ÷ buildings in the ward (`wardLowShares` in `model.js`) |
| Ward map class | The ward's colour on the map | Ward low share ÷ citywide share, cut at 0.5, 0.85, 1.15 and 1.5 into five classes from "Well below" to "Well above the city". Wards with fewer than 30 buildings are striped as less certain; the story only singles out wards with at least 50 (`atlas/logic.js`, `story/selectors.js`) |
| Nearby buildings | The closest evaluated buildings to one building | Up to 5 buildings in the same system within 1.5 km, nearest first (`nearby` in `atlas/logic.js`) |
| Category status | X-Ray colour for a category | `none` (no applicable items), `ok` (none rated low), `some`, or `high` (concentrated: at least 2 items and at least 25% of the applicable items rated low) |
| Re-inspection pair | Two back-to-back evaluations of a building in the same system | Consecutive dates per `RSN`; the change is the later score minus the earlier |

## Data quality and cleaning

[`shared/js/data.js`](shared/js/data.js) keeps every row and tags problems in `flags`; [`dashboard/js/model.js`](dashboard/js/model.js) decides what to leave out. The About page shows the live counts.

| Issue | Rows | What LeaseLens does |
|---|---|---|
| Address starts `** CREATED IN ERROR **` | 7 (old file, all RSN 4304347) | Flag `created-in-error`; left out |
| No ratings at all (every item blank, score 0) | 1 (old file) | Flag `no-ratings`; left out |
| Same `RSN` and date twice in one file | 9 (old file) | Flag `duplicate-rsn-date`; left out |
| Address ends `--CLOSED` | 1 (current file) | Flag `closed`; kept, suffix removed from `address` |
| `YEAR EVALUATED` blank or disagrees with the date | 2,009 blank (old); 1 `202510` (current) | Year taken from the date; flag `year-evaluated-mismatch` |
| `YEAR BUILT` blank | 46 / 18 | Flag `year-built-missing`; left out of the building-age chart only |
| No `LATITUDE`/`LONGITUDE` but `X`/`Y` present | 446 | Estimated by a least-squares fit of lat/lon on `X`/`Y`; flag `coords-derived` |
| No coordinates at all | 14 | Flag `coords-missing`; not on the map, still in counts and search |
| Stray spaces in values | 320 / 4 cells | Trimmed |
| Score ≠ proactive + reactive | Checked; flag `score-not-proactive+reactive` | Kept |

Other facts the code relies on: 3,445 RSNs appear in both files, and a building's attributes stay the same across its rows (the address text changes for 4 RSNs, so rows are matched by `RSN`, never by address). Old-system scores average 73.8 (median 74); current-system scores average 88.9 (median 91). Buildings have mostly 3 – 4 old-system evaluations and 2 current ones.

## Raw inputs and rebuilding the data

The evaluation CSVs are committed, so the site runs from a clean checkout with nothing else. The files below are needed **only to rebuild** the derived JSON. All are City of Toronto Open Data under the Open Government Licence – Toronto, so they may be redistributed. The ward file is small and **is committed**, so `build_wards.py` runs from a clean checkout and reproduces `toronto-wards.json` byte for byte. The 3D Massing and Centreline files are too large for the repository, so the rest of `data/raw/` is git-ignored: download them as below.

| Input | Download | Save as | Used by |
|---|---|---|---|
| 3D Massing, 2025, WGS84 shapefile (several hundred MB) | [open.toronto.ca/dataset/3d-massing](https://open.toronto.ca/dataset/3d-massing/) → **3D Massing Shapefile 2025 WGS84** ([direct link](https://ckan0.cf.opendata.inter.prod-toronto.ca/dataset/387b2e3b-2a76-4199-8b3b-0b7d22e2ec10/resource/667237d6-4d3c-4cf3-8cb7-e91c48d59375/download/3dmassingshapefile_2025_wgs84.zip)) | Unzip to `data/raw/massing_2025/3DMassingShapefile_2025_WGS84.{shp,shx,dbf,prj}` | `build_massing.py`, `build_hero.py` |
| Toronto Centreline (TCL), version 2, WGS84 CSV (about 36 MB) | [open.toronto.ca/dataset/toronto-centreline-tcl](https://open.toronto.ca/dataset/toronto-centreline-tcl/) → the **Version 2** CSV in WGS84 (EPSG 4326) | `data/raw/centreline/centreline_v2_4326.csv` | `build_hero.py` |
| City Wards, WGS84 GeoJSON (about 1 MB). **Committed** | [open.toronto.ca/dataset/city-wards](https://open.toronto.ca/dataset/city-wards/) → **City Wards Data - 4326.geojson** | `data/raw/wards/city-wards-data-4326.geojson` | `build_wards.py` |

Then, from the project folder (Python 3, standard library only):

```sh
# 3D Massing (the only download that needs unzipping)
mkdir -p data/raw/massing_2025 && cd data/raw/massing_2025
curl -LO https://ckan0.cf.opendata.inter.prod-toronto.ca/dataset/387b2e3b-2a76-4199-8b3b-0b7d22e2ec10/resource/667237d6-4d3c-4cf3-8cb7-e91c48d59375/download/3dmassingshapefile_2025_wgs84.zip
unzip 3dmassingshapefile_2025_wgs84.zip && cd -

python3 scripts/build_wards.py      # dashboard/data/wards/toronto-wards.json
python3 scripts/build_massing.py    # dashboard/data/massing/*.json and docs/massing-matches.csv (about a minute)
python3 scripts/build_hero.py       # dashboard/data/hero/toronto-hero.{json,svg}; run after build_massing.py
npm test                            # checks the rebuilt files
```

The evaluation CSVs come from [Apartment Building Evaluations](https://open.toronto.ca/dataset/apartment-building-evaluation/): download **Apartment Building Evaluations 2023 - current** and **Apartment Building Evaluations 2017 - 2023** as CSV and save them under the names in [`data/`](data/). The City updates the current file; the committed copies run to 28 September 2026.

### Fields the scripts read from the raw inputs

- **3D Massing** (`.shp` geometry, `.dbf` attributes): `MIN_HEIGHT`, `MAX_HEIGHT`, `AVG_HEIGHT` (metres), `HEIGHT_SRC`, `BLDG_SRC`, and each footprint polygon. Other attributes are ignored.
- **Toronto Centreline**: `FEATURE_CODE_DESC` (street class, mapped to `r[]` classes 0–3; `Major Shoreline` rows become `s[]`), `LINEAR_NAME_FULL` (street name, for `labels[]`) and `geometry` (the line). Other columns are ignored.
- **Evaluation CSVs** (by `build_massing.py`): `RSN`, `SITE_ADDRESS`, `CONFIRMED_STOREYS`, `CONFIRMED_UNITS`, `EVALUATION_COMPLETED_ON`, `LATITUDE`, `LONGITUDE`, `X` and `Y`, in either spelling.

### City Wards GeoJSON (`data/raw/wards/city-wards-data-4326.geojson`)

The committed source file, unchanged. A GeoJSON `FeatureCollection` (top-level `type`, `name`, `crs`) of 25 `MultiPolygon` features in longitude, latitude (WGS84). Each feature's `properties`:

| Field | Meaning | Type | Values | Missing |
|---|---|---|---|---|
| `_id` | Row number in the City's file | Integer | 1 – 25 | None |
| `AREA_ID` | City area identifier | Number | 25 distinct | None |
| `AREA_ATTR_ID` | City attribute-record identifier | Number | 25 distinct | None |
| `AREA_TYPE_ID` | Area type identifier | Number | `528` | None |
| `AREA_TYPE` | Area type code | Text | `CITW` (city ward) | None |
| `PARENT_AREA_ID` | Parent area | Null | Always null | All 25 |
| `AREA_CLASS_ID`, `FEATURE_CODE` | Unused classification codes | Null | Always null | All 25 |
| `AREA_CLASS`, `FEATURE_CODE_DESC` | Unused classification labels | Text | Always the text `None` | None |
| `AREA_SHORT_CODE` | Ward number. **Used**: becomes `properties.ward` | Text | `"01"` – `"25"` | None |
| `AREA_LONG_CODE` | Ward number (same as short code) | Text | `"01"` – `"25"` | None |
| `AREA_NAME` | Ward name. **Used**: becomes `properties.name` | Text | e.g. `Humber River-Black Creek` | None |
| `AREA_DESC` | Name with number | Text | e.g. `Humber River-Black Creek (7)` | None |
| `DATE_EFFECTIVE`, `DATE_EXPIRY` | Validity dates of the boundary | ISO date-time text | `2018-08-07T14:11:06`; `3000-01-01T00:00:00` (no expiry) | None |
| `TRANS_ID_CREATE`, `TRANS_ID_EXPIRE` | City transaction ids | Number | `279754`; `-1` (not expired) | None |
| `OBJECTID` | GIS object id | Integer | 25 distinct | None |
