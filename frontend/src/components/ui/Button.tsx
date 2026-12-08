import type { ButtonHTMLAttributes } from 'react'

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement>

export function Button({ className = '', type = 'button', ...props }: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center rounded-lg bg-campus-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-campus-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-campus-600 disabled:cursor-not-allowed disabled:opacity-60 ${className}`}
      {...props}
    />
  )
}
