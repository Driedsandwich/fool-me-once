import { analyze, classify } from './model.js';

self.onmessage = async ({ data: { action, text, texts } }) => {
  try {
    if (action === 'analyze') {
      const result = await analyze(text, progress => {
        if (progress.status === 'progress' && progress.file?.endsWith('.onnx')) {
          self.postMessage({ type: 'progress', percent: progress.progress });
        }
      });
      self.postMessage({ type: 'result', result });
    } else if (action === 'classify') {
      const result = [];
      for (const sentence of texts) result.push(await classify(sentence));
      self.postMessage({ type: 'result', result });
    }
  } catch (error) {
    self.postMessage({ type: 'error', message: String(error) });
  }
};
