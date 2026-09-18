-- Support prerequisite alternatives such as Waterloo Physical Sciences:
-- Mathematics + English + any two approved science subjects.
alter table public.catalogue_programmes
  add column if not exists prerequisite_rules jsonb null;

comment on column public.catalogue_programmes.prerequisite_rules is
  'Verified structured prerequisite logic. Shape: {"allOf":["subject"],"groups":[{"subjects":["subject"],"minCount":2}]}. Must be supported by prerequisite_source.';

-- Waterloo Mathematics: use only requirements stable enough to express across
-- systems. Exact course level/grade equivalencies remain applicant-specific.
update public.catalogue_programmes p
set prerequisite_rules =
      '{"allOf":["English","Mathematics"],"groups":[]}'::jsonb,
    prerequisite_status = 'verified',
    prerequisite_source = 'https://uwaterloo.ca/future-students/programs/mathematics'
from public.catalogue_providers pr
where p.primary_provider_id = pr.id
  and lower(pr.name) = lower('University of Waterloo')
  and p.matching_level = 'undergraduate'
  and lower(p.name) in (lower('Mathematics'), lower('Applied Mathematics'));

-- Chemistry and Physics enter through Waterloo Physical Sciences and require
-- English, senior mathematics/calculus, plus any two from the published science
-- list. The group preserves the OR/cardinality rule instead of pretending every
-- listed science is mandatory.
update public.catalogue_programmes p
set prerequisite_rules =
      '{"allOf":["English","Mathematics"],"groups":[{"subjects":["Biology","Chemistry","Earth and Space Science","Mathematics of Data Management","Physics"],"minCount":2}]}'::jsonb,
    prerequisite_status = 'verified',
    prerequisite_source = 'https://uwaterloo.ca/future-students/admissions/admission-requirements/physical-sciences/high-school/domestic/ontario'
from public.catalogue_providers pr
where p.primary_provider_id = pr.id
  and lower(pr.name) = lower('University of Waterloo')
  and p.matching_level = 'undergraduate'
  and lower(p.name) in (lower('Chemistry'), lower('Physics'));
