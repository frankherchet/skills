# Worker model routing

Read once when the coordinator starts or resumes. Identify the **host running this session** from its runtime and available spawn tool, not the model provider, repository files or a previous worker. Use `omp`, `claude`, `codex` or `copilot` as the last argument to `claim <runId> <revision> [host]`. Omit it if unknown. Do not send this reference to workers.

The helper resolves the worker's [tier](options.md) on every claim. First match wins: `hostModels[host][tier]`, shared `models[tier]`, then the defaults below. A missing target means normal host routing. Run options stay fixed, but a new session can use a different host without rewriting the checkpoint.

| Host | small | standard | strong |
|---|---|---|---|
| `omp` | `@smol` | `@task` | `@slow` |
| `claude` | `haiku` | `sonnet` | `opus` |
| `codex` | host default | host default | host default |
| `copilot` | host default | host default | host default |

## Dispatch once

Choose a worker with the required tools and permissions first. Apply the preference only if the current host supports and permits it. Otherwise **omit the override** and use normal host routing. Never alter host settings, install agents, switch providers silently, or substitute a read-only agent for a writer. Keep review independent. A claim expresses a preference, not proof of the model used. Do not retry an uncertain launch; follow [recovery](checkpoint.md#recovery).

- **[OMP](https://github.com/can1357/oh-my-pi/blob/main/docs/task-agent-discovery.md):** `modelRole` is an agent selection hint, **not** a `model` argument. Prefer an available agent mapped to that role, for example the default task agent for `@task` or an eligible reviewer for `@slow`. A scout on `@smol` cannot merge or edit labels. If no suitable agent matches, use a capable agent with its own routing. For an explicit `model`, pass an exact approved `provider/model-id[:level]` only when the task tool exposes per-call selection and no agent override conflicts. Never pass an alias in that field. Operators can manage roles in `/model` and agent assignments in `/agents`.
- **[Claude Code](https://code.claude.com/docs/en/sub-agents#choose-a-model):** pass a supported `model` alias to the Agent tool. Do not pass full IDs or `inherit` as invocation parameters. An existing compatible subagent may pin an exact ID; respect forced host policy.
- **[Codex CLI](https://developers.openai.com/codex/subagents):** use the configured `model` on spawn only if available. A custom agent's TOML model takes precedence; otherwise leave selection to Codex's agent defaults or parent. No custom agent file is required.
- **[Copilot CLI](https://docs.github.com/en/copilot/reference/copilot-cli-reference/cli-command-reference):** prefer an eligible existing subagent configured for `model`. Respect `/subagents` settings, required model policies and Auto session inheritance. Do not change the main session model to route a worker.

Host-specific example for `Run options:` (use only aliases or IDs supported by your installation):

```json
{"workers":{"fix":"strong"},"hostModels":{"omp":{"strong":"@slow"},"claude":{"strong":"sonnet"},"codex":{"strong":"gpt-5.4"},"copilot":{"strong":"gpt-5.4"}}}
```
