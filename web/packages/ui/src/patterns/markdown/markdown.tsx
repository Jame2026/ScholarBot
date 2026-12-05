import rehypeSanitize, { defaultSchema } from 'rehype-sanitize'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

import { cn } from '../../lib/cn'

/** Props for {@link Markdown}. */
export interface MarkdownProps {
  /** Raw Markdown source. Rendered as text, never as raw HTML. */
  children: string
  className?: string
}

/**
 * Strict sanitization schema.
 *
 * Starts from `defaultSchema` (GitHub-like: no `<script>`, no event handlers,
 * no `javascript:` URLs) and narrows it further: only `http`/`https`/`mailto`
 * links survive, and `data:` images are dropped so a student answer cannot
 * exfiltrate anything or load tracking pixels.
 */
const SANITIZE_SCHEMA = {
  ...defaultSchema,
  protocols: {
    ...defaultSchema.protocols,
    href: ['http', 'https', 'mailto'],
    src: ['http', 'https'],
  },
  attributes: {
    ...defaultSchema.attributes,
    // Keep task-list checkboxes but never allow their handlers.
    input: [
      ...(defaultSchema.attributes?.input ?? []),
      ['type', 'checkbox'],
      'checked',
      'disabled',
    ],
  },
}

/**
 * Sanitized Markdown renderer for tutor answers and lesson bodies.
 *
 * Uses `react-markdown` + `remark-gfm` + `rehype-sanitize` and never
 * `dangerouslySetInnerHTML`, so model output cannot inject HTML or script
 * (FRONTEND_ARCHITECTURE.md §13). Typography is tuned for Khmer: 1.7 line
 * height, no letter-spacing, and `break-words` so long unspaced Khmer runs
 * cannot overflow the viewport.
 */
export function Markdown({ children, className }: MarkdownProps) {
  return (
    <div
      className={cn(
        'max-w-none text-base leading-[1.7] text-foreground',
        '[&_a]:text-brand-700 [&_a]:underline [&_a]:underline-offset-2',
        '[&_blockquote]:border-s-4 [&_blockquote]:border-border [&_blockquote]:ps-3 [&_blockquote]:text-foreground-muted',
        '[&_code]:rounded-sm [&_code]:bg-surface-muted [&_code]:px-1 [&_code]:py-0.5 [&_code]:text-sm',
        '[&_h1]:text-2xl [&_h1]:font-semibold [&_h2]:text-xl [&_h2]:font-semibold [&_h3]:text-lg [&_h3]:font-semibold',
        '[&_h1]:mt-4 [&_h2]:mt-4 [&_h3]:mt-3 [&_h1]:mb-2 [&_h2]:mb-2 [&_h3]:mb-1.5',
        '[&_li]:my-1 [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:ps-5',
        '[&_p]:my-2 [&_pre]:my-3 [&_pre]:overflow-x-auto [&_pre]:rounded-md [&_pre]:bg-surface-muted [&_pre]:p-3',
        '[&_table]:my-3 [&_table]:w-full [&_table]:border-collapse',
        '[&_td]:border [&_td]:border-border [&_td]:px-2 [&_td]:py-1',
        '[&_th]:border [&_th]:border-border [&_th]:bg-surface-muted [&_th]:px-2 [&_th]:py-1 [&_th]:text-start',
        '[&_ul]:my-2 [&_ul]:list-disc [&_ul]:ps-5',
        '[&>*:first-child]:mt-0 [&>*:last-child]:mb-0',
        'break-words',
        className,
      )}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[[rehypeSanitize, SANITIZE_SCHEMA]]}
        // Raw HTML in the source is ignored entirely rather than parsed.
        skipHtml
        components={{
          a: ({ href, children: linkChildren, ...rest }) => (
            <a {...rest} href={href} target="_blank" rel="noopener noreferrer nofollow">
              {linkChildren}
            </a>
          ),
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  )
}
