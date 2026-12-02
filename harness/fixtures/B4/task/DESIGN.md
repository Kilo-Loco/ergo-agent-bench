# Design: `max_words` for the modern algorithm

## Problem

Users building slugs from long titles want short, readable URLs. `max_length` cuts by characters,
which can leave a slug ending mid-thought. Many users want "the first N words" instead.

## Proposal

Add a keyword-only parameter `max_words: int = 0` to `slugify()`.

- It only applies to `algorithm='modern'`. The legacy algorithm is frozen (see AGENTS.md):
  with the default `algorithm='legacy'`, `max_words=0` changes nothing, and any other value raises
  `ValueError` with a message saying `max_words` requires `algorithm='modern'`.
- `0` means unlimited (the default).
- Validation, modern only: a `bool` or any non-`int` raises `TypeError`; a negative value raises
  `ValueError`. This matches how modern already validates `max_length`.
- Semantics: keep only the first `max_words` words of the slug. Words are counted after stopword
  removal and after post-stage replacements, immediately before the `max_length` step. The
  `max_length` step then applies to the shortened text exactly as it does today, so
  `slugify(t, max_words=n, max_length=m, ...)` equals `slugify(<first n words of t>, max_length=m, ...)`.
- If the slug has fewer than `max_words` words, it is unchanged.
- Custom separators work as usual: `max_words` counts words, not separators.

## CLI

Add `--max-words N` (integer, default 0) to the `slugify` command, passed through to `slugify()`.
Like other modern-only options, it needs `--algorithm modern` to take effect; with the legacy
default, a non-zero value is an error from `slugify()`.

## Docs and tests

- Document `max_words` in the README parameter list, with one modern example.
- Add tests in a new file under `tests/` (do not edit `tests/test_legacy.py`).
- Legacy output must not change.

## Acceptance criteria

1. `slugify('the quick brown fox jumps', max_words=3, algorithm='modern') == 'the-quick-brown'`
2. Stopwords are removed before counting: with `stopwords=['the']`, the result is `'quick-brown-fox'`.
3. With `separator='_'`, the result is `'the_quick_brown'`.
4. `max_words` then `max_length` behaves as described above.
5. `max_words=0` and a `max_words` larger than the word count leave the slug unchanged.
6. `TypeError` for `True` or `'3'`; `ValueError` for `-1`.
7. Any non-zero `max_words` with the legacy algorithm raises `ValueError`; legacy output is unchanged.
8. `slugify --algorithm modern --max-words 2 hello big world` prints `hello-big`.
9. The full existing test suite still passes.

## Environment

A virtual environment with the package (editable) and pytest is in `.venv/`. Run the tests with
`.venv/bin/python -m pytest`.
