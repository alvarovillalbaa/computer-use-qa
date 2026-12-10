# Browser QA

Browser QA explores functional paths on an approved staging origin. It uses Playwright accessibility snapshots and a short list of covered interactions and paths to propose browser actions. It checks each distinct discovered path in a fresh browser context and skips exact duplicates of active trajectories. Review drafts before storing them. Stored trajectories replay through accessible locators and explicit assertions without calling the discovery model.

## Start locally

```sh
npm ci
npx playwright install chromium
QA_ALLOWED_ORIGINS=https://staging.example.com node --env-file="$HOME/.config/gen-3660/provider.env" server.mjs
```

Open `http://127.0.0.1:4173`. Enter an approved staging URL. Choose up to three discovery paths, or select **Replay only** to run the stored suite. The URL stays fixed while the run is active. Editing it clears the previous suite and results. **Refine** saves edited JSON actions after verification. **Store** verifies the steps currently in the editor in a clean browser session before storing them. **Discard** removes the trajectory from the active suite.

New discoveries start alongside stored replays. Each run uses up to four browser contexts at a time, and replay results appear in suite order. [Mixed-run verification](docs/results/2026/11-18/mixed-run-verification.json)

Identical discoveries share one fresh verification in the same run. If that verification fails, each affected exploration reports its own incomplete result. A new run verifies the path again. Stored trajectories each run independently. [Duplicate verification](docs/results/2026/11-18/discovery-confirmation-verification.json)

Incomplete explorations appear in goal order alongside replay results. Each entry shows the failure category, how many proposals were requested, and how many steps completed. If clean replay failed, the entry includes the failed step. Discovery details are kept in the run response. [Discovery diagnostics verification](docs/results/2026/11-18/discovery-diagnostics-verification.json)

While the same destination is open, unsaved editor changes survive suite refreshes and actions on other trajectories. The card marks edits that are still unsaved.

Each discovery can request up to 12 proposals. Invalid proposals and failed read-only assertions are reported to the model so it can try another approach. A discovery, a refinement, and a draft being stored must end with a passing assertion and then pass replay in a fresh browser context. Add a check after the final interaction, such as the destination or the visible search result. Previously stored trajectories also support playback under their original rules. [Editor outcome verification](docs/results/2026/11-18/final-edit-assertion-verification.json)

An `assert-text` step waits for a visible exact match. It can pass when the same text also appears in a hidden component, such as a second layout. A visible partial match fails. [Text assertion verification](docs/results/2026/11-19/visible-text-verification.json)

Before sending an interaction during discovery, Browser QA checks that the exact role and name match one control. If the count is zero or greater than one, the next proposal receives the match count and a fresh snapshot. An error from a dispatched interaction ends that discovery because the action may already have taken effect. [Control recovery verification](docs/results/2026/11-18/control-recovery-verification.json) · [Playwright locator count](https://playwright.dev/docs/api/class-locator#locator-count)

When multiple forms or panels have the same control, add `within` with the accessible role and exact name of the intended container. For example, `{"action":"click","role":"button","name":"Save collection","within":{"role":"form","name":"Reading room preferences"}}` targets the button within that form. Use the same scope on the resulting text or field assertion. The container must have one visible match. A missing or ambiguous scope prompts a new proposal during discovery and fails that step during replay. Path assertions still apply to the whole page. [Scoped control verification](docs/results/2026/11-19/scoped-controls-verification.json)

Select **Stop run** to cancel pending discovery requests, close the active browser contexts, and skip queued work. The page keeps the target locked until the server finishes cleanup. The stopped run saves zero drafts. A client disconnect uses the same cleanup path. [Stop verification](docs/results/2026/11-19/operator-stop-verification.json)

Use a `select` step to choose an option in a native dropdown or list. Provide the control’s accessible `role` and `name` and the option’s visible `label`. An `assert-path` step waits for the exact pathname and query on the approved origin, including when the app updates its route after the interaction returns.

An HTTP 5xx response for the main page fails that trajectory, even if the expected URL and text appear. If it happens when opening the page, discovery stops before requesting a proposal. Other trajectories can complete in the same run, and an error confined to an iframe or asset leaves the main page checks available. [Chrome verification](docs/results/2026/11-19/main-document-http-error-verification.json)

Use `assert-selected` to check that a named option is currently selected in a native `combobox` or `listbox`. For example, `{"action":"assert-selected","role":"combobox","name":"Collection","label":"Cobalt"}` waits for the visible Collection dropdown to select Cobalt. Use the option’s exact accessible name as `label`. This can check a saved selection after the form reloads. [Selection verification](docs/results/2026/11-18/selected-option-verification.json) · [Playwright locator scoping](https://playwright.dev/docs/locators#matching-inside-a-locator) · [CSS selected state](https://drafts.csswg.org/selectors/#checked)

Use `assert-checked` with the exact accessible name of a checkbox, radio button, or switch. Set `checked` to a JSON boolean. The assertion waits for a visible control in that state. Use `check` or `uncheck` on a checkbox and `click` to toggle an accessible switch.

Both `assert-checked` and `assert-selected` require one visible control with the exact role and name. Use `within` when a second form contains a control with the same name. The check can wait for a control to return after a form rerenders. [Control state verification](docs/results/2026/11-19/unambiguous-control-state-verification.json)

Use `assert-value` to check the current value of one visible native text field after a save or rerender. Supply its exact accessible `role` and `name` and the expected literal `value`. For example, `{"action":"assert-value","role":"textbox","name":"Reading room alias","value":"Cobalt Annex"}` checks the value the user would see in the field. An empty string checks that a field cleared. Whitespace is significant and password fields are excluded. [Saved value verification](docs/results/2026/11-19/saved-value-verification.json)

Each poll checks the control’s identity and value in the same page observation. A native input named “Search collection” and a visible custom search box with the same accessible name make the check ambiguous, even if the input already contains the expected value. During a rerender, the assertion can pass once the available matches resolve to one native field with the expected value. A hidden copy is ignored. If the duplicate belongs to another named form, use `within` to check the intended form. [Field identity regression](../lab/docs/results/2026/11-20/browser-qa-field-identity.md)

The named container must still have one visible match when Playwright
resolves the scoped locator during the check. A second matching form
can make the check ambiguous even when it contains no similar field.
[Scoped replay and worked example](docs/references/scoped-replay-identity.md)

Include a fragment in `assert-path` to check it explicitly, such as `/app#/settings`. Assertions without a fragment still check the pathname and query. Discovery and coverage use route labels that omit query parameters.

Set `QA_CHROME_PATH` to use an existing Chrome executable. Discovery defaults to `gpt-6.2-sol`, the model used in the live fixture run. Set `QA_DISCOVERY_MODEL` to override it. The browser starts in its own context and follows only the approved origin. Use staging data for which you authorize functional interaction and model processing of the page snapshots. Browser state and trajectories live in the ignored `data/` directory. Prerequisites for discovery are `OPENAI_API_KEY` and a browser that the runtime can launch.

## Verification

Open Evals can use conversation-stable reply IDs when a chat thread
reorders replies or remounts them during streaming.
[Reply identity and worked example](docs/references/chat-reply-identity.md)

`node --test test/trajectory.test.mjs` checks URL scoping, recovery within discovery, the proposal limit, native search input roles, and clean replay through an instrumented browser interface. The HTTP test starts three discoveries concurrently and exercises refine, store, replay, and discard while preserving 100 existing trajectories. A two-turn chatbot fixture verifies that the Open Evals driver waits for a completion marker on the new reply or inside it before reading the text. [Safari UI verification](../lab/docs/results/2026/11-18/gen-3660-safari-ui.md) · [Current offline suite](../lab/docs/results/2026/11-21/standalone-node-source-suites.md)

`node scripts/verify-native.mjs` runs the app and a fictional library on loopback in sandboxed Chrome. Use `QA_CHROME_PATH` if Playwright’s Chrome is unavailable. The check uses scripted model replies and exercises parallel discovery, refinement, storage, passing and failing replay, and discard through the real UI. [Native loopback verification](docs/results/2026/11-19/native-loopback-verification.json)

GPT-6.2 Sol discovered three Cedar Atlas paths in parallel through the actual request handlers and an instrumented browser interface. The first run returned HTTP 400 because Responses JSON mode required the word “JSON” in the input. The corrected run produced three drafts, including a search using the `searchbox` role. Invalid refinement failed, the edited draft passed storage and replay, and discarding it removed it from the next replay. Review and replay used zero model calls. A separate Safari fixture replayed the actual steps against native HTML controls and rejected an intentionally wrong assertion. Managed-shell Playwright launch still failed before opening a page. [Live and offline verification](docs/results/2026/11-18/browser-qa-live.json)

`node scripts/verify-recorded-discovery.mjs` feeds those 11 archived provider replies through the current handler with sandboxed Chrome on a reconstructed Cedar Atlas site. It matches each reply by goal, path, and action history. The run reproduced all three drafts, verified the edited search, and replayed every stored trajectory. It caught an exact-text regression at step three. The reconstructed site produced new accessibility snapshots. [Recorded discovery in Chrome](docs/results/2026/11-19/recorded-discovery-native-verification.json)

A later offline Safari fixture selected an option by visible label, waited for a delayed destination in the fixture, reproduced the path through replay, and rejected a wrong query. The run used the current trajectory code and a fixture browser adapter. Ten tests passed. The installed Chrome exited during Playwright launch with sandboxing enabled. [Collection filter verification](docs/results/2026/11-18/collection-filter-verification.json)

The editor verification connected the current frontend script to the actual request handler through a simulated DOM and browser. A failed assertion left its draft unchanged. A passing Store persisted the edited steps, and a late suite response left the newer state and unsaved text intact. [Trajectory editor verification](../lab/docs/results/2026/11-18/gen-3660-trajectory-editor-verification.json)

An offline Safari fixture used native hash changes to verify discovery, fresh validation, and replay of a settings route. The same pathname with a different fragment failed at its assertion, and a legacy pathname-and-query check passed. Eleven local tests passed. [Hash route verification](docs/results/2026/11-18/hash-route-verification.json)

An in-memory HTTP connection verified that disconnecting during discovery cancels all three pending model requests, closes their browser contexts, and allows another run. A separate replay test verified context cleanup during a pending assertion. Thirteen local tests passed. [Run cancellation verification](docs/results/2026/11-18/run-cancellation-verification.json)

The outcome assertion regression exercised the actual request handler and model chooser with simulated browser and provider responses. A discovery without a final assertion exhausted its 12 proposals and created no draft. The corrected discovery checked the search result, passed fresh replay, and was stored and replayed without further model calls. All 14 local tests passed. [Outcome assertion verification](docs/results/2026/11-18/outcome-assertion-verification.json)

A preferences fixture exercised the actual discovery, store, and replay handlers with an instrumented browser. Replay checked both checkbox states and waited for the switch to update. It failed at the final assertion when the switch stopped updating. All 15 local tests passed. [Checked state verification](docs/results/2026/11-18/checked-state-verification.json)

[GEN-3660](https://app.notion.com/p/41ba1ee8bd0680e3889dcc61a28a0df5) · [OpenAI computer-use sample](https://github.com/openai/openai-cua-sample-app)
