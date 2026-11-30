import './styles.css';
import samples from './samples.json';
import { WORD_PATTERN, MAX_WORDS } from './words.js';

const byId = id => document.getElementById(id);
const form = byId('challenge');
const sentence = byId('sentence');
const examples = byId('load-example');
const inputHint = byId('input-hint');
const intentGroup = byId('sentiment');
const run = byId('run');
const reset = byId('reset');
const pointsDisplay = byId('points');
const scoreFeedback = byId('score-feedback');
const aiResult = byId('ai-result');
const message = byId('form-message');
const announcement = byId('announcement');
const impact = byId('impact');
const impactDescription = byId('impact-description');
const emptyBand = byId('empty-band');
const words = byId('words');
const originalResult = byId('original-result');
const originalText = byId('original-text');
const withoutResult = byId('without-result');
const withoutText = byId('without-text');

const attempted = new Set();
const impactHelp = impactDescription.textContent;
let points = 0;
let sampleIndex = -1;
let worker;
let busy = false;
let hasResult = false;

function confidence(value) {
  if (value > 0.999) return '>99.9%';
  if (value < 0.001) return '<0.1%';
  return `${(100 * value).toFixed(1)}%`;
}

const bestLabel = scores => scores.positive > scores.negative ? 'positive' : 'negative';
const label = value => value.charAt(0).toUpperCase() + value.slice(1);

function predictionText(scores) {
  const prediction = bestLabel(scores);
  return `${label(prediction)} ${confidence(scores[prediction])}`;
}

function draftWords() {
  return Array.from(sentence.value.matchAll(WORD_PATTERN), ([word]) => word);
}

function showWordList(count) {
  emptyBand.hidden = count > 0;
  words.hidden = count === 0;
  words.style.setProperty('--word-count', count);
  words.replaceChildren();
}

function tileLabel(word) {
  const text = document.createElement('span');
  text.className = 'word-label';
  text.textContent = word;
  return text;
}

function clearComparison() {
  withoutResult.textContent = hasResult ? 'Select a word above' : '—';
  withoutText.textContent = '';
}

function clearMessage() {
  message.textContent = '';
  sentence.removeAttribute('aria-invalid');
  intentGroup.removeAttribute('aria-invalid');
}

function renderDraft() {
  const draft = draftWords();
  byId('word-count').textContent = `${draft.length} / ${MAX_WORDS} words`;
  hasResult = false;
  scoreFeedback.textContent = '';
  aiResult.textContent = 'Awaiting test';
  originalResult.textContent = '—';
  originalText.textContent = '';
  clearComparison();
  clearMessage();
  impactDescription.textContent = draft.length
    ? `${impactHelp} Test your sentence to unlock the words.`
    : impactHelp;
  showWordList(draft.length);
  for (const word of draft) {
    const entry = document.createElement('li');
    const tile = document.createElement('span');
    tile.className = 'word-preview';
    tile.append(tileLabel(word));
    entry.append(tile);
    words.append(entry);
  }
}

examples.addEventListener('click', () => {
  sampleIndex = (sampleIndex + 1) % samples.length;
  const sample = samples[sampleIndex];
  const publishedLabel = sample.label === 1 ? 'Positive' : 'Negative';
  sentence.value = sample.text;
  for (const option of form.elements.intent) option.checked = false;
  inputHint.textContent = `${sample.source} example · Choose ${publishedLabel}`;
  examples.textContent = 'Next example';
  renderDraft();
  announcement.textContent = `${sample.name} example loaded. ${sample.text} Choose ${publishedLabel} for the published label.`;
});

sentence.addEventListener('input', () => {
  sampleIndex = -1;
  inputHint.textContent = 'Try negation, sarcasm, or word order.';
  examples.textContent = 'Load an example';
  renderDraft();
});

intentGroup.addEventListener('change', () => {
  if (hasResult) renderDraft();
  else clearMessage();
});

reset.addEventListener('click', () => {
  points = 0;
  attempted.clear();
  pointsDisplay.textContent = points;
  scoreFeedback.textContent = '';
  announcement.textContent = 'Score reset to zero.';
});

function analyze(text) {
  worker ??= new Worker(new URL('./sentiment.worker.js', import.meta.url), { type: 'module' });
  return new Promise((resolve, reject) => {
    worker.onmessage = ({ data }) => {
      if (data.type === 'progress') {
        const percent = Math.floor(data.percent);
        aiResult.textContent = percent >= 100 ? 'Testing words…' : `Loading model… ${percent}%`;
      } else if (data.type === 'result') {
        resolve(data.result);
      } else if (data.type === 'error') {
        reject(new Error(data.message));
      }
    };
    worker.onerror = ({ message: detail }) => reject(new Error(detail || 'Worker failed to start.'));
    worker.postMessage({ action: 'analyze', text });
  });
}

function showRemovals(removals) {
  showWordList(removals.length);
  let selected;
  for (const [index, { word, reduced, scores, delta }] of removals.entries()) {
    const rounded = Math.round(delta * 1000) / 10;
    const amount = Math.abs(rounded).toFixed(1);
    const sign = rounded > 0 ? '+' : rounded < 0 ? '−' : '';
    const direction = rounded > 0 ? 'increases' : rounded < 0 ? 'decreases' : 'changes';

    const entry = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'word';
    button.style.setProperty('--impact-strength', `${Math.abs(delta) * 100}%`);
    button.setAttribute('aria-pressed', 'false');
    button.setAttribute('aria-label', `Remove ${word}, word ${index + 1} of ${removals.length}. Positive confidence ${direction} by ${amount} percentage points.`);

    const change = document.createElement('span');
    change.className = 'word-change';
    change.textContent = `${sign}${amount} pp`;
    button.append(tileLabel(word), change);
    button.addEventListener('click', () => {
      selected?.setAttribute('aria-pressed', 'false');
      if (selected === button) {
        selected = undefined;
        clearComparison();
        return;
      }
      selected = button;
      button.setAttribute('aria-pressed', 'true');
      withoutResult.textContent = predictionText(scores);
      withoutText.textContent = reduced || '(Empty sentence)';
    });
    entry.append(button);
    words.append(entry);
  }
}

function showResult(text, intent, { original, removals }) {
  const prediction = bestLabel(original);
  const mismatch = prediction !== intent;
  const key = text.toLowerCase().replace(/\s+/g, ' ');
  const earnedPoint = mismatch && !attempted.has(key);
  attempted.add(key);
  points += Number(earnedPoint);
  pointsDisplay.textContent = points;
  scoreFeedback.textContent = earnedPoint ? '+1 point' : '';
  const result = predictionText(original);
  aiResult.textContent = result;
  originalResult.textContent = result;
  originalText.textContent = text;
  hasResult = true;
  clearComparison();
  impactDescription.textContent = 'Select a word. Positive score changes are in percentage points.';
  showRemovals(removals);

  const outcome = earnedPoint ? 'Labels differ. You earned one point.'
    : mismatch ? 'Labels differ. This sentence was already tested.'
      : 'Labels match.';
  if (mismatch && !earnedPoint) message.textContent = outcome;
  announcement.textContent = `AI: ${result}. ${outcome} Score: ${points}.`;
}

function setBusy(value) {
  busy = value;
  run.setAttribute('aria-disabled', String(value));
  sentence.readOnly = value;
  intentGroup.disabled = value;
  examples.disabled = value;
  reset.disabled = value;
  impact.setAttribute('aria-busy', String(value));
}

function invalid(control, focusTarget, text) {
  control.setAttribute('aria-invalid', 'true');
  message.textContent = text;
  focusTarget.focus();
  announcement.textContent = text;
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (busy) return;

  const text = sentence.value.trim();
  const intent = form.elements.intent.value;
  const count = draftWords().length;
  clearMessage();
  if (!count || count > MAX_WORDS || text.length > sentence.maxLength) {
    const error = !count ? 'Write a sentence or load an example.'
      : count > MAX_WORDS ? `Use up to ${MAX_WORDS} words.`
        : `Use up to ${sentence.maxLength} characters.`;
    invalid(sentence, sentence, error);
    return;
  }
  if (!intent) {
    invalid(intentGroup, form.elements.intent[0], 'Choose Positive or Negative for your sentence.');
    return;
  }

  renderDraft();
  setBusy(true);
  aiResult.textContent = worker ? 'Testing words…' : 'Loading model…';
  announcement.textContent = aiResult.textContent;
  try {
    showResult(text, intent, await analyze(text));
  } catch (error) {
    worker?.terminate();
    worker = undefined;
    aiResult.textContent = 'Test failed';
    message.textContent = 'The local model could not run. Select Test it to retry.';
    announcement.textContent = message.textContent;
    console.error('Local inference failed:', error);
  } finally {
    setBusy(false);
  }
});
