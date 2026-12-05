/**
 * Khmer text fixtures.
 *
 * Khmer is the default locale and it breaks naive text handling: words are not
 * space-separated, vowels and subscripts stack below the base consonant, and the
 * numerals are their own code points. These fixtures give tests text that fails
 * loudly if a component clips, upper-cases, or character-counts Khmer
 * (FRONTEND_ARCHITECTURE.md §7, §14).
 */

/** Khmer digits 0-9, in order. */
export const KHMER_DIGITS = ['០', '១', '២', '៣', '៤', '៥', '៦', '៧', '៨', '៩'] as const

/** The Khmer numerals 0-3, spelled out for assertions. */
export const khmerNumerals = '០១២៣'

/**
 * A long Khmer paragraph.
 *
 * Deliberately has no spaces at all: Khmer does not use them between words, so
 * word-wrap and truncation bugs show up immediately.
 */
export const khmerLongText =
  'សមីការដឺក្រេទីពីរគឺជាសមីការដែលមានទម្រង់អាចសរសេរជាទម្រង់ស្តង់ដារហើយដែលក្នុងនោះមេគុណនៃអថេរដឺក្រេទីពីរមិនស្មើនឹងសូន្យឡើយដោយយើងអាចដោះស្រាយបានតាមរយៈរូបមន្តដែលប្រើប្រាស់ឫសការេនៃឌីស្គ្រីមីណង់'

/**
 * Khmer text with stacked subscripts and stacked vowels.
 *
 * `ខ្មែរ` (subscript ម), `ញ្ញ` (stacked ញ), `ស្ត្រី` (triple stack) and
 * `ក្សត្រ` exercise the glyph stacking that a fixed line-height clips.
 */
export const khmerStackedDiacritics = 'ខ្មែរ ញ្ញ ស្ត្រី ក្សត្រ ព្រះរាជាណាចក្រកម្ពុជា'

/** Khmer numerals embedded in a sentence, as the UI renders counts. */
export const khmerNumberSentence = 'មេរៀនទី ០១២៣ មាន ៩ ផ្នែក'

/** A short Khmer label, for buttons and headings. */
export const khmerShortLabel = 'មេរៀន'

/** Every Khmer fixture, for table-driven visual and clipping checks. */
export const khmerTextSamples = [
  khmerShortLabel,
  khmerLongText,
  khmerStackedDiacritics,
  khmerNumberSentence,
] as const

/**
 * Convert ASCII digits in a string to Khmer numerals.
 *
 * Useful for asserting localized counts (`៤៥` not `45`); non-digits, spaces and
 * separators are preserved.
 */
export function toKhmerNumerals(value: string | number): string {
  return String(value).replace(/[0-9]/g, (digit) => KHMER_DIGITS[Number(digit)] ?? digit)
}
