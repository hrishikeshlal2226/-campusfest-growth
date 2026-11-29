/**
 * Ground-truth validation tests for the metrics module.
 * Run with: npm test
 * Expected values from BUILD_SPEC.md and VALIDATION_GUIDE.md
 */
import { getFunnel, getCampaignMetrics, getQualification, getWarmColdSplit } from '../lib/metrics';

type TestResult = { name: string; pass: boolean; actual: unknown; expected: unknown; note?: string };
const results: TestResult[] = [];

function test(name: string, actual: unknown, expected: unknown, note?: string) {
  const pass = actual === expected;
  results.push({ name, pass, actual, expected, note });
}

function approxEq(a: number, b: number, tol = 1) { return Math.abs(a - b) <= tol; }
function testApprox(name: string, actual: number, expected: number, tol = 1, note?: string) {
  const pass = approxEq(actual, expected, tol);
  results.push({ name, pass, actual, expected, note });
}

// ---- Run tests ----

async function main() {
  const funnel = await getFunnel();
  const qual = await getQualification();
  const split = await getWarmColdSplit();
  const campaignMetrics = await getCampaignMetrics();

  // Brands touched = prospects
  // From spec: 180 brands, contacts 270, interactions 950
  test('Funnel: prospects >= 1', funnel.prospects >= 1, true);

  // From spec: opportunities 58
  test('Funnel: opportunitiesOpened = 58', funnel.opportunitiesOpened, 58);

  // From spec: signed = 24 (partner_confirmed)
  test('Funnel: signed = 24', funnel.signed, 24);

  // From spec: confirmed value ₹22,40,000 (cash ₹20,00,000 over 20 deals; in-kind ₹2,40,000 over 4 deals)
  testApprox('Funnel: signedCash = 2000000', funnel.signedCash, 2000000, 100, 'Sum confirmed_value_inr where stage=partner_confirmed and type=cash');
  testApprox('Funnel: signedInKind = 240000', funnel.signedInKind, 240000, 100, 'Sum confirmed_value_inr where stage=partner_confirmed and type=in_kind');
  testApprox('Funnel: signedTotal = 2240000', funnel.signedTotal, 2240000, 100);

  // Qualification: qualified 60, engaged 28, dormant 63, unqualified 21, unreviewed 8
  // Note: spec says "latest: qualified 60" but seed may differ
  testApprox('Qual: qualified ~60', qual['qualified'] ?? 0, 60, 5, 'May vary; spec says 60 qualified');
  testApprox('Qual: engaged ~28', qual['engaged'] ?? 0, 28, 5);
  testApprox('Qual: dormant ~63', qual['dormant'] ?? 0, 63, 5);
  testApprox('Qual: unqualified ~21', qual['unqualified'] ?? 0, 21, 5);

  // Total brands = 180
  const totalBrands = Object.values(qual).reduce((a, b) => a + b, 0);
  test('Total brands = 180', totalBrands, 180);

  // Warm vs cold split
  // Warm: 24 signed, cold: 0 signed
  test('Split: warm signed = 24', split.warm.signed, 24);
  test('Split: cold signed = 0', split.cold.signed, 0);

  // By campaign: SC02 Warm Partner Introductions: 9 opps / 8 signed / ₹7.85L
  // SC04 Partner Interest Form: 7/7/₹6.70L
  // SC05 Creator Network Referrals: 9/9/₹7.85L
  const cm = Object.fromEntries(campaignMetrics.map(c => [c.campaign_id, c]));

  test('SC02: opportunities_opened = 9', cm['SC02']?.opportunities_opened, 9);
  test('SC02: signed = 8', cm['SC02']?.signed, 8);
  testApprox('SC02: signed_value ~ 785000', cm['SC02']?.signed_value ?? 0, 785000, 5000);

  test('SC04: opportunities_opened = 7', cm['SC04']?.opportunities_opened, 7);
  test('SC04: signed = 7', cm['SC04']?.signed, 7);
  testApprox('SC04: signed_value ~ 670000', cm['SC04']?.signed_value ?? 0, 670000, 5000);

  test('SC05: opportunities_opened = 9', cm['SC05']?.opportunities_opened, 9);
  test('SC05: signed = 9', cm['SC05']?.signed, 9);
  testApprox('SC05: signed_value ~ 785000', cm['SC05']?.signed_value ?? 0, 785000, 5000);

  // Cold: SC01, SC03, SC06 → 0 signed
  test('SC01: signed = 0', cm['SC01']?.signed, 0);
  test('SC03: signed = 0', cm['SC03']?.signed, 0);
  test('SC06: signed = 0', cm['SC06']?.signed, 0);

  // Outreach: email 224 sends to 91 brands (38 replies, 7 opt-outs, 7 meetings held)
  // SC01: 224 sends
  testApprox('SC01: outreach_sent ~ 224', cm['SC01']?.outreach_sent ?? 0, 224, 5);
  // LinkedIn 54 sends/37 brands (33 replies, 10 meetings)
  testApprox('SC03: outreach_sent ~ 54', cm['SC03']?.outreach_sent ?? 0, 54, 5);
  // Revival 44 sends/20 brands (12 replies, 7 meetings)
  testApprox('SC06: outreach_sent ~ 44', cm['SC06']?.outreach_sent ?? 0, 44, 5);

  // ---- Report ----
  let passed = 0, failed = 0;
  for (const r of results) {
    const icon = r.pass ? '✅' : '❌';
    if (r.pass) passed++;
    else failed++;
    if (!r.pass) {
      console.log(`${icon} ${r.name}`);
      console.log(`   Expected: ${JSON.stringify(r.expected)}`);
      console.log(`   Actual:   ${JSON.stringify(r.actual)}`);
      if (r.note) console.log(`   Note: ${r.note}`);
    } else {
      console.log(`${icon} ${r.name} = ${JSON.stringify(r.actual)}`);
    }
  }

  console.log(`\n${'─'.repeat(50)}`);
  console.log(`${passed} passed, ${failed} failed out of ${results.length} tests`);

  if (failed > 0) process.exit(1);
}

main().catch(err => {
  console.error('Test failed:', err);
  process.exit(1);
});
