# Optional patch packages

These are optional, importable UI add-ons. Built-in features, manifests, and
runtime assets are embedded in `script.js`; these packages remain separate and
do not change the built-in feature registry.

The app's Patches tab is a menu classification for installed add-ons, not a
separate execution format. Import each folder under `plugins/` using **Tools ->
Manage tools & add-ons -> Import add-on folder**, inspect its source, then enable
it. In Plugin Studio, mark each imported add-on as a patch to show it in the
Patches section.

Patch scripts run in the app's main page and are not sandboxed. Keep them
disabled until reviewed. Each package limits its changes to a small, reversible
in-page enhancement and can be removed or disabled independently.
