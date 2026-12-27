/** A few options side by side, with a line about the chosen one. */
export default function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
  hint,
}: {
  label: string;
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (value: T) => void;
  hint: string;
}) {
  return (
    <div className="reading-choice" role="group" aria-label={label}>
      <span className="reading-choice-label" aria-hidden="true">
        {label}
      </span>
      <div className="hand-switch">
        {options.map(([id, text]) => (
          <button
            key={id}
            type="button"
            className={value === id ? 'active' : ''}
            aria-pressed={value === id}
            onClick={() => value !== id && onChange(id)}
          >
            {text}
          </button>
        ))}
      </div>
      <p className="hint">{hint}</p>
    </div>
  );
}
