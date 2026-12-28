# Protecting main

[Protect main](https://github.com/iamtlcs/hk-mock-driving-test/rules/30705812) is an active GitHub branch ruleset. [main.json](main.json) records the configuration. Merging this file does not change GitHub settings.

- Changes to `main` require a pull request. Force pushes and branch deletion are blocked. There are no bypass actors.
- The branch must be up to date with `main`. The [CI workflow](../workflows/ci.yml) runs `verify` on every pull request. The required check is bound to GitHub Actions, app ID `15368`. Keep that job unfiltered and uniquely named. The path-filtered dependency audit is not a required check.
- Resolve all review threads before merging. [CODEOWNERS](../CODEOWNERS) requests maintainer review. The approval count is zero so the sole maintainer can merge their own PRs. Review this setting before granting additional write access.

## Checking and updating the rules

Compare the active rules with the JSON file using an authenticated GitHub CLI.

```sh
gh api repos/iamtlcs/hk-mock-driving-test/rules/branches/main
gh api repos/iamtlcs/hk-mock-driving-test/rulesets/30705812
```

For a policy change, review the diff in a PR. After approval, an administrator can apply the reviewed file from a trusted checkout and repeat the checks above. The update replaces the ruleset, so compare any intervening changes before applying it.

```sh
gh api --method PUT repos/iamtlcs/hk-mock-driving-test/rulesets/30705812 --input .github/rulesets/main.json
```

Keep administration credentials out of pull request workflows. Review changes to CI, dependency installation and generated player files before approving a contributor’s workflow run.
