import type { Meta, StoryObj } from '@storybook/react-vite'

import { Markdown } from './Markdown'

const TUTOR_ANSWER = `សមីការដឺក្រេទីពីរ គឺជាសមីការដែលមានទម្រង់ **ax² + bx + c = 0** ដែល \`a ≠ 0\`។

## របៀបដោះស្រាយ

1. គណនា \`Δ = b² - 4ac\`
2. ប្រសិនបើ \`Δ > 0\` នោះមានចម្លើយពីរ
3. ប្រសិនបើ \`Δ = 0\` នោះមានចម្លើយមួយ

> ចងចាំ៖ ត្រូវពិនិត្យសញ្ញារបស់ \`a\` ជាមុន។

| ករណី | ចំនួនចម្លើយ |
| --- | --- |
| Δ > 0 | ២ |
| Δ = 0 | ១ |
| Δ < 0 | ០ |

[មើលមេរៀនបន្ថែម](https://scholarbot.app/lessons)
`

const UNSAFE_ANSWER = `មើលទាំងនេះ៖

<script>alert('xss')</script>

<img src=x onerror="alert('xss')" />

[ចុចទីនេះ](javascript:alert('xss'))
`

const meta = {
  title: 'Components/Markdown',
  component: Markdown,
  parameters: { layout: 'padded' },
  args: { children: TUTOR_ANSWER },
  decorators: [
    (Story) => (
      <div className="w-[36rem] max-w-full">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Markdown>

export default meta
type Story = StoryObj<typeof meta>

export const TutorAnswer: Story = {}

export const Paragraph: Story = {
  args: { children: 'អត្ថបទខ្លីមួយអំពីមេរៀន ដែលមានពាក្យខ្មែរធម្មតា។' },
}

export const Headings: Story = {
  args: {
    children: ['# ចំណងជើងទីមួយ', '## ចំណងជើងទីពីរ', '### ចំណងជើងទីបី'].join('\n\n'),
  },
}

export const Lists: Story = {
  args: {
    children: ['- ចំណុចទីមួយ', '- ចំណុចទីពីរ', '', '1. ជំហានមួយ', '2. ជំហានពីរ'].join('\n'),
  },
}

export const CodeBlock: Story = {
  args: {
    children: ['```', 'Δ = b² - 4ac', 'x = (-b ± √Δ) / 2a', '```'].join('\n'),
  },
}

export const UnsafeHtmlIsStripped: Story = {
  args: { children: UNSAFE_ANSWER },
}
