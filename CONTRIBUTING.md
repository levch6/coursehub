# Contributing

Thank you for your interest in CourseHub. Issues may be written in English or Ukrainian.

## What is welcome

- **Bug reports.** Something broken on the site or in the code: open an issue with the bug report
  form. Say what you did, what you expected and what happened, with the page address if there is
  one.
- **Ideas.** A feature or an improvement: open an issue with the idea form.
- **Security issues.** Never in a public issue: report them privately as [SECURITY.md](SECURITY.md)
  describes.
- **Course data.** Platforms, authors and other rights holders who want a course removed or
  corrected write to the contact address in the terms of use of the project's website (linked in
  the repository's About section).

## Pull requests

CourseHub is open source under the AGPL-3.0 (see [LICENSE](LICENSE)), and a contribution is
accepted under the same licence. Please open an issue first and describe the change, so that
no work goes into something that does not fit the project.

If a change is agreed:

- set the project up as the [README](README.md#quick-start) describes, with `prek install` for the
  git hooks;
- run `pnpm check` (formatting, lint, unused code, types and unit tests), and
  `pnpm test:integration` when the database, search or queues are involved, and `pnpm test:e2e`
  (after `pnpm build`) when pages change;
- write commit messages as one line in the Conventional Commits format (`fix(web): ...`); the
  hook checks it;
- keep the README in both languages in step when the change is visible to users.

Everyone taking part follows the [Code of Conduct](CODE_OF_CONDUCT.md).
