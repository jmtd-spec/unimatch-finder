# REVISED MIGRATION VERDICT: SCHEMA NORMALIZATION ANALYSIS

**Analysis Date:** 2026-08-16  
**Status:** DO NOT ADD COLUMNS - NORMALIZE THE APP INSTEAD

---

## EXECUTIVE SUMMARY

**The proposed migrations are UNNECESSARY.** The Supabase schema is already properly normalized. The problem is not missing columns—it's that the app's mapping function expects denormalized (flattened) data.

**The solution is NOT schema migration, but instead:**
1. **Refactor the app's data loading and mapping logic** to work with the normalized schema
2. **Create a CSV import transformation layer** that maps human-readable values to normalized foreign keys
3. **Keep the schema clean and normalized** without adding redundant denormalized columns

---

## ACTUAL NORMALIZED SCHEMA (VERIFIED)

### institutions table ✓
```
✓ id (UUID)
✓ name (TEXT)
✓ country_id (FK to countries)
✓ city (VARCHAR)
✓ source_url
✓ last_verified_at
✓ is_verified
✓ created_at
```
**Assessment:** Complete. No new columns needed.

### programs table ✓
```
✓ id (UUID)
✓ institution_id (FK)
✓ name
✓ field_of_study (equivalent to field_area)
✓ tuition_amount + tuition_currency
✓ application_url
✓ source_url
✓ last_verified_at
✓ is_verified
✓ created_at
✓ degree_level
✓ language (for display of program language)
✓ duration_months
```
**Assessment:** Complete. Has everything needed. No new columns required.

### admission_requirements table ✓
```
✓ id (UUID)
✓ program_id (FK to programs)
✓ min_grade_canonical (the normalized grade requirement)
✓ source_url
✓ last_verified_at
✓ is_verified
✓ created_at
```
**Assessment:** Complete for grade requirements. No new columns needed for core matching engine.

### grade_conversion_map table ✓
```
✓ id (UUID)
✓ grading_scale_id (FK to grading_scales)
✓ source_grade (e.g., "A1", "15/20", "90%")
✓ canonical_percentage (the 0-100 normalized value)
✓ source_url
✓ last_verified_at
✓ is_verified
✓ created_at
```
**Assessment:** Complete. Maps perfectly to CSV import values. No new columns needed.

### embassies table ✓
```
✓ id (UUID)
✓ home_country_id (FK to student origin country)
✓ destination_country_id (FK to study destination country)
✓ city
✓ address
✓ contact_info
✓ source_url
✓ last_verified_at
✓ is_verified
✓ created_at
```
**Assessment:** Complete and well-designed. No new columns needed.

---

## COMPARISON: PROPOSED MIGRATIONS vs. EXISTING SCHEMA

### PROGRAMS: Proposed new columns vs. Existing normalized fields

| Proposed Column | Existing Normalized Field | Status | Action |
|---|---|---|---|
| `field_area` | `field_of_study` | ✓ EXISTS | Map CSV field → field_of_study |
| `required_grade` | `admission_requirements.min_grade_canonical` | ✓ EXISTS (in admissions table) | JOIN on program_id, don't duplicate |
| `required_grade_scale` | Related via `admission_requirements.grading_scale_id` → `grading_scales` | ✓ EXISTS (via FK) | Resolve via JOIN, don't duplicate |
| `city` | Join `institutions.city` | ✓ EXISTS (in institutions table) | Use JOIN, don't denormalize |
| `country_code` | Join `institutions.country_id` → `countries.iso_code` | ✓ EXISTS (via FK) | Resolve via JOIN, don't duplicate |
| `language_requirement` | `language` | ✓ EXISTS | Use existing column, rename in mapping |
| `deadline` | ✗ NOT IN SCHEMA | N/A | Optional; can add if needed but low priority |
| `documents_json` | ✗ NOT IN SCHEMA | N/A | Optional; can add if needed but low priority |

**Verdict:** ✗ **DO NOT ADD THESE COLUMNS**

The matching engine needs these values, but they already exist in the normalized schema through:
- Direct columns (field_of_study, language, duration_months, degree_level)
- Foreign key relationships (institution_id → country, program_id → min_grade_canonical)
- Schema lookups (grading_scale_id → grading_scales.id → conversion rules)

### ADMISSION_REQUIREMENTS: Proposed new columns vs. Existing fields

| Proposed Column | Existing Normalized Field | Status | Action |
|---|---|---|---|
| `requirement_type` | ✗ NOT IN SCHEMA | N/A | Optional; consider adding IF needed |
| `requirement_label` | ✗ NOT IN SCHEMA | N/A | Optional; consider adding IF needed |
| `requirement_value` | ✗ NOT IN SCHEMA | N/A | Optional; consider adding IF needed |
| `min_grade_canonical` | ✓ EXISTS | ✓ ALREADY EXISTS | Use directly |

**Verdict:** ⚠ **MAYBE ADD OPTIONAL COLUMNS FOR DISPLAY**

The matching engine only needs `min_grade_canonical`. If you want to store additional requirement facts (e.g., "TOEFL minimum 100", "Portfolio required"), these could be useful but are not CRITICAL for the matching engine to function.

**Recommendation:** Skip for MVP. Add later if needed for display/guidance.

### GRADE_CONVERSION_MAP: Proposed new columns vs. Existing fields

| Proposed Column | Existing Normalized Field | Status | Action |
|---|---|---|---|
| `country_code` | Not in grade_conversion_map | N/A | NOT NEEDED - conversions are per grading_scale, not per country |
| `grading_scale` | `grading_scale_id` (FK) | ✓ EXISTS | Use existing FK |
| `grade_label` | `source_grade` | ✓ EXISTS | Map CSV grade_label → source_grade |
| `raw_grade_value` | `source_grade` | ✓ EXISTS | Part of source_grade |
| `converted_to_100` | `canonical_percentage` | ✓ EXISTS | Map CSV → canonical_percentage |

**Verdict:** ✗ **DO NOT ADD THESE COLUMNS**

All conversion data is already properly represented. The schema is correct—grade conversions are per grading system, not per country. A single grading system (e.g., WAEC) has one set of conversions regardless of which country uses it.

### EMBASSIES: Proposed new columns vs. Existing fields

| Proposed Column | Existing Normalized Field | Status | Action |
|---|---|---|---|
| `country_code` | `home_country_id` + `destination_country_id` (FK) | ✓ EXISTS | Use FK, map CSV country_code → countries.id |
| `country_name` | Join `countries.name` | ✓ EXISTS (via FK) | Use JOIN for display |
| `embassy_name` | ✗ NOT IN SCHEMA | N/A | Consider adding for clarity |

**Verdict:** ⚠ **ADD `embassy_name` ONLY**

The schema is already well-designed with proper FKs. The only improvement would be to add an `embassy_name` field for clarity (e.g., "Nigerian Embassy in France"). This is OPTIONAL but recommended.

---

## MATCHING ENGINE REQUIREMENTS ANALYSIS

### What the app actually needs from programs:

```typescript
const UniversityRecord = {
  id,
  name,                    // FROM programs.name
  country,                 // FROM institutions.country_id → countries.name
  city,                    // FROM institutions.city
  degreeLevel,             // FROM programs.degree_level
  languageRequirement,     // FROM programs.language
  fieldArea,               // FROM programs.field_of_study
  requiredGrade,           // FROM admission_requirements.min_grade_canonical
  tuition,                 // FROM programs.tuition_amount || programs.tuition_currency
  deadline,                // FROM programs.deadline (if exists) or 'TBA'
  documents,               // From programs or admission_requirements (optional)
  embassy,                 // From embassies lookup
  applicationLink,         // FROM programs.application_url
};
```

**All of these values exist in the normalized schema** through joins and foreign keys.

### How to fix the app (not the schema):

Instead of expecting programs to have denormalized `country` and `city` fields, the app should:

```typescript
// CURRENT (WRONG - assumes denormalized data)
const country = program.country ?? institution?.country ?? 'Europe';

// CORRECT (joins normalized data)
const countryRecord = await supabase
  .from('institutions')
  .select('country_id')
  .eq('id', program.institution_id)
  .single();

const country = countryRecord.country_id 
  ? await resolveCountryName(countryRecord.country_id)
  : 'Europe';

// OR use a single JOIN query
const programWithInstitution = await supabase
  .from('programs')
  .select('*, institutions(*, countries(name))')
  .eq('id', programId)
  .single();
```

---

## CSV IMPORT TRANSFORMATION LAYER (NO SCHEMA CHANGES)

The CSV templates should map to the existing normalized schema through lookups:

### Institutions import transformation

```csv
CSV input:
id, name, country_code, city, website_url, source_url, last_verified_at, verified

Transformation:
1. Look up: country_code (e.g., "ng") → countries.iso_code → country UUID
2. Store in DB:
   id, name, country_id (UUID), city, source_url, last_verified_at, is_verified
```

### Programs import transformation

```csv
CSV input:
id, institution_id, name, field_area, required_grade, required_grade_scale, 
language_requirement, tuition_amount, tuition_currency, application_url, 
source_url, last_verified_at, verified

Transformation:
1. Validate: institution_id exists in institutions table (foreign key)
2. Rename/map:
   - field_area → field_of_study (store as-is)
   - language_requirement → language (store as-is)
   - verified → is_verified (boolean)
3. DO NOT STORE: required_grade, required_grade_scale (these go to admission_requirements)
4. Store in programs:
   id, institution_id, name, field_of_study, language, tuition_amount, 
   tuition_currency, application_url, source_url, last_verified_at, is_verified
5. Then create admission_requirements record:
   program_id, min_grade_canonical (normalized value), source_url, 
   last_verified_at, is_verified
```

### Grade conversion import transformation

```csv
CSV input:
id, country_code, grading_scale, grade_label, raw_grade_value, 
converted_to_100, source_url, last_verified_at, verified

Transformation:
1. Ignore: country_code (conversions are per grading_scale, not per country)
2. Look up: grading_scale (e.g., "WAEC") → grading_scales.id (UUID)
3. Map fields:
   - grade_label + raw_grade_value → source_grade (combine or use as key)
   - converted_to_100 → canonical_percentage
   - verified → is_verified
4. Store in grade_conversion_map:
   id, grading_scale_id (UUID), source_grade, canonical_percentage, 
   source_url, last_verified_at, is_verified
```

### Embassies import transformation

```csv
CSV input:
id, country_code, country_name, embassy_name, city, address, phone, email, 
website_url, source_url, last_verified_at, verified

Transformation:
1. Look up: country_code → countries.iso_code → country UUID (for home_country_id)
2. For destination_country_id: Likely "Europe" or similar (region placeholder)
   - Could be a specific country, or require additional context
3. Store in embassies:
   id, home_country_id (UUID), destination_country_id (UUID), city, address, 
   contact_info (concat phone|email|website), source_url, last_verified_at, is_verified
```

---

## REVISED MIGRATION VERDICT

### REQUIRED MIGRATIONS
**None.** The schema is properly normalized and complete.

### UNNECESSARY MIGRATIONS
✗ `programs.field_area` (use field_of_study)
✗ `programs.required_grade` (store in admission_requirements.min_grade_canonical)
✗ `programs.required_grade_scale` (resolve via grading_scale_id FK)
✗ `programs.city` (join from institutions)
✗ `programs.country_code` (join from institutions → countries)
✗ `programs.language_requirement` (use language)
✗ `admission_requirements.requirement_type` (optional, skip for MVP)
✗ `admission_requirements.requirement_label` (optional, skip for MVP)
✗ `admission_requirements.requirement_value` (optional, skip for MVP)
✗ `grade_conversion_map.country_code` (not needed - conversions per grading_scale)
✗ `grade_conversion_map.grading_scale` (use grading_scale_id FK)
✗ `grade_conversion_map.grade_label` (use source_grade)
✗ `grade_conversion_map.raw_grade_value` (use source_grade)
✗ `grade_conversion_map.converted_to_100` (use canonical_percentage)

### OPTIONAL ENHANCEMENTS (Not required for matching engine)
⚠ `embassies.embassy_name` (add for clarity; low priority)
⚠ `programs.deadline` (add if needed for display; low priority)
⚠ `programs.documents_json` (add if needed for display; low priority)
⚠ `institutions.website_url` (add if needed for display; low priority)

---

## APP CODE CHANGES REQUIRED

The app's data loading logic must be refactored to work with the normalized schema:

### Current problematic mapping function (lines 340-390 in App.tsx):
```typescript
const mapSupabaseProgramsToUniversityPool = (
  programRows: SupabaseProgramRow[] = [],
  institutionRows: SupabaseInstitutionRow[] = [],
): UniversityRecord[] => {
  // Assumes programs have denormalized fields:
  const country = program.country ?? institution?.country ?? 'Europe';  // WRONG
  const city = program.city ?? institution?.city ?? 'TBD';  // WRONG
  const requiredGrade = Number(program.required_grade ?? 70);  // WRONG - in admissions table
  const fieldArea = program.field_area ?? 'General Studies';  // SHOULD BE field_of_study
  const languageRequirement = program.language_requirement ?? 'English';  // SHOULD BE language
```

### Required fix:
1. **JOIN programs WITH institutions** to get country_id and city
2. **JOIN programs WITH admission_requirements** to get min_grade_canonical
3. **Map field_of_study to fieldArea** (rename in code)
4. **Map language to languageRequirement** (rename in code)
5. **Use tuition_amount + tuition_currency** directly
6. **Use application_url directly**

---

## CSV IMPORT PIPELINE CHANGES REQUIRED

### Current template problem:
Templates expect flat CSV columns that don't match the normalized schema:
- CSV has `required_grade` → must go to `admission_requirements.min_grade_canonical`
- CSV has `country_code` → must resolve to `countries.id` → then to `institutions.country_id`
- CSV has `grading_scale` → must resolve to `grading_scales.id` → then to `grade_conversion_map.grading_scale_id`

### Required fix:
1. **Create a transformation layer** that maps CSV values to normalized foreign keys
2. **Build lookup functions**:
   - CSV country_code → countries.iso_code → countries.id (UUID)
   - CSV grading_scale → grading_scales.name → grading_scales.id (UUID)
   - CSV institution name → institutions.id (UUID)
   - CSV field area name → match to existing field_of_study values
3. **Route data to correct tables**:
   - CSV with required_grade → store in admission_requirements, not programs
   - CSV with country_code → resolve to country_id in institutions, not programs
4. **Validators must check**:
   - Foreign key references exist
   - CSV field names map to existing schema fields
   - Grading scale name resolves to valid grading_scale_id
   - Country code resolves to valid country UUID

---

## SUMMARY TABLE

| Component | Current State | Required Action | Priority |
|-----------|---|---|---|
| Schema migrations | ✗ DON'T ADD COLUMNS | None | — |
| App data loading | ✗ BROKEN for normalized schema | Refactor joins | 🔴 CRITICAL |
| CSV templates | ⚠ Mismatched to schema | Redesign with lookups | 🔴 CRITICAL |
| CSV transformation layer | ✗ MISSING | Build lookup resolver | 🔴 CRITICAL |
| Validators | ⚠ Need FK checking | Update to validate FKs | 🟡 IMPORTANT |
| Matching engine code | ✓ WORKS (if data is fed correctly) | No changes needed | — |

---

## DO NOT

- ✗ Add `field_area` column to programs
- ✗ Add `required_grade` or `required_grade_scale` to programs
- ✗ Add `country_code` or `city` to programs
- ✗ Add `country_code` to grade_conversion_map
- ✗ Denormalize the schema

## DO

- ✓ Refactor app's data loading to use JOINs
- ✓ Create CSV transformation layer with lookups
- ✓ Map CSV fields to existing normalized fields
- ✓ Validate foreign key relationships during import
- ✓ Keep the schema clean and normalized

---

## NEXT STEPS

1. **Do NOT execute schema migrations**
2. **Refactor src/App.tsx data loading** to work with normalized schema (JOINs)
3. **Build CSV transformation layer** with lookup functions
4. **Update import validators** to check FKs and resolve lookups
5. **Test app** with live data using the normalized schema
6. **Populate production data** using the transformation layer

**Timeline:** Schema is ready now. App refactoring needed before import begins.
