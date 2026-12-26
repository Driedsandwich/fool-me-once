# Fool Me Once

Fool Me Once is a browser game about the limits of sentiment classification. Choose the sentiment you mean and earn a point when the AI disagrees on the first test of a sentence.

## How to try it

1. On a computer, open [Fool Me Once](https://driedsandwich.github.io/fool-me-once/) in Chrome or Edge.
2. Select **Load an example** to enter “I would never say I enjoy this crew.” Choose **Negative**, the published human label, and select **Test it**.
3. The AI shows **Positive 99.6%** and you earn one point. Select **say** in **Word impact** to see **Negative 94.2%** for the edited sentence, a drop of **93.7 percentage points** in the positive score.

The first test loads 67.6 MB of model weights. One recorded cold browser run took 4.743 s over local HTTP. [Timing record](./evidence/core-summary.json)

Darker unselected tiles indicate larger changes in either direction. Use **Tab** to move between controls, **Space** or **Enter** to activate a button, and the arrow keys to move between the two human labels. [Desktop example](./screens/desktop-result.png) · [Mobile example](./screens/mobile-result.png)

## Model and recorded results

The browser runs Xenova’s q8 ONNX export of **DistilBERT fine-tuned on SST-2** at revision `8f7d837`. The tokenizer, the 67,581,197-byte weights, and the WebAssembly runtime are served from the same repository path. The worker runs inference on the original sentence and each one-word deletion.

| Measurement | Recorded result |
| --- | --- |
| UCI binary sentiment accuracy with DistilBERT | 92.5% (2,776/3,000) |
| UCI accuracy with the VADER sign-count baseline | 69.9% (2,098/3,000) |
| Accuracy difference | +22.60 percentage points |
| Negation error rate | 1.67% (10/600) |
| BESSTIE sarcasm error rate | 17.71% (31/175) |
| BESSTIE non-sarcastic error rate | 16.02% (166/1,036) |
| BESSTIE matched non-sarcastic error rate | 11.98% (error count and denominator unrecorded) |
| Word-order error rate | 30.83% (185/600) |
| Browser timings, cold and warm | 4.743 s and 0.363 s |

The error rate on sarcastic text was about 1.7 percentage points higher than on the full non-sarcastic set and 5.7 points higher than in the matched comparison. [Benchmark counts](./evidence/core-evaluation-results.json) · [Timing record](./evidence/core-summary.json)

## Limitations

- English input is limited to 36 words and 280 characters. The two softmax scores express the model’s confidence between its two labels. Players supply the human label, and removing a word can change both grammar and sentiment.
- UCI reviews are balanced and selected for clear polarity. Potential overlap between IMDb text and SST-2 training data is unknown. The VADER baseline uses one vote per matching word with positive tie-breaking.
- The negation and word-order rates cover selected CheckList templates. The BESSTIE sarcasm slice has 4 positive and 171 negative gold labels. The classifier sees the text alone. The method used to produce the matched comparison could not be verified from the benchmark record.
- The accuracy and error-rate results and the cold and warm timings above were measured on an earlier version of the app’s core code; the release check covered the published UI example. [Release summary](./summary.json)
- The benchmark timings come from one cold and one warm run on an Intel N100 in Chromium 156.0.8078.4 over local HTTP, with one WASM thread. Initial load time depends on the connection and device.
- The benchmark records contain aggregate results. A full row-by-row replay could not be verified from this repository.
- Headless Chromium 156.0.8078.4 passed the keyboard flow at 1440 × 900 and 390 × 844 under a local `/fool-me-once/` mount. It made zero external requests or requests carrying input. The smallest contrast ratio for sampled on-screen text was 5.86:1. Text at the darkest tile color measured 5.67:1, and the smallest sampled non-text ratio was 3.65:1. Blocking the first weights request produced **Test failed**, and the retry succeeded. On 1 December 2026 the public GitHub Pages site completed the example at both sizes with no console errors or failed requests; the first test took 7.5 s including the model download, and a repeat took 0.38 s. Physical phones, other browsers and spoken screen-reader output were outside the tested set. [Live check](./evidence/live-pages-check.md) [Verification report](./evidence/ui-verification.json) · [W3C text contrast](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) · [W3C non-text contrast](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html)

## Sources and licenses

- **DistilBERT and Xenova ONNX weights** use Apache-2.0. [Upstream model card](https://huggingface.co/distilbert/distilbert-base-uncased-finetuned-sst-2-english) · [Xenova export](https://huggingface.co/Xenova/distilbert-base-uncased-finetuned-sst-2-english/tree/8f7d837/onnx) · [Bundled license](./models/Xenova/distilbert-base-uncased-finetuned-sst-2-english/LICENSE)
- **UCI Sentiment Labelled Sentences** by Kotzias et al. (2015) uses CC BY 4.0. **VADER** by Hutto and Gilbert (2014) uses MIT. [UCI dataset](https://archive.ics.uci.edu/dataset/331/sentiment+labelled+sentences) · [VADER lexicon](https://github.com/cjhutto/vaderSentiment/tree/44fc044cd877310ee8278a0eadf34bcd50d41d06) · [VADER license](./evidence/VADER-LICENSE.txt)
- **CheckList** by Ribeiro et al. (2020) uses MIT. **BESSTIE** by Srirag et al. (2025) uses CC BY 4.0. The example sentences retain their published labels. [CheckList paper](https://aclanthology.org/2020.acl-main.442/) · [BESSTIE dataset](https://huggingface.co/datasets/unswnlporg/BESSTIE) · [Example credits](./notices/examples.txt) · [CheckList license](./notices/checklist.txt)
- **Transformers.js** uses Apache-2.0. **ONNX Runtime** and **Hugging Face Jinja** use MIT. [Bundled runtime notices](./notices/)

License: [MIT](LICENSE) for the code and text written for this project. The models, datasets, libraries and other third-party material listed above, including copies and images made from them in this repository, keep their own terms.

## Built with AI

This project was built with AI tools. The AI-generated parts are:

- Code, evaluation scripts, browser checks and this README: written by OpenAI Codex (GPT-6.2 Sol) running as a coding agent.
- Planning, the design of the tests against non-AI baselines, and review of the results: Claude (Anthropic) agents.
- Interface mock-ups used to choose the layout and colours: generated with Codex's image tool.
- The project idea was chosen from candidates proposed by several AI models (Claude, GPT, Grok and Gemini) and ranked against the hackathon's published judging criteria.

Pre-existing components are the models, datasets and libraries listed under Sources and licenses. Everything else in this repository was written during AI OpenBuild, starting on 30 November 2026.

## Reproduce locally

Serve the site from the repository root, then open `http://127.0.0.1:8765/`.

```sh
python3 -m http.server --bind 127.0.0.1 8765
```

Run the browser checks from the repository root with Node.js 22 or later. The check refreshes the screenshots in `screens/`.

```sh
cd source
npm ci --ignore-scripts --no-audit --no-fund
npx playwright install chromium
npm run --silent verify:ui
```

If Chromium is already installed, set `CHROMIUM_EXECUTABLE_PATH` to its executable and skip the browser installation command.
