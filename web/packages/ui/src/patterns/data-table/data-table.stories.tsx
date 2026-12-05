import type { ColumnDef } from '@tanstack/react-table'
import type { Meta, StoryObj } from '@storybook/react-vite'

import { Badge } from '../../primitives/badge'
import { DataTable } from './data-table'

interface Student {
  public_id: string
  name: string
  grade: string
  status: 'active' | 'blocked'
}

const COLUMNS: ColumnDef<Student, unknown>[] = [
  { accessorKey: 'name', header: 'ឈ្មោះ' },
  { accessorKey: 'grade', header: 'ថ្នាក់' },
  {
    accessorKey: 'status',
    header: 'ស្ថានភាព',
    cell: ({ row }) => (
      <Badge variant={row.original.status === 'active' ? 'success' : 'danger'}>
        {row.original.status === 'active' ? 'សកម្ម' : 'បានទប់ស្កាត់'}
      </Badge>
    ),
  },
]

const ROWS: Student[] = [
  { public_id: 'usr_1', name: 'សុភា ចាន់', grade: '11', status: 'active' },
  { public_id: 'usr_2', name: 'ដារា សុខ', grade: '12', status: 'active' },
  { public_id: 'usr_3', name: 'ចន្ថា', grade: '10', status: 'blocked' },
]

const meta = {
  title: 'Patterns/DataTable',
  component: DataTable,
  parameters: { layout: 'padded' },
  args: { columns: COLUMNS, data: ROWS, caption: 'បញ្ជីសិស្ស' },
} satisfies Meta<typeof DataTable<Student>>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const Empty: Story = {
  args: { data: [], emptyMessage: 'គ្មានសិស្សទេ' },
}

export const Loading: Story = {
  args: { data: [], isLoading: true },
}

export const KhmerLongCells: Story = {
  args: {
    data: [
      {
        public_id: 'usr_4',
        name: 'សេចក្តីផ្តើមអំពីសមីការដឺក្រេទីពីរនិងការប្រើប្រាស់',
        grade: '12',
        status: 'active',
      },
      ...ROWS,
    ],
  },
}

export const ServerPaginated: Story = {
  args: {
    manualPagination: true,
    manualSorting: true,
    pageCount: 5,
    pageIndex: 1,
    pageSize: 20,
    onPageChange: () => {},
    onSortingChange: () => {},
    sorting: [{ id: 'name', desc: false }],
  },
}
