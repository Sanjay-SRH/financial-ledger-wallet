// A message box, kind is 'error' or 'success', screen reades announce it when it appears
export default function Alert({ kind = 'error', children }) {
    if (!children) return null;
    return (
        <p classsName={`alert alert-${kind}`} role={kind === 'error' ? 'alert' : 'status' }>
            {children}
        </p>
    );
}
