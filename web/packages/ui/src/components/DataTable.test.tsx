import { render, screen } from '@testing-library/react'
import type { ColumnDef } from '@tanstack/react-table'
import { describe, expect, it, vi } from 'vitest'

import { DataTable } from './DataTable'

interface Student {
  public_id: string
  name: string
  grade: string
}

const COLUMNS: ColumnDef<Student, unknown>[] = [
  { accessorKey: 'name', header: 'ឈ្មោះ' },
  { accessorKey: 'grade', header: 'ថ្នាក់' },
]

const ROWS: Student[] = [
  { public_id: 'usr_1', name: 'សុភា', grade: '11' },
  { public_id: 'usr_2', name: 'ដារា', grade: '12' },
]

describe('DataTable', () => {
  it('renders headers and rows', () => {
    render(<DataTable columns={COLUMNS} data={ROWS} />)

    expect(screen.getByRole('columnheader', { name: 'ឈ្មោះ' })).toBeInTheDocument()
    expect(screen.getByRole('cell', { name: 'សុភា' })).toBeInTheDocument()
    expect(screen.getByRole('cell', { name: 'ដារា' })).toBeInTheDocument()
    expect(screen.getAllByRole('row')).toHaveLength(3) // header + 2 body rows
  })

  it('renders the empty message when there is no data', () => {
    render(<DataTable columns={COLUMNS} data={[]} emptyMessage="គ្មានសិស្សទេ" />)

    expect(screen.getByText('គ្មានសិស្សទេ')).toBeInTheDocument()
    expect(screen.getAllByRole('row')).toHaveLength(2) // header + empty row
  })

  it('renders skeletons instead of rows while loading', () => {
    render(<DataTable columns={COLUMNS} data={[]} isLoading />)

    // The empty message must not appear while loading.
    expect(screen.queryByText('គ្មានទិន្នន័យ')).not.toBeInTheDocument()
    expect(screen.getAllByRole('row')).toHaveLength(6) // header + 5 skeleton rows
  })

  it('exposes the caption to assistive tech', () => {
    render(<DataTable columns={COLUMNS} data={ROWS} caption="បញ្ជីសិស្ស" />)

    expect(screen.getByRole('table', { name: 'បញ្ជីសិស្ស' })).toBeInTheDocument()
  })

  it('sorts client-side when a sortable header is clicked', async () => {
    const { default: userEvent } = await import('@testing-library/user-event')
    render(<DataTable columns={COLUMNS} data={ROWS} />)

    const header = screen.getByRole('columnheader', { name: 'ឈ្មោះ' })
    expect(header).toHaveAttribute('aria-sort', 'none')

    await userEvent.click(screen.getByRole('button', { name: /ឈ្មោះ/ }))

    expect(screen.getByRole('columnheader', { name: 'ឈ្មោះ' })).toHaveAttribute(
      'aria-sort',
      'ascending',
    )
  })

  it('notifies sorting changes to a controlled parent', async () => {
    const { default: userEvent } = await import('@testing-library/user-event')
    const onSortingChange = vi.fn()

    render(
      <DataTable columns={COLUMNS} data={ROWS} manualSorting sorting={[]} onSortingChange={onSortingChange} />,
    )

    await userEvent.click(screen.getByRole('button', { name: /ឈ្មោះ/ }))

    expect(onSortingChange).toHaveBeenCalledWith([{ id: 'name', desc: false }])
  })

  it('calls onPageChange in manual pagination mode', async () => {
    const { default: userEvent } = await import('@testing-library/user-event')
    const onPageChange = vi.fn()

    render(
      <DataTable
        columns={COLUMNS}
        data={ROWS}
        manualPagination
        pageCount={3}
        pageIndex={0}
        pageSize={20}
        onPageChange={onPageChange}
      />,
    )

    expect(screen.getByText('1 / 3')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'បន្ទាប់' }))

    expect(onPageChange).toHaveBeenCalledWith(1, 20)
  })

  it('disables the previous button on the first page', () => {
    render(
      <DataTable columns={COLUMNS} data={ROWS} manualPagination pageCount={2} pageIndex={0} />,
    )

    expect(screen.getByRole('button', { name: 'មុន' })).toBeDisabled()
  })

  it('uses a custom row id accessor', () => {
    render(
      <DataTable
        columns={COLUMNS}
        data={ROWS}
        getRowId={(row) => row.public_id}
      />,
    )

    // Rendering succeeds and all rows are present, keyed by public_id.
    expect(screen.getAllByRole('row')).toHaveLength(3)
  })
})
