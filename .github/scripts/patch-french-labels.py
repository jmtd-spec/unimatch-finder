from pathlib import Path

path = Path('src/App.tsx')
text = path.read_text(encoding='utf-8')

anchor = "} as const;\n\nconst COUNTRIES: CountryOption[] = ["
helper = "\n".join([
    "} as const;",
    "",
    "const PRIMARY_FIELD_LABELS_FR: Record<string, string> = {",
    "  'Computer Science': 'Informatique',",
    "  'Artificial Intelligence': 'Intelligence artificielle',",
    "  'Data Science': 'Science des données',",
    "  'Cybersecurity': 'Cybersécurité',",
    "  'Software Engineering': 'Génie logiciel',",
    "  'Information Technology': 'Technologies de l’information',",
    "  'Business Administration': 'Administration des affaires',",
    "  'Finance': 'Finance',",
    "  'Economics': 'Économie',",
    "  'Accounting': 'Comptabilité',",
    "  'Marketing': 'Marketing',",
    "  'Management': 'Gestion',",
    "  'Mechanical Engineering': 'Génie mécanique',",
    "  'Electrical Engineering': 'Génie électrique',",
    "  'Civil Engineering': 'Génie civil',",
    "  'Chemical Engineering': 'Génie chimique',",
    "  'Biomedical Engineering': 'Génie biomédical',",
    "  'Medicine': 'Médecine',",
    "  'Nursing': 'Sciences infirmières',",
    "  'Pharmacy': 'Pharmacie',",
    "  'Public Health': 'Santé publique',",
    "  'Psychology': 'Psychologie',",
    "  'Law': 'Droit',",
    "  'International Relations': 'Relations internationales',",
    "  'Political Science': 'Science politique',",
    "  'Education': 'Éducation',",
    "  'Architecture': 'Architecture',",
    "  'Environmental Science': 'Sciences de l’environnement',",
    "  'Biology': 'Biologie',",
    "  'Chemistry': 'Chimie',",
    "  'Physics': 'Physique',",
    "  'Mathematics': 'Mathématiques',",
    "};",
    "",
    "const COUNTRIES: CountryOption[] = [",
])

if 'const PRIMARY_FIELD_LABELS_FR' not in text:
    if anchor not in text:
        raise SystemExit('Primary field label insertion anchor not found')
    text = text.replace(anchor, helper, 1)

anchor = "  const desiredFieldOptions = useMemo(\n    () => getDesiredFieldOptions(fieldOfInterest),\n    [fieldOfInterest],\n  );\n\n  const toggleDesiredField = (value: string) => {"
replacement = "  const desiredFieldOptions = useMemo(\n    () => getDesiredFieldOptions(fieldOfInterest),\n    [fieldOfInterest],\n  );\n\n  const getAcademicFieldDisplayLabel = (value: string) => {\n    if (locale !== 'fr' || !value) return value;\n\n    return PRIMARY_FIELD_LABELS_FR[value]\n      ?? getDesiredFieldOptions(fieldOfInterest).find((option) => option.value === value)?.labelFr\n      ?? value;\n  };\n\n  const toggleDesiredField = (value: string) => {"

if 'const getAcademicFieldDisplayLabel' not in text:
    if anchor not in text:
        raise SystemExit('Display label helper insertion anchor not found')
    text = text.replace(anchor, replacement, 1)

replacements = [
    (
        "const desiredFieldLabel = desiredFields.length > 0 ? desiredFields.join(', ') : fieldOfInterest;",
        "const desiredFieldLabel = desiredFields.length > 0 ? desiredFields.map(getAcademicFieldDisplayLabel).join(', ') : getAcademicFieldDisplayLabel(fieldOfInterest);",
    ),
    (
        "profileMetric(locale === 'fr' ? 'Domaine principal' : 'Primary field', fieldOfInterest || (locale === 'fr' ? 'Non renseigné' : 'Not provided'), rightX, 269);",
        "profileMetric(locale === 'fr' ? 'Domaine principal' : 'Primary field', getAcademicFieldDisplayLabel(fieldOfInterest) || (locale === 'fr' ? 'Non renseigné' : 'Not provided'), rightX, 269);",
    ),
    (
        "                    {fieldOfInterest}\n",
        "                    {getAcademicFieldDisplayLabel(fieldOfInterest)}\n",
    ),
]

for old, new in replacements:
    if old in text:
        text = text.replace(old, new, 1)
    elif new not in text:
        raise SystemExit(f'Replacement target not found: {old[:80]}')

path.write_text(text, encoding='utf-8')
