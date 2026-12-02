import itertools
import subprocess
import sys
import unittest

from slugify import slugify
from slugify.__main__ import parse_args, slugify_params


class ModernMaxWordsTests(unittest.TestCase):
    def test_keeps_first_words(self):
        self.assertEqual(
            slugify('the quick brown fox jumps', max_words=3, algorithm='modern'),
            'the-quick-brown')

    def test_stopwords_are_removed_before_counting(self):
        self.assertEqual(
            slugify('the quick brown fox jumps', stopwords=['the'],
                    max_words=3, algorithm='modern'),
            'quick-brown-fox')

    def test_custom_separator_is_applied_after_counting(self):
        for separator in ('_', '::', ''):
            with self.subTest(separator=separator):
                self.assertEqual(
                    slugify('the quick brown fox jumps', max_words=3,
                            separator=separator, algorithm='modern'),
                    separator.join(('the', 'quick', 'brown')))

    def test_max_length_applies_to_the_shortened_text(self):
        text = 'the quick brown fox jumps'
        for words, limit, boundary, order, separator in itertools.product(
                (1, 2, 3, 4), (0, 1, 5, 9, 12, 20),
                (False, True), (False, True), ('-', '_', '::', '')):
            first_words = ' '.join(text.split()[:words])
            with self.subTest(words=words, limit=limit, boundary=boundary,
                              order=order, separator=separator):
                self.assertEqual(
                    slugify(text, max_words=words, max_length=limit,
                            word_boundary=boundary, save_order=order,
                            separator=separator, algorithm='modern'),
                    slugify(first_words, max_length=limit,
                            word_boundary=boundary, save_order=order,
                            separator=separator, algorithm='modern'))

    def test_zero_and_oversized_limits_leave_slug_unchanged(self):
        text = 'the quick brown fox'
        expected = slugify(text, algorithm='modern')
        for limit in (0, 4, 5, 100):
            with self.subTest(limit=limit):
                self.assertEqual(
                    slugify(text, max_words=limit, algorithm='modern'), expected)

    def test_post_replacements_happen_before_counting(self):
        self.assertEqual(
            slugify('x', replacements=[('x', 'one-two-three')],
                    replacement_stage='post', max_words=2, algorithm='modern'),
            'one-two')
        self.assertEqual(
            slugify('x', replacements=[('x', 'the-quick-brown')],
                    replacement_stage='pre', stopwords=['the'],
                    max_words=2, algorithm='modern'),
            'quick-brown')

    def test_post_replacement_delimiter_runs_stay_with_retained_words(self):
        self.assertEqual(
            slugify('x', replacements=[('x', '--one--two--three')],
                    replacement_stage='post', max_words=2, algorithm='modern'),
            '--one--two')
        self.assertEqual(
            slugify('x', replacements=[('x', 'one--two--three')],
                    replacement_stage='post', max_words=2, algorithm='modern'),
            'one--two')

    def test_validation_matches_modern_max_length_style(self):
        for value in (True, False, '3', 3.0, None, [], object()):
            with self.subTest(value=value), self.assertRaises(TypeError):
                slugify('a b', max_words=value, algorithm='modern')
        with self.assertRaises(ValueError):
            slugify('a b', max_words=-1, algorithm='modern')

    def test_legacy_rejects_nonzero_and_preserves_output_for_zero(self):
        for algorithm in (None, 'legacy'):
            options = {} if algorithm is None else {'algorithm': algorithm}
            self.assertEqual(
                slugify('the quick brown fox', **options),
                'the-quick-brown-fox')
            self.assertEqual(
                slugify('the quick brown fox', max_words=0, **options),
                'the-quick-brown-fox')
            for value in (1, -1, True, '3'):
                with self.subTest(algorithm=algorithm, value=value), \
                        self.assertRaises(ValueError) as caught:
                    slugify('the quick brown fox', max_words=value, **options)
                self.assertIn('max_words', str(caught.exception))
                self.assertIn('modern', str(caught.exception))

    def test_cli_forwards_max_words(self):
        args = parse_args(['slugify', '--algorithm', 'modern',
                           '--max-words', '2', 'hello', 'big', 'world'])
        self.assertEqual(slugify_params(args)['max_words'], 2)

    def test_cli_modern_example(self):
        result = subprocess.run(
            [sys.executable, '-m', 'slugify', '--algorithm', 'modern',
             '--max-words', '2', 'hello', 'big', 'world'],
            check=True, capture_output=True, text=True)
        self.assertEqual(result.stdout, 'hello-big\n')

    def test_cli_nonzero_with_legacy_default_is_an_error(self):
        result = subprocess.run(
            [sys.executable, '-m', 'slugify', '--max-words', '2', 'hello'],
            capture_output=True, text=True)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn('max_words', result.stderr)
        self.assertIn('modern', result.stderr)


if __name__ == '__main__':
    unittest.main()