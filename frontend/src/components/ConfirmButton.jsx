import { useState } from "react";

// A button for an action that is hard to undo. The first click only says "Are you sure?".

export default function ConfirmButton({label, onConfirm, className = ''}){
    const [asking, setAsking] = useState(false);
    if(!asking){
        return(
            <button type="button" className={className} onClick={() => setAsking(true)}>
                {label}
            </button>
        );
    }
    return(
        <span className="actions">
            <span>Are you sure?</span>
            <button
                type="button"
                onClick={async () => {
                    setAsking(false);
                    await onConfirm();
                }}
            >
                Yes
            </button>
            <button type="button" className="secondary" onClick={() => setAsking(false)}>
                No
            </button>
        </span>
    );
}