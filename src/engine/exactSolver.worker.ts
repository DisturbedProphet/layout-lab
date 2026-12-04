import { compileCorpus } from './corpora';
import { GEOMETRIES } from './geometry';
import { ExactSolverConfig, ExactSolverSnapshot, runExactHierarchicalSolver } from './exactSolver';
import { CorpusId } from './types';

export interface ExactWorkerStartMessage {
  type: 'start';
  config: ExactSolverConfig;
  corpusId: CorpusId;
  corpusName: string;
  corpusText: string;
}

export interface ExactWorkerStopMessage {
  type: 'stop';
}

export type ExactWorkerInMessage = ExactWorkerStartMessage | ExactWorkerStopMessage;

export interface ExactWorkerOutMessage {
  type: 'progress' | 'done' | 'error';
  snapshot?: ExactSolverSnapshot;
  error?: string;
}

let stopRequested = false;

self.onmessage = (event: MessageEvent<ExactWorkerInMessage>) => {
  const msg = event.data;
  if (msg.type === 'stop') {
    stopRequested = true;
    return;
  }

  if (msg.type === 'start') {
    stopRequested = false;
    try {
      const geometry = GEOMETRIES[msg.config.geometryId];
      const corpus = compileCorpus(msg.corpusId, msg.corpusName, 'Exact Solver active corpus', msg.corpusText);
      const finalSnap = runExactHierarchicalSolver(msg.config, geometry, corpus, {
        shouldStop: () => stopRequested,
        onProgress: (snapshot) => {
          self.postMessage({
            type: snapshot.done ? 'done' : 'progress',
            snapshot,
          } satisfies ExactWorkerOutMessage);
        },
      });
      if (!finalSnap.done) {
        self.postMessage({ type: 'done', snapshot: { ...finalSnap, done: true } } satisfies ExactWorkerOutMessage);
      }
    } catch (err) {
      self.postMessage({
        type: 'error',
        error: err instanceof Error ? err.message : 'Exact Solver worker failed',
      } satisfies ExactWorkerOutMessage);
    }
  }
};
