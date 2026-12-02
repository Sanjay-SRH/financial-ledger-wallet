import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';
import ConfirmButton from './ConfirmButton.jsx';

describe('ConfirmButton', () => {
    it('does nothing on the first click, and asks first', async () => {
        const onConfirm = vi.fn();
        render(<ConfirmButton label="Turn off" onConfirm={onConfirm} />);
        const user = userEvent.setup();
        await user.click(screen.getByRole('button', { name: 'Turn off' }));
        expect(onConfirm).not.toHaveBeenCalled();
        expect(screen.getByText('Are you sure?')).toBeInTheDocument();
    });

    it('runs the action onlt after Yes', async () => {
        const onConfirm = vi.fn();
        render(<ConfirmButton label="Turn off" onConfirm={onConfirm}/>);
        const user = userEvent.setup();
        await user.click(screen.getByRole('button', {name: 'Turn off' }));
        await user.click(screen.getByRole('button', {name: 'Yes'}));
        expect(onConfirm).toHaveBeenCalledTimes(1);
        expect(screen.getByRole('button', {name: 'Turn off'})).toBeInTheDocument();
    });

    it('No goes back and runs nothing', async () => {
        const onConfirm = vi.fn();
        render(<ConfirmButton label="Turn off" onConfirm={onConfirm}/>);
        const user = userEvent.setup();
        await user.click(screen.getByRole('button', {name: 'Turn off'}));
        await user.click(screen.getByRole('button', {name: 'No'}));
        expect(onConfirm).not.toHaveBeenCalled();
        expect(screen.getByRole('button', {name: 'Turn off' })).toBeInTheDocument();
    });
});