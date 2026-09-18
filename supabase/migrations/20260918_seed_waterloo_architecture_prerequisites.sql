-- Expand verified Waterloo prerequisite metadata conservatively.
-- Source: official Waterloo Engineering admission requirements.
-- Architecture differs from the other Engineering programs: Chemistry is not
-- a published required subject, so it gets its own subject set.

update public.catalogue_programmes p
set
  required_subjects = array['English','Mathematics','Calculus','Physics']::text[],
  prerequisite_status = 'verified',
  prerequisite_source = 'https://uwaterloo.ca/engineering/future-students/applying/admission-requirements'
from public.catalogue_providers pr
where p.primary_provider_id = pr.id
  and lower(pr.name) = lower('University of Waterloo')
  and p.matching_level = 'undergraduate'
  and lower(p.name) = lower('Honours Bachelor of Architectural Studies');

-- Keep the Engineering seed source-aligned. Software Engineering is intentionally
-- not updated here because it is not yet present in the Canada pilot catalogue.
-- Programming experience is an additional requirement and should later be
-- represented separately from academic subjects.
