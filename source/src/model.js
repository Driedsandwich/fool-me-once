import { env, pipeline } from '@huggingface/transformers';
import { WORD_PATTERN } from './words.js';
import wasm from '../node_modules/@huggingface/transformers/dist/ort-wasm-simd-threaded.jsep.wasm?url';
import mjs from '../node_modules/@huggingface/transformers/dist/ort-wasm-simd-threaded.jsep.mjs?url';

export const MODEL_ID = 'Xenova/distilbert-base-uncased-finetuned-sst-2-english';

env.allowRemoteModels = false;
env.allowLocalModels = true;
env.localModelPath = new URL('../models/', self.location.href).href;
env.useBrowserCache = false;
env.backends.onnx.wasm.numThreads = 1;
env.backends.onnx.wasm.wasmPaths = {
  wasm: new URL(wasm, self.location.href).href,
  mjs: new URL(mjs, self.location.href).href,
};

let classifier;

export async function classify(text, onProgress) {
  classifier ??= pipeline('text-classification', MODEL_ID, {
    device: 'wasm',
    dtype: 'q8',
    local_files_only: true,
    progress_callback: onProgress,
  });
  const predict = await classifier;
  const scores = await predict(text, { top_k: 2 });
  return Object.fromEntries(scores.map(({ label, score }) => [label.toLowerCase(), score]));
}

export async function analyze(text, onProgress) {
  const original = await classify(text, onProgress);
  const removals = [];
  for (const match of text.matchAll(WORD_PATTERN)) {
    const [word] = match;
    const before = text.slice(0, match.index);
    const after = text.slice(match.index + word.length);
    const reduced = (before + after).trim();
    const scores = await classify(reduced);
    removals.push({ word, reduced, scores, delta: scores.positive - original.positive });
  }
  return { original, removals };
}
