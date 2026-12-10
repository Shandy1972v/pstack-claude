---
author: Shandy1972v
---

On Antigravity CLI 1.5.28, a running `agy -p` session counts as able to wake itself with a non-daemon `DurationSeconds` timer only when the timer is armed and every command the next check runs can execute without waiting for an approval. A woken turn that called `run_command` ran under `--dangerously-skip-permissions` and exited 0 without returning a tool result or completing the woken turn under default permissions. A daemon cron task ends when `agy -p` exits, and unverified clients still count as unable to wake themselves.
