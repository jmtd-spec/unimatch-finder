-- Seed only institution-level prerequisite facts that are explicitly supported
-- by official admissions sources. These rows share Waterloo Engineering's
-- published required-subject family; country/system-specific equivalencies and
-- minimum grades remain applicant-level checks.

update public.catalogue_programmes p
set
  required_subjects = array['English','Mathematics','Calculus','Chemistry','Physics']::text[],
  prerequisite_status = 'verified',
  prerequisite_source = 'https://uwaterloo.ca/engineering/future-students/applying/admission-requirements'
from public.catalogue_providers pr
where p.primary_provider_id = pr.id
  and lower(pr.name) = lower('University of Waterloo')
  and p.matching_level = 'undergraduate'
  and lower(p.name) in (
    lower('Civil Engineering'),
    lower('Mechanical Engineering'),
    lower('Chemical Engineering'),
    lower('Electrical Engineering')
  );

-- Important: the matching engine currently uses verified required_subjects as
-- a hard gate only for subject-by-subject WAEC/GCE profiles. It does not infer
-- Waterloo's country/system equivalencies from this seed.
