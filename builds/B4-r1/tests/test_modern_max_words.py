"""Modern max_words coverage; the frozen legacy suite stays untouched."""
import subprocess
import sys
import unittest

from slugify import slugify


class ModernMaxWordsTests(unittest.TestCase):
    def test_keeps_first_n_words(self):
        self.assertEqual(
            slugify('the quick brown fox jumps', max_words=3, algorithm='modern'),
            'the-quick-brown')

    def test_stopwords_are_removed_before_counting(self):
        self.assertEqual(
            slugify('the quick brown fox jumps', stopwords=['the'],
                    max_words=3, algorithm='modern'),
            'quick-brown-fox')

    def test_counts_words_not_separators(self):
        for separator in ('_', '::', ''):
            with self.subTest(separator=separator):
                self.assertEqual(
                    slugify('the quick brown fox jumps', max_words=3,
                            separator=separator, algorithm='modern'),
                    separator.join(('the', 'quick', 'brown')))

    def test_max_words_then_max_length(self):
        text = 'the quick brown fox'
        self.assertEqual(
            slugify(text, max_words=2, max_length=8, algorithm='modern'),
            slugify('the quick', max_length=8, algorithm='modern'))
        self.assertEqual(
            slugify(text, max_words=2, max_length=8, algorithm='modern'),
            'the-quic')
        self.assertEqual(
            slugify(text, max_words=2, max_length=100, algorithm='modern'),
            'the-quick')

    def test_zero_and_oversized_limits_leave_slug_unchanged(self):
        text = 'the quick brown fox'
        expected = slugify(text, algorithm='modern')
        self.assertEqual(slugify(text, max_words=0, algorithm='modern'), expected)
        self.assertEqual(slugify(text, max_words=4, algorithm='modern'), expected)
        self.assertEqual(slugify(text, max_words=50, algorithm='modern'), expected)

    def test_post_replacements_happen_before_counting(self):
        self.assertEqual(
            slugify('value', replacements=[('value', 'one-two-three')],
                    replacement_stage='post', max_words=2, algorithm='modern'),
            'one-two')
        self.assertEqual(
            slugify('value', replacements=[('value', 'one--two--three')],
                    replacement_stage='post', max_words=2, algorithm='modern'),
            'one--two')

    def test_modern_validation(self):
        for value in (True, False, '3', 3.0, None):
            with self.subTest(value=value):
                with self.assertRaises(TypeError):
                    slugify('the quick brown fox', max_words=value, algorithm='modern')
        with self.assertRaises(ValueError):
            slugify('the quick brown fox', max_words=-1, algorithm='modern')

    def test_legacy_rejects_nonzero_max_words(self):
        for value in (3, True, '3', -1):
            with self.subTest(value=value):
                with self.assertRaisesRegex(ValueError, "max_words requires algorithm='modern'"):
                    slugify('the quick brown fox', max_words=value)
                with self.assertRaisesRegex(ValueError, "max_words requires algorithm='modern'"):
                    slugify('the quick brown fox', max_words=value, algorithm='legacy')

    def test_legacy_output_unchanged_with_zero(self):
        corpus = ('the quick brown fox', 'C\'est déjà l\'été.', 'a b c', '')
        for text in corpus:
            with self.subTest(text=text):
                self.assertEqual(
                    slugify(text, max_words=0),
                    slugify(text))
                self.assertEqual(
                    slugify(text, max_words=0, algorithm='legacy'),
                    slugify(text, algorithm='legacy'))

    def test_cli_modern_max_words(self):
        output = subprocess.check_output(
            [sys.executable, '-m', 'slugify', '--algorithm', 'modern',
             '--max-words', '2', 'hello', 'big', 'world'], text=True)
        self.assertEqual(output, 'hello-big\n')

    def test_cli_legacy_nonzero_max_words_is_an_error(self):
        result = subprocess.run(
            [sys.executable, '-m', 'slugify', '--max-words', '2', 'hello world'],
            capture_output=True, text=True)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("max_words requires algorithm='modern'", result.stderr)


if __name__ == '__main__':
    unittest.main()