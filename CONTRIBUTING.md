# Contributing

Thanks for helping. Bug reports, ideas and code are all welcome.

## Something is broken, or missing

[Open an issue](https://github.com/Taanviir/paperview/issues/new/choose). There's a short form for bugs. A file that shows the problem helps a lot, but issues are public, so leave out anything private.

If it could put people's files at risk, [report it privately](SECURITY.md) instead.

## Changing the code

For more than a small fix, open an issue first. Paperview stays small on purpose, and it's a pity to build something that doesn't fit.

1. Fork the repository and make a branch from `main`.
2. Set it up as in [docs/development.md](docs/development.md), which also says [what runs on your system](docs/development.md#which-system-youre-on). `pnpm start` runs the app from source.
3. Make the change, with a test. [AGENTS.md](AGENTS.md) has the rules for the code. They're the same for people.
4. Run `pnpm test`. If you use Windows with WSL, run `pnpm build:quick` and `pnpm test:ui` too.
5. Open a pull request. Say what changes for the user, how you saw it work and on which system. If it changes how something looks, add a picture from before and after.

One thing per pull request, please. GitHub builds and tests it on Linux and Windows. The maintainer runs the rest, such as the interface tests, before merging, so don't worry if you can't.

You don't need to change the version or make a release. The maintainer does that.

## Using an AI agent

That's fine. Agents find their rules in [AGENTS.md](AGENTS.md). Read and try the change yourself before you send it: you answer for it, not the agent.

## License

What you contribute is under the [MIT license](LICENSE), like the rest.
