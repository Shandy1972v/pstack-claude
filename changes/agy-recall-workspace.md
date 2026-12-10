---
author: Shandy1972v
---

On Antigravity CLI, Recall and `automate-me` now check workspace ownership before opening a conversation, querying only non-preview metadata columns and matching canonical Git worktree roots (or path-segment boundaries outside Git). Mixed or invalid in-window rows are skipped and reported as partial history, and Eval matches candidates by dispatched `conversationId` instead of workspace-URI filtering.
