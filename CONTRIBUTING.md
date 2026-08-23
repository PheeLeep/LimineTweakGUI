# Contributing to this Project

Any contributions to this project are welcome. Please read the following rules of contribution and requirements before you proceed.

## Contact

Maintained by PheeLeep, reachable at <ggprogrammin@gmail.com>. Use the issue
tracker for bugs and feature requests so the discussion stays with the code,
and the address above for anything that does not belong in public.

## Repository

As for the Repository, the `main` branch is considered for the official release
in both a major and minor release of the program. Contributions never land on it
directly, they are promoted to it.

### Branches

| Branch | Purpose |
| --- | --- |
| `main` | Official releases only. Every commit here is a tagged release. No pull request may target it. |
| `<major>.<minor>` (e.g. `0.1`) | Release line. Holds the accumulated work of that minor version. Maintainer merges only. |
| `<major>.<minor>.<patch>` (e.g. `0.1.1`) | The currently open patch branch. **All contributions target this branch.** |
| `test` | Experimental and unstable work. Never merged into a release line as-is. |

Only a maintainer creates a version branch. If no patch branch is open for the
change you want to make, open an issue first instead of guessing a version number.

### Promotion flow

```
fork/feature  --squash-->  0.1.1  --merge-->  0.1  --merge-->  main (tagged v0.1.1)
```

A contribution is squashed into a single commit on the patch branch. When the patch
branch is closed, it is merged up into its release line, then into `main` and tagged.

### Rules for contributors

- Fork and branch from the currently open patch branch, not from `main` or from the release line.
- One pull request is one logical change. It becomes exactly one commit, so unrelated fixes must be split into separate pull requests.
- Keep your branch current with `git rebase`, not `git merge`. Merge commits pulled from the base branch make the squashed diff unreadable.
- Do not edit `CHANGELOG.md`. The entry is written by the maintainer when the patch branch is closed, so that pull requests in flight do not conflict on the same lines.
- Do not bump versions in `package.json`, `src-tauri/Cargo.toml`, or `src-tauri/tauri.conf.json`. Versioning happens at release time.
- Never open a pull request against `main`.

### Rules for maintainers

- Merge a pull request with squash so the patch branch keeps one commit per contribution.
- The squash commit message must preserve the contributor's trailers. GitHub does not carry them over on its own, so paste them back:

    ```
    Fixed boot entry parsing on a missing timeout

    Date: August 23, 2026 @ 1:10PM (UTC+8)
    Authored By: <contributor> <contributor@example.com>
    Assisted By: <model, if any was used> <model@example.com>
    Co-authored-by: Name <email@example.com>
    ```

- Merge the patch branch upward with a real merge commit, never a squash. Squashing a second time would erase the per-contribution history.
- Write the `CHANGELOG.md` entry from the squashed commits before the patch branch is merged up, then tag on `main` as `v<version>`.

## AI-assisted/generated contributions

Any AI-assisted or AI-generated are allowed for contribution. The following rules are:

- **Human must be checked at all times**: AI-generated or AI-assisted tools are allowed, but human contributor must be review and understand the output.
- **Disclosure is IMPORTANT**: AI agent must disclose themselves when they made any additions, modifications, or deletion of code (good for adding a review for the contributor). Must carry `Assisted By:` trailer on the commit when making any changes.

    Example (for code generation): 
    ```tsx
    /*
    A message what went changed.

    Date: August 23, 2026 @ 1:10PM (UTC+8)
    Assisted By: Claude Opus 5

    HUMAN REVIEW IS REQUIRED!
    */
    ```

    Example (for commit): 
    ```
    Created Baseplate UI

    Date: August 23, 2026 @ 1:10PM (UTC+8)
    Authored By: PheeLeep <ggprogrammin@gmail.com>
    Assisted By: Claude Opus 5 <noreply@anthropic.com>
    ```

Any unreviewed and form of fully automated submissions are not allowed.

## Project Structure and Code Styling

This project is written in Tauri + React Typescript

### General
- When necessary, guard clause (inverse if) should be use instead of bulky `if` statements, especially when the possible output could be wrong.

    Example:
    ```ts
    if (!condition) {
        do_something();
        return;
    }
    ```
- Ternary operation can be use if there are no complex or have very simple condition.
- For blocks `if`, `for`, `do`, etc., the open curly brace must be the same line as the statement or condition

    Must be like this:
    ```ts
    if (condition) {

    } else {

    }
    ```

    instead of
    ```ts
    if (condition)
    {

    }
    else 
    {

    }
    ```
- Comments must be less of a verbose but the important message of what's the purpose of the code block must be there.
- Avoid any unnecessary characters, especially em-dashes.
- Pascal Case for type, interface and component identifiers. Variables and
functions stay camel case, which is what TypeScript and React expect and what
the rest of this codebase already uses.
- Avoid code blocks that are too verbose for a simple function.
- Do not add dependencies (npm package and cargo) that has license incompatible with this project or Limine.

Anything not stated above are allowed in any given context.

## Commit Conventions

For commit conventions, it is as simple as it gets:

- The title must be as simple as what have you changed.
- The body message should have the context on what has changed. Avoid any unnecessary or too verbose messages.
- Every trailer carries a name and an email, so a commit can be traced back to
whoever and whatever produced it:

    ```
    Date: August 23, 2026 @ 1:10PM (UTC+8)
    Authored By: PheeLeep <ggprogrammin@gmail.com>
    Assisted By: Claude Opus 5 <noreply@anthropic.com>
    ```

Re-read this convention on any commit message to be made.