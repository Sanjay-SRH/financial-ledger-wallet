import { useId } from 'react';

// a labelled inout is tied to the input, so it can be clicked and read by screen readers
export default function Field({ label, hint, ...inputProps }) {
    const id = useId();
    return (
        <div className="field">
            <label htmlFor={id}>{label}</label>
            <input id={id} aria-describedby={hint ? `${id}-hint` : undefined} {...inputProps} />
            {hint && (
                <small id={`${id}-hint`} className="hint">
                    {hint}
                </small> 
            )}
        </div>
    );
}