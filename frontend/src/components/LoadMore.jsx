// The "Load more" button and the empty-list text that go under every paged list.
export default function LoadMore({ next, loading, empty, onMore }){
    return (
        <>
            {empty && !loading && <p className="muted">Nothing found.</p>}
            {loading && <p className="status">Loading...</p>}
            {next !== null && !loading && (
                <p className="actions">
                    <button type="button" className="secondary" onClick={onMore}>
                        Load more
                    </button>
                </p>
            )}
        </>
    );
}