# Requirement IDs

Fetch the default branch. From the repository root run the installed helper:

```bash
node <xp-refine>/scripts/requirement-ids.cjs next <repo-relative-requirements-file> origin/<default>
```

It prints the greatest requirement number across the working and fetched default versions plus one, padded to at least three digits. Add it before requesting another. Keep retired entries and criteria as `obsolete`; deleted IDs cannot be recovered. An absent default file is empty; a missing working file or invalid ref is an error. Concurrent branches can still allocate the same ID; the ship check detects that.

Use the canonical block-list YAML layout from `xp-setup`: `requirements:` with two-space-indented `- id: REQ-NNN`, nested `acceptance:` and six-space-indented `- id: REQ-NNN.N`; `requirements: []` is also allowed. IDs must be unquoted. The helper ignores references in text, block scalars and `depends_on`, validates duplicate IDs and criterion ownership and exits 2 for unsupported layouts. It is not a general YAML parser or schema validator. Preserve the data when converting layouts, validate against the project's schema and rerun. Never guess or skip a failed check.
