import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

//each test starts with an empty page and an empty session storage
afterEach(() => {
    cleanup();
    window.sessionStorage.clear();
    window.location.hash = '';
});
