# 🌍 Groundwater Potential Mapping — Bundelkhand Region

**Remote Sensing, GIS & AHP-Weighted Overlay Analysis using Google Earth Engine**

![GEE](https://img.shields.io/badge/Platform-Google%20Earth%20Engine-4285F4?logo=google-earth&logoColor=white)
![Python](https://img.shields.io/badge/Language-Python%20%7C%20JavaScript-3776AB?logo=python&logoColor=white)
![Status](https://img.shields.io/badge/Status-Completed-brightgreen)

> A reproducible, cloud-based geospatial framework for delineating groundwater potential zones across a 78,459 km² semi-arid landscape in central India, built entirely on Google Earth Engine.

---

## 📌 Overview

This project maps **groundwater potential zones (GWPZ)** across the **Bundelkhand region** (Uttar Pradesh & Madhya Pradesh, India) by integrating three remote sensing-derived thematic layers — **terrain slope**, **drainage density**, and **land use/land cover** — through an **Analytic Hierarchy Process (AHP)**-weighted overlay, entirely within Google Earth Engine.

Completed as part of the **India Space Academy Summer Training Programme 2026** (Remote Sensing & GIS using Python), under the supervision of Miss Alisha Sinha.

📄 **[Read the full report →](report/KhushiAgarwal_P4_final.pdf)**

---

## 🗺️ Study Area

![Study Area Map](figures/study_area.png)

- **Region:** Bundelkhand — 13 districts across Uttar Pradesh & Madhya Pradesh
- **Area:** ~78,459 km²
- **Geology:** Precambrian crystalline basement (granite-gneiss), Vindhyan sandstone, limited alluvial cover
- **Climate:** Semi-arid, 700–900 mm annual rainfall, high pre-monsoon evapotranspiration

---

## 🎯 Objectives

1. Delineate the study area using FAO GAUL administrative boundaries
2. Derive terrain slope from SRTM 30 m DEM
3. Extract drainage density from HydroSHEDS flow accumulation data
4. Generate proxy LULC from Landsat 8 spectral indices (NDVI, NDBI, MNDWI)
5. Reclassify all layers to a uniform 1–5 groundwater favourability scale
6. Derive AHP weights and verify consistency (CR < 0.10)
7. Classify the Groundwater Potential Index (GWPI) into five zones
8. Statistically validate results via Pearson correlation

---

## 🛰️ Data Sources

| Dataset | GEE Collection ID | Resolution | Use |
|---|---|---|---|
| Landsat 8 C2 L2 | `LANDSAT/LC08/C02/T1_L2` | 30 m | NDVI, NDBI, MNDWI, LULC proxy |
| SRTM DEM | `USGS/SRTMGL1_003` | 30 m | Elevation & slope |
| HydroSHEDS Flow Acc. | `WWF/HydroSHEDS/15ACC` | ~450 m | Stream extraction, drainage density |
| FAO GAUL Boundaries | `FAO/GAUL/2015/level2` | Vector | AOI delineation |

---

## ⚙️ Methodology

```
Data Acquisition & AOI Delineation
        ↓
DEM Terrain Analysis (Slope)  ──┐
Drainage Network Extraction   ──┤→ Reclassify to 1–5 scale
Spectral Index / LULC         ──┘
        ↓
AHP Pairwise Comparison → Weights → Consistency Check
        ↓
Weighted Overlay → GWPI
        ↓
Zonation (5 classes) + Pearson Correlation Validation
```

**AHP-derived weights:**

| Parameter | Weight | Consistency Ratio |
|---|---|---|
| Slope | 58.1% | |
| Drainage Density | 30.9% | CR = 0.006 (✅ < 0.10 threshold) |
| LULC | 11.0% | |

```
GWPI = 0.581 × Slope_Reclass + 0.309 × DD_Reclass + 0.110 × LULC_Reclass
```

---

## 📊 Key Results

![GWPZ Map](figures/gwpz_zonation.png)

| Zone | GWPI Range | Area (km²) | Area (%) |
|---|---|---|---|
| Very High | ≥ 4.2 | 1,563.06 | 1.99% |
| High | 3.4 – 4.2 | 340.29 | 0.43% |
| Moderate | 2.6 – 3.4 | 38.39 | 0.05% |
| Low | 1.8 – 2.6 | 6.75 | 0.009% |
| Very Low | < 1.8 | 3.85 | 0.005% |

**Statistical Validation (Pearson correlation, n ≈ 3,000 stratified samples):**

| Variable Pair | Pearson r | p-value | Interpretation |
|---|---|---|---|
| GWPI vs Slope | −0.514 | < 0.001 | Strong negative — highly significant |
| GWPI vs NDVI | −0.026 | 0.036 | Weak negative — statistically significant |

The strong slope–GWPI correlation validates the dominant 58.1% AHP weight assigned to terrain slope as the primary hydrological control on recharge.

---

## 🖼️ Figures

| | |
|---|---|
| ![Elevation](figures/elevation_map.png) | ![Slope](figures/slope_map.png) |
| Elevation | Slope |
| ![Stream Network](figures/stream_network.png) | ![Drainage Density](figures/drainage_density.png) |
| Stream Network | Drainage Density Classification |
| ![NDVI](figures/ndvi_map.png) | ![NDBI](figures/ndbi_map.png) |
| NDVI | NDBI |
| ![MNDWI](figures/mndwi_map.png) | ![LULC](figures/lulc_map.png) |
| MNDWI | Proxy LULC Classification |
| ![NDVI vs GWPI](figures/ndvi_vs_gwpi.jpg) | ![Slope vs GWPI](figures/slope_vs_gwpi.jpg) |
| NDVI vs GWPI (Pearson r = −0.026) | Slope vs GWPI (Pearson r = −0.514) |

---

## 🧰 Tech Stack

- **Google Earth Engine (JavaScript API)** — cloud-based raster processing
- **Python** — statistical analysis & AHP consistency checks
- **QGIS / GEE Code Editor** — visualization
- **Microsoft Word / python-docx** — report generation

---

## 📁 Repository Structure

```
├── report/           → Full project report (PDF, cover page removed)
├── figures/          → Exported maps & charts
├── gee-scripts/      → Google Earth Engine JavaScript workflow
└── README.md
```

---

## 🚀 Reproducing This Analysis

1. Open the [Google Earth Engine Code Editor](https://code.earthengine.google.com/)
2. Paste the script from `gee-scripts/groundwater_potential_mapping.js`
3. Update the AOI filter if applying to a different region
4. Run — outputs include slope, drainage density, LULC, GWPI, and GWPZ layers

---

## 🔭 Future Scope

- Incorporate Sentinel-1 SAR-derived soil moisture as an additional layer
- Add geological lineament density for structural aquifer control
- Validate against CGWB well inventory data
- Apply Random Forest classification for LULC
- Extend to post-monsoon imagery for improved NDVI–GWPI relationships

---

## 👤 Author

**Khushi Agarwal**
MBM University, Jodhpur | India Space Academy Summer Training Programme 2026
Supervised by Miss Alisha Sinha

📧 khushiag20032007@gmail.com


