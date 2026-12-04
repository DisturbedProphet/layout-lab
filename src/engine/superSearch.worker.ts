import { compileCorpus } from './corpora';
import { GEOMETRIES } from './geometry';
import { runSuperSearchCampaign, SuperSearchConfig, SuperSearchSnapshot } from './superSearch';
import { CorpusId } from './types';

export interface SuperWorkerStartMessage {
  type: 'start';
  config: SuperSearchConfig;
  corpusId: CorpusId;
  corpusName: string;
  corpusText: string;
}

export interface SuperWorkerStopMessage {
  type: 'stop';
}

export type SuperWorkerInMessage = SuperWorkerStartMessage | SuperWorkerStopMessage;

export interface SuperWorkerOutMessage {
  type: 'progress' | 'done' | 'error';
  snapshot?: SuperSearchSnapshot;
  error?: string;
}

let stopRequested = false;

self.onmessage = (event: MessageEvent<SuperWorkerInMessage>) => {
  const msg = event.data;
  if (msg.type === 'stop') {
    stopRequested = true;
    return;
  }

  if (msg.type === 'start') {
    stopRequested = false;
    try {
      const geometry = GEOMETRIES[msg.config.geometryId];
      const corpus = compileCorpus(msg.corpusId, msg.corpusName, 'Super Search active corpus', msg.corpusText);
      const finalSnap = runSuperSearchCampaign(msg.config, geometry, corpus, {
        shouldStop: () => stopRequested,
        onProgress: (snapshot) => {
          self.postMessage({
            type: snapshot.done ? 'done' : 'progress',
            snapshot,
          } satisfies SuperWorkerOutMessage);
        },
      });
      if (!finalSnap.done) {
        self.postMessage({ type: 'done', snapshot: { ...finalSnap, done: true } } satisfies SuperWorkerOutMessage);
      }
    } catch (err) {
      self.postMessage({
        type: 'error',
        error: err instanceof Error ? err.message : 'Super Search worker failed',
      } satisfies SuperWorkerOutMessage);
    }
  }
};
