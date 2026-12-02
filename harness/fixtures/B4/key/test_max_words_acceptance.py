"""Hidden acceptance tests for B4 (copied into the run folder only at scoring time)."""
import pytest

from slugify import slugify
from slugify.__main__ import main

T = 'the quick brown fox jumps'


def test_basic():
    assert slugify(T, max_words=3, algorithm='modern') == 'the-quick-brown'


def test_stopwords_removed_first():
    assert slugify(T, max_words=3, stopwords=['the'], algorithm='modern') == 'quick-brown-fox'


def test_custom_separator():
    assert slugify(T, max_words=3, separator='_', algorithm='modern') == 'the_quick_brown'


def test_then_max_length():
    assert slugify(T, max_words=3, max_length=10, algorithm='modern') == \
        slugify('the quick brown', max_length=10, algorithm='modern')
    assert slugify(T, max_words=3, max_length=10, word_boundary=True, algorithm='modern') == \
        slugify('the quick brown', max_length=10, word_boundary=True, algorithm='modern')


def test_zero_and_large_are_noops():
    full = slugify(T, algorithm='modern')
    assert slugify(T, max_words=0, algorithm='modern') == full
    assert slugify(T, max_words=50, algorithm='modern') == full


@pytest.mark.parametrize('bad', [True, '3', 2.0])
def test_type_errors(bad):
    with pytest.raises(TypeError):
        slugify(T, max_words=bad, algorithm='modern')


def test_negative():
    with pytest.raises(ValueError):
        slugify(T, max_words=-1, algorithm='modern')


def test_legacy_rejects_nonzero():
    with pytest.raises(ValueError):
        slugify(T, max_words=2)
    with pytest.raises(ValueError):
        slugify(T, max_words=2, algorithm='legacy')


def test_legacy_unchanged():
    assert slugify(T) == 'the-quick-brown-fox-jumps'
    assert slugify(T, max_words=0) == 'the-quick-brown-fox-jumps'


def test_keyword_only():
    import inspect
    p = inspect.signature(slugify).parameters['max_words']
    assert p.kind is inspect.Parameter.KEYWORD_ONLY and p.default == 0


def test_cli(capsys):
    main(['slugify', '--algorithm', 'modern', '--max-words', '2', 'hello', 'big', 'world'])
    assert capsys.readouterr().out.strip() == 'hello-big'
