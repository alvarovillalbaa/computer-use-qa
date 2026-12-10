# Check the scope when reading a field

An accessible role and name describe a set of elements at the moment
Playwright resolves the locator. A scoped value check needs one visible
container, one visible control with the expected role and name inside
it, and the expected value on that native control. Playwright resolves
locators again as it waits, so a count taken at the start can become
stale while the page rerenders.
[Playwright locator semantics](https://playwright.dev/docs/locators#locating-elements)

Browser QA intersects the first and last matches of the visible
container locator. With one container, both point to the same element.
With zero or several, the intersection is empty. The child lookup then
uses that live intersection. Within an eligible container, the value
poll checks the count and the native field's exact value together.
[Playwright locator intersection](https://playwright.dev/docs/api/class-locator#locator-and)

## Worked example

The stored check looks for a textbox named **Reading room alias**
inside the **Reading room preferences** form. It expects
`Cobalt Annex`.

| Observation | Visible forms with the requested name | Visible matching fields | Result |
| --- | ---: | ---: | --- |
| The form is restoring its values | 1 | 1, displaying `Restoring…` | Wait |
| A second form appears with no alias field | 2 | 1, displaying `Cobalt Annex` | Wait |
| The second form disappears | 1 | 1, displaying `Cobalt Annex` | Pass |

Counting fields alone in the second row would miss that the named
form has become ambiguous. The scripted test presents all three
observations. The Chrome fixture keeps the second form visible, so
replay fails the scoped value step.

```sh
node --test --test-name-pattern 'a scoped value check waits' test/trajectory.test.mjs
```

The check identifies elements through the current accessible names.
A later rerender can replace a form and field while preserving those
names. The assertion describes the observed UI state at the matching
poll. [Lab verification and scope](../../../lab/docs/results/2026/11-20/browser-qa-scope-rerender.md)
