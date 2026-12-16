# Repository Intelligence Blueprint

## 1. Objective

Build a source-grounded model of a repository that supports navigation, impact analysis, planning, code review, documentation and test selection.

The engine must represent code as structured relationships, not only as embeddings or chunks of text.

## 2. Indexing pipeline

```mermaid
flowchart TD
  A[Repository URL + pinned revision] --> B[Secure snapshot acquisition]
  B --> C[File inventory and ignore rules]
  C --> D[Language detection]
  D --> E[AST / symbol extraction]
  D --> F[Text and documentation extraction]
  E --> G[Import / call / type relationships]
  F --> H[Full-text index]
  E --> I[Symbol index]
  G --> J[Architecture graph]
  H --> K[Hybrid retrieval index]
  I --> K
  J --> K
  K --> L[Versioned index snapshot]
```

## 3. Index layers

| Index              | Captures                                           | Typical query                        |
| ------------------ | -------------------------------------------------- | ------------------------------------ |
| File inventory     | Paths, language, size, generated/vendor status     | What changed?                        |
| Symbol index       | Types, functions, methods, exports and locations   | Where is API X defined?              |
| Reference index    | Imports, calls, usages, inheritance and references | Who depends on X?                    |
| Package graph      | Workspace and external dependencies                | What is the dependency boundary?     |
| Architecture graph | Services, modules, interfaces, flows and docs      | How does request Y move?             |
| Full-text index    | Exact source/document text                         | Find exact string or configuration   |
| Semantic index     | Meaning-oriented code/doc summaries                | Find related implementation          |
| Test map           | Test files, symbols covered, fixtures, commands    | Which tests might cover this change? |
| Git history        | Commit, author, diff, blame and change frequency   | Why did this code change?            |

## 4. Language strategy

Use a pluggable parser strategy:

- TypeScript/JavaScript: TypeScript Compiler API for semantic types, exports and references; Tree-sitter where fast broad syntax coverage is needed.
- Python: Python AST / language-server information.
- Rust: rust-analyzer metadata and compiler-aware tools when available.
- C/C++: Clang tooling / compilation database.
- Other languages: Tree-sitter baseline with language-specific semantic adapters.

A parser result should record parser version and extraction completeness. A syntax-only result must not be presented as a fully resolved semantic graph.

## 5. Graph schema

Node kinds:

`repository`, `revision`, `package`, `directory`, `file`, `symbol`, `api`, `interface`, `test`, `documentation`, `workflow`, `external_dependency`.

Edge kinds:

`contains`, `imports`, `exports`, `calls`, `implements`, `extends`, `references`, `tests`, `documents`, `depends_on`, `generated_from`.

Every edge has provenance: extractor, source location, revision, confidence and extraction timestamp. Dynamic runtime relationships are separate from static AST edges and must be labelled as observed, inferred or documented.

## 6. Retrieval strategy

Use hybrid retrieval:

1. Exact symbol and path search.
2. Full-text search.
3. Dependency/call-graph traversal.
4. Semantic retrieval for conceptual matching.
5. Git history and test relationship expansion.

Rank evidence by query fit, revision, path relevance, symbol relationship and source quality. Return source references and line ranges with all context snippets.

Do not allow semantic retrieval to invent dependency relationships. Do not send large repository sections to a model when targeted context is sufficient.

## 7. Context assembly

Context pack format:

- User objective and acceptance criteria.
- Repository identifier and pinned base SHA.
- Relevant symbols/files with line ranges.
- Direct and transitive dependency evidence.
- Related tests and run commands.
- Relevant docs and architecture decisions.
- Recent relevant changes.
- Project conventions and verified memories.
- Explicit missing information and uncertainty.

Each context item should have a source URI, revision, content hash, retrieval reason and trust classification.

## 8. Incremental indexing

- Index immutable repository snapshots.
- Use Git diffs to identify changed files and invalidated relationships.
- Recompute affected symbols and graph edges.
- Keep a full-reindex path and compare incremental output to full output in tests.
- Use content hashes for deduplication.
- Exclude secrets, binaries, large generated directories and ignored paths according to project policy.

## 9. Architecture explorer

The explorer should provide:

- Workspace/package dependency view.
- File/module import graph.
- Symbol and call/reference graph.
- Provider/interface implementation graph.
- Test-to-source map.
- Runtime execution flows, explicitly distinguished from static imports.
- Change impact view for a proposed diff.
- Source inspector with revision-pinned links.

Graph data is generated by indexers. Human-authored architecture annotations may enrich it but must not overwrite verified extraction facts.

## 10. Quality gates

Measure symbol extraction coverage, edge precision, stale-index rate, incremental/full consistency, retrieval relevance on curated question sets and source-link validity. Unknown or unsupported language constructs must remain unknown—not guessed.
