import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { auditOpenPushFold, type OpenPushFoldReference } from '../src/utils/openPushFoldAudit';

const inputFile = process.argv[2];
const outputFlag = process.argv.indexOf('--output');
const outputFile = outputFlag >= 0 ? process.argv[outputFlag + 1] : null;

if (!inputFile || inputFile.startsWith('--') || (outputFlag >= 0 && !outputFile)) {
  console.error('Uso: npm run audit:open-pushfold -- caminho/ao/push-fold-ranges.json [--output relatorio.json]');
  console.error('Fonte: RangeMyHand v0.3.0, CC BY 4.0. Não confundir com solver 3-handed, ICM ou pós-flop.');
  process.exitCode = 2;
} else {
  try {
    const raw = readFileSync(inputFile);
    const dataset = JSON.parse(raw.toString('utf8')) as OpenPushFoldReference;
    const report = auditOpenPushFold(dataset);
    const output = JSON.stringify({
      ...report,
      inputSha256: createHash('sha256').update(raw).digest('hex'),
      sourceVerifiedAt: new Date().toISOString(),
    },null,2) + '\n';
    if (outputFile) {
      writeFileSync(outputFile, output, 'utf8');
      console.log('Relatório salvo em '+outputFile);
    }
    console.log(JSON.stringify({
      source: report.source, scope: report.scope, totals: report.totals,
      perSpot: report.buckets.map(b=>({
        position:b.seat,stackBB:b.stackBB,agreement:b.agreementPercent,
        compared:b.compared,disagreed:b.disagreed,mixed:b.referenceMixed,outOfTree:b.outOfTree,
        comboAgreement:b.comboAgreementPercent,missedShoves:b.missedShoves,overShoves:b.overShoves,
      })),
      topDisagreements:report.strongestMismatches.slice(0,15),
    },null,2));
  } catch (error) {
    console.error(error instanceof Error ? error.stack : String(error));
    process.exitCode = 2;
  }
}
