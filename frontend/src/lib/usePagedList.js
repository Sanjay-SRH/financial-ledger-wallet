import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from '../auth.jsx';
import { friendlyMessage } from './errors.js';

// Loads a list page by page. fetchPage(cursor) gets null for the first page and returns
// { items, next }, where next is the cursor of the following page or null when there are no more.
// When key changes (for example a filter), the list starts again from the first page.
// An answer that arrives after a newer request was sent is ignored.
export function usePagedList(fetchPage, key) {
    const { sessionEnded } = useAuth();
    const fetchRef = useRef(fetchPage);
    fetchRef.current = fetchPage;
    const latest = useRef(0);
    const [state, setState] = useState({ items: [], next: null, loading: true, error: '' });

    const load = useCallback(
        async (cursor) => {
            const mine = ++latest.current;
            setState((s) => ({ ...s, loading: true, error: '' }));
            try {
                const page = await fetchRef.current(cursor);
                if (mine !== latest.current) return;
                setState((s) => ({
                    items: cursor === null ? page.items : [...s.items, ...page.items],
                    next: page.next,
                    loading: false,
                    error: '',
                }));
            } catch (err) {
                if (mine !== latest.current || sessionEnded(err)) return;
                setState((s) => ({ ...s, loading: false, error: friendlyMessage(err) }));
            }
        },
        [sessionEnded],
    );

    useEffect(() => {
        load(null);
    }, [key, load]);

    return {
        ...state,
        loadMore: () => load(state.next),
        reload: () => load(null)
    };
}