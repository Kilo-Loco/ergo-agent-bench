import subprocess
import sys
import unittest

from slugify import slugify
from slugify.__main__ import parse_args, slugify_params


def modern(text, **kwargs):
    return slugify(text, algorithm='modern', **kwargs)


class ModernMaxWordsTests(unittest.TestCase):
    def test_keeps_only_the_first_words(self):
        self.assertEqual(modern('the quick brown fox jumps', max_words=3),
                         'the-quick-brown')

    def test_zero_and_oversized_limits_leave_slug_unchanged(self):
        for value in (0, 4, 100):
            with self.subTest(max_words=value):
                self.assertEqual(modern('the quick brown fox', max_words=value),
                                 'the-quick-brown-fox')

    def test_stopwords_are_removed_before_counting(self):
        self.assertEqual(
            modern('the quick brown fox jumps', stopwords=['the'], max_words=3),
            'quick-brown-fox')

    def test_custom_separators_count_words_not_separators(self):
        for separator in ('_', '::', ''):
            with self.subTest(separator=separator):
                self.assertEqual(
                    modern('the quick brown fox jumps', separator=separator,
                           max_words=3),
                    separator.join(('the', 'quick', 'brown')))

    def test_max_words_applies_before_max_length(self):
        text = 'the quick brown fox jumps'
        for limit in (0, 5, 11, 15, 100):
            with self.subTest(max_length=limit):
                self.assertEqual(
                    modern(text, max_words=3, max_length=limit),
                    modern('the quick brown', max_length=limit))
        self.assertEqual(modern(text, max_words=3, max_length=11), 'the-quick-b')

    def test_post_replacements_happen_before_counting(self):
        self.assertEqual(
            modern('a b c', replacements=[('a', 'x-y')],
                   replacement_stage='post', max_words=2),
            'x-y')
        self.assertEqual(
            modern('a b c', replacements=[('a', 'x-y')],
                   replacement_stage='post', max_words=3),
            'x-y-b')

    def test_word_limit_composes_with_word_boundary_truncation(self):
        self.assertEqual(
            modern('one two three four', max_words=3, max_length=7,
                   word_boundary=True),
            'one-two')


class MaxWordsValidationTests(unittest.TestCase):
    def test_modern_rejects_bool_and_non_int(self):
        for value in (True, False, '3', 1.5, None):
            with self.subTest(value=value), self.assertRaises(TypeError):
                modern('hello world', max_words=value)

    def test_modern_rejects_negative_values(self):
        with self.assertRaises(ValueError):
            modern('hello world', max_words=-1)

    def test_max_words_is_keyword_only(self):
        with self.assertRaises(TypeError):
            slugify('hello world', True, True, True, 0, False, '-',
                    False, (), None, True, (), False, 'both', 'auto',
                    'modern', 1)  # type: ignore[misc]

    def test_legacy_rejects_any_nonzero_value(self):
        for value in (1, -1, True, '3'):
            with self.subTest(value=value):
                with self.assertRaisesRegex(
                        ValueError, "max_words requires algorithm='modern'"):
                    slugify('hello world', max_words=value)

    def test_legacy_zero_leaves_output_unchanged(self):
        for text in ('Hello World', 'a&#39;b', '影師嗎'):
            with self.subTest(text=text):
                self.assertEqual(slugify(text, max_words=0), slugify(text))
                self.assertEqual(
                    slugify(text, algorithm='legacy', max_words=0),
                    slugify(text))


class MaxWordsCLITests(unittest.TestCase):
    def test_option_is_forwarded_only_when_supplied(self):
        args = parse_args(['slugify', '--algorithm', 'modern',
                           '--max-words', '2', 'hello', 'big', 'world'])
        self.assertEqual(args.max_words, 2)
        self.assertEqual(slugify_params(args)['max_words'], 2)

        args = parse_args(['slugify'])
        self.assertNotIn('max_words', vars(args))
        self.assertNotIn('max_words', slugify_params(args))

    def test_cli_modern_max_words(self):
        output = subprocess.check_output(
            [sys.executable, '-m', 'slugify', '--algorithm', 'modern',
             '--max-words', '2', 'hello', 'big', 'world'],
            text=True)
        self.assertEqual(output, 'hello-big\n')

    def test_cli_nonzero_max_words_requires_modern(self):
        result = subprocess.run(
            [sys.executable, '-m', 'slugify', '--max-words', '2', 'hello'],
            capture_output=True, text=True)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn('max_words requires', result.stderr)


if __name__ == '__main__':
    unittest.main()