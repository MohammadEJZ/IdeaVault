# GitHub setup

GitHub backup is optional. IdeaVault is fully usable offline and never uploads anything unless you
connect a repository and press a sync button.

## 1. Create a token

1. Open **Settings → Developer settings → Personal access tokens**
   (the app has a shortcut button that opens the right page with the `repo` scope preselected).
2. Create a **classic** token with the `repo` scope — or a **fine-grained** token limited to the one
   repository with *Contents: Read and write* plus *Metadata: Read*.
3. Copy the token.

Minimum permissions required:

| Scope | Why |
| --- | --- |
| `repo` (classic) or *Contents: Read & write* (fine-grained) | create the repository, push, pull |
| *Metadata: read* (fine-grained, implied) | list your repositories |

Nothing else is requested. IdeaVault never asks for `admin`, `workflow`, `delete_repo` or user
permissions.

## 2. Connect

**Settings → GitHub → paste the token → Connect.**

- The token is verified against `GET /user` before it is stored.
- It is saved in the **Windows Credential Manager** (target `ideavault/github-token`), not in a file,
  not in the vault, not in SQLite, not in Git.
- Disconnect with *forget token* deletes the credential.

## 3. Choose a repository

Either:

- **Create private repo** — the dialog creates `ideavault-vault` (renameable) as a private
  repository, sets it as `origin`, and initialises Git in your vault.
- **Choose a repository** — pick one from the list; IdeaVault sets it as `origin` (push mode) and
  remembers owner/name/branch in `settings.json`.

Mode matters if the remote already has content:

| Mode | What it does |
| --- | --- |
| Push (default) | Your vault becomes the source of truth; the first sync uploads it. |
| Clone/merge | Downloads the repository to a temp folder and copies in ideas you do not already have, then sets `origin`. Existing local ideas are never replaced. |

> Choosing an existing repository whose `.git` lives elsewhere does not move files around: IdeaVault
> only initialises Git **inside the vault folder**.

## 4. Sync

| Button | Command | Notes |
| --- | --- | --- |
| **Sync now** | `add -A`, `commit`, `pull` (if behind), `push` | The everyday action. |
| Push only | `add -A`, `commit`, `push` | Fails safely if the remote is ahead. |
| Pull only | `pull --no-rebase` | Imports new Markdown files afterwards. |
| Commit message | optional text | Defaults to `IdeaVault sync · <date time>`. |

Before syncing, IdeaVault rewrites every Markdown file from the database so the commit contains
exactly what you see in the app.

### What is committed

`Ideas/`, `README.md`, `manifest.json`, `.gitignore`. Excluded by the vault `.gitignore`:
`database/`, `settings/`, `backups/`, `cache/`, WAL files, `Thumbs.db`, temporary files.

### Conflicts

IdeaVault never force-overwrites:

- If a pull reports a conflict, it aborts the merge, restores your local files, and explains that
  both sides changed the same file.
- If `pull` fails because the branch diverged, nothing is lost — your commits stay local until you
  resolve it.
- Resolve in GitHub’s web editor or in a terminal (`git status`, `git checkout --ours/--theirs`, then
  `git add`/`git commit`), then press **Sync now** again.

The safest recovery is always available offline: **Settings → Storage → Back up now** before you
experiment.

## Verifying it worked

- The sidebar footer shows `owner/repo` and a **Synced** badge when the working tree is clean.
- **Settings → GitHub → Recent commits** lists the last commits with timestamps.
- `Open on GitHub` opens `https://github.com/<owner>/<repo>`.

## CLI users

The vault is a normal Git repository. Anything you do with the `git` CLI works:

```
cd %USERPROFILE%\Documents\IdeaVault
git status
git log --oneline
```

Set `IDEAVAULT_GIT` to a full path if Git is not on `PATH`.

## Troubleshooting

| Symptom | Cause and fix |
| --- | --- |
| “Git is not installed on this computer” | Install Git for Windows and restart IdeaVault. |
| `Authentication failed` | Token expired or lacks `repo`. Reconnect with a new token. |
| `remote: Repository not found` (private repo) | Token belongs to another account, or the repository name is wrong. |
| `Updates were rejected because the remote contains work…` | Pull first (or use **Sync now** — it pulls when behind). |
| `src refspec main does not match any` | The repository has no commits yet and the branch name differs; IdeaVault pushes with `-u origin <branch>`, so check **Settings → GitHub → Branch** matches the remote default. |
| Big repository, slow sync | Attachments are real files in Git. Consider excluding large media or using Git LFS applied manually to the vault. |
| Conflicts reported | See *Conflicts* above — nothing is overwritten automatically. |
