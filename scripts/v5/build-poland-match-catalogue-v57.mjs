import {
  buildMatchCatalogue,
} from './lib/build-match-catalogue.mjs';

buildMatchCatalogue({
  input:
    'scripts/data/v5-normalized/poland-radon-programmes.json',

  readyOutput:
    'scripts/data/v5-match-ready/poland-programmes-v57.json',

  enrichmentOutput:
    'scripts/data/v5-enrichment/poland-programmes-v57.json',

  countryCode: 'PL',
  countryName: 'Poland',
});
