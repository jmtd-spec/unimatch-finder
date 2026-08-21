/**
 * UniMatch V5.3A — Compliance Collector Guard
 *
 * SECURITY PRINCIPLE
 * ------------------
 * A source cannot be accessed by an automated collector unless:
 *
 * 1. compliance_status === PROVISIONAL_ALLOWED
 * 2. human_approved === true
 * 3. collection_method is explicitly supported
 *
 * Priority:
 * OFFICIAL_API > OFFICIAL_DOWNLOAD > PERMITTED_CRAWL
 *
 * This module performs NO network request.
 */

export const COLLECTION_METHODS = Object.freeze({
  OFFICIAL_API: 'OFFICIAL_API',
  OFFICIAL_DOWNLOAD: 'OFFICIAL_DOWNLOAD',
  PERMITTED_CRAWL: 'PERMITTED_CRAWL',
});

export const COMPLIANCE_STATUSES = Object.freeze({
  PROVISIONAL_ALLOWED: 'PROVISIONAL_ALLOWED',
  REVIEW_REQUIRED: 'REVIEW_REQUIRED',
  PROVISIONAL_BLOCKED: 'PROVISIONAL_BLOCKED',
});

export class ComplianceError extends Error {
  constructor(message, source = null) {
    super(message);
    this.name = 'ComplianceError';
    this.source = source?.source_name ?? null;
  }
}

export function assertSourceApproved(source) {
  if (!source || typeof source !== 'object') {
    throw new ComplianceError(
      'Invalid source configuration.'
    );
  }

  if (
    source.compliance_status !==
    COMPLIANCE_STATUSES.PROVISIONAL_ALLOWED
  ) {
    throw new ComplianceError(
      `Source "${source.source_name ?? 'UNKNOWN'}" is not PROVISIONAL_ALLOWED.`,
      source
    );
  }

  if (source.human_approved !== true) {
    throw new ComplianceError(
      `Source "${source.source_name ?? 'UNKNOWN'}" has not been human-approved.`,
      source
    );
  }

  const methods = Object.values(COLLECTION_METHODS);

  if (!methods.includes(source.collection_method)) {
    throw new ComplianceError(
      `Unsupported collection method for "${source.source_name ?? 'UNKNOWN'}".`,
      source
    );
  }

  if (
    source.collection_method ===
      COLLECTION_METHODS.OFFICIAL_API &&
    !source.api_url
  ) {
    throw new ComplianceError(
      'OFFICIAL_API requires api_url.',
      source
    );
  }

  if (
    source.collection_method ===
      COLLECTION_METHODS.OFFICIAL_DOWNLOAD &&
    !source.data_url
  ) {
    throw new ComplianceError(
      'OFFICIAL_DOWNLOAD requires data_url.',
      source
    );
  }

  if (
    source.collection_method ===
    COLLECTION_METHODS.PERMITTED_CRAWL
  ) {
    if (!source.data_url && !source.homepage_url) {
      throw new ComplianceError(
        'PERMITTED_CRAWL requires a target URL.',
        source
      );
    }

    if (
      source.robots?.crawl_status !== 'ALLOWED'
    ) {
      throw new ComplianceError(
        'PERMITTED_CRAWL requires robots.crawl_status = ALLOWED.',
        source
      );
    }

    if (source.terms_checked !== true) {
      throw new ComplianceError(
        'PERMITTED_CRAWL requires terms_checked = true.',
        source
      );
    }
  }

  return true;
}

export function getCollectionTarget(source) {
  assertSourceApproved(source);

  switch (source.collection_method) {
    case COLLECTION_METHODS.OFFICIAL_API:
      return source.api_url;

    case COLLECTION_METHODS.OFFICIAL_DOWNLOAD:
      return source.data_url;

    case COLLECTION_METHODS.PERMITTED_CRAWL:
      return source.data_url || source.homepage_url;

    default:
      throw new ComplianceError(
        'No valid collection target.',
        source
      );
  }
}

export function buildProvenance(source) {
  assertSourceApproved(source);

  return {
    source_country:
      source.country_code ?? null,

    source_name:
      source.source_name ?? null,

    source_url:
      getCollectionTarget(source),

    source_type:
      source.collection_method,

    source_license:
      source.licence_name ?? null,

    retrieved_at:
      new Date().toISOString(),
  };
}
