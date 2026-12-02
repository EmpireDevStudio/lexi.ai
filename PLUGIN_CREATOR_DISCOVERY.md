# Plugin Creator: 300-question design review

This review separates the Plugin Creator's **core** job from supporting decisions and future possibilities. Each numbered item is one discovery question with three stages. It is a design aid, not a feature checklist: future-stage questions do not authorize new host capabilities. The creator produces a structured JSON implementation brief and, from the chat composer, packages it with app and referenced-plugin source as context; it does not generate or install code. The v2 brief requests an offline, self-contained plugin ZIP containing only `plugins/<plugin-id>/` and its sibling `plugins/registry.json`, with no core script changes or persistent plugin storage. Users extract the ZIP and use the existing **Import folder** flow.

## 1. Product purpose
1. Core: What user outcome must the creator enable? Supporting: How will a user recognize success? Future: Which adjacent outcomes might matter?
2. Core: Which plugin-creation problem is most painful? Supporting: How is it handled today? Future: Could the creator improve another workflow?
3. Core: Who is the primary creator user? Supporting: What technical knowledge can be assumed? Future: Might teams use it differently?
4. Core: What is the smallest useful result? Supporting: What makes that result actionable? Future: Which richer outputs could help later?
5. Core: Is this a prompt writer or code generator? Supporting: How is that boundary communicated? Future: Could a separately approved generator be added?
6. Core: What must the creator never claim? Supporting: Where should limitations appear? Future: How might claims evolve with verified capabilities?
7. Core: What is explicitly out of scope? Supporting: How will exclusions be explained? Future: Which non-goals deserve reconsideration?
8. Core: What makes this creator specific to this app? Supporting: Which repository facts prove it? Future: How will it adapt after architecture changes?
9. Core: What user need justifies a dedicated plugin? Supporting: Could a simple document suffice? Future: Might other authoring tools share its foundation?
10. Core: What does “ready to hand off” mean? Supporting: Which observable checks establish readiness? Future: Could handoff quality be measured over time?

## 2. Audience and usage context
11. Core: Who supplies the idea? Supporting: Are they plugin authors or app users? Future: Could administrators define shared templates?
12. Core: Where will users discover the creator? Supporting: Is the plugin menu clear? Future: Could onboarding recommend it contextually?
13. Core: What repository access does the next AI need? Supporting: How is that requirement stated? Future: Could tool access be detected?
14. Core: What should users do with the prompt? Supporting: Which copy or export path is simplest? Future: Could supported AI targets be selectable?
15. Core: Should a first-time user need instructions? Supporting: What one example helps? Future: Could examples be personalized?
16. Core: What level of detail can users provide? Supporting: How should vague ideas be handled? Future: Could guided discovery collect missing details?
17. Core: Must the creator support novice users? Supporting: Which terms need plain-language explanations? Future: Could advanced mode expose deeper controls?
18. Core: Is use expected on desktop and mobile? Supporting: Which controls need compact layouts? Future: Could tablet workflows differ?
19. Core: Should ideas be private by default? Supporting: Where is that promise explained? Future: Could user-controlled encrypted drafts be considered?
20. Core: What accessibility needs must be met? Supporting: Which assistive technologies are tested? Future: Could alternate interaction modes be added?

## 3. Scope and prioritization
21. Core: Which inputs are essential to build a prompt? Supporting: Which fields are optional? Future: What extra context might be useful?
22. Core: What belongs in the first release? Supporting: Which tempting features should wait? Future: What evidence should trigger expansion?
23. Core: Can a plugin idea imply unsupported access? Supporting: How is that limitation surfaced? Future: Could safe alternatives be suggested?
24. Core: Should the creator ask questions or draft immediately? Supporting: Which ambiguities block progress? Future: Could an interactive interview be optional?
25. Core: What is the default output format? Supporting: Is it readable when pasted? Future: Might multiple formats be warranted?
26. Core: Is there one prompt per idea? Supporting: How are retries handled? Future: Could users compare versions?
27. Core: Should the creator make implementation decisions? Supporting: Which assumptions are reversible? Future: Could preferences be saved?
28. Core: What must remain a human decision? Supporting: How is approval requested? Future: Could approvals be recorded?
29. Core: What makes the creator feel complete without bloat? Supporting: Which controls earn their space? Future: Which additions require user evidence?
30. Core: How are feature priorities judged? Supporting: What is the smallest acceptance test? Future: Could a public roadmap guide changes?

## 4. Idea and constraint inputs
31. Core: What is the minimum useful idea? Supporting: How are blank submissions rejected? Future: Could templates seed common ideas?
32. Core: What maximum idea length is usable? Supporting: How is the limit communicated? Future: Could longer briefs be supported safely?
33. Core: Which constraints should users add? Supporting: Are examples helpful? Future: Could constraints be structured by category?
34. Core: Are constraints kept separate from the idea? Supporting: How are they labeled in output? Future: Could reusable constraint presets exist?
35. Core: How are whitespace-only inputs treated? Supporting: Is trimming safe? Future: Could formatting be preserved selectively?
36. Core: How should pasted text be handled? Supporting: Are control characters normalized? Future: Could file attachments be supported?
37. Core: Can users provide sensitive content? Supporting: What warning is appropriate? Future: Could local redaction be offered?
38. Core: How are contradictory requirements represented? Supporting: Does the prompt flag them? Future: Could conflict resolution be guided?
39. Core: How should unsupported requests be captured? Supporting: Does the output distinguish desire from capability? Future: Could capability alternatives be recommended?
40. Core: Is a target audience needed? Supporting: Can the user describe one naturally? Future: Could audience presets speed entry?

## 5. Prompt output quality
41. Core: What sections must every prompt contain? Supporting: Is the order intuitive? Future: Could sections be configurable?
42. Core: How does the prompt preserve the original idea? Supporting: Is user wording quoted faithfully? Future: Could a change summary be shown?
43. Core: How are assumptions separated from requirements? Supporting: Are unknowns explicit? Future: Could users approve assumptions inline?
44. Core: What does “implementation-ready” mean? Supporting: Which details prevent guesswork? Future: Could readiness be scored transparently?
45. Core: How is scope kept focused? Supporting: Are non-goals explicit? Future: Could scope presets be offered?
46. Core: How are acceptance criteria made testable? Supporting: Do they describe observable behavior? Future: Could criteria map to automated tests?
47. Core: How are deliverables specified? Supporting: Are files and docs named only when justified? Future: Could repo-specific output plans be generated?
48. Core: How does the prompt require verification? Supporting: Which checks match the requested change? Future: Could test commands be discovered?
49. Core: How are limitations reported? Supporting: Is uncertainty distinguished from failure? Future: Could a standard handoff report be generated?
50. Core: What prevents the prompt from promising perfection? Supporting: Are guarantees carefully bounded? Future: Could confidence evidence be attached?

## 6. Repository compatibility facts
51. Core: Which app facts must be accurate? Supporting: Where should each fact be verified? Future: Could facts be generated from source?
52. Core: How does the prompt identify the host runtime? Supporting: Does it avoid stale assumptions? Future: Could runtime metadata be versioned?
53. Core: How is the plugin folder convention stated? Supporting: Are paths platform-neutral? Future: Could packaging formats be supported?
54. Core: How are registry requirements described? Supporting: Is manual registration clear? Future: Could tooling generate the registry?
55. Core: Which manifest fields are required? Supporting: Are limits included? Future: Could multiple schema versions coexist?
56. Core: Which manifest extensions are optional? Supporting: Is chatBar metadata explained? Future: Could new metadata require capability review?
57. Core: How is the supported plugin API version established? Supporting: How are mismatches handled? Future: Could compatibility ranges be adopted?
58. Core: What existing plugins are useful examples? Supporting: Are they representative? Future: Could a curated example library be maintained?
59. Core: How does the prompt instruct source inspection? Supporting: Which files are likely relevant? Future: Could code search be integrated?
60. Core: What if repository facts contradict this prompt? Supporting: Does source evidence win? Future: Could stale facts be detected automatically?

## 7. Packaging and registration
61. Core: What files form a valid plugin package? Supporting: Which assets are optional? Future: Could package manifests describe assets?
62. Core: How is the plugin ID chosen? Supporting: Are collisions checked? Future: Could publisher namespaces exist?
63. Core: What naming rules apply to plugin folders? Supporting: Are paths case-sensitive? Future: Could localized package names be supported?
64. Core: Which entrypoint is allowed? Supporting: How are missing files reported? Future: Could multiple entrypoints be defined?
65. Core: How are relative assets resolved? Supporting: Are traversal paths rejected? Future: Could a build step bundle assets?
66. Core: What registry edits are required? Supporting: How are duplicates prevented? Future: Could a registry editor be added?
67. Core: How are package assets kept self-contained? Supporting: Are remote assets disallowed? Future: Could signed asset bundles be considered?
68. Core: What files must never be shipped? Supporting: How are secrets and build outputs excluded? Future: Could packaging lint enforce this?
69. Core: What instructions explain local import? Supporting: Is browser storage behavior clear? Future: Could archive import be added?
70. Core: How is package completeness verified? Supporting: Are missing assets tested? Future: Could a validation CLI be available?

## 8. Runtime and bridge
71. Core: Which runtime does v1 support? Supporting: Is iframe isolation described accurately? Future: Could workers be a separate type?
72. Core: Which sandbox flags are fixed? Supporting: Are unsafe additions rejected? Future: Could stronger isolation be explored?
73. Core: What identifies a bridge message? Supporting: Are channel and plugin ID checked? Future: Could schemas be generated?
74. Core: How is the per-run token used? Supporting: Is it rotated on restart? Future: Could stronger session binding be needed?
75. Core: How are message payloads bounded? Supporting: Are limits named? Future: Could per-method quotas differ?
76. Core: What happens on an unsupported API version? Supporting: Is failure actionable? Future: Could deprecation notices be automated?
77. Core: Which methods are actually available? Supporting: Are unsupported methods rejected? Future: How would a method proposal be reviewed?
78. Core: How are plugin responses correlated? Supporting: Is request identity validated? Future: Could cancellation be part of the API?
79. Core: What cleanup occurs on disable? Supporting: Are frames and timers removed? Future: Could suspend/resume be added?
80. Core: How does the prompt avoid host-realm execution? Supporting: Are inline scripts and eval prohibited? Future: Could static analysis enforce the rule?

## 9. Chat-bar fit
81. Core: Can the plugin genuinely work with text-in/text-out? Supporting: What task limitation follows? Future: Could richer chat actions be proposed separately?
82. Core: Which icon token communicates the action? Supporting: Is its label accessible? Future: Could vetted icon tokens expand?
83. Core: What is the maximum chat-bar input? Supporting: Is the limit handled in the plugin? Future: Could streaming input be needed?
84. Core: What is the maximum returned output? Supporting: Is oversized output rejected? Future: Could chunked output ever be justified?
85. Core: Does the feature require a response timeout? Supporting: What recovery message helps? Future: Could cancellation be user-controlled?
86. Core: Does output replace composer text only? Supporting: Is manual review clear? Future: Should other insertion targets be evaluated?
87. Core: Is automatic sending forbidden? Supporting: How is that boundary tested? Future: Could a separate approved action be designed?
88. Core: Can the plugin read chat history? Supporting: How is the no-access boundary explained? Future: What consent would a future read API require?
89. Core: How is selected-plugin state shown? Supporting: Can users deselect it easily? Future: Could multiple tools be composed?
90. Core: What if the idea is invalid or too long? Supporting: Is the composer preserved? Future: Could inline repair suggestions help?

## 10. Workspace and settings
91. Core: What must a plugin workspace explain? Supporting: Where are abilities documented? Future: Could docs be context-sensitive?
92. Core: Which settings are intrinsic to the plugin? Supporting: Are defaults sensible? Future: Could schema-driven settings be standardized?
93. Core: How does the workspace distinguish settings from host controls? Supporting: Is enablement still in the manager? Future: Could a unified settings API be considered?
94. Core: What does a useful empty state say? Supporting: Does it offer a next action? Future: Could starter examples vary by plugin type?
95. Core: How are success and failure presented? Supporting: Can errors be recovered? Future: Could diagnostic bundles be generated?
96. Core: How should long results be displayed? Supporting: Are they readable and copyable? Future: Could export formats be added?
97. Core: What does the plugin's identity include? Supporting: Is version visible where useful? Future: Could verified publisher metadata appear?
98. Core: How is a disabled plugin explained? Supporting: Can users find the manager quickly? Future: Could deep links open settings?
99. Core: What workspace controls are keyboard operable? Supporting: Is focus order logical? Future: Could shortcuts be standardized?
100. Core: Does the workspace stay useful at narrow widths? Supporting: What must reflow? Future: Could mobile-specific workflows be considered?

## 11. Permissions and trust
101. Core: Does the plugin need any host permission? Supporting: Can it work without one? Future: What evidence would justify a new permission?
102. Core: What is default-deny behavior? Supporting: Is denial visible? Future: Could organization policies add constraints?
103. Core: How is each permission justified? Supporting: Is the explanation specific? Future: Could permission scopes become finer?
104. Core: How are grants revoked? Supporting: What stops immediately? Future: Could revocation audit history be needed?
105. Core: What risk should users understand? Supporting: Does wording avoid false reassurance? Future: Could trust levels be introduced?
106. Core: How does the prompt treat imported code? Supporting: Are imports untrusted by default? Future: Could package provenance be checked?
107. Core: Are secrets ever necessary? Supporting: Does the prompt reject browser-embedded secrets? Future: Would a backend be justified?
108. Core: Is network access required? Supporting: What approved host boundary exists? Future: Could a scoped proxy be proposed?
109. Core: What user data does the plugin handle? Supporting: Is collection minimized? Future: Could data retention controls be needed?
110. Core: What security claims are prohibited? Supporting: Is iframe risk described honestly? Future: Could independent security review be required?

## 12. UI and accessibility
111. Core: What app visual style should generated plugins follow? Supporting: Which tokens are authoritative? Future: Could a stable plugin design kit be published?
112. Core: How is visual consistency balanced with isolation? Supporting: Are assets local? Future: Could theme tokens be exposed safely?
113. Core: What labels are required? Supporting: Are controls understandable without context? Future: Could localization-ready labels be generated?
114. Core: What focus indication is required? Supporting: Does keyboard navigation work? Future: Could automated focus checks be integrated?
115. Core: Is color alone used to convey state? Supporting: Which text alternatives exist? Future: Could high-contrast testing be standardized?
116. Core: What motion is essential? Supporting: Is reduced motion respected? Future: Could user motion preferences be surfaced?
117. Core: What text sizes and contrast are acceptable? Supporting: Are long strings tested? Future: Could visual audits be automated?
118. Core: How are forms validated accessibly? Supporting: Is the first invalid field identified? Future: Could inline help adapt?
119. Core: Does the UI work with screen readers? Supporting: Are status changes announced? Future: Which assistive tech matrix is practical?
120. Core: What content must fit small screens? Supporting: Are buttons reachable? Future: Could touch gestures be useful?

## 13. Data and persistence
121. Core: Does the plugin need persistence? Supporting: Can session-only data suffice? Future: What approved storage API might be needed?
122. Core: Where is user data stored today? Supporting: Is the boundary explicit? Future: Could per-plugin storage be designed?
123. Core: What data is sensitive? Supporting: Is it excluded from logs and prompts? Future: Could local encryption be justified?
124. Core: How are data sizes bounded? Supporting: What happens at quota? Future: Could user-configurable quotas exist?
125. Core: How are saved preferences reset? Supporting: Is reset reversible? Future: Could data export be offered?
126. Core: What happens on uninstall? Supporting: Is plugin-owned data retained or removed? Future: Could retention policy be selectable?
127. Core: Are migrations needed? Supporting: How is old data detected? Future: Could a versioned migration API be considered?
128. Core: How are storage failures reported? Supporting: Can the plugin still operate? Future: Could recovery tools be added?
129. Core: Is data shared with the host? Supporting: Is each transfer explicit? Future: Could user-mediated sharing be supported?
130. Core: Does the generated prompt avoid broad localStorage access? Supporting: Is data namespace required? Future: Could a capability broker be designed?

## 14. External services and integrations
131. Core: Does the idea require an external service? Supporting: Is that dependency optional? Future: Could an integration catalogue exist?
132. Core: Who owns credentials? Supporting: Can the browser safely hold them? Future: Would a user-authorized backend be required?
133. Core: Are network requests currently available? Supporting: How does CSP constrain them? Future: Could a narrow proxy be considered?
134. Core: How are service terms disclosed? Supporting: What data leaves the app? Future: Could consent be per destination?
135. Core: What happens when a service is unavailable? Supporting: Is retry safe? Future: Could offline queues be useful?
136. Core: How are external APIs versioned? Supporting: What fallback is acceptable? Future: Could adapters isolate provider changes?
137. Core: Are rate limits relevant? Supporting: How are they surfaced? Future: Could quotas be shared across plugins?
138. Core: Can a local alternative satisfy the idea? Supporting: Is privacy improved? Future: Could hybrid behavior be explored?
139. Core: Are webhooks or callbacks required? Supporting: Can the app host them? Future: Would a server component be necessary?
140. Core: How does the prompt prevent unsupported integrations? Supporting: Does it require source verification? Future: Could verified connector templates exist?

## 15. Errors and recovery
141. Core: Which failures must be handled? Supporting: What message helps the user recover? Future: Could error categories be standardized?
142. Core: What if initialization times out? Supporting: Is retry safe? Future: Could a diagnostic trace help?
143. Core: What if bridge messages are malformed? Supporting: Are they ignored or rejected visibly? Future: Could developer diagnostics be enabled?
144. Core: What if a plugin throws? Supporting: Does chat remain usable? Future: Could crash isolation be improved?
145. Core: How are partial results handled? Supporting: Can users retain useful work? Future: Could resume points be added?
146. Core: What if clipboard access fails? Supporting: Is manual copy possible? Future: Could export files be offered?
147. Core: What if local storage is unavailable? Supporting: Is there a no-storage mode? Future: Could storage support be diagnosed?
148. Core: What if the registry is stale? Supporting: Is reload available? Future: Could integrity metadata help?
149. Core: How are recovery actions prioritized? Supporting: Is the next step explicit? Future: Could guided repair be safe?
150. Core: Which errors must not be swallowed? Supporting: How are errors logged without user data? Future: Could opt-in support reports exist?

## 16. Performance and resource limits
151. Core: What response time feels acceptable? Supporting: Is work synchronous or asynchronous? Future: Could progress updates be added?
152. Core: What input and output limits are safe? Supporting: Are they enforced in host and plugin? Future: Could limits vary by capability?
153. Core: How much memory may a plugin use? Supporting: Is the app tested under pressure? Future: Could resource budgets be enforced?
154. Core: Should work stop when disabled? Supporting: Are timers and frames cleaned up? Future: Could suspend semantics be defined?
155. Core: Does the creator need streaming? Supporting: Is text-only complete? Future: Could incremental responses be justified?
156. Core: How many plugins may be installed? Supporting: What UI degrades first? Future: Could pagination be needed?
157. Core: Are large local assets necessary? Supporting: Can they be compressed? Future: Could lazy loading be standardized?
158. Core: What work belongs off the main thread? Supporting: Is a Worker currently supported? Future: Could a separate worker plugin type exist?
159. Core: How does rendering affect chat performance? Supporting: Is the plugin workspace lazy? Future: Could frame scheduling be optimized?
160. Core: What performance check proves readiness? Supporting: Which device is representative? Future: Could automated budgets be enforced?

## 17. Threat modeling
161. Core: Who might attack the plugin boundary? Supporting: What can their code attempt? Future: Could a formal threat model be maintained?
162. Core: What prevents host DOM access? Supporting: Are sandbox flags checked? Future: Could origin isolation be strengthened?
163. Core: How is message source verified? Supporting: Is opaque origin handled correctly? Future: Could a message broker replace direct messaging?
164. Core: What prevents message spoofing? Supporting: Are tokens secret and per-run? Future: Could additional binding be necessary?
165. Core: How are path traversal attempts rejected? Supporting: Are encoded paths covered? Future: Could package signing help provenance?
166. Core: Are scripts loaded only from local files? Supporting: Is CSP strict? Future: Could integrity hashes be added?
167. Core: Is eval or dynamic code execution present? Supporting: Can review detect it? Future: Could policy lint be automated?
168. Core: Can malformed content escape its intended UI? Supporting: Is text rendered safely? Future: Could sanitization tooling be standardized?
169. Core: How does failure affect other plugins? Supporting: Is one plugin independently stopped? Future: Could per-plugin process isolation improve?
170. Core: Which claims need a security review? Supporting: Is review required before bridge changes? Future: Who owns capability approval?

## 18. Verification and acceptance
171. Core: What is the happy-path acceptance test? Supporting: Is the result observable? Future: Could it become an end-to-end fixture?
172. Core: Which invalid inputs must be tested? Supporting: Are boundaries tested exactly? Future: Could fuzz testing be practical?
173. Core: What manifest failures block loading? Supporting: Are schema and runtime aligned? Future: Could a shared validator be used?
174. Core: How is chat-bar routing verified? Supporting: Is output never auto-sent? Future: Could browser automation cover it?
175. Core: How is enable/disable behavior verified? Supporting: Does disable stop the frame? Future: Could lifecycle tests be shared?
176. Core: What permission cases must pass? Supporting: Are deny and revoke tested? Future: Could permission regression tests be automated?
177. Core: What responsive sizes must be checked? Supporting: Are real strings used? Future: Could screenshot baselines be maintained?
178. Core: Which keyboard flows are required? Supporting: Is focus restored? Future: Could accessibility automation be integrated?
179. Core: What offline cases are expected? Supporting: Is best-effort behavior documented? Future: Could offline guarantees be expanded?
180. Core: How are test failures reported? Supporting: Are commands and results included? Future: Could CI publish a plugin report?

## 19. Documentation and handoff
181. Core: What must plugin documentation explain? Supporting: Is setup reproducible? Future: Could tutorials be generated?
182. Core: What does the generated prompt say about limits? Supporting: Are limitations near related features? Future: Could version-specific notes be attached?
183. Core: Which host APIs are documented? Supporting: Are examples current? Future: Could API docs be generated from schema?
184. Core: What files changed should be reported? Supporting: Is the report concise? Future: Could a standard diff summary be templated?
185. Core: How are known gaps disclosed? Supporting: Is uncertainty visible? Future: Could limitations be tracked in metadata?
186. Core: Does documentation distinguish built-in and imported plugins? Supporting: Are trust differences clear? Future: Could author guidance differ by source?
187. Core: What does the next AI need to know about tooling? Supporting: Are test commands repository-specific? Future: Could commands be detected dynamically?
188. Core: How should a developer run the plugin? Supporting: Are secure-origin needs stated? Future: Could a one-command dev workflow exist?
189. Core: Which comments belong in code? Supporting: Are non-obvious decisions explained? Future: Could rationale link to decisions?
190. Core: How is handoff understandable without this creator? Supporting: Is output self-contained? Future: Could handoff metadata travel with a package?

## 20. Versioning and migrations
191. Core: Which version identifies the plugin? Supporting: Is semver enforced? Future: Could prerelease versions be allowed?
192. Core: How is app API compatibility stated? Supporting: Does mismatch fail safely? Future: Could multiple API versions run together?
193. Core: What change requires a plugin version bump? Supporting: Are examples consistent? Future: Could release checks enforce policy?
194. Core: How does a breaking bridge change get reviewed? Supporting: Is migration guidance required? Future: Could a deprecation window be formalized?
195. Core: How is schema evolution handled? Supporting: Are unknown fields rejected? Future: Could extension namespaces be defined?
196. Core: What happens to stored settings after an update? Supporting: Is reset behavior safe? Future: Could migrations be user-approved?
197. Core: How are stale registry entries surfaced? Supporting: Can users reload? Future: Could update provenance be shown?
198. Core: Is rollback needed for bundled plugins? Supporting: How is a broken version recovered? Future: Could version pinning be offered?
199. Core: What compatibility promise is made? Supporting: Does it cover only the current API? Future: Could a support policy be published?
200. Core: How is version drift detected? Supporting: Which source is authoritative? Future: Could build-time compatibility checks be added?

## 21. Installation lifecycle
201. Core: How is a plugin discovered? Supporting: Is registry membership explicit? Future: Could safe discovery tooling exist?
202. Core: What does importing a folder do? Supporting: Where are files stored? Future: Could a package archive be supported?
203. Core: Are imports disabled initially? Supporting: Is the user told why? Future: Could trust policy vary by source?
204. Core: How does a user enable a plugin? Supporting: Are permissions reviewed first? Future: Could admin-managed policies exist?
205. Core: What happens on failed initialization? Supporting: Does it disable itself? Future: Could recovery diagnostics improve?
206. Core: How does disable differ from removal? Supporting: What data remains? Future: Could uninstall offer a retention choice?
207. Core: What happens when a plugin disappears from the registry? Supporting: Is the workspace recoverable? Future: Could relinking be supported?
208. Core: How are duplicate imports handled? Supporting: Is the conflict actionable? Future: Could safe upgrades replace old packages?
209. Core: Can updates change requested permissions? Supporting: Is renewed consent required? Future: Could semantic permission diffs be shown?
210. Core: Which lifecycle states are visible? Supporting: Are they named consistently? Future: Could a richer lifecycle API be needed?

## 22. Host changes
211. Core: Does the idea need a host modification? Supporting: Can the current bridge suffice? Future: What proposal would justify a new API?
212. Core: How is host scope minimized? Supporting: Are call sites limited? Future: Could extension points be formalized?
213. Core: What backward compatibility must be preserved? Supporting: Are existing plugins regression-tested? Future: Could compatibility fixtures be maintained?
214. Core: How are optional manifest fields validated? Supporting: Does schema match runtime? Future: Could generation reduce drift?
215. Core: What UI surface is appropriate? Supporting: Does it fit the ultra-thin layout? Future: Could other surfaces be opened deliberately?
216. Core: What app state can the plugin change? Supporting: Is each mutation explicit? Future: Could user-mediated actions be added?
217. Core: How are host dependencies injected? Supporting: Are missing DOM elements detected? Future: Could a typed API boundary be created?
218. Core: Which files need coordinated edits? Supporting: Are docs and cache lists included? Future: Could a change checklist be automated?
219. Core: What is the rollback path for host changes? Supporting: Can plugin code fail closed? Future: Could capability flags gate rollout?
220. Core: Who reviews host API changes? Supporting: Is security review mandatory? Future: Could extension governance be formalized?

## 23. Offline and service worker
221. Core: Must the creator work offline? Supporting: Which files are precached? Future: Could generated prompts be saved offline?
222. Core: Are iframe assets controlled by the service worker? Supporting: Is this documented honestly? Future: Could offline plugin execution be guaranteed?
223. Core: What happens when the registry cannot load? Supporting: Can existing chats still work? Future: Could a local registry cache be safe?
224. Core: Are local imports available offline? Supporting: What browser storage is needed? Future: Could offline package management improve?
225. Core: Does updating a plugin invalidate cached assets? Supporting: Is versioning sufficient? Future: Could content hashes be used?
226. Core: Which caches must never hold sensitive data? Supporting: Are cache rules explicit? Future: Could cache auditing be automated?
227. Core: What is the offline failure message? Supporting: Does it explain recovery? Future: Could queued operations be supported?
228. Core: Is plugin creation itself network-dependent? Supporting: Is the prompt built locally? Future: Could remote prompt enrichment be opt-in?
229. Core: How is stale content identified? Supporting: Can users reload deliberately? Future: Could update notices be provided?
230. Core: What offline behavior is acceptance-tested? Supporting: Is it scoped by browser? Future: Could offline support become a product tier?

## 24. Localization and content
231. Core: Which language ships first? Supporting: Is text centralized? Future: Could translation files be added?
232. Core: How are generated prompts kept language-appropriate? Supporting: Can users state preferred output language? Future: Could locale be inferred safely?
233. Core: Are labels concise and translatable? Supporting: Do they avoid idioms? Future: Could right-to-left layouts be supported?
234. Core: How do long translations affect layout? Supporting: Are buttons flexible? Future: Could runtime locale testing be automated?
235. Core: Which errors need plain language? Supporting: Are technical details optional? Future: Could errors link to documentation?
236. Core: How is user-provided text preserved? Supporting: Is it translated or quoted verbatim? Future: Could multilingual briefs be summarized?
237. Core: Which terminology must stay consistent? Supporting: Is there a glossary? Future: Could product terms be versioned?
238. Core: Are counts and limits locale-safe? Supporting: Are numbers formatted correctly? Future: Could units vary by locale?
239. Core: What date or version formats appear? Supporting: Are they unambiguous? Future: Could regional formats be user-selectable?
240. Core: How are accessibility names localized? Supporting: Are icon-only controls announced? Future: Could localization review include screen readers?

## 25. Responsive and device behavior
241. Core: What is the narrowest supported width? Supporting: Which controls reflow first? Future: Could foldable layouts matter?
242. Core: Is touch input sufficient? Supporting: Are targets comfortably sized? Future: Could stylus workflows be useful?
243. Core: Does the workspace need vertical scrolling? Supporting: Are nested scroll areas avoided? Future: Could immersive mode be offered?
244. Core: How is the prompt readable on mobile? Supporting: Is text selectable? Future: Could sharing use native sheet APIs?
245. Core: What happens when the virtual keyboard opens? Supporting: Is the submit control visible? Future: Could mobile viewport behavior be refined?
246. Core: Are landscape and portrait both usable? Supporting: Does the result remain reachable? Future: Could orientation-specific layouts help?
247. Core: Does keyboard navigation work without a mouse? Supporting: Is focus order predictable? Future: Could switch-device testing be added?
248. Core: Are browser zoom levels supported? Supporting: Does content reflow? Future: Could zoom-specific screenshots be tested?
249. Core: What is the desktop reading measure? Supporting: Are long prompts bounded? Future: Could adjustable density be offered?
250. Core: What device conditions are acceptance criteria? Supporting: Are actual breakpoints tested? Future: Could a device lab be maintained?

## 26. Release and operations
251. Core: Who approves a creator release? Supporting: Which checks are required? Future: Could plugin releases use a review workflow?
252. Core: How is a bad creator update rolled back? Supporting: Is the previous version recoverable? Future: Could staged rollout exist?
253. Core: Are user drafts retained between sessions? Supporting: What privacy default applies? Future: Could opt-in autosave be considered?
254. Core: What operational metrics are appropriate? Supporting: Can they avoid idea collection? Future: Could aggregate usage be opt-in?
255. Core: How are bugs reported without plugin data? Supporting: Can users copy diagnostics? Future: Could consent-based reporting exist?
256. Core: Who maintains compatibility facts? Supporting: Which code changes make them stale? Future: Could ownership be documented?
257. Core: What release notes explain changes? Supporting: Are API changes prominent? Future: Could automated changelogs help?
258. Core: How is support scope communicated? Supporting: Are unsupported browsers named? Future: Could compatibility telemetry be considered?
259. Core: What must be monitored after release? Supporting: Which failures are user-visible? Future: Could opt-in health checks exist?
260. Core: How can the feature be disabled safely? Supporting: Does the app work without it? Future: Could feature flags be standardized?

## 27. Prompt-generation behavior
261. Core: Is output deterministic for the same inputs? Supporting: Does that aid debugging? Future: Could an optional model be evaluated?
262. Core: Can local generation meet the requirement? Supporting: Which information is static? Future: What evidence would justify network use?
263. Core: Is the generated prompt self-contained? Supporting: Does it tell the next AI to inspect the repo? Future: Could repository context be attached?
264. Core: How is prompt injection in user ideas handled? Supporting: Is user content clearly delimited? Future: Could safer structured encoding be added?
265. Core: What prevents user text from overriding safety boundaries? Supporting: Are instructions prioritized? Future: Could adversarial prompt tests be maintained?
266. Core: How are user constraints carried through exactly? Supporting: Are they labeled as user input? Future: Could constraint validation help?
267. Core: Should generated content be editable? Supporting: Can users review before copy? Future: Could section-level editing be added?
268. Core: What if the prompt exceeds limits? Supporting: Is shortening guidance useful? Future: Could user-approved compression exist?
269. Core: How is copy success confirmed? Supporting: Is fallback selection usable? Future: Could file export be available?
270. Core: What should chat-bar use return? Supporting: Does the result fit the composer? Future: Could a second destination be reviewed?

## 28. Ambiguity and decision handling
271. Core: Which unknowns truly block implementation? Supporting: Are they separated from harmless assumptions? Future: Could blocking questions be ranked?
272. Core: When should the next AI ask the user? Supporting: Is the question specific? Future: Could answer capture be built into the workflow?
273. Core: Which assumptions are safe and reversible? Supporting: Are they disclosed? Future: Could users set defaults?
274. Core: How are conflicting requirements handled? Supporting: Are conflicts quoted? Future: Could alternatives be compared?
275. Core: Does “any plugin” mean unbounded scope? Supporting: Is compatibility bounded to v1? Future: How might capabilities expand safely?
276. Core: What does “100% compatible” mean here? Supporting: Is it replaced with testable criteria? Future: Could compatibility levels be defined?
277. Core: Which feature requests require a host change? Supporting: Is that escalation explicit? Future: Could an approval proposal be generated?
278. Core: How does the creator respond to infeasible ideas? Supporting: Is a smaller viable path suggested? Future: Could feasibility checks use repository metadata?
279. Core: When should the AI stop rather than guess? Supporting: Is the user asked before risky choices? Future: Could decision logs be captured?
280. Core: How are trade-offs explained without overwhelming users? Supporting: Are only material choices surfaced? Future: Could detail levels be selectable?

## 29. Extensibility without overbuilding
281. Core: Which future changes should not break current prompts? Supporting: Are stable concepts named? Future: Could prompt sections have versions?
282. Core: What does “extensible” mean without new API access? Supporting: Is that limit stated? Future: Which capability proposals may be reviewed?
283. Core: Should plugin types be extensible now? Supporting: Is only UI v1 documented? Future: Could another type get its own runtime?
284. Core: Can optional metadata be added safely? Supporting: Are unknown keys rejected? Future: Could namespaced metadata be reviewed?
285. Core: Which shared utilities are worth extracting? Supporting: Is duplication actually harmful? Future: Could a small SDK be justified?
286. Core: How are examples kept minimal? Supporting: Do they demonstrate one capability? Future: Could task-specific examples grow?
287. Core: What abstractions would be premature? Supporting: Are current helpers sufficient? Future: What scale would justify abstraction?
288. Core: How does the prompt avoid speculative infrastructure? Supporting: Are future items labeled non-goals? Future: What evidence triggers architecture investment?
289. Core: What existing behavior must remain stable? Supporting: Is no-plugin use tested? Future: Could compatibility guarantees broaden?
290. Core: How are future requirements recorded without shipping them? Supporting: Is discovery separate from product UI? Future: Who reviews the backlog?

## 30. Success and ongoing quality
291. Core: What proves users can create better plugin briefs? Supporting: How could this be evaluated without collecting ideas? Future: Could opt-in feedback help?
292. Core: What is the most important quality threshold? Supporting: Which failure would make output unusable? Future: Could quality benchmarks be maintained?
293. Core: How can prompt omissions be detected? Supporting: Is there a focused checklist? Future: Could repository-aware linting help?
294. Core: How are generated prompts tested after contract changes? Supporting: Are fixtures privacy-safe? Future: Could regression evaluations be automated?
295. Core: Does the creator remain useful with zero other plugins? Supporting: Can it explain installation? Future: Could it bootstrap examples?
296. Core: How is user trust earned? Supporting: Are processing and limits transparent? Future: Could provenance accompany output?
297. Core: What would justify removing a feature? Supporting: Is it unused or confusing? Future: Could simplification be reviewed regularly?
298. Core: How is maintenance effort kept small? Supporting: Which facts are easiest to stale? Future: Could generated contract docs reduce upkeep?
299. Core: What must a final implementation report contain? Supporting: Are tests and limitations included? Future: Could verified evidence be attached?
300. Core: What is the smallest durable creator worth maintaining? Supporting: Which core needs does it satisfy? Future: What user evidence should guide its next step?

## Distilled core decisions

The shipped feature follows these core answers:

- The creator is a **local prompt builder**, not an AI service, code generator, plugin validator, installer, or marketplace.
- It takes a required idea and optional constraints, validates bounded text, and produces an editable/copyable JSON compatibility brief. The chat flow can add user attachments and exact app and referenced-plugin source files to a downloadable package.
- The generated prompt is specific to the current vanilla-JavaScript app, explicit plugin registry, v1 manifest, sandboxed UI iframe, permission grants, and narrow postMessage bridge. It tells the implementing AI to inspect the repository and trust current source over stale prompt assumptions.
- Chat-bar use sends bounded user text and referenced plugin IDs to an enabled plugin. After the user grants `conversation-context`, the plugin may also receive bounded messages and attachment blobs from the active chat only. A plugin result appears as an app message, not as composer text. The host prompts for Google AI Studio approval when the plugin first calls the fixed Gemini generateContent bridge.
- The plugin workspace documents this exact capability and its limits. Existing plugin settings continue to own enable/disable and permission controls.
- Direct plugin networking is available only for exact HTTPS origins the user approves through Manage plugins or `permissions.request`; the sandbox CSP and browser CORS still apply. The Google AI Studio bridge remains limited to Gemini generateContent; API keys remain in plugin memory and are never stored by the host. Persistent idea storage, automatic plugin generation, speculative plugin types, and unverified “100% compatibility” promises remain out of scope.
- Acceptance depends on valid packaging, output limits, clear recovery, clipboard fallback, keyboard and screen-reader access, responsive layout, plugin lifecycle behavior, and preservation of normal chat use.
