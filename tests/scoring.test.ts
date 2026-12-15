import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  calculateFundabilityScore,
  calculateVerdicScore,
  scoreBusinessPath,
  scorePreBusinessPath,
  validateVerdicFormData,
  assignTier,
  FUNDABILITY_TIER_THRESHOLDS,
  resolveTierFromScore,
  getFundabilityScoreBreakdown,
} from '../lib/scoring-logic';
import { runVerdicAudit } from '../src/lib/verdic/orchestrator';

// ===========================================================================

describe('calculateFundabilityScore — Boundary Scores', () => {
  // Baseline tests the !input.entityType → −10 path (scoring.ts line 65)
  it('returns 90 with completely empty input (entityType undefined → −10)', () => {
    expect(calculateFundabilityScore({})).toBe(90);
  });

  it('returns 100 with entityType Partnership and no other inputs', () => {
    expect(calculateFundabilityScore({ entityType: 'Partnership' })).toBe(100);
  });

  // --- FICO transition thresholds ---
  //   >= 740 → +5
  //   700-739 → 0
  //   640-699 → -10
  //   580-639 → -20
  //   < 580  → -40

  it('FICO 850 → +5, clamped to 100', () => {
    expect(calculateFundabilityScore({ entityType: 'Partnership', ficoScore: 850 })).toBe(100);
  });

  it('FICO 740 → +5, clamped to 100', () => {
    expect(calculateFundabilityScore({ entityType: 'Partnership', ficoScore: 740 })).toBe(100);
  });

  it('FICO 739 → no change (700-739 band)', () => {
    expect(calculateFundabilityScore({ entityType: 'Partnership', ficoScore: 739 })).toBe(100);
  });

  it('FICO 700 → no change', () => {
    expect(calculateFundabilityScore({ entityType: 'Partnership', ficoScore: 700 })).toBe(100);
  });

  it('FICO 699 → -10', () => {
    expect(calculateFundabilityScore({ entityType: 'Partnership', ficoScore: 699 })).toBe(90);
  });

  it('FICO 640 → -10 (640-699 band)', () => {
    expect(calculateFundabilityScore({ entityType: 'Partnership', ficoScore: 640 })).toBe(90);
  });

  it('FICO 639 → -20 (580-639 band)', () => {
    expect(calculateFundabilityScore({ entityType: 'Partnership', ficoScore: 639 })).toBe(80);
  });

  it('FICO 580 → -20 (580-639 band)', () => {
    expect(calculateFundabilityScore({ entityType: 'Partnership', ficoScore: 580 })).toBe(80);
  });

  it('FICO 579 → -40 (< 580 band)', () => {
    expect(calculateFundabilityScore({ entityType: 'Partnership', ficoScore: 579 })).toBe(60);
  });

  it('FICO 300 → -40 (clamped to 300, then < 580)', () => {
    expect(calculateFundabilityScore({ entityType: 'Partnership', ficoScore: 300 })).toBe(60);
  });

  it('FICO 900 → +5, clamped to 100', () => {
    expect(calculateFundabilityScore({ entityType: 'Partnership', ficoScore: 900 })).toBe(100);
  });

  it('FICO 200 → -40 (clamped to 300, then < 580)', () => {
    expect(calculateFundabilityScore({ entityType: 'Partnership', ficoScore: 200 })).toBe(60);
  });

  it('FICO NaN → no adjustment', () => {
    expect(calculateFundabilityScore({ entityType: 'Partnership', ficoScore: Number.NaN })).toBe(100);
  });

  // FICO undefined / null / 0 → no FICO adjustment (falsy check)
  it('FICO undefined → no adjustment', () => {
    expect(calculateFundabilityScore({ entityType: 'Partnership', ficoScore: undefined })).toBe(100);
  });

  it('FICO null → no adjustment', () => {
    expect(calculateFundabilityScore({ entityType: 'Partnership', ficoScore: null })).toBe(100);
  });

  it('FICO 0 → no adjustment (falsy)', () => {
    expect(calculateFundabilityScore({ entityType: 'Partnership', ficoScore: 0 })).toBe(100);
  });

  // --- Metro 2 Error penalties ---
  it('metro2ErrorCount 0 → no penalty (falsy)', () => {
    expect(calculateFundabilityScore({ entityType: 'Partnership', metro2ErrorCount: 0 })).toBe(100);
  });

  it('metro2ErrorCount 1 → -10', () => {
    expect(calculateFundabilityScore({ entityType: 'Partnership', metro2ErrorCount: 1 })).toBe(90);
  });

  it('metro2ErrorCount 3 → -30', () => {
    expect(calculateFundabilityScore({ entityType: 'Partnership', metro2ErrorCount: 3 })).toBe(70);
  });

  it('metro2ErrorCount 5 → -50', () => {
    expect(calculateFundabilityScore({ entityType: 'Partnership', metro2ErrorCount: 5 })).toBe(50);
  });

  it('metro2ErrorCount negative → treated as 0 via Math.max', () => {
    expect(calculateFundabilityScore({ entityType: 'Partnership', metro2ErrorCount: -2 })).toBe(100);
  });

  it('metro2ErrorCount null → no penalty', () => {
    expect(calculateFundabilityScore({ entityType: 'Partnership', metro2ErrorCount: null })).toBe(100);
  });

  it('metro2ErrorCount undefined → no penalty', () => {
    expect(calculateFundabilityScore({ entityType: 'Partnership', metro2ErrorCount: undefined })).toBe(100);
  });

  // --- Recent Inquiries ---
  it('recentInquiries null → no adjustment', () => {
    expect(calculateFundabilityScore({ entityType: 'Partnership', recentInquiries: null })).toBe(100);
  });

  it('recentInquiries undefined → no adjustment', () => {
    expect(calculateFundabilityScore({ entityType: 'Partnership', recentInquiries: undefined })).toBe(100);
  });

  it('recentInquiries 0 → no penalty', () => {
    expect(calculateFundabilityScore({ entityType: 'Partnership', recentInquiries: 0 })).toBe(100);
  });

  it('recentInquiries 1 → -5', () => {
    expect(calculateFundabilityScore({ entityType: 'Partnership', recentInquiries: 1 })).toBe(95);
  });

  it('recentInquiries 2 → -5', () => {
    expect(calculateFundabilityScore({ entityType: 'Partnership', recentInquiries: 2 })).toBe(95);
  });

  it('recentInquiries 3 → -10', () => {
    expect(calculateFundabilityScore({ entityType: 'Partnership', recentInquiries: 3 })).toBe(90);
  });

  it('recentInquiries 4 → -10', () => {
    expect(calculateFundabilityScore({ entityType: 'Partnership', recentInquiries: 4 })).toBe(90);
  });

  it('recentInquiries 5 → -20', () => {
    expect(calculateFundabilityScore({ entityType: 'Partnership', recentInquiries: 5 })).toBe(80);
  });

  it('recentInquiries 10 → -20', () => {
    expect(calculateFundabilityScore({ entityType: 'Partnership', recentInquiries: 10 })).toBe(80);
  });

  it('recentInquiries negative → treated as 0 via Math.max', () => {
    expect(calculateFundabilityScore({ entityType: 'Partnership', recentInquiries: -1 })).toBe(100);
  });

  // --- Monthly Revenue ---
  it('monthlyRevenue undefined → no adjustment', () => {
    expect(calculateFundabilityScore({ entityType: 'Partnership', monthlyRevenue: undefined })).toBe(100);
  });

  it('monthlyRevenue null → no adjustment', () => {
    expect(calculateFundabilityScore({ entityType: 'Partnership', monthlyRevenue: null })).toBe(100);
  });

  it('monthlyRevenue 0 → no adjustment (falsy)', () => {
    expect(calculateFundabilityScore({ entityType: 'Partnership', monthlyRevenue: 0 })).toBe(100);
  });

  it('monthlyRevenue 9999 → no adjustment', () => {
    expect(calculateFundabilityScore({ entityType: 'Partnership', monthlyRevenue: 9999 })).toBe(100);
  });

  it('monthlyRevenue 10000 → +5, clamped to 100', () => {
    expect(calculateFundabilityScore({ entityType: 'Partnership', monthlyRevenue: 10000 })).toBe(100);
  });

  it('monthlyRevenue 49999 → +5, clamped to 100', () => {
    expect(calculateFundabilityScore({ entityType: 'Partnership', monthlyRevenue: 49999 })).toBe(100);
  });

  it('monthlyRevenue 50000 → +10, clamped to 100', () => {
    expect(calculateFundabilityScore({ entityType: 'Partnership', monthlyRevenue: 50000 })).toBe(100);
  });

  it('monthlyRevenue 100000 → +10, clamped to 100', () => {
    expect(calculateFundabilityScore({ entityType: 'Partnership', monthlyRevenue: 100000 })).toBe(100);
  });

  // --- Time in Business ---
  it('timeInBusiness undefined → no adjustment', () => {
    expect(calculateFundabilityScore({ entityType: 'Partnership', timeInBusiness: undefined })).toBe(100);
  });

  it('timeInBusiness null → no adjustment', () => {
    expect(calculateFundabilityScore({ entityType: 'Partnership', timeInBusiness: null })).toBe(100);
  });

  it('timeInBusiness 0 → no adjustment (falsy)', () => {
    expect(calculateFundabilityScore({ entityType: 'Partnership', timeInBusiness: 0 })).toBe(100);
  });

  it('timeInBusiness 11 → no adjustment', () => {
    expect(calculateFundabilityScore({ entityType: 'Partnership', timeInBusiness: 11 })).toBe(100);
  });

  it('timeInBusiness 12 → +5, clamped to 100', () => {
    expect(calculateFundabilityScore({ entityType: 'Partnership', timeInBusiness: 12 })).toBe(100);
  });

  it('timeInBusiness 23 → +5, clamped to 100', () => {
    expect(calculateFundabilityScore({ entityType: 'Partnership', timeInBusiness: 23 })).toBe(100);
  });

  it('timeInBusiness 24 → +10, clamped to 100', () => {
    expect(calculateFundabilityScore({ entityType: 'Partnership', timeInBusiness: 24 })).toBe(100);
  });

  it('timeInBusiness 60 → +10, clamped to 100', () => {
    expect(calculateFundabilityScore({ entityType: 'Partnership', timeInBusiness: 60 })).toBe(100);
  });

  // --- Entity Type ---
  it('entityType LLC → +5, clamped to 100', () => {
    expect(calculateFundabilityScore({ entityType: 'LLC' })).toBe(100);
  });

  it('entityType Corporation → +5, clamped to 100', () => {
    expect(calculateFundabilityScore({ entityType: 'Corporation' })).toBe(100);
  });

  it('entityType Private Trust → +10, clamped to 100', () => {
    expect(calculateFundabilityScore({ entityType: 'Private Trust' })).toBe(100);
  });

  it('entityType Sole Prop → -10', () => {
    expect(calculateFundabilityScore({ entityType: 'Sole Prop' })).toBe(90);
  });

  it('entityType Sole Proprietor → -10', () => {
    expect(calculateFundabilityScore({ entityType: 'Sole Proprietor' })).toBe(90);
  });

  it('entityType No Entity → -10', () => {
    expect(calculateFundabilityScore({ entityType: 'No Entity' })).toBe(90);
  });

  it('entityType Partnership → no adjustment (unhandled)', () => {
    expect(calculateFundabilityScore({ entityType: 'Partnership' })).toBe(100);
  });

  it('entityType undefined → -10', () => {
    expect(calculateFundabilityScore({ entityType: undefined })).toBe(90);
  });

  it('entityType null → -10', () => {
    expect(calculateFundabilityScore({ entityType: null })).toBe(90);
  });

  it('entityType empty string → -10 (falsy)', () => {
    expect(calculateFundabilityScore({ entityType: '' })).toBe(90);
  });

  // --- Clamp: score cannot exceed 100 or go below 0 ---
  it('extreme negative inputs clamp to 0', () => {
    const input = {
      ficoScore: 300,            // -10
      metro2ErrorCount: 20,      // -200
      recentInquiries: 10,       // -20
      entityType: 'Sole Prop',   // -10
    };
    expect(calculateFundabilityScore(input)).toBe(0);
  });

  it('extreme positive inputs clamp to 100', () => {
    const input = {
      ficoScore: 850,            // +5
      monthlyRevenue: 100000,    // +10
      timeInBusiness: 60,        // +10
      entityType: 'Private Trust', // +10
    };
    // 100 + 5 + 10 + 10 + 10 = 135 → clamped to 100
    expect(calculateFundabilityScore(input)).toBe(100);
  });

  // --- Composite: all factors together ---
  it('all favorable factors sum correctly (clamped to 100)', () => {
    const input = {
      ficoScore: 740,
      metro2ErrorCount: 0,
      recentInquiries: 0,
      monthlyRevenue: 50000,
      timeInBusiness: 24,
      entityType: 'Private Trust',
    };
    // 100 + 5 (FICO) + 0 (no errors) + 0 (no inquiries) + 10 (revenue) + 10 (time) + 10 (trust) = 145 → clamped 100
    expect(calculateFundabilityScore(input)).toBe(100);
  });

  it('all unfavorable factors sum correctly', () => {
    const input = {
      ficoScore: 500,
      metro2ErrorCount: 5,
      recentInquiries: 10,
      entityType: 'Sole Prop',
    };
    // 100 - 40 (FICO < 580) - 50 (errors) - 20 (inquiries) - 10 (sole prop) = -20 → clamped to 0
    expect(calculateFundabilityScore(input)).toBe(0);
  });
});


describe('calculateVerdicScore — Business Path', () => {
  // Base has net −42 from non-zero fields, giving a baseline of 58.
  // Each test below overrides exactly one field; expected values include
  // the full base contribution (clamped to [0, 100]).
  const baseBusiness = {
    path: 'business' as const,
    fullName: 'Test User',
    email: 'test@example.com',
    phone: '555-0000',
    businessName: 'Test Biz',
    businessType: 'not-formed',
    industry: 'tech',
    revenueRange: 'pre-revenue',
    monthlyRevenue: '5k-15k',
    businessGoal: 'growth',
    referralSource: 'web',
    creditScoreRange: '750+',
    hasMetro2Errors: 'no',
    hardInquiries: '0',
    hasCollections: 'no',
    hasBankruptcy: 'no',
    isAuthorizedUser: 'no',
    oldestAccountAge: '3-7',
    creditUtilization: '10-30',
    businessAge: '1-2',
    hasBusinessBank: 'no',
    hasEIN: 'no',
    existingBusinessCredit: 'none',
    deniedFunding: 'no',
    hasDUNS: 'no',
    addressType: 'home',
    hasOpenBusinessLoans: 'no',
    hasFiledBusinessTaxes: 'no',
    capitalTarget: '100k',
    fundingTimeline: '6mo',
    biggestObstacle: 'none',
    workedWithCompanyBefore: 'no',
  };

  it('returns 100 for a fully prime business profile', () => {
    const prime = { ...baseBusiness };
    prime.creditScoreRange = '750+';
    prime.hasMetro2Errors = 'no';
    prime.hardInquiries = '0';
    prime.hasCollections = 'no';
    prime.hasBankruptcy = 'no';
    prime.isAuthorizedUser = 'yes';
    prime.oldestAccountAge = '10+';
    prime.creditUtilization = 'under-10';
    prime.businessType = 's-corp';
    prime.businessAge = '5+';
    prime.revenueRange = '1m+';
    prime.monthlyRevenue = '50k+';
    prime.hasBusinessBank = 'yes';
    prime.hasEIN = 'yes';
    prime.hasDUNS = 'yes';
    prime.addressType = 'commercial';
    prime.hasFiledBusinessTaxes = 'yes';
    prime.existingBusinessCredit = 'multiple';
    prime.deniedFunding = 'no';
    const result = scoreBusinessPath(prime);
    expect(result.score).toBeGreaterThanOrEqual(80);
    expect(result.tier).toBe('A');
    expect(result.route).toBe('ready');
  });

  it('drops to Tier C for severe credit issues', () => {
    const bad = { ...baseBusiness };
    bad.creditScoreRange = 'below-600';
    bad.hasMetro2Errors = 'yes';
    bad.hardInquiries = '10+';
    bad.hasCollections = 'yes';
    bad.hasBankruptcy = 'yes';
    const result = scoreBusinessPath(bad);
    expect(result.score).toBeLessThanOrEqual(60);
    expect(result.tier).toBe('C');
    expect(result.route).toBe('repair');
  });

  // --- Credit score range boundaries ---
  // Base has '750+' (0). Override to test each band.
  // Base score = 58. Expected = clamp(58 + delta_from_override, 0, 100).
  it('creditScoreRange 750+ → no deduction', () => {
    const input = { ...baseBusiness, creditScoreRange: '750+' };
    expect(scoreBusinessPath(input).score).toBe(58);
  });

  it('creditScoreRange 700-749 → -5', () => {
    const input = { ...baseBusiness, creditScoreRange: '700-749' };
    expect(scoreBusinessPath(input).score).toBe(53);
  });

  it('creditScoreRange 650-699 → -15', () => {
    const input = { ...baseBusiness, creditScoreRange: '650-699' };
    expect(scoreBusinessPath(input).score).toBe(43);
  });

  it('creditScoreRange 600-649 → -25', () => {
    const input = { ...baseBusiness, creditScoreRange: '600-649' };
    expect(scoreBusinessPath(input).score).toBe(33);
  });

  it('creditScoreRange below-600 → -40', () => {
    const input = { ...baseBusiness, creditScoreRange: 'below-600' };
    expect(scoreBusinessPath(input).score).toBe(18);
  });

  it('creditScoreRange not-sure → -20', () => {
    const input = { ...baseBusiness, creditScoreRange: 'not-sure' };
    expect(scoreBusinessPath(input).score).toBe(38);
  });

  // --- Metro 2 Errors ---
  it('hasMetro2Errors yes → -12', () => {
    const input = { ...baseBusiness, hasMetro2Errors: 'yes' };
    expect(scoreBusinessPath(input).score).toBe(46);
  });

  it('hasMetro2Errors not-sure → -6', () => {
    const input = { ...baseBusiness, hasMetro2Errors: 'not-sure' };
    expect(scoreBusinessPath(input).score).toBe(52);
  });

  // --- Hard Inquiries ---
  it('hardInquiries 0 → no deduction', () => {
    const input = { ...baseBusiness, hardInquiries: '0' };
    expect(scoreBusinessPath(input).score).toBe(58);
  });

  it('hardInquiries 1-2 → -4', () => {
    const input = { ...baseBusiness, hardInquiries: '1-2' };
    expect(scoreBusinessPath(input).score).toBe(54);
  });

  it('hardInquiries 3-5 → -10', () => {
    const input = { ...baseBusiness, hardInquiries: '3-5' };
    expect(scoreBusinessPath(input).score).toBe(48);
  });

  it('hardInquiries 6-10 → -18', () => {
    const input = { ...baseBusiness, hardInquiries: '6-10' };
    expect(scoreBusinessPath(input).score).toBe(40);
  });

  it('hardInquiries 10+ → -25', () => {
    const input = { ...baseBusiness, hardInquiries: '10+' };
    expect(scoreBusinessPath(input).score).toBe(33);
  });

  // --- Bankruptcy ---
  it('hasBankruptcy yes → -20', () => {
    const input = { ...baseBusiness, hasBankruptcy: 'yes' };
    expect(scoreBusinessPath(input).score).toBe(38);
  });

  it('hasBankruptcy no → no deduction', () => {
    const input = { ...baseBusiness, hasBankruptcy: 'no' };
    expect(scoreBusinessPath(input).score).toBe(58);
  });

  // --- Collections ---
  it('hasCollections yes → -15', () => {
    const input = { ...baseBusiness, hasCollections: 'yes' };
    expect(scoreBusinessPath(input).score).toBe(43);
  });

  // --- Credit Utilization (business path) ---
  it('creditUtilization under-10 → +2', () => {
    const input = { ...baseBusiness, creditUtilization: 'under-10' };
    expect(scoreBusinessPath(input).score).toBe(60);
  });

  it('creditUtilization 10-30 → no change', () => {
    const input = { ...baseBusiness, creditUtilization: '10-30' };
    expect(scoreBusinessPath(input).score).toBe(58);
  });

  it('creditUtilization 30-50 → -4', () => {
    const input = { ...baseBusiness, creditUtilization: '30-50' };
    expect(scoreBusinessPath(input).score).toBe(54);
  });

  it('creditUtilization 50-75 → -8', () => {
    const input = { ...baseBusiness, creditUtilization: '50-75' };
    expect(scoreBusinessPath(input).score).toBe(50);
  });

  it('creditUtilization over-75 → -8', () => {
    const input = { ...baseBusiness, creditUtilization: 'over-75' };
    expect(scoreBusinessPath(input).score).toBe(50);
  });

  it('creditUtilization not-sure → -3', () => {
    const input = { ...baseBusiness, creditUtilization: 'not-sure' };
    expect(scoreBusinessPath(input).score).toBe(55);
  });

  // --- Business type ---
  // Base has 'not-formed' (−8). Override changes the contribution.
  it('businessType llc → +3', () => {
    const input = { ...baseBusiness, businessType: 'llc' };
    expect(scoreBusinessPath(input).score).toBe(69);
  });

  it('businessType s-corp → +5', () => {
    const input = { ...baseBusiness, businessType: 's-corp' };
    expect(scoreBusinessPath(input).score).toBe(71);
  });

  it('businessType c-corp → +5', () => {
    const input = { ...baseBusiness, businessType: 'c-corp' };
    expect(scoreBusinessPath(input).score).toBe(71);
  });

  it('businessType sole-proprietorship → -3', () => {
    const input = { ...baseBusiness, businessType: 'sole-proprietorship' };
    expect(scoreBusinessPath(input).score).toBe(63);
  });

  it('businessType not-formed → -8', () => {
    const input = { ...baseBusiness, businessType: 'not-formed' };
    expect(scoreBusinessPath(input).score).toBe(58);
  });

  // --- Clamp: business path ---
  it('business path clamps to 0 on extreme negative', () => {
    const input = { ...baseBusiness };
    input.creditScoreRange = 'below-600';
    input.hasMetro2Errors = 'yes';
    input.hardInquiries = '10+';
    input.hasCollections = 'yes';
    input.hasBankruptcy = 'yes';
    input.creditUtilization = 'over-75';
    input.businessType = 'not-formed';
    input.businessAge = 'not-started';
    input.revenueRange = 'pre-revenue';
    input.monthlyRevenue = 'inconsistent';
    input.hasBusinessBank = 'no';
    input.hasEIN = 'no';
    input.hasDUNS = 'no';
    input.addressType = 'home';
    input.hasFiledBusinessTaxes = 'no';
    input.existingBusinessCredit = 'none';
    input.deniedFunding = 'yes';
    expect(scoreBusinessPath(input).score).toBe(0);
  });

  it('business path clamps to 100 on extreme positive', () => {
    const input = { ...baseBusiness };
    input.creditScoreRange = '750+';
    input.isAuthorizedUser = 'yes';
    input.oldestAccountAge = '10+';
    input.creditUtilization = 'under-10';
    input.businessType = 's-corp';
    input.businessAge = '5+';
    input.revenueRange = '1m+';
    input.monthlyRevenue = '50k+';
    input.hasBusinessBank = 'yes';
    input.hasEIN = 'yes';
    input.hasDUNS = 'yes';
    input.addressType = 'commercial';
    input.hasFiledBusinessTaxes = 'yes';
    input.existingBusinessCredit = 'multiple';
    expect(scoreBusinessPath(input).score).toBe(100);
  });
});

describe('calculateVerdicScore — Pre-Business Path', () => {
  // Base has net −14 from non-zero fields, giving a baseline of 71.
  // Each test below overrides exactly one field; expected values include
  // the full base contribution (clamped to [0, 100]).
  const basePre = {
    path: 'pre-business' as const,
    fullName: 'Test User',
    email: 'test@example.com',
    phone: '555-0000',
    buildingToward: 'startup',
    referralSource: 'web',
    creditScoreRange: '750+',
    hasMetro2Errors: 'no',
    hardInquiries: '0',
    hasCollections: 'no',
    hasBankruptcy: 'no',
    oldestAccountAge: '3-7',
    creditUtilization: '10-30',
    isAuthorizedUser: 'no',
    hasEIN: 'no',
    hasBusinessBank: 'no',
    hasBusinessName: 'yes',
    capitalTarget: '50k',
    biggestObstacle: 'none',
  };

  it('base pre-business profile scores 71', () => {
    expect(scorePreBusinessPath(basePre).score).toBe(71);
  });

  it('pre-business 750+ credit → no deduction from baseline', () => {
    const input = { ...basePre, creditScoreRange: '750+' };
    expect(scorePreBusinessPath(input).score).toBe(71);
  });

  it('pre-business below-600 credit → -40', () => {
    const input = { ...basePre, creditScoreRange: 'below-600' };
    expect(scorePreBusinessPath(input).score).toBe(31);
  });

  it('pre-business EIN whats-that → -8', () => {
    // Base has 'no' (−8). Override to 'whats-that' (−8). Delta = 0.
    const input = { ...basePre, hasEIN: 'whats-that' };
    expect(scorePreBusinessPath(input).score).toBe(71);
  });

  it('pre-business no EIN → -8', () => {
    // Base has 'no' (−8). Same. Delta = 0.
    const input = { ...basePre, hasEIN: 'no' };
    expect(scorePreBusinessPath(input).score).toBe(71);
  });

  it('pre-business yes EIN → +4', () => {
    // Override from 'no' (−8) to 'yes' (+4). Delta = +4 − (−8) = +12.
    const input = { ...basePre, hasEIN: 'yes' };
    expect(scorePreBusinessPath(input).score).toBe(83);
  });

  it('pre-business no business bank → -6', () => {
    // Base has 'no' (−6). Same. Delta = 0.
    const input = { ...basePre, hasBusinessBank: 'no' };
    expect(scorePreBusinessPath(input).score).toBe(71);
  });

  it('pre-business yes business bank → +3', () => {
    // Override from 'no' (−6) to 'yes' (+3). Delta = +3 − (−6) = +9.
    const input = { ...basePre, hasBusinessBank: 'yes' };
    expect(scorePreBusinessPath(input).score).toBe(80);
  });

  it('pre-business no business name → -2', () => {
    // Override from 'yes' (0) to 'no' (−2). Delta = −2.
    const input = { ...basePre, hasBusinessName: 'no' };
    expect(scorePreBusinessPath(input).score).toBe(69);
  });

  it('Tier A threshold: score >= 80', () => {
    // Adjust multiple fields to push score above 80.
    const input = { ...basePre, hasEIN: 'yes', hasBusinessBank: 'yes', creditScoreRange: '750+' };
    const result = scorePreBusinessPath(input);
    expect(result.score).toBeGreaterThanOrEqual(80);
    expect(result.tier).toBe('A');
    expect(result.route).toBe('ready');
  });

  it('Tier C threshold: score < 55 → prelaunch route', () => {
    const input = { ...basePre, creditScoreRange: 'below-600', hasEIN: 'no', hasBusinessBank: 'no' };
    const result = scorePreBusinessPath(input);
    expect(result.score).toBeLessThan(55);
    expect(result.tier).toBe('C');
    expect(result.route).toBe('prelaunch');
  });

  it('pre-business path clamps to 0', () => {
    const input = { ...basePre, creditScoreRange: 'below-600', hasEIN: 'no', hasBusinessBank: 'no' };
    input.hasMetro2Errors = 'yes';
    input.hardInquiries = '10+';
    input.hasCollections = 'yes';
    input.hasBankruptcy = 'yes';
    input.creditUtilization = 'over-75';
    expect(scorePreBusinessPath(input).score).toBe(0);
  });
});

describe('calculateVerdicScore — Dispatcher', () => {
  it('dispatches business path when path is business', () => {
    const input = { path: 'business' as const, fullName: '', email: '', phone: '', businessName: '', businessType: 'llc', industry: '', revenueRange: '', monthlyRevenue: '', businessGoal: '', referralSource: '', creditScoreRange: '750+', hasMetro2Errors: 'no', hardInquiries: '0', hasCollections: 'no', hasBankruptcy: 'no', isAuthorizedUser: 'no', oldestAccountAge: '3-7', creditUtilization: '10-30', businessAge: '1-2', hasBusinessBank: 'yes', hasEIN: 'yes', existingBusinessCredit: 'none', deniedFunding: 'no', hasDUNS: 'yes', addressType: 'commercial', hasOpenBusinessLoans: 'no', hasFiledBusinessTaxes: 'yes', capitalTarget: '', fundingTimeline: '', biggestObstacle: '', workedWithCompanyBefore: '' };
    const result = calculateVerdicScore(input);
    expect(result.path).toBe('business');
  });

  it('dispatches pre-business path when path is pre-business', () => {
    const input = { path: 'pre-business' as const, fullName: '', email: '', phone: '', buildingToward: '', referralSource: '', creditScoreRange: '750+', hasMetro2Errors: 'no', hardInquiries: '0', hasCollections: 'no', hasBankruptcy: 'no', oldestAccountAge: '3-7', creditUtilization: '10-30', isAuthorizedUser: 'no', hasEIN: 'yes', hasBusinessBank: 'yes', hasBusinessName: 'yes', capitalTarget: '', biggestObstacle: '' };
    const result = calculateVerdicScore(input);
    expect(result.path).toBe('pre-business');
  });
});

describe('assignTier — Intake Route', () => {
  // assignTier returns: 'A' | 'B' | 'C' | 'CHECK_MANUALLY'
  // Logic:
  //   1. bankruptcy === 'yes' OR recentLates === 'yes' → 'C'
  //   2. fico === null OR utilization === null OR bankruptcy === 'unknown' OR recentLates === 'unknown' → 'CHECK_MANUALLY'
  //   3. fico >= 680 AND utilization <= 50 → 'A'
  //   4. else → 'B'

  const basePayload = {
    leadName: 'Test',
    ficoBand: '720',
    utilizationBand: '0-30',
    bankruptcy: 'no',
    recentLates: 'no',
    source: 'website',
  };

  it('returns A when fico >= 680 and utilization <= 50', () => {
    expect(assignTier(basePayload)).toBe('A');
  });

  it('returns A at exact boundary fico 680 and utilization 50', () => {
    expect(assignTier({ ...basePayload, ficoBand: '680', utilizationBand: '31-50' })).toBe('A');
  });

  it('returns B when fico >= 680 but utilization > 50', () => {
    expect(assignTier({ ...basePayload, utilizationBand: '51-80' })).toBe('B');
  });

  it('returns B when fico < 680 and utilization <= 50', () => {
    expect(assignTier({ ...basePayload, ficoBand: '620' })).toBe('B');
  });

  it('returns B when fico < 680 and utilization > 50', () => {
    expect(assignTier({ ...basePayload, ficoBand: '620', utilizationBand: '51-80' })).toBe('B');
  });

  it('returns C when bankruptcy is yes (overrides everything)', () => {
    expect(assignTier({ ...basePayload, bankruptcy: 'yes' })).toBe('C');
  });

  it('returns C when recentLates is yes (overrides everything)', () => {
    expect(assignTier({ ...basePayload, recentLates: 'yes' })).toBe('C');
  });

  it('returns C when both bankruptcy and recentLates are yes', () => {
    expect(assignTier({ ...basePayload, bankruptcy: 'yes', recentLates: 'yes' })).toBe('C');
  });

  it('returns CHECK_MANUALLY when ficoBand is null/missing', () => {
    expect(assignTier({ ...basePayload, ficoBand: undefined })).toBe('CHECK_MANUALLY');
  });

  it('returns CHECK_MANUALLY when ficoBand is empty string', () => {
    expect(assignTier({ ...basePayload, ficoBand: '' })).toBe('CHECK_MANUALLY');
  });

  it('returns CHECK_MANUALLY when ficoBand is unrecognized', () => {
    expect(assignTier({ ...basePayload, ficoBand: '500' })).toBe('CHECK_MANUALLY');
  });

  it('returns CHECK_MANUALLY when utilizationBand is null/missing', () => {
    expect(assignTier({ ...basePayload, utilizationBand: undefined })).toBe('CHECK_MANUALLY');
  });

  it('returns CHECK_MANUALLY when utilizationBand is empty string', () => {
    expect(assignTier({ ...basePayload, utilizationBand: '' })).toBe('CHECK_MANUALLY');
  });

  it('returns CHECK_MANUALLY when utilizationBand is unrecognized', () => {
    expect(assignTier({ ...basePayload, utilizationBand: 'unknown-band' })).toBe('CHECK_MANUALLY');
  });

  it('returns CHECK_MANUALLY when bankruptcy is unknown', () => {
    expect(assignTier({ ...basePayload, bankruptcy: 'maybe' })).toBe('CHECK_MANUALLY');
  });

  it('returns CHECK_MANUALLY when recentLates is unknown', () => {
    expect(assignTier({ ...basePayload, recentLates: 'maybe' })).toBe('CHECK_MANUALLY');
  });

  it('returns A when bankruptcy is no and recentLates is no (explicit)', () => {
    expect(assignTier({ ...basePayload, bankruptcy: 'no', recentLates: 'no' })).toBe('A');
  });

  it('normalizeYesNo handles y/Y/true as yes', () => {
    expect(assignTier({ ...basePayload, bankruptcy: 'Y' })).toBe('C');
  });

  it('normalizeYesNo handles n/N/false as no', () => {
    expect(assignTier({ ...basePayload, bankruptcy: 'N', recentLates: 'false' })).toBe('A');
  });

  it('parseFicoBand recognizes 720', () => {
    // parseFicoBand is a pure function we inlined; test its behavior via assignTier
    expect(assignTier({ ...basePayload, ficoBand: 'My FICO is 720' })).toBe('A');
  });

  it('parseFicoBand recognizes 680', () => {
    expect(assignTier({ ...basePayload, ficoBand: 'Score 680' })).toBe('A');
  });

  it('parseFicoBand recognizes 620', () => {
    expect(assignTier({ ...basePayload, ficoBand: '620 fico' })).toBe('B');
  });

  it('parseFicoBand recognizes under 620 / <620 as 0', () => {
    expect(assignTier({ ...basePayload, ficoBand: 'under 620' })).toBe('B'); // fico=0, util=30 → 0 >= 680? no → B
  });

  it('parseUtilizationBand recognizes maxed as 100', () => {
    expect(assignTier({ ...basePayload, utilizationBand: 'maxed out' })).toBe('B'); // fico=720, util=100 → 720>=680 but 100>50 → B
  });

  it('parseUtilizationBand recognizes 0-30 as 30', () => {
    expect(assignTier({ ...basePayload, utilizationBand: '0-30' })).toBe('A');
  });

  it('parseUtilizationBand recognizes 31-50 as 50', () => {
    expect(assignTier({ ...basePayload, utilizationBand: '31-50' })).toBe('A');
  });

  it('parseUtilizationBand recognizes 51-80 as 80', () => {
    expect(assignTier({ ...basePayload, utilizationBand: '51-80' })).toBe('B');
  });

  it('resilience: completely empty payload → CHECK_MANUALLY', () => {
    expect(assignTier({})).toBe('CHECK_MANUALLY');
  });

  it('resilience: all fields present and clean → A', () => {
    expect(assignTier({
      leadName: 'Test',
      ficoBand: '720',
      utilizationBand: '0-30',
      bankruptcy: 'no',
      recentLates: 'no',
    })).toBe('A');
  });

  it('resilience: bankruptcy yes + good FICO + good util → still C', () => {
    expect(assignTier({
      ficoBand: '720',
      utilizationBand: '0-30',
      bankruptcy: 'yes',
      recentLates: 'no',
    })).toBe('C');
  });

  it('resilience: bankruptcy no + recentLates yes + good FICO + good util → still C', () => {
    expect(assignTier({
      ficoBand: '720',
      utilizationBand: '0-30',
      bankruptcy: 'no',
      recentLates: 'yes',
    })).toBe('C');
  });

  it('resilience: null bankruptcy (falsy) → unknown → CHECK_MANUALLY', () => {
    expect(assignTier({
      ficoBand: '720',
      utilizationBand: '0-30',
      bankruptcy: null as unknown as string,
      recentLates: 'no',
    })).toBe('CHECK_MANUALLY');
  });

  it('resilience: null recentLates (falsy) → unknown → CHECK_MANUALLY', () => {
    expect(assignTier({
      ficoBand: '720',
      utilizationBand: '0-30',
      bankruptcy: 'no',
      recentLates: null as unknown as string,
    })).toBe('CHECK_MANUALLY');
  });

  it('resilience: whitespace in inputs is trimmed', () => {
    expect(assignTier({
      ficoBand: '  720  ',
      utilizationBand: '  0-30  ',
      bankruptcy: '  No  ',
      recentLates: '  No  ',
    })).toBe('A');
  });

  it('resilience: case-insensitive yes/no', () => {
    expect(assignTier({
      ficoBand: '720',
      utilizationBand: '0-30',
      bankruptcy: 'YES',
      recentLates: 'NO',
    })).toBe('C');
  });
});

describe('Cross-module integration: scoring + tier consistency', () => {
  // verify that calculateFundabilityScore tier thresholds match processIntake's tier mapping
  // processIntake uses: >= 80 → A, >= 65 → B, else C

  it('Fundability score 80 → Tier A', async () => {
    const score = calculateFundabilityScore({ ficoScore: 740 });
    expect(score).toBeGreaterThanOrEqual(80);
  });

  it('Fundability score 65-79 → Tier B band', async () => {
    const primeWithOneError = { entityType: 'Partnership', ficoScore: 699, metro2ErrorCount: 2 }; // 100 - 10 - 20 = 70 → B
    expect(calculateFundabilityScore(primeWithOneError)).toBe(70);

    const lowScore = { ficoScore: 699, metro2ErrorCount: 3 }; // 100 - 10 - 30 - 10 = 50 → C
    expect(calculateFundabilityScore(lowScore)).toBeLessThan(65);
  });
});

describe('Verdic input validation & conservative fallbacks', () => {
  const validBusinessPayload = {
    path: 'business' as const,
    fullName: '  Jane Founder  ',
    email: '  JANE@Company.COM ',
    phone: '555-0100',
    businessName: '  Acme Holdings LLC ',
    businessType: 'llc',
    industry: 'SaaS',
    revenueRange: '150k-500k',
    monthlyRevenue: '15k-50k',
    businessGoal: 'working-capital',
    referralSource: 'google',
    creditScoreRange: '700-749',
    hasMetro2Errors: 'no',
    hardInquiries: '1-2',
    hasCollections: 'no',
    hasBankruptcy: 'no',
    isAuthorizedUser: 'yes',
    oldestAccountAge: '3-7',
    creditUtilization: '10-30',
    businessAge: '1-2',
    hasBusinessBank: 'yes',
    hasEIN: 'yes',
    existingBusinessCredit: '1-2',
    deniedFunding: 'no',
    hasDUNS: 'yes',
    addressType: 'commercial',
    hasOpenBusinessLoans: 'no',
    hasFiledBusinessTaxes: 'not-applicable',
    capitalTarget: '75k-150k',
    fundingTimeline: '30-60',
    biggestObstacle: '',
    workedWithCompanyBefore: 'no',
  };

  it('normalizes valid business intake payload and marks not-applicable taxes as pending', () => {
    const validation = validateVerdicFormData(validBusinessPayload);
    expect(validation.ok).toBe(true);
    if (!validation.ok) return;

    expect(validation.data.email).toBe('jane@company.com');
    expect(validation.data.fullName).toBe('Jane Founder');
    expect(validation.data.path === 'business' && validation.data.businessName).toBe('Acme Holdings LLC');

    const result = calculateVerdicScore(validation.data);
    const taxesItem = result.complianceItems?.find((i) => i.id === 'taxes');
    expect(taxesItem?.status).toBe('pending');
  });

  it('rejects all-blank or tampered payloads before scoring', () => {
    const blank = validateVerdicFormData({
      path: 'business',
      fullName: 'Test',
      email: 'test@example.com',
      businessName: 'Test Biz',
    });
    expect(blank.ok).toBe(false);

    const badPath = validateVerdicFormData({ ...validBusinessPayload, path: 'admin' });
    expect(badPath.ok).toBe(false);

    const badEmail = validateVerdicFormData({ ...validBusinessPayload, email: 'not-an-email' });
    expect(badEmail.ok).toBe(false);

    const badEnum = validateVerdicFormData({ ...validBusinessPayload, creditScoreRange: '999+' });
    expect(badEnum.ok).toBe(false);
  });

  it('applies conservative penalties if pure sync scorers receive empty strings directly', () => {
    const allBlank = {
      path: 'business' as const,
      fullName: '',
      email: '',
      phone: '',
      businessName: '',
      businessType: '',
      industry: '',
      revenueRange: '',
      monthlyRevenue: '',
      businessGoal: '',
      referralSource: '',
      creditScoreRange: '',
      hasMetro2Errors: '',
      hardInquiries: '',
      hasCollections: '',
      hasBankruptcy: '',
      isAuthorizedUser: '',
      oldestAccountAge: '',
      creditUtilization: '',
      businessAge: '',
      hasBusinessBank: '',
      hasEIN: '',
      existingBusinessCredit: '',
      deniedFunding: '',
      hasDUNS: '',
      addressType: '',
      hasOpenBusinessLoans: '',
      hasFiledBusinessTaxes: '',
      capitalTarget: '',
      fundingTimeline: '',
      biggestObstacle: '',
      workedWithCompanyBefore: '',
    };
    const result = scoreBusinessPath(allBlank);
    expect(result.score).toBeLessThan(65);
    expect(result.tier).toBe('C');
    expect(result.route).toBe('repair');

    const blankPre = {
      path: 'pre-business' as const,
      fullName: '',
      email: '',
      phone: '',
      buildingToward: '',
      referralSource: '',
      creditScoreRange: '',
      hasMetro2Errors: '',
      hardInquiries: '',
      hasCollections: '',
      hasBankruptcy: '',
      oldestAccountAge: '',
      creditUtilization: '',
      isAuthorizedUser: '',
      hasEIN: '',
      hasBusinessBank: '',
      hasBusinessName: '',
      capitalTarget: '',
      biggestObstacle: '',
    };
    const preResult = scorePreBusinessPath(blankPre);
    expect(preResult.score).toBeLessThan(55);
    expect(preResult.tier).toBe('C');
    expect(preResult.route).toBe('prelaunch');
  });
});

describe('Server action & AI orchestrator integration', () => {
  interface StoredLead {
    id: string;
    path: string;
    ownerName: string;
    email: string;
    phone: string | null;
    businessName: string;
    fundabilityScore: number;
    tier: string;
    hasMetro2Errors: boolean;
    rawInput: unknown;
    status: string;
    source: string;
    paymentStatus: string | null;
    createdAt: Date;
    updatedAt: Date;
  }

  let storedLeads: StoredLead[];
  let sendAssessmentEmailMock: ReturnType<typeof vi.fn>;
  let sendAdminAlertMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.resetModules();
    storedLeads = [];
    sendAssessmentEmailMock = vi.fn().mockResolvedValue({ success: true });
    sendAdminAlertMock = vi.fn().mockResolvedValue({ success: true });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  async function loadVerdicAction() {
    let seq = 1;
    vi.doMock('@/lib/scoring-logic', async () => await import('../lib/scoring-logic'));
    vi.doMock('@/lib/prisma', () => ({
      getPrismaClient: () => ({
        lead: {
          findFirst: async ({ where }: { where: Record<string, unknown> }) => {
            const emailCond = where.email as { equals?: string } | undefined;
            const targetEmail = emailCond?.equals?.toLowerCase();
            return (
              storedLeads
                .filter((l) => {
                  if (targetEmail && l.email.toLowerCase() !== targetEmail) return false;
                  if (where.source && l.source !== where.source) return false;
                  if ('paymentStatus' in where && l.paymentStatus !== where.paymentStatus) return false;
                  return true;
                })
                .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0] ?? null
            );
          },
          update: async ({ where, data }: { where: { id: string }; data: Partial<StoredLead> }) => {
            const lead = storedLeads.find((l) => l.id === where.id);
            if (!lead) throw new Error('Lead not found');
            Object.assign(lead, data, { updatedAt: new Date() });
            return lead;
          },
          create: async ({ data }: { data: Omit<StoredLead, 'id' | 'createdAt' | 'updatedAt' | 'paymentStatus'> }) => {
            const now = new Date();
            const created: StoredLead = {
              id: `lead_${seq++}`,
              ...data,
              paymentStatus: null,
              createdAt: now,
              updatedAt: now,
            };
            storedLeads.push(created);
            return created;
          },
        },
      }),
    }));

    vi.doMock('../app/actions/emails', () => ({
      sendAssessmentCompleteEmail: sendAssessmentEmailMock,
      sendAdminNewLeadAlert: sendAdminAlertMock,
    }));

    return await import('../app/actions/verdic');
  }

  const sampleInput = {
    path: 'business' as const,
    fullName: 'Sam Builder',
    email: 'SAM@Builder.io',
    phone: '',
    businessName: 'Builder Co',
    businessType: 'llc',
    industry: 'Construction',
    revenueRange: '150k-500k',
    monthlyRevenue: '15k-50k',
    businessGoal: 'equipment',
    referralSource: '',
    creditScoreRange: '750+',
    hasMetro2Errors: 'no',
    hardInquiries: '0',
    hasCollections: 'no',
    hasBankruptcy: 'no',
    isAuthorizedUser: 'no',
    oldestAccountAge: '3-7',
    creditUtilization: '10-30',
    businessAge: '3-5',
    hasBusinessBank: 'yes',
    hasEIN: 'yes',
    existingBusinessCredit: '1-2',
    deniedFunding: 'no',
    hasDUNS: 'yes',
    addressType: 'commercial',
    hasOpenBusinessLoans: 'no',
    hasFiledBusinessTaxes: 'yes',
    capitalTarget: '150k-500k',
    fundingTimeline: '30-60',
    biggestObstacle: '',
    workedWithCompanyBefore: 'no',
  };

  it('rejects invalid input in calculateVerdicScore without creating a lead or emailing', async () => {
    const { calculateVerdicScore: submitVerdic } = await loadVerdicAction();
    await expect(
      submitVerdic({ ...sampleInput, creditScoreRange: '' })
    ).rejects.toThrow(/Invalid assessment input/);

    expect(storedLeads).toHaveLength(0);
    expect(sendAssessmentEmailMock).not.toHaveBeenCalled();
    expect(sendAdminAlertMock).not.toHaveBeenCalled();
  });

  it('deduplicates rapid repeat submissions and suppresses duplicate emails', async () => {
    const { calculateVerdicScore: submitVerdic } = await loadVerdicAction();

    const first = await submitVerdic(sampleInput);
    const second = await submitVerdic({ ...sampleInput, email: 'sam@builder.io' });

    expect(first.leadId).toBe('lead_1');
    expect(second.leadId).toBe('lead_1');
    expect(storedLeads).toHaveLength(1);
    expect(storedLeads[0].email).toBe('sam@builder.io');
    expect(sendAssessmentEmailMock).toHaveBeenCalledTimes(1);
    expect(sendAdminAlertMock).toHaveBeenCalledTimes(1);
  });

  it('does not overwrite an already-paid lead when re-assessed', async () => {
    const { calculateVerdicScore: submitVerdic } = await loadVerdicAction();
    storedLeads.push({
      id: 'lead_paid',
      path: 'business',
      ownerName: 'Sam Builder',
      email: 'sam@builder.io',
      phone: null,
      businessName: 'Builder Co',
      fundabilityScore: 72,
      tier: 'B',
      hasMetro2Errors: false,
      rawInput: {},
      status: 'PAID_INTENSIVE',
      source: 'verdic_intake',
      paymentStatus: 'paid',
      createdAt: new Date(Date.now() - 86_400_000),
      updatedAt: new Date(Date.now() - 86_400_000),
    });

    const result = await submitVerdic(sampleInput);
    expect(result.leadId).toBe('lead_1');
    expect(storedLeads).toHaveLength(2);
    expect(storedLeads[0].status).toBe('PAID_INTENSIVE');
  });

  it('normalizes fenced JSON and missing arrays in runVerdicAudit and enforces tier rules', async () => {
    let callCount = 0;
    const fetchMock = vi.fn().mockImplementation(async () => {
      callCount++;
      if (callCount <= 3) {
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: `\`\`\`json\n{"specialist":"spec_${callCount}","score":120,"summary":"Solid"}\n\`\`\``,
                },
              },
            ],
          }),
          { status: 200 }
        );
      }
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  overallScore: 68,
                  tier: 'FUNDABLE', // intentionally mismatched with 68
                }),
              },
            },
          ],
        }),
        { status: 200 }
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const scorecard = await runVerdicAudit({
      businessName: 'Builder Co',
      einAgeMonths: 24,
      monthlyRevenue: 30000,
      creditScore: 760,
    });

    expect(scorecard.overallScore).toBe(68);
    expect(scorecard.tier).toBe('CONDITIONAL');
    expect(scorecard.actionPlan).toEqual([]);
    expect(scorecard.specialists).toHaveLength(3);
    expect(scorecard.specialists[0].score).toBe(100);
    expect(scorecard.specialists[0].flags).toEqual([]);
  });

  it('falls back to average specialist score when coordinator returns null or empty overallScore, and tolerates concurrency <= 0', async () => {
    let callCount = 0;
    const fetchMock = vi.fn().mockImplementation(async () => {
      callCount++;
      if (callCount <= 3) {
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    specialist: `spec_${callCount}`,
                    score: 80,
                    flags: [],
                    summary: 'Healthy',
                  }),
                },
              },
            ],
          }),
          { status: 200 }
        );
      }
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  overallScore: null,
                  actionPlan: ['Keep utilization low'],
                }),
              },
            },
          ],
        }),
        { status: 200 }
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const scorecard = await runVerdicAudit(
      {
        businessName: 'Fallback Co',
        einAgeMonths: 36,
        monthlyRevenue: 40000,
        creditScore: 760,
      },
      0
    );

    expect(scorecard.overallScore).toBe(80);
    expect(scorecard.tier).toBe('FUNDABLE');
    expect(scorecard.actionPlan).toEqual(['Keep utilization low']);
  });
});

describe('Single-source tier cutoffs and score breakdown', () => {
  it('resolveTierFromScore honors business (80/65) and pre-business (80/55) cutoffs', () => {
    expect(FUNDABILITY_TIER_THRESHOLDS).toEqual({ A: 80, B: 65, PRE_BUSINESS_B: 55 });

    expect(resolveTierFromScore(80)).toBe('A');
    expect(resolveTierFromScore(79)).toBe('B');
    expect(resolveTierFromScore(65)).toBe('B');
    expect(resolveTierFromScore(64)).toBe('C');

    expect(resolveTierFromScore(80, 'pre-business')).toBe('A');
    expect(resolveTierFromScore(64, 'pre-business')).toBe('B');
    expect(resolveTierFromScore(55, 'pre-business')).toBe('B');
    expect(resolveTierFromScore(54, 'pre-business')).toBe('C');
  });

  it('getFundabilityScoreBreakdown matches calculateFundabilityScore across combinations', () => {
    const samples = [
      {},
      { entityType: 'Private Trust', ficoScore: 760, monthlyRevenue: 60000, timeInBusiness: 30 },
      { entityType: 'LLC', ficoScore: 680, metro2ErrorCount: 2, recentInquiries: 3, monthlyRevenue: 15000, timeInBusiness: 12 },
      { entityType: 'Corporation', ficoScore: 620, metro2ErrorCount: 1, recentInquiries: 5 },
      { entityType: 'Sole Proprietor', ficoScore: 540, metro2ErrorCount: 4, recentInquiries: 6 },
    ];

    for (const sample of samples) {
      const breakdown = getFundabilityScoreBreakdown(sample);
      expect(breakdown.score).toBe(calculateFundabilityScore(sample));
      expect(Array.isArray(breakdown.factors)).toBe(true);
    }
  });

  it('POST /api/sequence-cards uses canonical 80/65 tier cutoffs instead of drifted 80/70', async () => {
    vi.resetModules();
    let mockCreditScore = 68;

    vi.doMock('@/lib/scoring-logic', async () => await import('../lib/scoring-logic'));
    vi.doMock('@/lib/supabase', () => ({
      supabase: {
        from: () => ({
          select: () => ({
            eq: () => ({
              single: async () => ({
                data: { id: 'p_1', creditScore: mockCreditScore, cards_applied: [] },
                error: null,
              }),
            }),
          }),
        }),
      },
    }));

    const { POST } = await import('../app/api/sequence-cards/route');

    const callWith = async (score: number) => {
      mockCreditScore = score;
      const req = new Request('http://localhost/api/sequence-cards', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prospectId: 'p_1' }),
      });
      return POST(req as never);
    };

    const resA = await callWith(80);
    expect((await resA.json()).tier).toBe('A');

    // Score 68 was previously misclassified as 'C' under the drifted >= 70 cutoff
    const resB = await callWith(68);
    expect((await resB.json()).tier).toBe('B');

    const resC = await callWith(64);
    expect((await resC.json()).tier).toBe('C');
  });

  it('POST /api/intake delegates tier assignment to canonical lib/scoring-logic assignTier', async () => {
    vi.resetModules();
    vi.doMock('@/lib/scoring-logic', async () => await import('../lib/scoring-logic'));
    vi.doMock('next/cache', () => ({ revalidatePath: vi.fn() }));
    vi.doMock('@/lib/prisma', () => ({
      getPrismaClient: () => ({
        lead: {
          upsert: async ({ create }: { create: { id: string; tier: string } }) => ({
            id: create.id,
            tier: create.tier,
          }),
        },
      }),
    }));

    const { POST } = await import('../app/api/intake/route');
    const req = new Request('http://localhost/api/intake', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        businessName: 'Single Source LLC',
        ficoBand: '680',
        utilizationBand: '31-50%',
        bankruptcy: 'no',
        recentLates: 'no',
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; assignedTier: string };
    expect(body.ok).toBe(true);
    expect(body.assignedTier).toBe('A');
  });
});
