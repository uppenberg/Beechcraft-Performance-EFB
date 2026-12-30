# Application code

Aim for at most two nested control-flow blocks per function. The maximum is three. ESLint checks application JavaScript in `js/` and the service worker with `max-depth`. Prefer early exits or a named function for a distinct piece of work when that makes the logic easier to follow.


## Independent QA
See DOT-QA-SPECIFICATION.md for independent verification, protected acceptance criteria, evidence and dry-run restrictions. Do not change tests or reference values merely to obtain passing results.
