# Building and testing

- Run app builds in the background, without `timeout` in front. They can take several minutes, and one that's stopped has to be run again.
- Builds wait for each other through `build/locked.sh`, also across sessions, so one can take minutes to start. For a `blood build` of the app without a script, put `build/locked.sh` in front.
- `blood check` and `blood test` don't wait. While working, test only the package you changed.
- When you finish, delete the worktrees, test builds and temporary folders you made. Keep anything with work that isn't committed, and say where it is.
