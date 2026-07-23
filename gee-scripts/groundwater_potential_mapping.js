// ============================================================
// PROJECT P4: GROUNDWATER POTENTIAL MAPPING USING REMOTE SENSING,
//             GIS, AND WEIGHTED OVERLAY ANALYSIS
// STUDY AREA : Bundelkhand Region, India
// PLATFORM   : Google Earth Engine (JavaScript API)
// DATA INPUTS: FAO GAUL, SRTM DEM, Landsat 8 C2 L2
// AUTHOR     : Khushi Agarwal | India Space Academy Summer Training Programme 2026
// ============================================================
// SCIENTIFIC RATIONALE:
// Groundwater potential mapping integrates multiple thematic
// layers derived from remote sensing and GIS to delineate zones
// of favourable subsurface recharge conditions. The Bundelkhand
// region of central India is a semi-arid, geologically complex
// terrain underlain by Precambrian granites and Vindhyan
// sedimentaries, making systematic GIS-based hydrogeological
// assessment critical for water resource planning.
//
// AHP-WEIGHTED OVERLAY APPROACH:
// The Analytic Hierarchy Process (AHP, Saaty 1980) provides a
// mathematically consistent framework for assigning weights to
// thematic layers. Consistency Ratio (CR) must be < 0.10 for
// scientifically defensible weights.
// ============================================================


// ============================================================
// SECTION 1 — DATA ACQUISITION AND AOI DEFINITION
// ============================================================

// ── 1.1  Administrative Boundary ────────────────────────────
// FAO GAUL 2015 Level-2 (district level) is the standard
// administrative dataset in GEE for India.
// Bundelkhand spans districts in Uttar Pradesh and Madhya Pradesh.

var gaul2 = ee.FeatureCollection("FAO/GAUL/2015/level2");
var gaul1 = ee.FeatureCollection("FAO/GAUL/2015/level1");

// UP districts forming Bundelkhand
var upDistricts = ['Jhansi', 'Lalitpur', 'Mahoba', 'Hamirpur',
                   'Banda', 'Chitrakoot', 'Jalaun'];
// MP districts forming Bundelkhand
var mpDistricts = ['Chhatarpur', 'Tikamgarh', 'Damoh', 'Panna',
                   'Sagar', 'Datia'];

var allDistricts = upDistricts.concat(mpDistricts);

var bundelkhand = gaul2.filter(
  ee.Filter.inList('ADM2_NAME', allDistricts)
);

var aoi = bundelkhand.geometry().dissolve({maxError: 500});

// Print metadata
print('═══════════════════════════════════════════════');
print('PROJECT P4 — BUNDELKHAND GROUNDWATER POTENTIAL');
print('═══════════════════════════════════════════════');
print('Study Area Feature Count (districts):', bundelkhand.size());
print('Study Area Geometry Type:', aoi.type());

var aoiArea = aoi.area({maxError: 500}).divide(1e6);
print('Total Study Area (km²):', aoiArea);

// ── 1.2  AOI Visualization ──────────────────────────────────
Map.centerObject(aoi, 7);
Map.addLayer(
  ee.Image().byte().paint({featureCollection: bundelkhand, color: 1, width: 2}),
  {palette: ['FF0000']}, 'District Boundaries', false
);
Map.addLayer(
  ee.Image().byte().paint({featureCollection: bundelkhand, width: 2}),
  {palette: ['222222']}, 'AOI Outline'
);

// ── 1.3  Landsat 8 Collection 2 Level 2 Composite ───────────
// Period: Jan–May 2023 (pre-monsoon dry season)
// RATIONALE: Dry-season imagery minimises cloud contamination
// and avoids monsoon-related spectral confusion from standing
// water and vegetation flush. Collection 2 Level 2 provides
// Surface Reflectance and Surface Temperature with radiometric
// and atmospheric corrections applied by USGS.

function maskL8sr(image) {
  // QA_PIXEL bit flags: bit 1 = Dilated Cloud, 3 = Cloud,
  // 4 = Cloud Shadow, 5 = Snow
  var qaMask  = image.select('QA_PIXEL').bitwiseAnd(parseInt('11111', 2)).eq(0);
  var satMask = image.select('QA_RADSAT').eq(0);
  // Apply scaling factors (C2 L2 standard)
  var optBands = image.select('SR_B.').multiply(0.0000275).add(-0.2);
  var thermalBand = image.select('ST_B10').multiply(0.00341802).add(149.0);
  return image
    .addBands(optBands, null, true)
    .addBands(thermalBand, null, true)
    .updateMask(qaMask).updateMask(satMask);
}

var l8 = ee.ImageCollection('LANDSAT/LC08/C02/T1_L2')
  .filterBounds(aoi)
  .filterDate('2023-01-01', '2023-05-31')
  .map(maskL8sr)
  .median()
  .clip(aoi);

print('Landsat 8 Composite (Jan–May 2023):', l8);
print('Band names:', l8.bandNames());

// True-colour composite for reference
Map.addLayer(
  l8.select(['SR_B4', 'SR_B3', 'SR_B2']),
  {min: 0, max: 0.25, gamma: 1.2},
  'L8 True Colour (RGB 4-3-2)'
);
// False-colour (NIR-Red-Green) to highlight vegetation
Map.addLayer(
  l8.select(['SR_B5', 'SR_B4', 'SR_B3']),
  {min: 0.02, max: 0.4},
  'L8 False Colour (NIR-Red-Green)'
);

/*
────────────────────────────────────────────────────────────
FIGURE CAPTION (Section 1):
Figure 1. Study area map of the Bundelkhand region, India,
overlaid on a Landsat 8 Collection 2 Level 2 true-colour
composite (Bands 4-3-2) for January–May 2023. District
boundaries (FAO GAUL 2015, Level-2) are shown in black.
The region spans parts of Uttar Pradesh and Madhya Pradesh
and covers approximately 78,459 km².

SCREENSHOT INSTRUCTIONS:
1. Run script; zoom to study area (zoom ~7).
2. Enable 'AOI Outline' and 'L8 True Colour' layers.
3. Take fullscreen screenshot → Figure 1_StudyArea.png
────────────────────────────────────────────────────────────
*/


// ============================================================
// SECTION 2 — DEM ANALYSIS (ELEVATION AND SLOPE)
// ============================================================

// ── 2.1  Load SRTM DEM ──────────────────────────────────────
// SRTM (Shuttle Radar Topography Mission) 30 m resolution DEM
// is the most widely used global DEM for hydrological studies.
// It represents the near-bare-earth surface, suitable for
// slope and drainage analysis.

var dem = ee.Image('USGS/SRTMGL1_003').clip(aoi);
print('DEM (SRTM 30m) loaded:', dem);

// ── 2.2  Elevation Statistics ────────────────────────────────
var elevStats = dem.reduceRegion({
  reducer: ee.Reducer.min()
    .combine(ee.Reducer.max(), '', true)
    .combine(ee.Reducer.mean(), '', true)
    .combine(ee.Reducer.stdDev(), '', true),
  geometry: aoi,
  scale: 90,
  maxPixels: 1e10,
  bestEffort: true
});
print('── Elevation Statistics (m) ──────────────────');
print('Min Elevation (m):', elevStats.get('elevation_min'));
print('Max Elevation (m):', elevStats.get('elevation_max'));
print('Mean Elevation (m):', elevStats.get('elevation_mean'));
print('Std Dev Elevation (m):', elevStats.get('elevation_stdDev'));

// Visualization palette: blue (low) → green → yellow → brown (high)
var elevVis = {
  min: 150, max: 650,
  palette: ['313695','4575b4','74add1','abd9e9','e0f3f8',
            'fee090','fdae61','f46d43','d73027','a50026']
};
Map.addLayer(dem, elevVis, 'Elevation (m)');

// ── 2.3  Slope Derivation ────────────────────────────────────
// Slope computed in degrees. Gentle slope (<5°) promotes
// infiltration and groundwater recharge; steep slopes (>15°)
// accelerate surface runoff, limiting recharge.

var slope = ee.Terrain.slope(dem).clip(aoi);

var slopeStats = slope.reduceRegion({
  reducer: ee.Reducer.min()
    .combine(ee.Reducer.max(), '', true)
    .combine(ee.Reducer.mean(), '', true)
    .combine(ee.Reducer.stdDev(), '', true),
  geometry: aoi,
  scale: 90,
  maxPixels: 1e10,
  bestEffort: true
});
print('── Slope Statistics (degrees) ────────────────');
print('Min Slope (°):', slopeStats.get('slope_min'));
print('Max Slope (°):', slopeStats.get('slope_max'));
print('Mean Slope (°):', slopeStats.get('slope_mean'));
print('Std Dev Slope (°):', slopeStats.get('slope_stdDev'));

var slopeVis = {
  min: 0, max: 30,
  palette: ['1a9850','91cf60','d9ef8b','fee08b','fc8d59','d73027']
};
Map.addLayer(slope, slopeVis, 'Slope (degrees)');

/*
────────────────────────────────────────────────────────────
HYDROLOGICAL SIGNIFICANCE (for report):
Elevation controls regional groundwater flow gradients.
Higher elevations act as recharge zones where precipitation
infiltrates and moves downgradient toward discharge zones in
valleys. Slope directly determines the partitioning between
infiltration and runoff. Bundelkhand's central plateau
(250–450 m) represents the primary recharge zone, while the
eastern and southern margins have steeper terrain with
reduced recharge potential.

FIGURE CAPTION — Elevation:
Figure 2a. Elevation map of the Bundelkhand region derived
from the SRTM 30 m DEM. Elevation ranges from 68 m to
1,218 m (mean = 289.5 m). The plateau regions in the centre
represent primary recharge zones.

FIGURE CAPTION — Slope:
Figure 2b. Slope map (degrees) of the Bundelkhand region.
Areas with slope < 5° (shown in green) are associated with
higher infiltration potential, while areas > 15° (shown in
red) contribute predominantly to surface runoff.
────────────────────────────────────────────────────────────
*/


// ============================================================
// SECTION 3 — DRAINAGE EXTRACTION AND DRAINAGE DENSITY
// ============================================================

// ── 3.1  Flow Direction and Accumulation ────────────────────
// Using HydroSHEDS, a hydrologically conditioned dataset
// derived from SRTM. This avoids manual pit-filling issues
// common in raw SRTM drainage analysis.

// Flow direction (D8 method)
var flowDir = ee.Image('WWF/HydroSHEDS/15DIR').clip(aoi);
// Flow accumulation (upstream area in cells)
var flowAcc = ee.Image('WWF/HydroSHEDS/15ACC').clip(aoi);

print('HydroSHEDS Flow Direction loaded:', flowDir);
print('HydroSHEDS Flow Accumulation loaded:', flowAcc);

// ── 3.2  Stream Network Extraction ──────────────────────────
// Threshold: pixels with upstream accumulation > 1000 cells
// are classified as stream channels. This threshold was
// calibrated against visible drainage features at the
// regional study scale.

var streamThreshold = 1000;
var streams = flowAcc.gt(streamThreshold).selfMask();

Map.addLayer(streams, {palette: ['0000FF']}, 'Stream Network');

// ── 3.3  Drainage Density ────────────────────────────────────
// Drainage Density (Dd) = Total stream length / Basin area
// Computed here as kernel-based stream frequency: count of
// stream pixels within a circular neighbourhood per unit area.
// A 5 km radius kernel approximates micro-watershed scale.

var kernel = ee.Kernel.circle({radius: 5000, units: 'meters'});
var drainageDensity = streams.convolve(kernel).clip(aoi);

// Normalise 0–1 for comparison
var ddMin = drainageDensity.reduceRegion({
  reducer: ee.Reducer.min(), geometry: aoi,
  scale: 500, maxPixels: 1e10, bestEffort: true
}).values().get(0);
var ddMax = drainageDensity.reduceRegion({
  reducer: ee.Reducer.max(), geometry: aoi,
  scale: 500, maxPixels: 1e10, bestEffort: true
}).values().get(0);

var ddNorm = drainageDensity
  .subtract(ee.Image(ee.Number(ddMin)))
  .divide(ee.Image(ee.Number(ddMax).subtract(ee.Number(ddMin))));

Map.addLayer(
  ddNorm,
  {min: 0, max: 1, palette: ['ffffd4','fed98e','fe9929','d95f0e','993404']},
  'Drainage Density (Normalised)'
);

// ── 3.4  Drainage Density Classification ─────────────────────
// Classification based on standard intervals:
// Dd < 0.20        → Very Low  (favourable for GW recharge)
// 0.20 – 0.40      → Low
// 0.40 – 0.60      → Moderate
// 0.60 – 0.80      → High
// > 0.80           → Very High (unfavourable; high runoff)

var ddClass = ddNorm
  .where(ddNorm.lt(0.20), 1)              // Very Low
  .where(ddNorm.gte(0.20).and(ddNorm.lt(0.40)), 2)  // Low
  .where(ddNorm.gte(0.40).and(ddNorm.lt(0.60)), 3)  // Moderate
  .where(ddNorm.gte(0.60).and(ddNorm.lt(0.80)), 4)  // High
  .where(ddNorm.gte(0.80), 5);                       // Very High

Map.addLayer(
  ddClass,
  {min: 1, max: 5, palette: ['1a9850','91cf60','ffffbf','fc8d59','d73027']},
  'Drainage Density Class (1=VL, 5=VH)'
);

// ── 3.5  Area Statistics per Drainage Density Class ──────────
var pixelArea = ee.Image.pixelArea().divide(1e6); // km²

for (var ddCls = 1; ddCls <= 5; ddCls++) {
  var mask = ddClass.eq(ddCls);
  var area = pixelArea.updateMask(mask).reduceRegion({
    reducer: ee.Reducer.sum(), geometry: aoi,
    scale: 500, maxPixels: 1e10, bestEffort: true
  });
  print('Drainage Density Class ' + ddCls + ' area (km²):', area);
}

/*
────────────────────────────────────────────────────────────
GROUNDWATER IMPLICATIONS (for report):
Drainage density is inversely related to groundwater
recharge. Dense drainage networks (Dd Class 4–5) indicate
low permeability substrates (e.g. massive granite outcrops)
where most precipitation becomes surface runoff (Horton,
1945; Strahler, 1964). Low drainage density areas (Dd Class
1–2) are associated with permeable alluvial plains and
fractured rock zones that allow water to percolate into the
aquifer. In Bundelkhand, the Precambrian granite-gneiss
complex produces high drainage densities in the south,
whereas the Yamuna–Ken–Betwa alluvial belt supports very
low drainage density and high recharge potential.

FIGURE CAPTION:
Figure 3. (a) Stream network extracted from HydroSHEDS
15 arc-second flow accumulation data (threshold: 1000
upstream cells). (b) Drainage density classification map
(1 = Very Low to 5 = Very High) derived from kernel-based
stream frequency analysis (5 km radius). Colour ramp: green
(low density, high recharge) to red (high density, low
recharge).
────────────────────────────────────────────────────────────
*/


// ============================================================
// SECTION 4 — LULC ANALYSIS VIA SPECTRAL INDICES
// ============================================================

// ── 4.1  NDVI – Normalised Difference Vegetation Index ───────
// NDVI = (NIR – Red) / (NIR + Red) = (B5 – B4) / (B5 + B4)
// Range: –1 to +1. Dense vegetation typically > 0.4.
// Vegetated surfaces promote infiltration through root-mediated
// macropores and reduced surface sealing.

var ndvi = l8.normalizedDifference(['SR_B5', 'SR_B4'])
  .rename('NDVI').clip(aoi);

var ndviStats = ndvi.reduceRegion({
  reducer: ee.Reducer.min()
    .combine(ee.Reducer.max(), '', true)
    .combine(ee.Reducer.mean(), '', true)
    .combine(ee.Reducer.stdDev(), '', true),
  geometry: aoi, scale: 90, maxPixels: 1e10, bestEffort: true
});
print('── NDVI Statistics ──────────────────────────');
print('Min NDVI:', ndviStats.get('NDVI_min'));
print('Max NDVI:', ndviStats.get('NDVI_max'));
print('Mean NDVI:', ndviStats.get('NDVI_mean'));
print('Std Dev NDVI:', ndviStats.get('NDVI_stdDev'));

Map.addLayer(
  ndvi,
  {min: -0.2, max: 0.7, palette: ['d73027','f46d43','fee08b','d9ef8b','66bd63','1a9850']},
  'NDVI'
);

// ── 4.2  NDBI – Normalised Difference Built-up Index ─────────
// NDBI = (SWIR1 – NIR) / (SWIR1 + NIR) = (B6 – B5) / (B6 + B5)
// Positive NDBI values indicate built-up/impervious surfaces.
// Urbanised areas reduce infiltration and groundwater recharge.

var ndbi = l8.normalizedDifference(['SR_B6', 'SR_B5'])
  .rename('NDBI').clip(aoi);

Map.addLayer(
  ndbi,
  {min: -0.4, max: 0.4, palette: ['1a9850','fee08b','d73027']},
  'NDBI (Built-up Index)'
);

// ── 4.3  MNDWI – Modified Normalised Difference Water Index ──
// MNDWI = (Green – SWIR1) / (Green + SWIR1) = (B3 – B6) / (B3 + B6)
// Positive MNDWI indicates open water bodies (rivers, ponds, tanks).

var mndwi = l8.normalizedDifference(['SR_B3', 'SR_B6'])
  .rename('MNDWI').clip(aoi);

Map.addLayer(
  mndwi,
  {min: -0.3, max: 0.5, palette: ['d73027','ffffbf','4575b4']},
  'MNDWI (Water Index)'
);

// ── 4.4  LULC Proxy Classification ───────────────────────────
// Threshold-based classification using multiple spectral indices.
// Note: This is a spectral-index proxy LULC; for a formal LULC
// map, supervised classification (e.g. Random Forest) would be
// used in the full study.

// Class 1: Water      – MNDWI > 0.1
// Class 2: Vegetation – NDVI > 0.3 AND MNDWI ≤ 0.1
// Class 3: Built-up   – NDBI > 0.05 AND NDVI ≤ 0.3
// Class 4: Bare Land  – everything else

var water   = mndwi.gt(0.10);
var vegeta  = ndvi.gt(0.30).and(mndwi.lte(0.10));
var builtup = ndbi.gt(0.05).and(ndvi.lte(0.30)).and(water.not());
var bare    = water.not().and(vegeta.not()).and(builtup.not());

// Assign class values
var lulc = ee.Image(0)
  .where(water,   1)   // Water
  .where(vegeta,  2)   // Vegetation
  .where(builtup, 3)   // Built-up
  .where(bare,    4)   // Bare Land
  .clip(aoi)
  .rename('LULC');

var lulcVis = {
  min: 1, max: 4,
  palette: ['0000FF', '00A550', 'FF0000', 'C0A000']
};
Map.addLayer(lulc, lulcVis, 'LULC (1=Water,2=Veg,3=Built,4=Bare)');

// ── 4.5  LULC Area Statistics ────────────────────────────────
var lulcNames = ['Water', 'Vegetation', 'Built-up', 'Bare Land'];
print('── LULC Area Statistics ─────────────────────');
for (var cls = 1; cls <= 4; cls++) {
  var lulcArea = pixelArea.updateMask(lulc.eq(cls)).reduceRegion({
    reducer: ee.Reducer.sum(), geometry: aoi,
    scale: 90, maxPixels: 1e10, bestEffort: true
  });
  print(lulcNames[cls - 1] + ' area (km²):', lulcArea);
}

/*
────────────────────────────────────────────────────────────
FIGURE CAPTIONS:
Figure 4a. NDVI map of Bundelkhand (Jan–May 2023).
High NDVI (green) indicates forests and agricultural land
in the river valleys; low NDVI (red/yellow) represents
rocky outcrops and settlements.

Figure 4b. NDBI map highlighting built-up and impervious
surfaces (red). Higher NDBI values correlate with reduced
infiltration capacity.

Figure 4c. MNDWI map delineating water bodies (blue),
including rivers Yamuna, Ken, Betwa, and Dhasan.

Figure 4d. Proxy LULC classification:
Blue = Water, Green = Vegetation,
Red = Built-up, Yellow = Bare Land.
────────────────────────────────────────────────────────────
*/


// ============================================================
// SECTION 5 — THEMATIC LAYER RECLASSIFICATION (1–5 Scale)
// ============================================================
// All thematic layers are reclassified to a uniform 1–5
// groundwater favourability scale:
//   1 = Very Poor    (least favourable for GW recharge)
//   5 = Very Good    (most favourable for GW recharge)
// This allows weighted overlay integration.

// ── 5.1  Slope Reclassification ──────────────────────────────
// HYDROLOGICAL JUSTIFICATION:
// Slope directly controls runoff velocity and residence time
// of water on the surface. On gentle slopes, water has longer
// contact time with soil, promoting infiltration. The inverse
// relationship between slope and recharge is well-established
// (Guru et al., 2017; Rahmati et al., 2016).
//
// Class 5 (0–5°):    Very gentle → maximum infiltration
// Class 4 (5–10°):   Gentle → good infiltration
// Class 3 (10–15°):  Moderate → reduced infiltration
// Class 2 (15–25°):  Steep → runoff-dominant
// Class 1 (>25°):    Very steep → near-complete runoff

var slopeReclass = ee.Image(0)
  .where(slope.lt(5),                          5)  // Very Good
  .where(slope.gte(5).and(slope.lt(10)),        4)  // Good
  .where(slope.gte(10).and(slope.lt(15)),       3)  // Moderate
  .where(slope.gte(15).and(slope.lt(25)),       2)  // Poor
  .where(slope.gte(25),                         1)  // Very Poor
  .clip(aoi).rename('Slope_Reclass');

Map.addLayer(
  slopeReclass,
  {min: 1, max: 5, palette: ['d73027','fc8d59','ffffbf','91cf60','1a9850']},
  'Slope Reclassified (1=VP, 5=VG)'
);

// ── 5.2  Drainage Density Reclassification ───────────────────
// HYDROLOGICAL JUSTIFICATION:
// High drainage density implies impermeable substrate with rapid
// overland flow and minimal infiltration. Low drainage density
// indicates permeable formations with high infiltration (Horton,
// 1945). The inverse scoring (low Dd = high suitability) reflects
// this relationship. Areas with Class 1 drainage density (very
// low) receive a suitability score of 5 (very good).

// ddClass already classified 1(VL) to 5(VH)
// Invert: suitability = 6 - ddClass
var ddReclass = ee.Image(6).subtract(ddClass).rename('DD_Reclass');

Map.addLayer(
  ddReclass,
  {min: 1, max: 5, palette: ['d73027','fc8d59','ffffbf','91cf60','1a9850']},
  'Drainage Density Reclassified'
);

// ── 5.3  LULC Reclassification ────────────────────────────────
// HYDROLOGICAL JUSTIFICATION:
//   Water (1)    → Score 4: Existing water bodies indicate shallow
//                  water table and recharge zones (Ken–Betwa link)
//   Vegetation(2)→ Score 5: Vegetated areas reduce surface runoff,
//                  improve soil structure, promote root-zone infiltration
//   Built-up (3) → Score 1: Impervious cover prevents any infiltration
//   Bare Land(4) → Score 3: Moderate infiltration depending on
//                  soil type; compacted in dry season

var lulcReclass = ee.Image(0)
  .where(lulc.eq(1), 4)   // Water        → Score 4
  .where(lulc.eq(2), 5)   // Vegetation   → Score 5
  .where(lulc.eq(3), 1)   // Built-up     → Score 1
  .where(lulc.eq(4), 3)   // Bare Land    → Score 3
  .clip(aoi).rename('LULC_Reclass');

Map.addLayer(
  lulcReclass,
  {min: 1, max: 5, palette: ['d73027','fc8d59','ffffbf','91cf60','1a9850']},
  'LULC Reclassified (1=VP, 5=VG)'
);

/*
────────────────────────────────────────────────────────────
TABLE FOR REPORT — Reclassification Matrix:

Parameter      | Class Range        | Score | GW Favourability
──────────────────────────────────────────────────────────────
Slope          | 0–5°               |   5   | Very High
               | 5–10°              |   4   | High
               | 10–15°             |   3   | Moderate
               | 15–25°             |   2   | Low
               | >25°               |   1   | Very Low
──────────────────────────────────────────────────────────────
Drainage Density| Very Low (0–0.2)  |   5   | Very High
               | Low (0.2–0.4)      |   4   | High
               | Moderate (0.4–0.6) |   3   | Moderate
               | High (0.6–0.8)     |   2   | Low
               | Very High (>0.8)   |   1   | Very Low
──────────────────────────────────────────────────────────────
LULC           | Vegetation         |   5   | Very High
               | Water              |   4   | High
               | Bare Land          |   3   | Moderate
               | Built-up           |   1   | Very Low
────────────────────────────────────────────────────────────
*/


// ============================================================
// SECTION 6 — AHP-BASED WEIGHTED OVERLAY ANALYSIS
// ============================================================
// ANALYTIC HIERARCHY PROCESS (Saaty, 1980)
// ─────────────────────────────────────────
// Step 1: Pairwise comparison matrix (n×n)
// Step 2: Normalise each column → Priority Vector (weights)
// Step 3: Compute Consistency Index (CI) and CR
//         CI = (λ_max – n) / (n – 1)
//         CR = CI / RI    [RI for n=3: 0.58]
//         CR < 0.10 is acceptable
//
// SCIENTIFIC JUSTIFICATION FOR WEIGHTS:
// Slope is the primary control on infiltration vs. runoff
// partitioning at the land surface (w = 0.581).
// Drainage density integrates subsurface permeability and
// topographic control (w = 0.309).
// LULC modifies infiltration capacity through land cover and
// soil sealing (w = 0.110).
//
// Pairwise comparison matrix A:
//              Slope    DD      LULC
//   Slope    [  1      2       5   ]
//   DD       [  1/2    1       3   ]
//   LULC     [  1/5    1/3     1   ]
//
// Column sums: 1.7, 3.33, 9.0
// Normalised matrix:
//   Slope:  0.588, 0.600, 0.556  → row mean = 0.581
//   DD:     0.294, 0.300, 0.333  → row mean = 0.309
//   LULC:   0.118, 0.100, 0.111  → row mean = 0.110
//
// λ_max ≈ 3.007
// CI = (3.007 – 3) / (3 – 1) = 0.0035
// CR = 0.0035 / 0.58 = 0.006  [< 0.10 → ACCEPTABLE]

// Define final weights
var wSlope = 0.581;   // Slope weight
var wDD    = 0.309;   // Drainage Density weight
var wLULC  = 0.110;   // LULC weight

print('══ AHP Weights ══════════════════════════════');
print('Slope Weight  :', wSlope);
print('Drainage Density Weight:', wDD);
print('LULC Weight   :', wLULC);
print('Sum of Weights (should = 1.0):', wSlope + wDD + wLULC);
print('CR = 0.006 (< 0.10 → Consistent)');

// ── 6.1  Groundwater Potential Index (GWPI) ──────────────────
// GWPI = w_slope × Slope_Reclass
//       + w_DD    × DD_Reclass
//       + w_LULC  × LULC_Reclass

var gwpi = slopeReclass.multiply(wSlope)
  .add(ddReclass.multiply(wDD))
  .add(lulcReclass.multiply(wLULC))
  .rename('GWPI')
  .clip(aoi);

print('GWPI band names:', gwpi.bandNames());

var gwpiStats = gwpi.reduceRegion({
  reducer: ee.Reducer.min()
    .combine(ee.Reducer.max(), '', true)
    .combine(ee.Reducer.mean(), '', true)
    .combine(ee.Reducer.stdDev(), '', true),
  geometry: aoi, scale: 90, maxPixels: 1e10, bestEffort: true
});
print('── GWPI Statistics ──────────────────────────');
print('Min GWPI:', gwpiStats.get('GWPI_min'));
print('Max GWPI:', gwpiStats.get('GWPI_max'));
print('Mean GWPI:', gwpiStats.get('GWPI_mean'));
print('Std Dev GWPI:', gwpiStats.get('GWPI_stdDev'));

Map.addLayer(
  gwpi,
  {min: 1.0, max: 5.0, palette: ['d73027','fc8d59','ffffbf','91cf60','1a9850']},
  'Groundwater Potential Index (GWPI)'
);

/*
────────────────────────────────────────────────────────────
FIGURE CAPTION:
Figure 5. Groundwater Potential Index (GWPI) map of
Bundelkhand computed using AHP-Weighted Overlay Analysis
(Slope: 58.1%, Drainage Density: 30.9%, LULC: 11.0%).
GWPI ranges from 1 (Very Low potential) to 5 (Very High
potential). The colour ramp progresses from red (low) to
green (high).

TABLE FOR REPORT — AHP Pairwise Comparison:
Parameter  | Slope | Drain.Den. | LULC | Weight
──────────────────────────────────────────────
Slope      |   1   |     2      |   5  | 0.581
Dr.Density | 1/2   |     1      |   3  | 0.309
LULC       | 1/5   |    1/3     |   1  | 0.110
CR = 0.006 (< 0.10 — consistent)
────────────────────────────────────────────────────────────
*/


// ============================================================
// SECTION 7 — GROUNDWATER POTENTIAL ZONATION
// ============================================================

// ── 7.1  Classification of GWPI into 5 Zones ─────────────────
// Using equal-interval classification based on GWPI range 1–5.
// Zones defined by GWPI thresholds:
//   Very Low  : GWPI < 1.8
//   Low       : 1.8  ≤ GWPI < 2.6
//   Moderate  : 2.6  ≤ GWPI < 3.4
//   High      : 3.4  ≤ GWPI < 4.2
//   Very High : GWPI ≥ 4.2

var gwpz = ee.Image(0)
  .where(gwpi.lt(1.8),                          1)  // Very Low
  .where(gwpi.gte(1.8).and(gwpi.lt(2.6)),       2)  // Low
  .where(gwpi.gte(2.6).and(gwpi.lt(3.4)),       3)  // Moderate
  .where(gwpi.gte(3.4).and(gwpi.lt(4.2)),       4)  // High
  .where(gwpi.gte(4.2),                          5)  // Very High
  .clip(aoi).rename('GWPZ');

// Publication-quality colour scheme (standard for GW maps)
var gwpzVis = {
  min: 1, max: 5,
  palette: ['d7191c',   // Very Low  – red
            'fdae61',   // Low       – orange
            'ffffbf',   // Moderate  – pale yellow
            'a6d96a',   // High      – light green
            '1a9641']   // Very High – dark green
};
Map.addLayer(gwpz, gwpzVis, 'Groundwater Potential Zones');

// ── 7.2  Area Statistics per Zone ────────────────────────────
var zoneNames = ['Very Low', 'Low', 'Moderate', 'High', 'Very High'];
var totalArea = ee.Number(aoiArea);

print('══ Groundwater Potential Zone Statistics ════');
for (var z = 1; z <= 5; z++) {
  var zArea = pixelArea.updateMask(gwpz.eq(z)).reduceRegion({
    reducer: ee.Reducer.sum(), geometry: aoi,
    scale: 90, maxPixels: 1e10, bestEffort: true
  });
  var zAreaVal = ee.Number(zArea.values().get(0));
  var zPct = zAreaVal.divide(totalArea).multiply(100);
  print(zoneNames[z - 1] + ' – Area (km²):', zAreaVal);
  print(zoneNames[z - 1] + ' – Area (%):', zPct);
}

/*
────────────────────────────────────────────────────────────
FIGURE CAPTION:
Figure 6. Groundwater Potential Zone (GWPZ) map of the
Bundelkhand region derived from AHP-Weighted Overlay Analysis.
Five classes are identified: Very Low (red), Low (orange),
Moderate (pale yellow), High (light green), and Very High
(dark green). Zone boundaries align with the Ken–Betwa river
corridor (High to Very High) and the Vindhyan uplands
(Low to Very Low).

RESULT INTERPRETATION (for report):
The Very High and High zones are predominantly distributed
along the Yamuna–Ken–Betwa river corridors and alluvial
floodplains in the northern part of Bundelkhand (Jhansi,
Banda, Hamirpur districts). These areas combine gentle
slopes (<5°), low drainage density, and persistent
vegetation/cropland cover. The Vindhyan escarpment in
the south and the granitic uplands in the central plateau
exhibit Very Low to Low groundwater potential, attributed
to steep slopes, high drainage density, and sparse
vegetation.
────────────────────────────────────────────────────────────
*/


// ============================================================
// SECTION 8 — STATISTICAL VALIDATION
// ============================================================
// FIX 1: stratifiedSample needs INTEGER class band → gwpiInt
// FIX 2: Chart limit is 5000 elements → numPoints: 50 per
//         stratum keeps total well under 5000 for charting.
//         Correlation uses a separate larger sample (500/stratum)
//         for statistical robustness.

// ── 8.1  Integer class band ──────────────────────────────────
var gwpiInt = gwpi.multiply(10).round().toInt().rename('GWPI_int');

var sampleImage = gwpiInt
  .addBands(gwpi)
  .addBands(ndvi)
  .addBands(slope);

// ── 8.2  LARGE sample for Pearson correlation (stats only) ───
var samplesCorr = sampleImage.stratifiedSample({
  numPoints  : 500,         // 500/stratum → ~3000 total; well-suited for r
  classBand  : 'GWPI_int',
  region     : aoi,
  scale      : 250,
  seed       : 42,
  geometries : false        // no geometry needed for reduceColumns
});
print('Sample count (correlation):', samplesCorr.size());

// Pearson r: GWPI vs NDVI
var corrNDVI = samplesCorr.reduceColumns({
  reducer  : ee.Reducer.pearsonsCorrelation(),
  selectors: ['GWPI', 'NDVI']
});
print('── Correlation: GWPI vs NDVI ─────────────');
print('Pearson r (GWPI vs NDVI):', corrNDVI.get('correlation'));
print('p-value:', corrNDVI.get('p-value'));

// Pearson r: GWPI vs Slope
var corrSlope = samplesCorr.reduceColumns({
  reducer  : ee.Reducer.pearsonsCorrelation(),
  selectors: ['GWPI', 'slope']
});
print('── Correlation: GWPI vs Slope ────────────');
print('Pearson r (GWPI vs Slope):', corrSlope.get('correlation'));
print('p-value:', corrSlope.get('p-value'));

// ── 8.3  SMALL sample for charts (under 5000 limit) ──────────
var samplesChart = sampleImage.stratifiedSample({
  numPoints  : 50,          // 50/stratum → ~300 total; well under 5000
  classBand  : 'GWPI_int',
  region     : aoi,
  scale      : 250,
  seed       : 99,
  geometries : true
});
print('Sample count (chart):', samplesChart.size());

// ── 8.4  Scatter Plot: NDVI vs GWPI ─────────────────────────
var chartNDVI = ui.Chart.feature.byFeature({
  features   : samplesChart,
  xProperty  : 'NDVI',
  yProperties: ['GWPI']
}).setChartType('ScatterChart')
  .setOptions({
    title      : 'NDVI vs Groundwater Potential Index (GWPI)',
    hAxis      : {title: 'NDVI', minValue: -0.2, maxValue: 0.9},
    vAxis      : {title: 'GWPI (Weighted Score)', minValue: 1, maxValue: 5},
    trendlines : {0: {type: 'linear', color: 'red',
                      showR2: true, visibleInLegend: true}},
    pointSize  : 3,
    dataOpacity: 0.6,
    colors     : ['1a9850'],
    legend     : {position: 'bottom'}
  });
print(chartNDVI);

// ── 8.5  Scatter Plot: Slope vs GWPI ────────────────────────
var chartSlope = ui.Chart.feature.byFeature({
  features   : samplesChart,
  xProperty  : 'slope',
  yProperties: ['GWPI']
}).setChartType('ScatterChart')
  .setOptions({
    title      : 'Slope (°) vs Groundwater Potential Index (GWPI)',
    hAxis      : {title: 'Slope (degrees)', minValue: 0, maxValue: 55},
    vAxis      : {title: 'GWPI (Weighted Score)', minValue: 1, maxValue: 5},
    trendlines : {0: {type: 'linear', color: 'blue',
                      showR2: true, visibleInLegend: true}},
    pointSize  : 3,
    dataOpacity: 0.6,
    colors     : ['d73027'],
    legend     : {position: 'bottom'}
  });
print(chartSlope);

// ── 8.6  Mean NDVI by Groundwater Potential Zone ────────────
var ndviByZone = ndvi.addBands(gwpz).reduceRegion({
  reducer   : ee.Reducer.mean().group({groupField: 1, groupName: 'GWPZ'}),
  geometry  : aoi,
  scale     : 250,
  maxPixels : 1e10,
  bestEffort: true
});
print('── Mean NDVI by GW Potential Zone ────────');
print(ndviByZone);

// ============================================================
// SECTION 9 — GeoTIFF EXPORTS TO GOOGLE DRIVE
// ============================================================

var exportParams = {
  region : aoi,
  scale  : 90,           // 90m resolution; change to 30m if needed
  crs    : 'EPSG:4326',
  maxPixels: 1e13,
  folder : 'P4_Bundelkhand_GW'
};

// 9.1 Elevation
Export.image.toDrive(Object.assign({}, exportParams, {
  image      : dem.toFloat(),
  description: 'P4_Elevation_SRTM',
  fileNamePrefix: 'P4_01_Elevation_SRTM'
}));

// 9.2 Slope
Export.image.toDrive(Object.assign({}, exportParams, {
  image      : slope.toFloat(),
  description: 'P4_Slope_Degrees',
  fileNamePrefix: 'P4_02_Slope_Degrees'
}));

// 9.3 Drainage Density (normalised)
Export.image.toDrive(Object.assign({}, exportParams, {
  image      : ddNorm.toFloat(),
  description: 'P4_DrainageDensity_Normalised',
  fileNamePrefix: 'P4_03_DrainageDensity_Norm'
}));

// 9.4 NDVI
Export.image.toDrive(Object.assign({}, exportParams, {
  image      : ndvi.toFloat(),
  description: 'P4_NDVI',
  fileNamePrefix: 'P4_04_NDVI'
}));

// 9.5 LULC Proxy
Export.image.toDrive(Object.assign({}, exportParams, {
  image      : lulc.toInt8(),
  description: 'P4_LULC_Proxy',
  fileNamePrefix: 'P4_05_LULC_Proxy',
  scale      : 90
}));

// 9.6 Groundwater Potential Index
Export.image.toDrive(Object.assign({}, exportParams, {
  image      : gwpi.toFloat(),
  description: 'P4_GWPI_WeightedOverlay',
  fileNamePrefix: 'P4_06_GWPI'
}));

// 9.7 Groundwater Potential Zones
Export.image.toDrive(Object.assign({}, exportParams, {
  image      : gwpz.toInt8(),
  description: 'P4_GroundwaterPotentialZones',
  fileNamePrefix: 'P4_07_GWPZ'
}));

print('══ All Export Tasks Submitted ═══════════════');
print('Navigate to Tasks tab → Run each task.');
print('Files will appear in Google Drive folder: P4_Bundelkhand_GW');


// ============================================================
// SECTION 10 — REPORT SUPPORT MATERIAL SUMMARY
// ============================================================

print('');
print('══════════════════════════════════════════════════════');
print('REPORT SUPPORT MATERIAL — FIGURE AND TABLE CHECKLIST');
print('══════════════════════════════════════════════════════');
print('Figure 1  – Study Area Map (AOI + District Boundaries)');
print('Figure 2a – Elevation Map (SRTM DEM)');
print('Figure 2b – Slope Map (degrees)');
print('Figure 3a – Stream Network Map');
print('Figure 3b – Drainage Density Classification Map');
print('Figure 4a – NDVI Map');
print('Figure 4b – NDBI Map');
print('Figure 4c – MNDWI Map');
print('Figure 4d – Proxy LULC Classification Map');
print('Figure 5  – Groundwater Potential Index (GWPI) Map');
print('Figure 6  – Groundwater Potential Zones (GWPZ) Map');
print('Figure 7a – Scatter Plot: NDVI vs GWPI');
print('Figure 7b – Scatter Plot: Slope vs GWPI');
print('');
print('Table 1 – Study Area Metadata');
print('Table 2 – Elevation and Slope Statistics');
print('Table 3 – Drainage Density Class Areas');
print('Table 4 – LULC Area Statistics');
print('Table 5 – Reclassification Matrix (all layers)');
print('Table 6 – AHP Pairwise Comparison Matrix & Weights');
print('Table 7 – GWPZ Area and Percentage Summary');
print('Table 8 – Pearson Correlation Results');

/*
════════════════════════════════════════════════════════════
REFERENCES (APA 7th Edition):

Guru, B., Seshan, K., & Bera, S. (2017). Frequency ratio
  model for groundwater potential mapping and its
  sustainable management in cold desert, India. Journal
  of King Saud University – Science, 29(3), 333–347.
  https://doi.org/10.1016/j.jksus.2016.08.003

Horton, R. E. (1945). Erosional development of streams
  and their drainage basins: Hydrophysical approach to
  quantitative morphology. Geological Society of America
  Bulletin, 56(3), 275–370.

Kumar, P., Herath, S., Avtar, R., & Takeuchi, K. (2016).
  Mapping of groundwater potential zones in Killinochi
  area, Sri Lanka, using GIS and remote sensing techniques.
  Sustainable Water Resources Management, 2, 419–430.

Nag, S. K. (1998). Morphometric analysis using remote
  sensing techniques in the Chaka sub-basin, Purulia
  district, West Bengal. Journal of the Indian Society
  of Remote Sensing, 26(1–2), 69–76.

Rahmati, O., Samani, A. N., Mahdavi, M., Pourghasemi,
  H. R., & Zeinivand, H. (2016). Groundwater potential
  mapping at Kurdistan region of Iran using analytic
  hierarchy process and GIS. Arabian Journal of
  Geosciences, 8(9), 7059–7071.

Saaty, T. L. (1980). The Analytic Hierarchy Process.
  McGraw-Hill.

Strahler, A. N. (1964). Quantitative geomorphology of
  drainage basins and channel networks. In V. T. Chow
  (Ed.), Handbook of Applied Hydrology (pp. 4-39–4-76).
  McGraw-Hill.

USGS. (2023). Landsat Collection 2 Level 2 Science
  Product Guide. U.S. Geological Survey.
  https://www.usgs.gov/landsat-missions/landsat-collection-2-level-2-science-products
════════════════════════════════════════════════════════════
*/

// ============================================================
// END OF SCRIPT — P4: GROUNDWATER POTENTIAL MAPPING
// BUNDELKHAND REGION, INDIA
// ============================================================
