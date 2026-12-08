import { ChevronDown, Search } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'

export interface SearchableOption {
  value: string
  label: string
  secondary?: string
}

interface SearchableSelectProps {
  id: string
  label: string
  value: string
  options: SearchableOption[]
  onChange: (value: string) => void
  placeholder: string
  emptyMessage: string
  disabled?: boolean
  required?: boolean
  describedBy?: string
}

export function SearchableSelect({
  id,
  label,
  value,
  options,
  onChange,
  placeholder,
  emptyMessage,
  disabled = false,
  required = false,
  describedBy,
}: SearchableSelectProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const selected = options.find((option) => option.value === value)
  const filteredOptions = options.filter((option) =>
    `${option.label} ${option.secondary ?? ''}`.toLowerCase().includes(search.trim().toLowerCase()),
  )
  const listboxId = `${id}-options`
  const activeOption = filteredOptions[activeIndex]

  useEffect(() => {
    function closeOutside(event: PointerEvent) {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) {
        setOpen(false)
        setSearch('')
      }
    }

    document.addEventListener('pointerdown', closeOutside)
    return () => document.removeEventListener('pointerdown', closeOutside)
  }, [])

  function showOptions() {
    if (disabled) return
    setSearch('')
    setActiveIndex(Math.max(0, options.findIndex((option) => option.value === value)))
    setOpen(true)
  }

  function selectOption(option: SearchableOption) {
    onChange(option.value)
    setSearch('')
    setOpen(false)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      if (!open) {
        showOptions()
        return
      }
      setActiveIndex((index) => Math.min(index + 1, filteredOptions.length - 1))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      if (!open) {
        showOptions()
        return
      }
      setActiveIndex((index) => Math.max(index - 1, 0))
    } else if (event.key === 'Enter' && open && activeOption) {
      event.preventDefault()
      selectOption(activeOption)
    } else if (event.key === 'Escape' && open) {
      event.preventDefault()
      setOpen(false)
      setSearch('')
    }
  }

  return (
    <div
      className={`searchable-select${open ? ' searchable-select-open' : ''}`}
      ref={rootRef}
      onBlur={(event) => {
        const nextFocused = event.relatedTarget
        if (!(nextFocused instanceof Node) || !rootRef.current?.contains(nextFocused)) {
          setOpen(false)
          setSearch('')
        }
      }}
    >
      <div className="searchable-select-control">
        <Search size={16} aria-hidden="true" />
        <input
          id={id}
          type="text"
          role="combobox"
          aria-label={label}
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={open && filteredOptions.length ? listboxId : undefined}
          aria-activedescendant={open && activeOption ? `${id}-option-${activeIndex}` : undefined}
          aria-describedby={describedBy}
          autoComplete="off"
          required={required}
          disabled={disabled}
          value={open ? search : selected?.label ?? ''}
          placeholder={placeholder}
          onFocus={showOptions}
          onChange={(event) => {
            setSearch(event.target.value)
            setActiveIndex(0)
            setOpen(true)
            onChange('')
          }}
          onKeyDown={handleKeyDown}
        />
        <button
          type="button"
          className="searchable-select-toggle"
          aria-label={`${open ? 'Close' : 'Open'} ${label} options`}
          aria-expanded={open}
          disabled={disabled}
          onClick={() => open ? setOpen(false) : showOptions()}
        >
          <ChevronDown size={16} aria-hidden="true" />
        </button>
      </div>
      {open && (
        <div className="searchable-select-menu">
          {filteredOptions.length
            ? <ul className="searchable-select-options" id={listboxId} role="listbox" aria-label={`${label} options`}>
              {filteredOptions.map((option, index) => (
                <li
                  className={`searchable-select-option${index === activeIndex ? ' searchable-select-option-active' : ''}`}
                  id={`${id}-option-${index}`}
                  key={option.value}
                  role="option"
                  aria-selected={option.value === value}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => selectOption(option)}
                >
                  <span>{option.label}{option.secondary && <small>{option.secondary}</small>}</span>
                  {option.value === value && <span className="searchable-select-check" aria-hidden="true">Selected</span>}
                </li>
              ))}
            </ul>
            : <div className="searchable-select-empty" role="status">{emptyMessage}</div>}
        </div>
      )}
    </div>
  )
}
