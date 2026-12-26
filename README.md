# LayerCheck

LayerCheck is an offline MoonBit library for checking whether a room label actually falls in the room it names. See the [two-floor example](examples/README.md) for the input convention and expected decisions.

## Quick start

Run `moon test` in the project directory. The public `check` function accepts room outlines, a sheet name, the claimed room ID and a point, all in local integer millimetres. Coordinates must be between −1,000,000,000 and 1,000,000,000 inclusive. Room IDs are strings. Ambiguous boundaries or overlaps are reported for manual review.

## Provenance

This project uses AI-assisted development with OpenAI Codex. The small drawings and test records are synthetic. No customer drawings, identity documents or bank details belong in this repository.

MIT licensed. See [LICENSE](LICENSE).
