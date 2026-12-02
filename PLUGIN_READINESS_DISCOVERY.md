# Plugin Readiness: Architecture Review and Discovery

## Implemented v1 baseline

Chat-bar plugins may additionally opt in to user-confirmed selected-file input and validated downloadable file results. These are host-mediated handoffs, not direct plugin-to-plugin calls; users choose the receiving plugin, and no credentials are shared.

The app's v1 plugin foundation in `plugin-host.js` and `plugins/` supports UI plugins only. It uses an explicit registry, per-plugin folders, sandboxed iframes without `allow-same-origin`, a versioned and validated message bridge, and default-deny permission grants. The supported permissions are notifications, `google-ai-studio`, `conversation-context`, and `network`; plugins can run with partial grants and request supported permissions when needed. Network access requires explicit consent and is limited to exact HTTPS origins declared in `networkOrigins` or approved through `permissions.request`; the host also reports blocked HTTPS `connect-src` attempts and can ask to approve that exact origin. An approved policy is applied after restarting the plugin, while browser CORS still applies. Manifests can list up to 50 origins. `google-ai-studio` enables only the host-mediated Gemini generateContent operation. The optional chat-bar bridge passes bounded current text; only after the user grants `conversation-context` does the host pass bounded history and attachment blobs from the active chat. It never exposes other chats, host storage, or general device access. The current registry bundles Plugin Creator; there is no bundled `hello-notify` example.

This baseline is intentionally not a third-party marketplace or a claim that arbitrary untrusted code is risk-free. Plugin files are reviewed app content; the registry is explicit, and the static app cannot protect secrets or provide trusted server-side authority. The questions below remain useful for deciding which future capabilities to add and what additional review, testing, or backend support they require.

## How to use this document

This document records the initial architecture review, an improved implementation prompt, and **250 numbered questions**, each with three prompts. The app now has a conservative v1 plugin foundation; the questions remain discovery prompts for future capabilities, not a claim that every possible plugin category is supported:

- **Core**: a launch-blocking decision for the first safe plugin release.
- **Supporting**: details needed to define behavior and acceptance tests.
- **Future**: expansion points to preserve without promising to build them now.

That is 250 parent questions and 750 stage prompts. Answer Core first. Supporting and Future answers can be `TBD`; mark each answer `Must`, `Should`, `Could`, or `Won't` where useful. Do not treat a Future answer as permission to expose a general-purpose host API.

## Current v1 state

- `plugins/registry.json` explicitly lists same-origin plugin folders. The browser does not scan folders automatically.
- `plugin-host.js` validates v1 manifests, permission grants, message size, API version, plugin ID, source frame, and per-run token.
- UI plugins run in sandboxed iframes without `allow-same-origin`; permission-backed APIs include explicitly granted notifications, active-chat context, and the Gemini bridge. Plugins may also opt into the bounded chat-bar contract described in `plugins/README.md`.
- Settings provides enable, disable, permission review, revocation, per-plugin status, and an isolated example plugin.
- The service worker uses network-first behavior for registry and plugin requests where it controls them. Sandboxed iframe assets are not reliably service-worker-controlled, so offline plugin execution is best-effort and not a v1 guarantee; the chat app shell remains available offline.
- There is no plugin access to chat content or app storage, no background/worker plugin type, no marketplace/signature verification, and no server-side capability. Review and trust same-origin plugin files before listing them.

## Pre-plugin baseline review

At the time of the original review, the app was a small, static browser application:

- `index.html` loads one classic script (`script.js`), not an ES module or bundled application.
- `script.js` is one IIFE containing app state, localStorage persistence, DOM references, rendering, event handlers, chat behavior, settings, and the cat animation.
- The persisted state is one JSON value under `three_cat_chat_state_v1`. Storage errors are caught and silently ignored; there is no plugin-specific namespace, quota policy, or migration framework.
- `sw.js` precaches a fixed list of app assets. It has no plugin registry or policy for plugin versioning, updates, or offline bundles.
- The project has no `plugins/` directory, plugin manifest, extension API, permission model, loader, developer documentation, package/build configuration, or test suite.

### Implications and remaining limits

1. Folder discovery is addressed with an explicit registry. Plugin installation still means adding reviewed files and an ID to that registry; there is no folder picker or automatic scan.
2. The runtime keeps plugin scripts out of the host realm. A folder boundary alone remains insufficient isolation.
3. V1 supports only sandboxed UI plugins. Worker/background plugins need a separate threat model and runtime design before implementation.
4. Plugin data, migrations, quotas, export, and deletion are not part of the v1 bridge; do not infer a storage API from host localStorage.
5. A static client app cannot protect API secrets embedded in plugin files or browser storage. Any plugin requiring protected credentials or server-side authority needs an approved backend/proxy design.
6. "Support every possible future plugin" is not a finite acceptance criterion. Grow the small, versioned contract only through explicit, backwards-compatible capabilities and focused review.

### Recommended design guardrails

The v1 implementation adopts these guardrails; additions still require explicit product decisions:

- Keep each plugin's manifest, entry point, styles, and assets inside `plugins/<plugin-id>/`.
- Use an explicit registry and validate IDs, versions, entry paths, and permissions before loading. Dependency resolution is not supported in v1.
- Do not execute plugin code in the host JavaScript realm. V1 uses sandboxed UI iframes and a validated `postMessage` bridge; compute-only plugins need a separate Worker design.
- Default to no permissions. Grant only named capabilities, scope them, make consent visible, and support revocation.
- Keep host internals private. Version the public plugin API independently of the app and provide deprecation windows.
- Isolate plugin errors and resource use so a plugin cannot break core chat. Keep the app functional with zero plugins.
- Avoid `eval`, `new Function`, unrestricted dynamic script loading, embedded secrets, and implicit network access.

## Improved implementation prompt

> **Goal:** Evolve the existing Three-Cat Chat app from its implemented v1 baseline into a maintainable foundation for folder-based plugins. Preserve the explicit registry, validated manifest, isolated UI iframe, versioned bridge, default-deny grants, and working example unless evidence shows a specific flaw. Treat answered Core and Supporting questionnaire items below as requirements. Do not promise support for every imaginable future plugin; add capabilities only through explicit, backwards-compatible contracts.
>
> **Start with an evidence-based review.** Inspect the current HTML, JavaScript, CSS, persistence, and service worker. Summarize the existing architecture, coupling, risks, and migration impact before editing. Identify any unanswered Core decision that changes the trust boundary, installation model, permission model, or need for a backend. Do not invent a product decision for those items.
>
> **Plugin packaging and discovery:** Each plugin must be self-contained in `plugins/<plugin-id>/`, with a validated manifest, entry point, and its own required assets. Define how the host discovers plugins; do not assume browsers can list a directory. Use a static registry, generated index, or user-approved folder import according to the requirements. Reject unsafe paths, duplicate IDs, malformed manifests, unsupported API versions, and missing assets.
>
> **Runtime and security:** Define the trust model before loading code. Never load untrusted plugin code into the host page's JavaScript realm. Use an appropriately isolated runtime, a narrow versioned host bridge, strict message schemas, per-plugin capability grants, timeouts/cancellation, and cleanup on disable or failure. Validate both message source and payload; do not use `origin === "null"` as an identity check for sandboxed frames. Do not expose the host DOM, raw localStorage, chat internals, credentials, or unrestricted network access. If the chosen design cannot provide the requested isolation in a static app, state that limitation and propose the smallest required hosting/backend change.
>
> **Host architecture:** Separate plugin discovery, manifest validation, lifecycle, permissions, bridge/API, storage, and UI integration from the existing chat code. Preserve current chat, history, settings, accessibility, responsive behavior, reduced-motion behavior, and offline behavior when no plugins are installed. Keep plugin settings and data namespaced; define migrations, quotas, export, and deletion instead of treating app storage as a plugin API.
>
> **Lifecycle and user control:** Specify install/discover, validate, consent, enable, initialize, active, suspend, disable, update, uninstall, and recovery states. The user must be able to inspect plugin identity and requested capabilities, deny or revoke grants, disable a failing plugin, and remove plugin-owned data. Plugin failure must not stop chat or other plugins.
>
> **Deliverables:** Provide a short architecture decision record for runtime isolation, discovery, permissions, API versioning, and storage. Implement the agreed plugin contract and schema, host manager, safe loading path, minimal plugin-management UI if required, one example plugin in its own folder, developer documentation, and focused automated tests. Keep service-worker caching/versioning consistent with the chosen plugin update and offline policy. Do not add a marketplace, remote update service, backend, or broad capabilities unless the requirements approve them.
>
> **Acceptance criteria:** The app works unchanged with no plugins; a valid example plugin can be discovered and enabled; malformed or incompatible plugins are rejected with actionable errors; denied permissions stay denied; invalid bridge messages and plugin exceptions are isolated; disable/uninstall runs cleanup and follows the data-retention policy; app and plugin assets behave as specified offline; keyboard, screen-reader, mobile, reduced-motion, and storage-failure paths remain usable. Run the existing and new checks, inspect desktop and mobile renders, report known limitations, and do not claim a security boundary that the implementation does not actually enforce.

## Discovery questions

### 1. Product goals and scope

1. **Outcome** — Core: What outcome must the first plugin deliver? Supporting: How will users recognize that outcome? Future: Which adjacent outcomes should remain possible?
2. **Users** — Core: Who will install or enable plugins? Supporting: What technical skill can be assumed? Future: Will administrators manage plugins for other users?
3. **Launch scope** — Core: Which plugin capability is in the first release? Supporting: Which capabilities are explicitly excluded? Future: What later release would expand the scope?
4. **Value** — Core: What user problem justifies plugins? Supporting: How is that problem handled today? Future: What new workflows could plugins unlock?
5. **Compatibility** — Core: Must the app remain useful with zero plugins? Supporting: Which current flows are non-negotiable? Future: Could plugins become required for any edition?
6. **Definition of ready** — Core: What does "plugin-ready" mean for v1? Supporting: Which observable behaviors prove it? Future: How should readiness evolve by release?
7. **Non-goals** — Core: What must the first plugin system not do? Supporting: Which tempting features should wait? Future: Which non-goals may be revisited?
8. **Success measures** — Core: Which metric indicates a successful plugin foundation? Supporting: How will it be measured without invasive tracking? Future: What ecosystem health metrics might matter?
9. **Product ownership** — Core: Who approves plugin capabilities? Supporting: Who resolves conflicting requests? Future: Will there be a plugin governance group?
10. **Release strategy** — Core: Is this an internal prototype or a user-facing release? Supporting: Which rollout or rollback path is required? Future: Could plugins be enabled by plan or organization?

### 2. Plugin types and capability categories

11. **Plugin taxonomy** — Core: Which plugin types are allowed initially? Supporting: How are types distinguished in a manifest? Future: Which new types may need separate runtimes?
12. **Chat tools** — Core: May plugins add actions the assistant can invoke? Supporting: How are tool inputs and outputs constrained? Future: Could tools support streaming or long-running jobs?
13. **Composer commands** — Core: May plugins add slash commands? Supporting: How are names, arguments, and collisions handled? Future: Could commands become contextual suggestions?
14. **Message processing** — Core: May plugins inspect or transform messages? Supporting: At what point in the send/receive flow? Future: Could multiple processors be composed safely?
15. **Model providers** — Core: Are alternate model providers in scope? Supporting: Who owns credentials and request routing? Future: Could providers advertise model capabilities dynamically?
16. **Interface additions** — Core: May plugins add visible interface elements? Supporting: Which one or two extension points are allowed? Future: Could the app support plugin-defined panels?
17. **Themes and appearance** — Core: May plugins change visual tokens? Supporting: Which colors or assets are user-overridable? Future: Could a theme package be a distinct plugin type?
18. **Data connectors** — Core: May plugins connect external data sources? Supporting: What data may be read or written? Future: Could connectors expose user-defined sync schedules?
19. **Background work** — Core: Can plugins run when not visible? Supporting: What work and duration are acceptable? Future: Could background tasks use a host scheduler?
20. **Capability boundaries** — Core: Which capabilities are explicitly forbidden? Supporting: How are unsupported requests reported? Future: Who can approve a new capability class?

### 3. Users, authors, and trust

21. **Plugin authors** — Core: Who may author plugins at launch? Supporting: How are authors identified? Future: Could external community authors participate?
22. **Trust levels** — Core: Are plugins first-party, trusted third-party, or untrusted? Supporting: What evidence establishes each level? Future: Could trust change after publication?
23. **Install sources** — Core: Where may plugins come from? Supporting: How is each source displayed to users? Future: Could private or enterprise registries be supported?
24. **Default state** — Core: Are discovered plugins disabled by default? Supporting: What user action enables one? Future: Could approved plugins be pre-enabled by policy?
25. **Identity proof** — Core: Is publisher identity required? Supporting: What verification is practical for v1? Future: Could identities be cryptographically signed?
26. **Review process** — Core: Must a plugin be reviewed before use? Supporting: Who performs the review? Future: Could review levels differ by permissions?
27. **Organization control** — Core: Can an organization restrict plugins? Supporting: What policy controls are needed? Future: Could policy be centrally synchronized?
28. **Updates and trust** — Core: Does an update require renewed approval? Supporting: Which changes trigger re-consent? Future: Could users pin a trusted version?
29. **Untrusted code** — Core: Must arbitrary third-party code be supported? Supporting: What hostile behavior is in scope? Future: Could stronger isolation be required for public plugins?
30. **User responsibility** — Core: What risk information must users see? Supporting: How is it explained without false reassurance? Future: Could users set different trust policies?

### 4. Plugin manifest and metadata

31. **Manifest format** — Core: What file format describes a plugin? Supporting: Which schema version validates it? Future: Could the format support signed extensions?
32. **Plugin identifier** — Core: What makes an ID unique? Supporting: Which characters and length are permitted? Future: Could IDs be reserved for publishers?
33. **Display metadata** — Core: Which name and description are required? Supporting: Are icon, author, and homepage fields needed? Future: Could metadata support localized variants?
34. **Entrypoints** — Core: What entrypoint does each plugin type require? Supporting: How are paths resolved and validated? Future: Could multiple entrypoints be conditionally selected?
35. **API compatibility** — Core: Which host API version must a plugin declare? Supporting: How are incompatible versions rejected? Future: Could plugins declare a version range?
36. **Permissions** — Core: How are requested capabilities listed? Supporting: Which rationale is shown to users? Future: Could permissions be split into finer scopes?
37. **Plugin settings** — Core: Can a plugin declare settings? Supporting: What types, defaults, and bounds are allowed? Future: Could settings schemas support dependent fields?
38. **Dependencies** — Core: Are plugin dependencies allowed in v1? Supporting: How are missing dependencies reported? Future: Could optional dependencies be resolved?
39. **Integrity metadata** — Core: Must asset hashes be recorded? Supporting: How are mismatches handled? Future: Could manifests be signed or attested?
40. **Validation failures** — Core: Which manifest errors block loading? Supporting: How are line and field errors shown? Future: Could authors get a validation tool?

### 5. Folder layout and discovery

41. **Folder contract** — Core: What files must every plugin folder contain? Supporting: Which files are optional? Future: Could folders include platform-specific builds?
42. **Registry** — Core: How does the host learn plugin IDs? Supporting: Is the registry hand-edited or generated? Future: Could multiple registries be merged?
43. **Local installation** — Core: Will users place folders manually? Supporting: Is a file or folder picker needed? Future: Could drag-and-drop installation be supported?
44. **Filesystem limits** — Core: Must the app run from a static web host? Supporting: How are browser directory-access limits handled? Future: Could a desktop shell expose native folders?
45. **Safe paths** — Core: Which paths may a manifest reference? Supporting: How are traversal and encoded paths rejected? Future: Could assets come from signed package archives?
46. **Asset ownership** — Core: Must assets stay within the plugin folder? Supporting: Are shared assets prohibited? Future: Could a host-managed shared asset library exist?
47. **Discovery timing** — Core: Are plugins discovered at startup or on demand? Supporting: Can the registry refresh without reload? Future: Could discovery be incremental?
48. **Missing folders** — Core: What happens when a registered folder is absent? Supporting: Is the plugin hidden or marked unavailable? Future: Could the host repair or relink it?
49. **Ordering** — Core: How are plugins ordered in the manager? Supporting: Can users pin or sort them? Future: Could plugins declare a preferred grouping?
50. **Duplicate IDs** — Core: Which duplicate wins, if any? Supporting: How is the conflict surfaced? Future: Could publisher namespaces resolve collisions?

### 6. Runtime and isolation

51. **Trust boundary** — Core: What code is treated as untrusted? Supporting: Which attacker capabilities are considered? Future: Will public distribution require a stronger boundary?
52. **Runtime type** — Core: Do plugins need UI, computation, or both? Supporting: Which runtime fits each type? Future: Could WebAssembly or another runtime be considered?
53. **Host origin** — Core: Will plugins share the app origin? Supporting: What isolation is possible on the chosen host? Future: Could a separate plugin origin be provisioned?
54. **Execution timing** — Core: When may plugin code first execute? Supporting: Must enablement be explicit? Future: Could approved plugins auto-start under policy?
55. **Initialization** — Core: What must initialization return? Supporting: What timeout and cancellation behavior is needed? Future: Could initialization be staged or lazy?
56. **Teardown** — Core: What cleanup must disabling run? Supporting: How are listeners, timers, and frames released? Future: Could plugins suspend and resume?
57. **UI runtime** — Core: How is plugin UI isolated from app UI? Supporting: Which communication channel is allowed? Future: Could plugins render in more than one surface?
58. **Compute runtime** — Core: Can non-UI work use a Worker? Supporting: What messages and data can cross the boundary? Future: Could CPU-intensive plugins use worker pools?
59. **Crash isolation** — Core: Must a plugin failure leave chat running? Supporting: How is a failed instance stopped? Future: Could the host restart it with backoff?
60. **Private internals** — Core: Which host state is never exposed? Supporting: How are accidental access paths prevented? Future: Could internal refactors remain invisible to plugins?

### 7. Public host API

61. **API shape** — Core: What API surface does v1 expose? Supporting: Is it request/response, events, or both? Future: How can new APIs be added without widening old grants?
62. **API versioning** — Core: How is the public API version declared? Supporting: What is the compatibility policy? Future: How long are old versions supported?
63. **Host methods** — Core: Which named operations are permitted? Supporting: What inputs and outputs are schema-validated? Future: Could APIs be grouped by capability?
64. **State access** — Core: Can plugins read any app state? Supporting: What minimum projection is useful? Future: Could read access become query-based?
65. **Chat actions** — Core: May plugins create or update chat content? Supporting: Which actions require confirmation? Future: Could plugins work with multiple conversations?
66. **UI API** — Core: Which UI extension points are public? Supporting: What layout and sizing constraints apply? Future: Could a stable component toolkit be offered?
67. **Error contract** — Core: How are host API errors represented? Supporting: Which errors are retryable? Future: Could standardized diagnostic codes be published?
68. **Async calls** — Core: Are asynchronous host calls required? Supporting: How are timeouts and cancellation represented? Future: Could long tasks report progress?
69. **Event subscriptions** — Core: Can plugins subscribe to host events? Supporting: How do they unsubscribe reliably? Future: Could event filters reduce unnecessary data?
70. **Deprecation** — Core: How is a breaking API change handled? Supporting: What warning period is required? Future: Could compatibility adapters bridge versions?

### 8. Permissions and consent

71. **Permission categories** — Core: Which capability permissions exist in v1? Supporting: How is each permission described? Future: Could permissions gain risk tiers?
72. **Grant model** — Core: Are permissions granted per plugin? Supporting: Are grants per user, chat, or session? Future: Could organization policies set defaults?
73. **Consent screen** — Core: What must a user see before enabling? Supporting: How are data flows explained? Future: Could consent use a detailed permission inspector?
74. **Partial grants** — Core: Can a plugin run with some permissions denied? Supporting: How does it discover denial? Future: Could it offer reduced-function modes?
75. **Revocation** — Core: Can a user revoke a grant immediately? Supporting: What state is cleared on revocation? Future: Could revocation be scheduled or centrally enforced?
76. **Runtime requests** — Core: Can plugins ask for permission during use? Supporting: How are repeated prompts limited? Future: Could just-in-time consent be policy-controlled?
77. **Persistence** — Core: Where are grants stored? Supporting: How are they protected from accidental reset? Future: Could grants sync across devices?
78. **Permission changes** — Core: Does a new permission require re-consent? Supporting: How is an update diff shown? Future: Could new grants be staged until approval?
79. **Capability enforcement** — Core: Where is each grant checked? Supporting: Can checks be centralized and tested? Future: Could a policy engine evaluate context?
80. **Audit trail** — Core: Must users see permission history? Supporting: What events are recorded locally? Future: Could administrators export audit records?

### 9. Plugin user interface

81. **Manager location** — Core: Where do users manage plugins? Supporting: How does it fit the compact app layout? Future: Could a dedicated discovery page be added?
82. **Enable and disable** — Core: What control toggles a plugin? Supporting: Is the active state immediately visible? Future: Could plugins be enabled per workspace?
83. **Status display** — Core: Which states should users see? Supporting: How are loading, blocked, and failed states distinct? Future: Could health history be shown?
84. **Plugin output** — Core: Where does plugin output appear? Supporting: How is it distinguished from assistant content? Future: Could outputs be pinned or reused?
85. **Command discoverability** — Core: How do users find plugin commands? Supporting: Are keyboard shortcuts or labels needed? Future: Could commands be suggested contextually?
86. **Panel placement** — Core: Which surfaces can plugins occupy? Supporting: What prevents overlap with core controls? Future: Could users rearrange plugin panels?
87. **Ordering** — Core: Can users reorder plugins? Supporting: Does order affect execution? Future: Could per-workspace layouts be saved?
88. **Branding** — Core: What plugin branding is shown? Supporting: Which icon formats and sizes are accepted? Future: Could branded surfaces be restricted by trust level?
89. **Offline state** — Core: What does an unavailable plugin look like offline? Supporting: Can cached features still run? Future: Could plugins declare offline modes?
90. **User control** — Core: Can every plugin surface be dismissed? Supporting: How is keyboard focus restored? Future: Could users customize density and placement?

### 10. Lifecycle and state transitions

91. **Lifecycle states** — Core: Which lifecycle states are required? Supporting: Which transitions are legal? Future: Could suspended or quarantined states be added?
92. **Install** — Core: What does installation mean for a folder-based plugin? Supporting: When are files copied or referenced? Future: Could packages install atomically?
93. **Validation** — Core: What checks run before enablement? Supporting: Which checks can run offline? Future: Could signature and policy checks be layered?
94. **Initialization failure** — Core: Does failure disable the plugin? Supporting: What recovery action is offered? Future: Could the host retry with backoff?
95. **Active state** — Core: What proves a plugin is ready? Supporting: Can it report readiness safely? Future: Could multiple readiness levels be supported?
96. **Pause and resume** — Core: Must plugins pause when hidden? Supporting: Which resources are suspended? Future: Could lifecycle respond to power or network state?
97. **Disable** — Core: What stops when a plugin is disabled? Supporting: Are in-flight calls cancelled? Future: Could disablement be scoped to a chat?
98. **Uninstall** — Core: What plugin-owned data is removed? Supporting: Is user confirmation required? Future: Could data be exported before deletion?
99. **Startup loading** — Core: Which enabled plugins load at startup? Supporting: Is load order meaningful? Future: Could startup be parallelized safely?
100. **State machine** — Core: Where is lifecycle state stored? Supporting: How are invalid transitions rejected? Future: Could the state machine support migration between runtime versions?

### 11. Data and persistence

101. **Data ownership** — Core: Which plugin data may be persisted? Supporting: Who owns each record? Future: Could plugins expose exportable data models?
102. **Storage location** — Core: Is localStorage, IndexedDB, or another store appropriate? Supporting: What data size is expected? Future: Could encrypted storage be required?
103. **Namespacing** — Core: How is each plugin's data isolated? Supporting: Can it access only its own namespace? Future: Could namespaces be scoped by workspace?
104. **Chat scope** — Core: Is plugin data global or per chat? Supporting: How are conversation IDs handled? Future: Could data attach to projects or teams?
105. **Migrations** — Core: Can plugin data schema change? Supporting: How are migrations validated and rolled back? Future: Could multiple migration paths be supported?
106. **Quotas** — Core: What storage limit applies per plugin? Supporting: What happens at quota? Future: Could users allocate storage budgets?
107. **Export** — Core: Can plugin data be exported? Supporting: What format and redaction rules apply? Future: Could portable backups include plugin settings?
108. **Deletion** — Core: How is plugin data deleted? Supporting: Is deletion immediate and verifiable? Future: Could retention policies delay deletion?
109. **Data access** — Core: Which host data can a plugin read? Supporting: Is data minimized by field and task? Future: Could users grant temporary scoped access?
110. **Storage failures** — Core: What if storage is unavailable or full? Supporting: How is the user informed? Future: Could plugins support recoverable offline queues?

### 12. Network access and authentication

111. **Network policy** — Core: Can plugins make network requests? Supporting: Are requests host-proxied or isolated? Future: Could admins define network policies?
112. **Credentials** — Core: Where are external credentials stored? Supporting: Which party can read them? Future: Could a secure credential broker be added?
113. **Secrets** — Core: Are secrets ever allowed in browser storage? Supporting: What safe alternative is required? Future: Could a backend proxy handle provider secrets?
114. **Host allowlist** — Core: Are destinations restricted? Supporting: Who approves an allowed host? Future: Could policies vary by plugin trust level?
115. **Authentication flow** — Core: Which auth flows must plugins support? Supporting: Who handles redirects and token refresh? Future: Could enterprise SSO be integrated?
116. **CORS** — Core: How are cross-origin failures handled? Supporting: Is the plugin expected to use a host bridge? Future: Could a server-side adapter normalize APIs?
117. **Transport security** — Core: Is HTTPS mandatory? Supporting: How are mixed-content requests rejected? Future: Could certificate pinning be considered in a native shell?
118. **Rate limits** — Core: What request limits apply? Supporting: How are retries and backoff bounded? Future: Could per-plugin budgets be configurable?
119. **Offline requests** — Core: What should fail when offline? Supporting: Can requests be queued safely? Future: Could a sync scheduler reconcile queued work?
120. **Network disclosure** — Core: Must destinations be shown to users? Supporting: How is data sent explained? Future: Could an activity log show network actions?

### 13. Events and plugin communication

121. **Event catalog** — Core: Which host events are exposed? Supporting: What schema and sensitivity applies to each? Future: How are new events versioned?
122. **Payload minimization** — Core: What data is omitted from events? Supporting: Can user content be excluded by default? Future: Could purpose-limited event views be granted?
123. **Event order** — Core: Does event ordering matter? Supporting: How are duplicate or late events handled? Future: Could events carry sequence numbers?
124. **Plugin events** — Core: Can plugins communicate with each other? Supporting: Is communication routed through the host? Future: Could a brokered event bus be added?
125. **Feedback loops** — Core: How are recursive event cycles stopped? Supporting: Are origin and depth tracked? Future: Could the host enforce per-event budgets?
126. **Subscriptions** — Core: How does a plugin subscribe to events? Supporting: Is subscription consent required? Future: Could subscriptions be dynamically filtered?
127. **Unsubscription** — Core: How are subscriptions removed on disable? Supporting: Can leaked listeners be detected? Future: Could lifecycle scopes automate cleanup?
128. **Content types** — Core: Which content types can plugins exchange? Supporting: How are payload sizes constrained? Future: Could streaming binary data be supported?
129. **Message mutation** — Core: Can plugins edit a message before sending? Supporting: Is user approval required? Future: Could a safe transformation chain be defined?
130. **Conflict resolution** — Core: What happens when multiple plugins handle one event? Supporting: Is precedence configured or fixed? Future: Could arbitration policies be extensible?

### 14. Dependencies and compatibility

131. **Dependency support** — Core: Are plugin-to-plugin dependencies allowed? Supporting: Which dependency fields are required? Future: Could shared libraries be managed?
132. **Resolution** — Core: How are dependencies resolved? Supporting: What happens if a dependency is missing? Future: Could compatible versions be selected automatically?
133. **Conflicts** — Core: How are conflicting plugins handled? Supporting: Can conflicts be detected before enablement? Future: Could capability conflicts be negotiated?
134. **Semantic versions** — Core: Which versioning scheme is required? Supporting: How are prereleases treated? Future: Could compatibility ranges be expressed?
135. **Host compatibility** — Core: What app versions can plugins declare? Supporting: How is an unsupported host handled? Future: Could compatibility be feature-based instead of version-based?
136. **Capability detection** — Core: Can plugins detect available capabilities? Supporting: Is detection read-only and permission-safe? Future: Could capabilities be negotiated at startup?
137. **Data compatibility** — Core: How are old plugin data schemas handled? Supporting: What migration failures block loading? Future: Could cross-version adapters exist?
138. **Bundled dependencies** — Core: Must dependencies ship inside each plugin folder? Supporting: Are external libraries prohibited? Future: Could a vetted shared package store exist?
139. **Dependency cycles** — Core: Are cyclic dependencies rejected? Supporting: What diagnostic is shown? Future: Could mutually dependent plugins be supported?
140. **Removal impacts** — Core: What happens when a dependency is removed? Supporting: Are dependent plugins disabled automatically? Future: Could the host offer a dependency impact preview?

### 15. Performance and resource limits

141. **Startup budget** — Core: How much startup delay may plugins add? Supporting: What measurement defines the budget? Future: Could budgets differ by device?
142. **Lazy loading** — Core: Are plugins loaded only when used? Supporting: Which plugin types must start early? Future: Could predictive loading be allowed?
143. **Memory limits** — Core: What memory ceiling is acceptable? Supporting: How can runaway use be detected? Future: Could plugins receive different budgets by trust level?
144. **CPU limits** — Core: How much CPU may a plugin consume? Supporting: Can work be interrupted? Future: Could the host schedule priorities?
145. **Background activity** — Core: Can a plugin run when not visible? Supporting: What duration and wakeups are permitted? Future: Could background policy adapt to battery state?
146. **Plugin count** — Core: How many plugins must v1 support? Supporting: What is the tested upper bound? Future: Could large registries be virtualized?
147. **Package size** — Core: Is there a maximum plugin size? Supporting: Are individual assets limited? Future: Could large assets be downloaded on demand?
148. **Cleanup** — Core: What resources must be freed on disable? Supporting: How is cleanup verified? Future: Could a resource supervisor quarantine leaks?
149. **Animation** — Core: Can plugins animate? Supporting: How does reduced motion apply? Future: Could animation budgets be enforced?
150. **Low-end devices** — Core: Which minimum device class is supported? Supporting: What degrades first under pressure? Future: Could capability negotiation target device limits?

### 16. Errors and observability

151. **Error isolation** — Core: Which plugin errors must not affect core chat? Supporting: What boundary catches them? Future: Could a supervisor restart isolated runtimes?
152. **Failure states** — Core: Which user-visible failure states exist? Supporting: What recovery action accompanies each? Future: Could state history be inspectable?
153. **Logging** — Core: What logs are retained? Supporting: Are user messages excluded by default? Future: Could logs be shared through a consented support bundle?
154. **User messages** — Core: What does a user see when a plugin fails? Supporting: How is the plugin named without leaking technical noise? Future: Could localized diagnostics be supplied?
155. **Retries** — Core: Which failures can be retried? Supporting: How are retry loops capped? Future: Could plugins declare retry strategies?
156. **Quarantine** — Core: When is a plugin disabled after repeated failure? Supporting: Who can clear quarantine? Future: Could quarantine rules adapt to severity?
157. **Diagnostics** — Core: What information helps troubleshoot a plugin? Supporting: Can it be collected without private content? Future: Could a developer diagnostics mode be added?
158. **Host failures** — Core: How does the app recover if the plugin manager fails? Supporting: Can core chat start without the manager? Future: Could a safe mode disable all plugins?
159. **Telemetry** — Core: Is telemetry allowed? Supporting: Is it opt-in and content-free? Future: Could organizations self-host telemetry?
160. **Support ownership** — Core: Who handles plugin support requests? Supporting: What evidence can users share? Future: Could support be delegated to publishers?

### 17. Installation, updates, and removal

161. **Install flow** — Core: How does a user install a plugin? Supporting: Which confirmation appears before enablement? Future: Could an install wizard support bundles?
162. **Package verification** — Core: What proves installed files match the registry? Supporting: Are hashes checked? Future: Could signatures be mandatory for remote packages?
163. **Update channel** — Core: How are updates delivered? Supporting: Can users defer updates? Future: Could stable and preview channels be offered?
164. **Rollback** — Core: Can an update be rolled back? Supporting: Which state must be preserved? Future: Could the host retain multiple known-good versions?
165. **Compatibility recheck** — Core: What checks rerun after an update? Supporting: Can new permissions be diffed? Future: Could update policies be automated?
166. **Permission change** — Core: Does an update pause until new grants are approved? Supporting: What happens to old grants? Future: Could changes be reviewed as a diff?
167. **Data cleanup** — Core: Does uninstall remove plugin data? Supporting: How is user data retained or exported? Future: Could cleanup policies vary by organization?
168. **Atomicity** — Core: Must updates be atomic? Supporting: What happens if download or validation fails? Future: Could staged rollout prevent broad breakage?
169. **Side-loading** — Core: Is manual side-loading allowed? Supporting: Is it marked as unverified? Future: Could developer mode enable local builds?
170. **Registry outage** — Core: Can installed plugins continue without the registry? Supporting: How are stale versions handled? Future: Could registries be mirrored?

### 18. Plugin developer experience

171. **Scaffolding** — Core: Is a starter template required? Supporting: Which files should it generate? Future: Could templates differ by plugin type?
172. **Local development** — Core: How does an author test locally? Supporting: Can reload happen without restarting the app? Future: Could hot reload be isolated to development mode?
173. **Documentation** — Core: What must the first developer guide explain? Supporting: Which API examples are essential? Future: Could interactive tutorials be offered?
174. **Type definitions** — Core: Is a typed API contract required? Supporting: Which languages or declaration formats? Future: Could generated SDKs be published?
175. **Example plugin** — Core: What should the example demonstrate? Supporting: Which permission should it request? Future: Could examples cover each plugin type?
176. **Packaging** — Core: How does an author package a plugin folder? Supporting: Are generated files reproducible? Future: Could signed archives be produced?
177. **Validation tools** — Core: Must authors validate manifests locally? Supporting: Which errors should be caught before install? Future: Could CI validate published packages?
178. **Debugging** — Core: What debugging tools are safe to expose? Supporting: Can logs be scoped to one plugin? Future: Could a remote debugger be supported?
179. **Release process** — Core: Who approves a release? Supporting: What version bump rules apply? Future: Could automated publishing be added?
180. **Developer support** — Core: Where do authors report API issues? Supporting: How are breaking changes announced? Future: Could a public roadmap guide development?

### 19. Testing and security assurance

181. **Test harness** — Core: What test runner is acceptable? Supporting: Which browser environments are needed? Future: Could a reusable plugin conformance suite exist?
182. **Valid plugin tests** — Core: Which valid plugin path must pass? Supporting: What output proves success? Future: Could tests cover each capability combination?
183. **Invalid plugin tests** — Core: Which malformed cases must be rejected? Supporting: Are diagnostics asserted? Future: Could property-based manifest tests be used?
184. **Permission tests** — Core: How is denied access verified? Supporting: Are revocation and re-consent tested? Future: Could policy-matrix tests be generated?
185. **Bridge tests** — Core: Which message attacks must be rejected? Supporting: Are size, type, and source checked? Future: Could fuzz testing target the bridge?
186. **Isolation tests** — Core: What host resources must a plugin be unable to reach? Supporting: How is this verified in supported browsers? Future: Could external security review be required?
187. **Supply chain** — Core: How are plugin dependencies reviewed? Supporting: Are dependency licenses and hashes tracked? Future: Could an automated risk scanner be added?
188. **Regression tests** — Core: Which existing chat flows must remain unchanged? Supporting: What empty, error, and offline cases matter? Future: Could end-to-end plugin suites run per release?
189. **Release gate** — Core: Which checks block a plugin release? Supporting: Who can waive a failed check? Future: Could gates vary by permission risk?
190. **Security claims** — Core: Who approves security claims? Supporting: What evidence is needed? Future: Could the system maintain a threat-model review cadence?

### 20. Accessibility, localization, and themes

191. **Keyboard use** — Core: Can every plugin action be reached by keyboard? Supporting: How does focus enter and exit plugin UI? Future: Could shortcut conflicts be resolved centrally?
192. **Screen readers** — Core: What semantics must plugin UI expose? Supporting: How are status changes announced? Future: Could plugins be tested against a published accessibility profile?
193. **Localized content** — Core: Who translates plugin labels? Supporting: Can plugins provide locale fallbacks? Future: Could the host offer translation tooling?
194. **Right-to-left** — Core: Must plugin layouts support RTL? Supporting: Which host direction values are exposed? Future: Could layout conformance be certified?
195. **Theme compatibility** — Core: Must plugins adapt to host theme tokens? Supporting: Which tokens are public? Future: Could user-selected themes be negotiated?
196. **Color contrast** — Core: What contrast requirements apply to plugin UI? Supporting: Can the host detect or warn about failures? Future: Could automated contrast checks gate publication?
197. **Icons and assets** — Core: What icon format and size are accepted? Supporting: Are alt labels required? Future: Could adaptive icon variants be supported?
198. **Zoom and reflow** — Core: Must plugin UI work at 200% zoom? Supporting: What width constraints apply? Future: Could responsive conformance be certified?
199. **Reduced motion** — Core: Must plugins respect reduced-motion settings? Supporting: How is that preference exposed? Future: Could animation policy be enforced by runtime?
200. **Accessibility ownership** — Core: Who owns plugin accessibility defects? Supporting: Can users report them in-app? Future: Could a public accessibility badge be used?

### 21. Settings and administration

201. **Settings ownership** — Core: Where do plugin settings live? Supporting: Which settings are user-editable? Future: Could settings inherit from a workspace?
202. **Configuration UI** — Core: Who renders plugin settings? Supporting: Is a declarative schema enough? Future: Could plugins provide a sandboxed custom settings page?
203. **Reset behavior** — Core: How can users reset plugin settings? Supporting: Does reset delete data or only preferences? Future: Could reset target one setting group?
204. **Admin policy** — Core: Can admins block or allow plugins? Supporting: Which policy source is authoritative? Future: Could policies be centrally managed?
205. **Validation** — Core: How are setting values validated? Supporting: Are defaults and bounds enforced by the host? Future: Could cross-field validation be described declaratively?
206. **Import and export** — Core: Can settings be moved between installs? Supporting: Are secrets excluded? Future: Could profiles bundle compatible plugin settings?
207. **Managed installs** — Core: Can an administrator preinstall plugins? Supporting: Can users override that state? Future: Could managed and personal registries coexist?
208. **Profiles** — Core: Does v1 need multiple plugin profiles? Supporting: How are active profiles switched? Future: Could profiles follow projects or tasks?
209. **Multi-user use** — Core: Is this app single-user per browser? Supporting: How is data separated on shared devices? Future: Could authenticated profiles be supported?
210. **Settings parity** — Core: Which host settings can plugins read? Supporting: Are values filtered by permission? Future: Could settings APIs become event-driven?

### 22. Privacy, legal, and governance

211. **Data collection** — Core: What plugin data collection is prohibited? Supporting: How are collection practices disclosed? Future: Could data minimization be audited automatically?
212. **Data sharing** — Core: May plugins share user data with publishers? Supporting: Which consent is required? Future: Could sharing policies be centrally enforced?
213. **Retention** — Core: How long may plugin data persist? Supporting: What deletion guarantees apply? Future: Could retention be set per organization?
214. **Privacy notice** — Core: What privacy information must users see? Supporting: Who reviews the notice? Future: Could notices be machine-readable in manifests?
215. **Licensing** — Core: What plugin licenses are allowed? Supporting: How are licenses displayed? Future: Could license compatibility be checked automatically?
216. **Intellectual property** — Core: Who owns plugin code and assets? Supporting: What submission rights are needed? Future: Could publishers define separate asset licenses?
217. **Age and safety** — Core: Are there age-related restrictions? Supporting: Which plugin behaviors are disallowed? Future: Could policy profiles vary by audience?
218. **Content policy** — Core: Which plugin outputs must follow host policies? Supporting: Can plugins bypass or alter moderation? Future: Could policy hooks be defined for new content types?
219. **Data location** — Core: Does data residency matter? Supporting: Which network destinations are acceptable? Future: Could region-specific plugin catalogs exist?
220. **Governance** — Core: Who resolves policy disputes? Supporting: How are decisions recorded? Future: Could an appeals process be offered to authors?

### 23. Hosting, offline operation, and deployment

221. **Hosting model** — Core: Where will the app run? Supporting: Which hosting features are available? Future: Could the same plugin package work in a desktop wrapper?
222. **Offline support** — Core: Must enabled plugins work offline? Supporting: Which assets and capabilities are cached? Future: Could plugins declare graded offline support?
223. **Cache policy** — Core: How are plugin assets cached? Supporting: How are stale caches invalidated safely? Future: Could plugin caches be version-pinned?
224. **Service worker** — Core: Should the service worker cache plugin files? Supporting: How are untrusted or oversized assets excluded? Future: Could plugin cache budgets be enforced?
225. **Registry freshness** — Core: How is the registry freshness checked? Supporting: What happens when validation is unavailable? Future: Could signed registry snapshots be supported?
226. **Content Security Policy** — Core: Which CSP restrictions are required? Supporting: How do they constrain plugin loading? Future: Could per-plugin policies be generated?
227. **Static hosting limits** — Core: Can the selected host serve a registry and nested plugin assets? Supporting: Are MIME types and paths reliable? Future: Could a package service be needed?
228. **File protocol** — Core: Must plugins work when opening `index.html` directly? Supporting: Which browser APIs fail there? Future: Could local development use an embedded server?
229. **Deployment channels** — Core: How are app updates released? Supporting: Can plugin API versions coexist across channels? Future: Could preview and stable plugin registries be separate?
230. **Origin model** — Core: Which origins host app and plugins? Supporting: What isolation does that provide? Future: Could a dedicated origin become a security requirement?

### 24. Distribution and discovery

231. **Catalog** — Core: Is a plugin catalog in v1? Supporting: Is it local or remote? Future: Could multiple curated catalogs be supported?
232. **Search** — Core: How do users find an installed plugin? Supporting: Which metadata is searchable? Future: Could recommendations be added without tracking?
233. **Ratings** — Core: Are user ratings needed? Supporting: How are abuse and low sample sizes handled? Future: Could reviews be verified against actual use?
234. **Verification badges** — Core: Is verified status useful? Supporting: What evidence earns it? Future: Could badges reflect permissions and maintenance separately?
235. **Publisher profiles** — Core: Must publisher information be shown? Supporting: Which contact fields are required? Future: Could publishers manage multiple plugins?
236. **Moderation** — Core: Who can remove a listed plugin? Supporting: How are reports assessed? Future: Could moderation be delegated to registry operators?
237. **Release history** — Core: Can users inspect prior versions? Supporting: Which changes are summarized? Future: Could security advisories be linked to releases?
238. **Distribution channels** — Core: Which distribution channel is trusted? Supporting: How is channel identity verified? Future: Could private enterprise channels exist?
239. **Remote registry** — Core: Is a remote registry allowed? Supporting: How are its responses authenticated? Future: Could federated registries be considered?
240. **Install links** — Core: Can a link request installation? Supporting: Must users confirm source and permissions? Future: Could deep links target a specific plugin version?

### 25. Future capabilities and roadmap

241. **New plugin types** — Core: Which types are intentionally out of v1? Supporting: What abstraction would make later types possible? Future: Which new type is most likely next?
242. **Native extensions** — Core: Is native code explicitly out of scope? Supporting: What risks would change that decision? Future: Could a desktop runtime ever be targeted?
243. **Cloud sync** — Core: Should plugin settings sync? Supporting: Which data is safe to sync? Future: Could sync be end-to-end encrypted?
244. **Cross-device use** — Core: Must a plugin behave consistently across devices? Supporting: Which capabilities differ by device? Future: Could capability negotiation adapt automatically?
245. **Monetization** — Core: Are paid plugins in scope? Supporting: Who processes payment and refunds? Future: Could revenue sharing be supported?
246. **Marketplace APIs** — Core: Is a marketplace intentionally deferred? Supporting: Which APIs would it require? Future: Could discovery be decoupled from installation?
247. **Generated plugins** — Core: May AI-generated plugin code be installed? Supporting: What review and sandboxing are mandatory? Future: Could a safe generation-to-test workflow exist?
248. **Automation and agents** — Core: Can plugins perform autonomous actions? Supporting: Which actions require confirmation? Future: Could delegated agents have separately scoped capabilities?
249. **Compatibility horizon** — Core: How long must a plugin API version remain supported? Supporting: What migration help is offered? Future: Could long-term support tracks exist?
250. **Exit strategy** — Core: How can users disable the entire plugin system? Supporting: What data and app behavior remain afterward? Future: How can plugin packages migrate if the system is replaced?

## Suggested answer order

1. Answer Core questions **1-10, 21-30, 41-60, 61-80, 101-120, and 221-230** first. These settle product scope, trust, discovery, runtime, capabilities, storage, network access, and hosting.
2. Answer the remaining Core questions, then Supporting questions that affect acceptance tests.
3. Treat Future answers as roadmap constraints, not launch requirements. Revisit them when a concrete plugin needs the capability.
4. Once the Core decisions are answered, turn them into a short architecture decision record and an implementation plan before changing the host script.
