import { compileCorpus } from './corpora';
import { GEOMETRIES } from './geometry';
import { runOptimizationSync } from './optimizer';
import { CorpusId, OptimizerConfig, OptimizerSnapshot } from './types';

export interface WorkerStartMessage {
  type: 'start';
  config: OptimizerConfig;
  corpusId: CorpusId;
  corpusName: string;
  corpusText: string;
}

export interface WorkerStopMessage {
  type: 'stop';
}

export type WorkerInMessage = WorkerStartMessage | WorkerStopMessage;

export interface WorkerOutMessage {
  type: 'progress' | 'done' | 'error';
  snapshot?: OptimizerSnapshot;
  error?: string;
}

let stopRequested = false;

self.onmessage = (event: MessageEvent<WorkerInMessage>) => {
  const msg = event.data;
  if (msg.type === 'stop') {
    stopRequested = true;
    return;
  }

  if (msg.type === 'start') {
    stopRequested = false;
    try {
      const geometry = GEOMETRIES[msg.config.geometryId];
      const corpus = compileCorpus(msg.corpusId, msg.corpusName, 'Active optimization corpus', msg.corpusText);
      const finalSnap = runOptimizationSync(msg.config, geometry, corpus, {
        shouldStop: () => stopRequested,
        onProgress: (snapshot) => {
          const out: WorkerOutMessage = { type: snapshot.done ? 'done' : 'progress', snapshot };
          self.postMessage(out);
        },
      });
      // Ensure final done message is sent if stopped early
      if (!finalSnap.done) {
        self.postMessage({ type: 'done', snapshot: { ...finalSnap, done: true } } satisfies WorkerOutMessage);
      }
    } catch (err) {
      self.postMessage({
        type: 'error',
        error: err instanceof Error ? err.message : 'Optimization worker failed',
      } satisfies WorkerOutMessage);
    }
  }
};
