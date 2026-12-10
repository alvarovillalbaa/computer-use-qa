# Identify replies in a changing chat thread

Open Evals asks the Browser QA driver for one assistant reply per user
message. A position is sufficient on a page that keeps all previous
replies mounted in order and appends exactly one new reply at the end.
Playwright resolves a locator against the current DOM each time it
acts. If the page prepends a reply, a locator for the old item count
can point to a completed answer from an earlier turn. [Playwright locator guide](https://playwright.dev/docs/locators#locating-elements)

For a chat that reorders or remounts replies, set
`"responseIdAttribute": "data-response-id"` in the browser target
configuration. Give each element matched by `responseSelector` a
unique, stable ID for its logical reply. Place the ID on the reply
when it first renders, and preserve it when the reply streams,
moves, or is replaced in the DOM. Attribute names use `data-` plus
a lowercase letter and up to 63 lowercase letters, digits, or
hyphens. Values use 1–128 ASCII letters, digits, periods, underscores,
colons, or hyphens and start with a letter or digit.
[Open Evals target configuration](../../../open-evals/docs/scenario-campaigns.md#browser-and-realtime-targets)

## Worked example

Before sending the first question, the driver records the existing
ID `welcome`. The page prepends `answer:0`, so the displayed order
becomes `[answer:0, welcome]`. The old count is 1, and index 1 still
contains `welcome`. The set of newly seen IDs contains only
`answer:0`. The driver reads the answer from the element with that ID
once the completion marker is present on the reply or a descendant.

On the second turn, `welcome` can reappear after being unmounted.
The driver remembers it from the first turn, so only `answer:1` is
eligible. When the page exposes missing, malformed, duplicated, or
ambiguous reply IDs, the target stage fails before a judge can score
the transcript. The target configuration must describe a view where
only the submitted turn introduces an unseen reply ID while the driver
is waiting. Keep background history loads and unsolicited messages
outside that view. For streaming replies, set `completionSelector`
so completion and text are read from the same identified reply.

This check establishes which DOM reply is recorded. The judge still
decides whether that reply answers the question.
[Lab browser and replay check](../../../lab/tests/integration/browser-reply-identity.test.mjs)

When sealing a campaign that uses this driver, pin both `chat-target.mjs`
and `qa.mjs`. The entry imports the reply-selection rules from the second
file. [Open Evals target file set](../../../open-evals/docs/scenario-campaigns.md#pin-a-multi-file-target)
