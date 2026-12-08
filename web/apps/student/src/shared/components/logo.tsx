import Image from 'next/image'

interface LogoProps {
  readonly size?: number
  readonly className?: string
}

export function Logo({ size = 36, className }: LogoProps) {
  return (
    <Image
      src="/images/logo.png"
      alt="ScholarBot"
      width={size * 4}
      height={size}
      className={className}
      priority
    />
  )
}

export function LogoIcon({ size = 36, className }: LogoProps) {
  return (
    <Image
      src="/images/logo.png"
      alt="ScholarBot"
      width={size}
      height={size}
      className={className}
      style={{ objectFit: 'contain', objectPosition: 'left center' }}
      priority
    />
  )
}
