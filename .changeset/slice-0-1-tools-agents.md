---
'@ai-toolkit/tools': patch
'@ai-toolkit/tools-permissions': patch
'@ai-toolkit/tools-approval': patch
'@ai-toolkit/tools-execution': patch
'@ai-toolkit/tools-registry': patch
'@ai-toolkit/tools-discovery': patch
'@ai-toolkit/agents': patch
'@ai-toolkit/tooling-cli': patch
'@ai-toolkit/tooling-codegen': patch
---

Implement the tools platform (registry, permission policies, approval gate, executor, catalog, discovery) and rebuild the agents runtime on `ai-toolkit`'s `ToolLoopAgent` with real tests; add per-package test scaffolding and structure metadata across scaffold packages.
