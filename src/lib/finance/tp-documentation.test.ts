// ============================================================
// Transfer-pricing documentation tests (Phase 2)
// ============================================================

import { describe, it, expect } from 'vitest';
import {
  buildLocalFile,
  buildMasterFile,
  policyToDocumentationInput,
  type TransferPricingDocumentationInput,
} from './tp-documentation';
import type { TransferPricingPolicy } from './transfer-pricing';

const policy: TransferPricingPolicy = {
  defaultMarkup: 0.30,
  overrides: { 'MSUB>MERID': 0.30 },
};

const input: TransferPricingDocumentationInput = {
  groupName: 'Meridian Group',
  fiscalYear: 2024,
  functionalCurrency: 'EUR',
  documentationDate: '2026-07-21',
  relationships: [
    {
      seller: 'MSUB',
      buyer: 'MERID',
      method: 'cost-plus',
      markup: 0.30,
      margin: 0.3 / 1.3,
      description: 'Subcontracting and personnel services from MSUB to MERID, 30 % cost-plus (illustrative).',
      legalBasis: 'PT CIRC art.º 63.º; OECD TP Guidelines Ch. II.',
      confidence: 'to-verify',
    },
  ],
  defaultPolicy: policy,
};

describe('buildMasterFile', () => {
  it('produces a master file with the group policy and relationships', () => {
    const master = buildMasterFile(input);
    expect(master.documentType).toBe('master-file');
    expect(master.groupName).toBe('Meridian Group');
    expect(master.fiscalYear).toBe(2024);
    expect(master.transferPricingPolicy.defaultMarkup).toBe(0.30);
    expect(master.transferPricingPolicy.relationships).toHaveLength(1);
    expect(master.transferPricingPolicy.relationships[0].confidence).toBe('to-verify');
    expect(master.legalBasis).toContain('OECD');
  });

  it('fills null financial placeholders for the caller to populate', () => {
    const master = buildMasterFile(input);
    expect(master.financialData.consolidatedRevenue).toBeNull();
    expect(master.financialData.consolidatedProfitBeforeTax).toBeNull();
  });

  it('falls back to a generic relationship when no relationships are supplied but a default policy is given', () => {
    const fallback = buildMasterFile({
      ...input,
      relationships: [],
    });
    expect(fallback.transferPricingPolicy.relationships).toHaveLength(1);
    expect(fallback.transferPricingPolicy.relationships[0].method).toBe('cost-plus');
  });

  it('produces an empty relationship list when neither relationships nor default policy are present', () => {
    const empty = buildMasterFile({
      groupName: 'Empty Group',
      fiscalYear: 2024,
      functionalCurrency: 'EUR',
      documentationDate: '2026-07-21',
      relationships: [],
    });
    expect(empty.transferPricingPolicy.relationships).toHaveLength(0);
  });
});

describe('buildLocalFile', () => {
  it('selects only relationships that touch the requested entity', () => {
    const localMSUB = buildLocalFile(input, 'MSUB');
    expect(localMSUB.documentType).toBe('local-file');
    expect(localMSUB.entityCode).toBe('MSUB');
    expect(localMSUB.economicAnalysis).toHaveLength(1);
    expect(localMSUB.localEntity.materialControlledTransactions[0].direction).toBe('outbound');

    const localMESP = buildLocalFile(input, 'MESP');
    expect(localMESP.economicAnalysis).toHaveLength(0);
  });

  it('sets the correct counterparty and direction for the buyer', () => {
    const localMERID = buildLocalFile(input, 'MERID');
    const tx = localMERID.localEntity.materialControlledTransactions[0];
    expect(tx.counterpartyCode).toBe('MSUB');
    expect(tx.direction).toBe('inbound');
  });
});

describe('policyToDocumentationInput', () => {
  it('converts a TransferPricingPolicy into a documentation input', () => {
    const docInput = policyToDocumentationInput(policy, 'Meridian Group', 2024, 'EUR', '2026-07-21');
    expect(docInput.groupName).toBe('Meridian Group');
    expect(docInput.relationships).toHaveLength(1);
    expect(docInput.relationships[0].seller).toBe('MSUB');
    expect(docInput.relationships[0].buyer).toBe('MERID');
    expect(docInput.relationships[0].markup).toBe(0.30);
  });
});
