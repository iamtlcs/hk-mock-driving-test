# Contributing to 學神 Hodgson

We welcome corrections, code, tests, artwork, accessibility feedback and translations. You can write in English or Traditional Chinese. 歡迎用繁體中文回報問題、修正路線或提交程式碼。

## Report a problem or suggest an improvement

[Search existing issues](https://github.com/iamtlcs/hk-mock-driving-test/issues) or [open an issue](https://github.com/iamtlcs/hk-mock-driving-test/issues/new/choose). Choose **Bug report** for behaviour, **Route or street correction** for map details, or **Feature request** for a proposal. If none fits, use a blank issue.

For driving feedback, tell us where you were, which way you were travelling and what you expected. For example, “2A, downhill on Link Road, 20 m before Caroline Hill Road, high traffic. The prompt sent me straight past the right turn.” A map link or cropped screenshot helps. Include your browser and input device for control problems.

Issues and PRs are public. Remove account details, private links and identifiable bystanders from attachments. [Report security vulnerabilities privately](SECURITY.md).

## Licensing contributions

Please submit original source code under the [MIT License](LICENSE). For artwork, recordings, data or third-party material, identify the source and applicable terms in your PR. Include only material you have permission to contribute. See the [license scope](README.md#license).

## Make a change

1. Fork the repository, clone your fork and create a branch from the latest upstream `main`. For a large change, consider discussing the approach in an issue first.
2. Install Node.js 24 and npm. From the repository root, run the following commands.

   ```sh
   git remote add upstream https://github.com/iamtlcs/hk-mock-driving-test.git
   git fetch upstream
   git switch -c fix/link-road-turn upstream/main --no-track
   npm ci
   npm run dev
   ```

   Use a branch name that describes your change. Open the address Vite prints in a WebGL 2 browser. Guest driving works without a Supabase account, API keys or the Unity Editor.
3. Keep the change focused. Add a regression test when fixing a bug. Update English and Traditional Chinese prompts together. For new data or assets, include the source, permission to distribute and any attribution in [ARTWORK.md](ARTWORK.md) or the [technical reference](docs/reference.md). Link to map references instead of copying street imagery into the repository.
4. Check the change locally. For documentation, preview the Markdown and check the links. For code, run the same commands as the `verify` job.

   ```sh
   npm test
   npm run test:routes
   npm run build
   ```

   For Unity source changes, follow the [Unity build guide](unity-project/README.md) and include the matching player build. For browser, mobile or rendering changes, include what you tested and on which device. See the [test instructions](DEPLOYMENT.md#2-test-before-publishing).
5. Review your diff for unintended files, secrets and personal data. Commit the change and push your branch to your fork with `git push -u origin HEAD`. Open a pull request against `iamtlcs/hk-mock-driving-test:main`. Describe how to verify it, link related issues and mention any tests you could not run.

## Review and merge

The maintainer reviews incoming changes. A first-time contributor may need to wait for approval before CI runs. Keep your branch current with `main`, address review comments and wait for the required `verify` check. If you update the branch, let the checks run again. A maintainer handles merging and deployment.

Please follow our [code of conduct](CODE_OF_CONDUCT.md) in issues, pull requests and reviews.
