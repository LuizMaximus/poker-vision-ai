import { readFileSync } from 'node:fs';
import { compareAgainstSolver, type SolverReferenceSet } from '../src/utils/solverBenchmark';

const filePath = process.argv[2];
if (!filePath || filePath.startsWith('-')) {
  console.error('Uso: npm run benchmark:solver -- caminho/solucoes-autorizadas.json');
  console.error('A ferramenta não inclui ranges de terceiros. Exporte seus próprios dados de um solver, com licença apropriada.');
  process.exitCode = 2;
} else {
  try {
    const data = JSON.parse(readFileSync(filePath, 'utf8')) as SolverReferenceSet;
    const result = compareAgainstSolver(data);
    console.log(JSON.stringify({
      source: data.metadata.provider,
      version: data.metadata.sourceVersion,
      status: result.compared === 0 ? 'SEM_CENARIOS_COMPARAVEIS' : 'RESULTADO_PARCIAL',
      ...result,
    }, null, 2));
    if (result.compared === 0) process.exitCode = 2;
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    process.exitCode = 2;
  }
}
