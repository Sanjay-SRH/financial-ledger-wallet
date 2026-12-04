import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ADMIN_PATHS } from '../../lib/route.js';
import AdminLayout from './AdminLayout.jsx';

// Regression test for defect D-06 in docs/DEFECT_LOG.md: the admin menu linked to
// "/admin/Transactions" while the router only knows "/admin/transactions", so the link opened
// the "not found" page. Every menu link must point to a route the router knows (FR-9.1).

describe('Admin menu (FR-9.1, regression D-06)', () => {
    it('every menu link points to a route the router knows', () => {
        render(<AdminLayout path="/admin">content</AdminLayout>);
        const links = within(screen.getByRole('navigation', { name: 'Admin' })).getAllByRole('link');

        const targets = links.map((a) => a.getAttribute('href').replace(/^#/, ''));
        for (const target of targets) expect(ADMIN_PATHS).toContain(target);
    });

    it('has one link for every admin page', () => {
        render(<AdminLayout path="/admin">content</AdminLayout>);
        const links = within(screen.getByRole('navigation', { name: 'Admin' })).getAllByRole('link');

        expect(links.map((a) => a.getAttribute('href').replace(/^#/, '')).sort()).toEqual([...ADMIN_PATHS].sort());
    });

    it('opens the transactions page with a correctly named link', () => {
        render(<AdminLayout path="/admin/transactions">content</AdminLayout>);
        const link = screen.getByRole('link', { name: 'Transactions' });

        expect(link).toHaveAttribute('href', '#/admin/transactions');
        expect(link).toHaveAttribute('aria-current', 'page');
    });
});