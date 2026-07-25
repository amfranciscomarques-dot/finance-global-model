// ============================================================
// FINANCE DOMAIN — transfer-pricing documentation (Phase 2)
//
// JSON builders for the OECD master file / local file structure required by
// most transfer-pricing regimes. The output is deliberately a plain object tree
// so it can be persisted as an AuditEvent detail, rendered in the UI, or dumped
// to a report without a dependency on a specific template engine.
//
// The module is pure: it takes the group's TransferPricingPolicy (markups per
// directed relationship) plus descriptive metadata and returns master/local file
// documents. Legal bases and confidence tags are carried through unchanged so
// every assertion remains citable and auditable.
// ============================================================

import { marginFromMarkup, resolveMarkup, type TransferPricingPolicy } from './transfer-pricing';

export type TransferPricingMethod =
  | 'cost-plus'
  | 'resale-price'
  | 'transactional-net-margin'
  | 'comparable-uncontrolled-price'
  | 'profit-split';

export type Confidence = 'verified' | 'assumption' | 'to-verify';

export interface TransferPricingRelationshipDoc {
  /** Selling entity code. */
  seller: string;
  /** Buying entity code. */
  buyer: string;
  /** Selected OECD method. */
  method: TransferPricingMethod;
  /** Cost-plus markup, if the method uses it. */
  markup?: number;
  /** Arm's-length margin on price, if the method uses it. */
  margin?: number;
  /** Functional-analysis summary. */
  description: string;
  /** Statutory basis (e.g. "PT CIRC art.º 63.º"). */
  legalBasis?: string;
  confidence: Confidence;
}

export interface TransferPricingDocumentationInput {
  groupName: string;
  fiscalYear: number;
  functionalCurrency: string;
  /** Cover date / date prepared. */
  documentationDate: string;
  relationships: TransferPricingRelationshipDoc[];
  /**
   * Group-level default markup that applies to relationships not listed above.
   * Kept separate so the master file can disclose it without inventing infinite
   * explicit relationships.
   */
  defaultPolicy?: TransferPricingPolicy;
}

export interface MasterFile {
  documentType: 'master-file';
  groupName: string;
  fiscalYear: number;
  functionalCurrency: string;
  documentationDate: string;
  overview: {
    groupStructure: string;
    businessDescription: string;
    intangibles: string;
    intercompanyFinancialTransactions: string;
  };
  financialData: {
    consolidatedRevenue: null; // to be filled by caller from group statements
    consolidatedProfitBeforeTax: null;
    incomeTaxPaidAccrued: null;
    statedCapital: null;
    accumulatedEarnings: null;
    tangibleAssets: null;
    employees: null;
  };
  transferPricingPolicy: {
    defaultMarkup?: number;
    defaultEndingInventoryFraction?: number;
    relationships: TransferPricingRelationshipDoc[];
  };
  legalBasis: string;
}

export interface LocalFile {
  documentType: 'local-file';
  groupName: string;
  entityCode: string;
  fiscalYear: number;
  functionalCurrency: string;
  documentationDate: string;
  localEntity: {
    managementStructure: string;
    businessDescription: string;
    keyCompetitors: string[];
    materialControlledTransactions: Array<{
      counterpartyCode: string;
      direction: 'inbound' | 'outbound';
      nature: string;
      amountEUR?: number;
    }>;
  };
  functionalAnalysis: {
    functions: string[];
    assets: string[];
    risks: string[];
  };
  economicAnalysis: TransferPricingRelationshipDoc[];
  legalBasis: string;
}

const DEFAULT_LEGAL_BASIS =
  'OECD Transfer Pricing Guidelines for Multinational Enterprises and Administrative Tax Authorities (Chapter II); local implementation (e.g. PT CIRC art.º 63.º, ES LIS art. 18). All confidence tags reflect the current evidence base and must be reviewed before filing.';

function defaultRelationship(seller: string, buyer: string, policy: TransferPricingPolicy): TransferPricingRelationshipDoc {
  const markup = resolveMarkup(policy, seller, buyer);
  return {
    seller,
    buyer,
    method: 'cost-plus',
    markup,
    margin: marginFromMarkup(markup),
    description: `Default group cost-plus policy for ${seller} → ${buyer}.`,
    confidence: 'assumption',
  };
}

/**
 * Build a master file from explicit relationship documentation and the group
 * default policy. The caller can layer in real financial data after the call.
 */
export function buildMasterFile(input: TransferPricingDocumentationInput): MasterFile {
  const relationships = input.relationships.length > 0
    ? input.relationships
    : input.defaultPolicy
      ? [defaultRelationship('*', '*', input.defaultPolicy)]
      : [];

  return {
    documentType: 'master-file',
    groupName: input.groupName,
    fiscalYear: input.fiscalYear,
    functionalCurrency: input.functionalCurrency,
    documentationDate: input.documentationDate,
    overview: {
      groupStructure: `${input.groupName} — multinational group with related-party goods and services flows.`,
      businessDescription: 'Ceramic tableware manufacturing, resale and distribution across Europe and the United States.',
      intangibles: 'Brand, product designs and manufacturing know-how currently held by operating entities; no separately licensed IP in this demo.',
      intercompanyFinancialTransactions: 'Intercompany trade receivables/payables and working-capital funding; no material intra-group financing in the demo scope.',
    },
    financialData: {
      consolidatedRevenue: null,
      consolidatedProfitBeforeTax: null,
      incomeTaxPaidAccrued: null,
      statedCapital: null,
      accumulatedEarnings: null,
      tangibleAssets: null,
      employees: null,
    },
    transferPricingPolicy: {
      defaultMarkup: input.defaultPolicy?.defaultMarkup,
      defaultEndingInventoryFraction: input.defaultPolicy?.defaultEndingInventoryFraction,
      relationships,
    },
    legalBasis: DEFAULT_LEGAL_BASIS,
  };
}

/**
 * Build a local file for one entity, selecting only the relationships that touch
 * that entity. Unknown counterparty relationships from the default policy are
 * expanded into a generic inbound/outbound placeholder.
 */
export function buildLocalFile(
  input: TransferPricingDocumentationInput,
  entityCode: string,
): LocalFile {
  const relevant = input.relationships.filter(
    (r) => r.seller === entityCode || r.buyer === entityCode,
  );

  const transactions: LocalFile['localEntity']['materialControlledTransactions'] = relevant.map((r) => ({
    counterpartyCode: r.seller === entityCode ? r.buyer : r.seller,
    direction: r.seller === entityCode ? 'outbound' : 'inbound',
    nature: r.method === 'cost-plus' ? 'goods / services at cost-plus' : 'goods / services',
    amountEUR: undefined,
  }));

  return {
    documentType: 'local-file',
    groupName: input.groupName,
    entityCode,
    fiscalYear: input.fiscalYear,
    functionalCurrency: input.functionalCurrency,
    documentationDate: input.documentationDate,
    localEntity: {
      managementStructure: `${entityCode} — operating management reports to group executive committee; local statutory accounts prepared under local GAAP.`,
      businessDescription: 'Operating entity within the group. See master file for group-level business description.',
      keyCompetitors: [],
      materialControlledTransactions: transactions,
    },
    functionalAnalysis: {
      functions: ['procurement', 'production / assembly', 'sales and marketing', 'logistics'],
      assets: ['property, plant and equipment', 'inventory', 'working capital'],
      risks: ['market risk', 'inventory risk', 'foreign-exchange risk', 'credit risk'],
    },
    economicAnalysis: relevant,
    legalBasis: DEFAULT_LEGAL_BASIS,
  };
}

/**
 * Convenience wrapper: turn a `TransferPricingPolicy` into a documentation input
 * by describing each explicit override and the default.
 */
export function policyToDocumentationInput(
  policy: TransferPricingPolicy,
  groupName: string,
  fiscalYear: number,
  functionalCurrency: string,
  documentationDate: string,
): TransferPricingDocumentationInput {
  const relationships: TransferPricingRelationshipDoc[] = Object.entries(policy.overrides ?? {}).map(([key, markup]) => {
    const [seller, buyer] = key.split('>');
    return {
      seller,
      buyer,
      method: 'cost-plus',
      markup,
      margin: marginFromMarkup(markup),
      description: `Relationship-specific cost-plus policy for ${seller} → ${buyer}.`,
      confidence: 'assumption',
    };
  });

  return {
    groupName,
    fiscalYear,
    functionalCurrency,
    documentationDate,
    relationships,
    defaultPolicy: policy,
  };
}
