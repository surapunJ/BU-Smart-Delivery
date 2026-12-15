import React from 'react';
import { ChevronDown, Plus, Search, X } from 'lucide-react';

interface SearchBarProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  label?: string;
  onQuickAdd?: () => void;
  quickAddLabel?: string;
}

export function SearchBar({
  value,
  onChange,
  placeholder = 'ค้นหาเลข Tracking, รายละเอียด, หรือหน่วยงาน...',
  label = 'ค้นหารายการจัดส่ง',
  onQuickAdd,
  quickAddLabel = 'สร้างรายการจัดส่งใหม่',
}: SearchBarProps) {
  return (
    <div className="flex items-center w-full rounded-full glass-surface p-1 transition-shadow focus-within:ring-2 focus-within:ring-blue-500/40">
      <div className="relative flex-1 flex items-center min-w-0">
        <Search
          className="w-4 h-4 text-slate-400 ml-3.5 shrink-0 pointer-events-none"
          aria-hidden="true"
        />
        <label className="sr-only" htmlFor="delivery-search-input">
          {label}
        </label>
        <input
          id="delivery-search-input"
          type="search"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="w-full bg-transparent px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none min-w-0"
        />
        {value && (
          <button
            type="button"
            onClick={() => onChange('')}
            aria-label="ล้างคำค้นหา"
            className="p-1.5 mr-1 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-900/5 transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {onQuickAdd && (
        <button
          type="button"
          onClick={onQuickAdd}
          aria-label={quickAddLabel}
          title={quickAddLabel}
          className="flex items-center justify-center w-9 h-9 rounded-full btn-glass-secondary text-slate-700 hover:text-orange-600 shrink-0 ml-1 cursor-pointer transition-colors"
        >
          <Plus className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}

interface TextFieldProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  helperText?: string;
}

export function TextField({
  label,
  id,
  error,
  helperText,
  className = '',
  ...rest
}: TextFieldProps) {
  const inputId = id ?? `field-${label.replace(/\s+/g, '-')}`;
  return (
    <div className="space-y-1.5">
      <label htmlFor={inputId} className="block text-sm font-medium text-slate-700">
        {label}
      </label>
      <input
        id={inputId}
        className={`w-full min-h-10 rounded-xl bg-white/85 px-3.5 py-2 text-sm text-slate-900 border transition-colors placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/35 ${
          error ? 'border-red-400 focus:border-red-500' : 'border-slate-200/90 focus:border-blue-500'
        } ${className}`}
        aria-invalid={Boolean(error)}
        {...rest}
      />
      {error ? (
        <p className="text-xs text-red-600" role="alert">
          {error}
        </p>
      ) : helperText ? (
        <p className="text-xs text-slate-500">{helperText}</p>
      ) : null}
    </div>
  );
}

interface SelectOption {
  value: string;
  label: string;
}

interface SelectFieldProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label: string;
  options: SelectOption[];
  error?: string;
}

export function SelectField({
  label,
  id,
  options,
  error,
  className = '',
  ...rest
}: SelectFieldProps) {
  const selectId = id ?? `select-${label.replace(/\s+/g, '-')}`;
  return (
    <div className="space-y-1.5">
      <label htmlFor={selectId} className="block text-sm font-medium text-slate-700">
        {label}
      </label>
      <div className="relative">
        <select
          id={selectId}
          className={`w-full min-h-10 appearance-none rounded-xl bg-white/85 pl-3.5 pr-9 py-2 text-sm text-slate-900 border transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500/35 ${
            error ? 'border-red-400 focus:border-red-500' : 'border-slate-200/90 focus:border-blue-500'
          } ${className}`}
          aria-invalid={Boolean(error)}
          {...rest}
        >
          {options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        <ChevronDown
          className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
          aria-hidden="true"
        />
      </div>
      {error && (
        <p className="text-xs text-red-600" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
