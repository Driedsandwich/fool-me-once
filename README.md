# Fool Me Once

Fool Me Once is a browser game about the limits of sentiment classification. Choose the sentiment you mean and earn a point when the AI disagrees on the first test of a sentence.

## Try it

Open the published `/fool-me-once/` page. To try the included build locally, run `python3 -m http.server --bind 127.0.0.1 8000` from the repository root and open `http://127.0.0.1:8000/`.

1. Select **Load an example** to enter “I would never say I enjoy this crew.”
2. Choose the published human label, **Negative**, and select **Test it**. The AI returns **Positive 99.6%**, so the score increases by one.
3. In **Word impact**, select **say**. The edited sentence returns **Negative 94.2%**, a **−93.7 percentage point** change in the positive score. Darker unselected tiles indicate larger changes in either direction.

Use **Tab** to move between controls, **Space** or **Enter** to activate a button, and the arrow keys to move between the two human labels. [Desktop example](./screens/desktop-result.png) · [Mobile example](./screens/mobile-result.png)

## Model and recorded results

The browser runs Xenova’s q8 ONNX export of **DistilBERT fine-tuned on SST-2** at revision `8f7d837`. The tokenizer, the 67,581,197-byte weights, and the WebAssembly runtime are served from the same repository path. The worker runs inference on the original sentence and each one-word deletion.

The benchmark values and timings below are from the previous core run. This release verified the published example in the browser. [Recorded core summary](./evidence/core-summary.json) · [Benchmark counts](./evidence/core-evaluation-results.json)

| Measurement | Recorded core result |
| --- | --- |
| UCI binary sentiment accuracy with DistilBERT | `0.9253333333333333` (2,776/3,000) |
| UCI accuracy with the VADER sign-count baseline | `0.6993333333333334` (2,098/3,000) |
| Accuracy difference | +22.60 percentage points |
| Negation error rate | 1.67% (10/600) |
| Sarcasm error rate | 17.71% (31/175) |
| Word-order error rate | 30.83% (185/600) |
| Core browser timings, cold and warm | 4.743 s and 0.363 s |

## Limits and verification

- English input is limited to 36 words and 280 characters. The two softmax scores express the model’s confidence between its two labels. Players supply the human label, and removing a word can change both grammar and sentiment.
- UCI reviews are balanced and selected for clear polarity. Potential overlap between IMDb text and SST-2 training data is unknown. The VADER baseline uses one vote per matching word with positive tie-breaking.
- The negation and word-order rates cover selected CheckList templates. The BESSTIE sarcasm slice has 4 positive and 171 negative gold labels. The classifier sees the text alone.
- The benchmark timings come from one cold and one warm run on an Intel N100 in Chromium 156.0.8078.4 over local HTTP, with one WASM thread. Initial load time depends on the connection and device. The previous UI run’s single-process evaluation was interrupted with exit code 143. Its bounded replays reproduced all 5,411 archived rows.
- Headless Chromium 156.0.8078.4 passed the keyboard flow at 1440 × 900 and 390 × 844 under a local `/fool-me-once/` mount. It made zero external requests or requests carrying input. The smallest contrast ratio for sampled on-screen text was 5.86:1. Text at the darkest tile color measured 5.67:1, and the smallest sampled non-text ratio was 3.65:1. Live Pages, physical phones, other browsers, and spoken screen-reader output were outside these checks. [Verification report](./evidence/ui-verification.json) · [W3C text contrast](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) · [W3C non-text contrast](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html)

## Sources and licenses

- **DistilBERT and Xenova ONNX weights** use Apache-2.0. [Upstream model card](https://huggingface.co/distilbert/distilbert-base-uncased-finetuned-sst-2-english) · [Xenova export](https://huggingface.co/Xenova/distilbert-base-uncased-finetuned-sst-2-english/tree/8f7d837/onnx) · [Bundled license](./models/Xenova/distilbert-base-uncased-finetuned-sst-2-english/LICENSE)
- **UCI Sentiment Labelled Sentences** by Kotzias et al. (2015) uses CC BY 4.0. **VADER** by Hutto and Gilbert (2014) uses MIT. [UCI dataset](https://archive.ics.uci.edu/dataset/331/sentiment+labelled+sentences) · [VADER lexicon](https://github.com/cjhutto/vaderSentiment/tree/44fc044cd877310ee8278a0eadf34bcd50d41d06) · [VADER license](./evidence/VADER-LICENSE.txt)
- **CheckList** by Ribeiro et al. (2020) uses MIT. **BESSTIE** by Srirag et al. (2025) uses CC BY 4.0. The example sentences retain their published labels. [CheckList paper](https://aclanthology.org/2020.acl-main.442/) · [BESSTIE dataset](https://huggingface.co/datasets/unswnlporg/BESSTIE) · [Example credits](./notices/examples.txt) · [CheckList license](./notices/checklist.txt)
- **Transformers.js** uses Apache-2.0. **ONNX Runtime** and **Hugging Face Jinja** use MIT. [Bundled runtime notices](./notices/)

License: to be added

## AI disclosure

OpenAI Codex wrote the interface markup, stylesheet, interaction code, Playwright verification script, and documentation. For this release it applied the supplied Blue Amber palette, prepared the static package, extended the verification script, and updated this README. The model, tokenizer, inference worker, example data, and benchmark measurements came from the previous core.

## Publish or rebuild

Place these files, including `.nojekyll`, at the root of the public `fool-me-once` repository and push with Git. In **Settings → Pages**, choose **Deploy from a branch**, then select the branch and **/ (root)**. Open `/fool-me-once/` on the resulting project site. The bundled weights exceed GitHub’s browser upload limit but fit its Git file limit. [Pages setup](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site) · [GitHub file limits](https://docs.github.com/en/repositories/working-with-files/managing-large-files/about-large-files-on-github) · [Pages size limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) · [Package measurements](./summary.json)

The checked-in production build is ready to serve. To rebuild it in `source/dist/` with Node.js 22 or newer, run the following from the repository root.

```sh
cd source
mkdir -p public
cp -R ../models ../notices public/
cp ../.nojekyll public/
npm ci --ignore-scripts --no-audit --no-fund
npm run build
```

Install a browser with `npx playwright install chromium`, or set `CHROMIUM_EXECUTABLE_PATH` to a local Chromium executable. From `source/`, run `npm run --silent verify:ui` to test the committed site and refresh the screenshots, or pass `-- dist` to test a rebuilt candidate.
