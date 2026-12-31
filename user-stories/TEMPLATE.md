# Story format

A story records one meaningful user action and why it matters. Use actual permission roles,
visible control names and current form fields. Keep implementation contracts in the repository's
authoritative decision record, instructions in guides and runnable scenarios in the test suite.

Create stories beside this template. Copy the example below, change its ID and links, and
replace the example with the actual action. Keep the maintenance guidance in TEMPLATE.md.
Omit Coverage when no useful test link exists. For forms, record each visible label, control,
required state, default, limits and conditional behaviour in a field table. For library and
operator actions, describe inputs, defaults, controls and results as in the example.

## Story example

````markdown
# US-SCOPED-01 — Read scoped models

As an application developer, I want to query records within an authorized scope so that unrelated records stay out of my results.

**Status:** Current
**Access:** Host supplies a valid key for each scoped model query
**Entry:** `Model.forScope(scopeId, adapterOptions?)` or `withScopes(s => s.applyScope(scopeId))`
**Documentation:** [Guide](../docs/reference/scope-contract.md#read-and-query-builder-enforcement)
**Source:** [mixin.ts](../src/mixin.ts)
**Coverage:** [scoped_model.spec.ts](../tests/scoped_model.spec.ts)

## Acceptance criteria

- Apply the named scope separately to scoped relation preloads, existence checks and aggregates. A missing decision fails with `E_SCOPED_MODEL_MISSING_READ_SCOPE` on reads and bulk updates, deletes, increments or decrements.
- Leading `orWhere`, `clearWhere`, aliases, clones, pagination and derived `groupLimit` queries preserve scope. Inspecting `toSQL()` before adding filters preserves Lucid precedence and explicit `wrapExisting()` groups.
- On a scoped root, `union` and `unionAll` reject bare callbacks and plain database builders. An explicitly unscoped root bypasses that branch check. An explicit `Model.unscoped()` branch is accepted even on a scoped root. A model branch with no decision fails its own scope check. Do not rely on the root to restrict other branches. Check [each branch](REFERENCE.md#query-boundaries).
- `Model.unscoped(adapterOptions?)` explicitly opts into cross-scope access unless disabled, when it raises `E_SCOPED_MODEL_UNSCOPED_DISALLOWED`.

## User flow

```mermaid
flowchart TD
    A["Choose the authorized scope for each query"] --> B["Filter, inspect or combine results"]
    B --> C{"Every query has an allowed scope decision?"}
    C -->|No| D["Correct the missing or invalid decision"]
    C -->|Yes| E["Read rows or apply the requested bulk operation"]
```

## Code flow

```mermaid
flowchart TD
    A["forScope or applyScope validates the key"] --> B["setQueryScope stores scoped state"]
    U["unscoped"] -->|Allowed| B1["setQueryScope records explicit opt-out"]
    U -->|Disabled| X["Refuse unscoped access"]
    B --> C["On a scoped root wrapUnion checks any union branches"]
    C -->|Unsupported| E
    B -->|No union| D
    C -->|Registered state or scoped model| D["wrapApplyWhere checks mapping and query state"]
    B1 -->|No union branch restriction| D
    N["Plain Model.query without a scope decision"] -->|Union| E
    N -->|Other reads| D
    D -->|Absent| E["E_SCOPED_MODEL_MISSING_READ_SCOPE"]
    D -->|Scoped| F["applyScopedWhereStack restores groups and adds qualified equality"]
    F --> G["Lucid compiles and executes the query"]
    D -->|Explicit opt-out| G
```

**Code references:** [mixin.ts](../src/mixin.ts), [state.ts](../src/state.ts), [validation.ts](../src/validation.ts), [query_builder.ts](../src/query_builder.ts), [where_stack.ts](../src/where_stack.ts), [table_reference.ts](../src/table_reference.ts)
````

## Actions without input fields

Replace the field table with a short list of controls and their visible results. Do not create
empty or artificial field rows. For example, the result of a command can be described as follows.

```markdown
## Acceptance criteria

- Report the result and explain what the caller can do if the operation fails.
```

Use the actual control and behavior in the product. Include confirmation controls and relevant
cancellation or failure results when they affect the action. Keep both diagrams in these stories.

## Writing and maintenance rules

- Use one story per meaningful outcome. An inseparable set of controls may share a story;
  independently useful actions deserve their own. Create and edit are distinct actions.
  Keep inputs, decisions and recovery focused on that one action; do not create stories for its
  internal guards, helpers or technical variants.
  When splitting, preserve the original ID/path for one outcome and give the other the next unused
  ID; update catalogue references and counts together.
- Include every relevant field, including conditional and read-only fields. Record exact labels,
  required/optional state, defaults, limits, available options and dependent choices. For dynamic
  choices, describe their source and filtering rules rather than listing transient data.
- Edit forms include current-value prefills. API/library/CLI actions document real argument names,
  required values, omission/null defaults, flag/prompt behavior and limits. Verify what callbacks
  receive before assigning host policy to them.
- Move repeated or lengthy field lists, technical schemas and protocol details to one cohesive
  repository guide/reference with a direct section link. Keep relevant controls, outcomes and
  action-specific differences clear locally; do not make readers chase several links for a form.
- Keep acceptance criteria concise and observable. Avoid detailed test scripts and exhaustive
  backend guarantees; keep those in tests and the authoritative decision record.
- Keep identifiers and filenames stable. Add the next unused identifier within the area. Retain
  intent and mark availability when a feature disappears, unless retirement is explicitly authorized.
- Use the availability definitions below. Explain unavailable entries and identify historical or
  intended controls clearly. Retention does not promise restoration or authorize new functionality.
  State opt-in capabilities and required hooks; trace account-state and permission requirements
  for this operation instead of copying them from a neighboring action.
- An optional **Coverage:** test link identifies supporting tests; it does not claim they were run.
  Keep runtime results separate from source-reviewed availability.
- Verify source rather than inheriting stale copy. Update the index (README.md), coverage matrix
  (COVERAGE.md), shared reference (REFERENCE.md) and decision gaps (GAPS.md) alongside affected stories.
  Adapt these names to the repository's established equivalents.
- Reconcile copied examples in TEMPLATE.md too. Close review findings with source evidence for
  each correction; green checks alone do not establish that an inaccurate claim is fixed.
- Record differences between agreed targets and current implementation in the gaps record without
  silently changing either. “New” in the coverage matrix means newly documented, not newly implemented.

## Availability definitions

| Status   | Meaning                                                                 |
| -------- | ----------------------------------------------------------------------- |
| Current  | Exposed, subject to stated roles, configuration and conditions          |
| Hidden   | Implementation remains but its ordinary entry or trigger is unavailable |
| Removed  | Historical capability has no current product entry                      |
| Demo     | Available only in the specified demo context                            |
| Operator | Installation, hosting or recovery outside the ordinary application UI   |
| Planned  | Agreed target without an ordinary implemented journey                   |

Read Status with Access and Entry. A configured feature switch is a condition, not proof of removal.
Current describes availability, not a browser test result. Preserve equivalent repository status
semantics and explain their mapping where an established scheme differs.

## Diagram conventions

- Every story has User flow and Code flow sections, each containing a Mermaid flowchart. The first
  uses screens, actions, decisions and outcomes a person understands; the second names the actual
  implementation. Link supporting files under Code references.
- Keep diagrams focused on the action. Include meaningful choices, cancellation, refusal, failure
  and recovery where they affect the journey; avoid repeating every validation or security rule.
  Use the owning handler/service/transaction as the default code-flow unit. Group routine field/proof
  validation into one boundary with one refusal path; field rules stay in criteria or a reference.
  Expand only for materially different access, persisted effects, commit/consumption or recovery.
  Preserve material ordering without making a node for each field, message or helper.
- Trace producers and consumers: entry, handler, state or service, persistence where applicable
  and resulting UI. A retained component or setter alone does not prove a reachable journey.
- Distinguish server writes, device preferences and read-only actions. Verify the demo's actual
  path. Do not infer server authorization from hidden controls.
- Trace each client and authentication strategy separately. Show actual response fields and
  prerequisite-token sources; browser rendering, API acknowledgements and audit events may differ.
  Keep real calls on the branches that execute them, including client-specific queries.
- Place guards and validation before the operations they govern. Include early no-op returns,
  scope/replacement effects and refusals that consume proof or leave committed state in place.
  Distinguish confirmation/completion recipients and attempted cleanup from guaranteed removal;
  show recovery when these differences affect the action. Bounded counts describe the current run.
- Code labels must name existing symbols or explicitly identify absent/intended controls. State
  the scope when a diagram stops at a shared boundary.
- For Hidden, Removed or Planned features, label the intended user flow as unavailable. Show the
  actual missing entry/trigger and retained support in the code flow without implying execution.
- Reconcile labels and branches against source. Parse changed Mermaid diagrams and inspect
  representative rendering; report any check that could not be completed. Syntax validation does
  not establish behavioral correctness or prove a browser journey was exercised.

## Verification and sign-off

Agree whether the task covers a catalogue baseline, named stories or an agreed finding list.
Sign off that scope only after reconciling it with source and obtaining the applicable checks and
required review. In the existing handoff or final response, record the reviewed scope/source and
content revision, supporting source references and finding dispositions, actual checks/skips/limits,
review outcome when required, and delivery/PR state. CI evidence must match the final published
head. Keep source review, documentation checks and runtime journeys distinct.

For correction rounds, verify the agreed items and affected guarantees; record unrelated new
observations separately. Recheck introduced defects and invalidated review evidence while retaining
acceptance for unaffected content. Closing the latest finding list establishes that list's closure;
a catalogue-wide baseline claim needs reconciliation of the agreed catalogue scope. Preserve the
requested merge boundary; catalogue work grants no merge permission.
