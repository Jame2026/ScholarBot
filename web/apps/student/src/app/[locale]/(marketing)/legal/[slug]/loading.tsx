import { RouteLoading } from '@/shared/components/route-loading'

/** Legal document skeleton: heading, revision line, then paragraphs. */
export default function LegalLoading() {
  return <RouteLoading variant="article" contained />
}
