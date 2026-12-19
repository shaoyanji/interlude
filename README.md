# Interlude

Interlude runs in a Chrome extension or on a static site. It turns a conversation into an editable brief, a BAGUA 1.9i evidence audit and a portable packet for the next agent. It can also capture goals before the first reply. No API key or inference service is required.

## From the first goal to the next agent

1. Choose **Set goals**. Write goals or copy an extraction prompt into your current chat. Import the agent's reply through **New conversation**.
2. Review the goals, constraints, success criteria and next step. **Add next round** accepts a transcript with speaker labels such as `You:` and `Claude:`, or an array of messages with `role/content` or `sender/text`.
3. Review the session brief and trigram audit. Correct an annotation or link a source. Add a reflection under **Before you resume**.
4. Under **Handoff**, choose **Data** to copy or download JSON, YAML, TOML or TOON. Import the same packet to resume or change format. Older Interlude 1 and 2 JSON handoffs upgrade on import. Markdown is a reading copy.
5. Choose a receiving agent and copy its prompt into the next chat. Each new round keeps the goals and appends the prior context to a flat history. The next round gets a fresh audit. [Agent contract](site/llm.txt) · [Schema](site/interlude.schema.json) · [Example](site/example.json) · [Model guidance](site/profiles.md)

The analysis uses English-language rules and reports sources cited in the text. Review inferred intent, unresolved questions and source links before relying on them. The entropy statistic is Shannon entropy of lowercased words. The graph samples 32-word windows. [BAGUA reference](https://gist.github.com/shaoyanji/f82dee15acf675059ff32daccaf75e75)

Processing occurs in the browser. **Save** retains a full local snapshot for that origin, including a transcript when present. Use **Library** to reopen or remove it. An export can contain verbatim excerpts, source names and prior rounds. Check the preview before sharing.

## Development

Use Node.js 22 or newer and npm. The preview command also uses Python 3.

```sh
npm ci
npm test
npm run preview
```

The build compiles the schema validator ahead of time for Manifest V3, bundles format libraries and includes their license notices. It writes the Chrome extension to `dist/extension` and the Firefox extension to `dist/firefox`. The site and both extensions share the entry page in `extension/index.html`. Run `npm run build` after edits. Load a built directory so the compiled codecs are available.

## Shipping options

- **Chrome unpacked** — extract `dist/site/interlude.zip` or use `dist/extension`. In `chrome://extensions`, enable Developer mode, select Load unpacked and choose the folder containing the manifest.
- **Firefox** — extract `dist/site/interlude-firefox.zip` or use `dist/firefox`. Open `about:debugging#/runtime/this-firefox`, select **Load Temporary Add-on** and choose `manifest.json`. The Firefox manifest uses a Gecko event page and the fixed ID `interlude@shaoyanji.github.io`. A permanent install needs a signed build through [addons.mozilla.org](https://addons.mozilla.org/developers/).
- **GitHub Pages** — set Settings → Pages → Source to GitHub Actions. Run **Ship Interlude** from the default branch with **Publish GitHub Pages** selected. It builds and tests the site before deploying `dist/site`. All links resolve relative to the project path. The site includes the Chrome and Firefox extension downloads, `index.html`, `llm.txt`, `llms.txt`, the schema and an example.
- **Other static hosting** — extract `dist/interlude-pages.zip` into any static web root. All runtime dependencies ship with the app.
- **Versioned release** — set matching package and manifest versions, refresh the lockfile and push a matching tag such as `v3.0.0`. **Ship Interlude** prepares a draft GitHub Release with the Chrome, Firefox and Pages archives and SHA-256 sums. Verify the download and publish the draft when ready.
- **Chrome Web Store** — upload the extension ZIP to the developer dashboard. Supply the store listing, screenshots, data disclosures and support details. Submit for review separately. [Chrome publishing guide](https://developer.chrome.com/docs/webstore/publish)

The workflow also provides downloadable build artifacts on pull requests, pushes to master and manual runs. Verify downloaded archives from the same folder with `sha256sum -c SHA256SUMS`.
